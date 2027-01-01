-- Fase 3, parte 3: personas que adelantan dinero, desplazamientos y gastos que se repiten.
--> statement-breakpoint
ALTER TABLE empleados ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY empleados_empresa ON empleados USING (empresa_id = (SELECT empresa_permitida())) WITH CHECK (empresa_id = (SELECT empresa_permitida()));
--> statement-breakpoint
CREATE TRIGGER empleados_historial AFTER INSERT OR UPDATE OR DELETE ON empleados
  FOR EACH ROW EXECUTE FUNCTION registrar_historial('empresa_id', 'id', 'nombre');
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON empleados TO cuadra_app;
--> statement-breakpoint
ALTER TABLE gastos_recurrentes ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY gastos_recurrentes_empresa ON gastos_recurrentes USING (empresa_id = (SELECT empresa_permitida())) WITH CHECK (empresa_id = (SELECT empresa_permitida()));
--> statement-breakpoint
CREATE TRIGGER gastos_recurrentes_historial AFTER INSERT OR UPDATE OR DELETE ON gastos_recurrentes
  FOR EACH ROW EXECUTE FUNCTION registrar_historial('empresa_id', 'id', 'inicio');
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON gastos_recurrentes TO cuadra_app;
--> statement-breakpoint
ALTER TABLE tramos ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tramos_empresa ON tramos USING (empresa_id = (SELECT empresa_permitida())) WITH CHECK (empresa_id = (SELECT empresa_permitida()));
--> statement-breakpoint
CREATE TRIGGER tramos_historial AFTER INSERT OR UPDATE OR DELETE ON tramos
  FOR EACH ROW EXECUTE FUNCTION registrar_historial('empresa_id', 'id', 'lugar');
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON tramos TO cuadra_app;
--> statement-breakpoint
ALTER TABLE reembolsos ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY reembolsos_empresa ON reembolsos USING (empresa_id = (SELECT empresa_permitida())) WITH CHECK (empresa_id = (SELECT empresa_permitida()));
--> statement-breakpoint
CREATE TRIGGER reembolsos_historial AFTER INSERT OR UPDATE OR DELETE ON reembolsos
  FOR EACH ROW EXECUTE FUNCTION registrar_historial('empresa_id', 'id', 'fecha');
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON reembolsos TO cuadra_app;
--> statement-breakpoint
-- El reembolso y su asiento nacen a la vez, y un gasto que se repite nace de otro gasto: se comprueba al final
ALTER TABLE asientos ADD CONSTRAINT asientos_reembolso FOREIGN KEY (empresa_id, reembolso_id)
  REFERENCES reembolsos (empresa_id, id) DEFERRABLE INITIALLY DEFERRED;
--> statement-breakpoint
ALTER TABLE gastos_recurrentes ADD CONSTRAINT recurrentes_modelo FOREIGN KEY (empresa_id, modelo_id)
  REFERENCES documentos_compra (empresa_id, id) DEFERRABLE INITIALLY DEFERRED;
--> statement-breakpoint
-- Como un pago: solo admite quedar anulado, una vez
CREATE TRIGGER reembolsos_proteger BEFORE UPDATE OR DELETE ON reembolsos
  FOR EACH ROW EXECUTE FUNCTION proteger_cobro();
--> statement-breakpoint
CREATE TRIGGER tramos_proteger BEFORE INSERT OR UPDATE OR DELETE ON tramos
  FOR EACH ROW EXECUTE FUNCTION proteger_linea_compra();
--> statement-breakpoint
-- La cuenta de una persona no cambia: en ella está lo que se le debe
CREATE FUNCTION proteger_empleado() RETURNS trigger LANGUAGE plpgsql
AS $$ BEGIN
  IF OLD.cuenta IS NOT NULL AND (NEW.cuenta IS DISTINCT FROM OLD.cuenta OR NEW.tipo <> OLD.tipo) THEN
    RAISE EXCEPTION 'La cuenta de una persona no cambia' USING ERRCODE = 'CU003';
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER empleados_proteger BEFORE UPDATE ON empleados
  FOR EACH ROW EXECUTE FUNCTION proteger_empleado();
--> statement-breakpoint
-- Un desplazamiento se debe a su persona, no a un proveedor: no queda pendiente en la lista de gastos
DROP VIEW compras_resumen;
--> statement-breakpoint
CREATE VIEW compras_resumen WITH (security_invoker = true) AS
SELECT d.id, d.empresa_id, d.clase, d.estado, d.codigo, d.numero, d.fecha, d.vence, d.contacto_id, d.base, d.total, d.creado_por, d.creado_en, d.empleado_id, d.recurrente_id,
  coalesce(d.proveedor ->> 'razonSocial', c.razon_social, CASE WHEN d.clase = 'desplazamiento' THEN e.nombre END) AS proveedor,
  (CASE WHEN d.clase = 'desplazamiento' AND d.estado = 'confirmado' THEN d.total ELSE coalesce(p.pagado, 0) END)::bigint AS pagado,
  (CASE WHEN d.estado = 'confirmado' AND d.clase <> 'desplazamiento' THEN d.total - coalesce(p.pagado, 0) ELSE 0 END)::bigint AS pendiente
FROM documentos_compra d
LEFT JOIN contactos c ON c.id = d.contacto_id
LEFT JOIN empleados e ON e.id = d.empleado_id
LEFT JOIN LATERAL (SELECT sum(importe) AS pagado FROM pagos WHERE documento_id = d.id AND anulado_en IS NULL) p ON true
WHERE d.eliminado_en IS NULL;
--> statement-breakpoint
GRANT SELECT ON compras_resumen TO cuadra_app;
--> statement-breakpoint
-- Lo que se debe a cada persona: lo que ha pagado por la empresa y sus desplazamientos, menos lo ya devuelto
CREATE VIEW saldos_empleados WITH (security_invoker = true) AS
SELECT e.id, e.empresa_id, e.nombre, e.tipo, e.usuario_id, e.cuenta, (
  coalesce((SELECT sum(p.importe) FROM documentos_compra d JOIN pagos p ON p.documento_id = d.id WHERE d.empleado_id = e.id AND p.medio = 'empleado' AND p.anulado_en IS NULL), 0)
  + coalesce((SELECT sum(d.total) FROM documentos_compra d WHERE d.empleado_id = e.id AND d.clase = 'desplazamiento' AND d.estado = 'confirmado'), 0)
  - coalesce((SELECT sum(r.importe) FROM reembolsos r WHERE r.empleado_id = e.id AND r.anulado_en IS NULL), 0))::bigint AS saldo
FROM empleados e WHERE e.eliminado_en IS NULL;
--> statement-breakpoint
GRANT SELECT ON saldos_empleados TO cuadra_app;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION borrar_ejemplo(empresa uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$ BEGIN
  IF rol_en(empresa) IS DISTINCT FROM 'administrador' OR NOT EXISTS (SELECT 1 FROM empresas WHERE id = empresa AND es_ejemplo) THEN
    RAISE EXCEPTION 'No es una empresa de ejemplo que administres' USING ERRCODE = 'CU007';
  END IF;
  PERFORM set_config('app.borrar_ejemplo', empresa::text, true);
  SET CONSTRAINTS documentos_asiento, compras_asiento, asientos_reembolso, recurrentes_modelo DEFERRED;
  DELETE FROM envios WHERE empresa_id = empresa;
  DELETE FROM registros_facturacion WHERE empresa_id = empresa;
  DELETE FROM eventos_facturacion WHERE empresa_id = empresa;
  DELETE FROM lecturas_ocr WHERE empresa_id = empresa;
  DELETE FROM reembolsos WHERE empresa_id = empresa;
  DELETE FROM tramos WHERE empresa_id = empresa;
  DELETE FROM pagos WHERE empresa_id = empresa;
  DELETE FROM lineas_compra WHERE empresa_id = empresa;
  DELETE FROM cobros WHERE empresa_id = empresa;
  DELETE FROM vencimientos WHERE empresa_id = empresa;
  DELETE FROM lineas_venta WHERE empresa_id = empresa;
  DELETE FROM lineas_previas WHERE empresa_id = empresa;
  DELETE FROM apuntes WHERE empresa_id = empresa;
  -- Factura y asiento se enlazan entre sí: el enlace de la factura se comprueba al terminar
  DELETE FROM asientos WHERE empresa_id = empresa;
  DELETE FROM documentos_compra WHERE empresa_id = empresa;
  DELETE FROM gastos_recurrentes WHERE empresa_id = empresa;
  DELETE FROM empleados WHERE empresa_id = empresa;
  DELETE FROM documentos_venta WHERE empresa_id = empresa;
  DELETE FROM documentos_previos WHERE empresa_id = empresa;
  DELETE FROM series WHERE empresa_id = empresa;
  DELETE FROM personas WHERE empresa_id = empresa;
  DELETE FROM direcciones WHERE empresa_id = empresa;
  DELETE FROM campos_propios WHERE empresa_id = empresa;
  DELETE FROM adjuntos WHERE empresa_id = empresa;
  DELETE FROM correo_empresa WHERE empresa_id = empresa;
  DELETE FROM contactos WHERE empresa_id = empresa;
  DELETE FROM precios_tarifa WHERE empresa_id = empresa;
  DELETE FROM tarifas WHERE empresa_id = empresa;
  DELETE FROM productos WHERE empresa_id = empresa;
  DELETE FROM cuentas WHERE empresa_id = empresa;
  DELETE FROM contadores WHERE empresa_id = empresa;
  DELETE FROM miembros WHERE empresa_id = empresa;
  DELETE FROM historial WHERE empresa_id = empresa;
  DELETE FROM empresas WHERE id = empresa;
  PERFORM set_config('app.borrar_ejemplo', '', true);
END $$;
