-- Fase 3, parte 1: seguridad, historial y reglas de los gastos.
--> statement-breakpoint
ALTER TABLE documentos_compra ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY documentos_compra_empresa ON documentos_compra USING (empresa_id = (SELECT empresa_permitida())) WITH CHECK (empresa_id = (SELECT empresa_permitida()));
--> statement-breakpoint
CREATE TRIGGER documentos_compra_historial AFTER INSERT OR UPDATE OR DELETE ON documentos_compra
  FOR EACH ROW EXECUTE FUNCTION registrar_historial('empresa_id', 'id', 'codigo');
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON documentos_compra TO cuadra_app;
--> statement-breakpoint
ALTER TABLE lineas_compra ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY lineas_compra_empresa ON lineas_compra USING (empresa_id = (SELECT empresa_permitida())) WITH CHECK (empresa_id = (SELECT empresa_permitida()));
--> statement-breakpoint
CREATE TRIGGER lineas_compra_historial AFTER INSERT OR UPDATE OR DELETE ON lineas_compra
  FOR EACH ROW EXECUTE FUNCTION registrar_historial('empresa_id', 'id', 'concepto');
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON lineas_compra TO cuadra_app;
--> statement-breakpoint
ALTER TABLE pagos ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY pagos_empresa ON pagos USING (empresa_id = (SELECT empresa_permitida())) WITH CHECK (empresa_id = (SELECT empresa_permitida()));
--> statement-breakpoint
CREATE TRIGGER pagos_historial AFTER INSERT OR UPDATE OR DELETE ON pagos
  FOR EACH ROW EXECUTE FUNCTION registrar_historial('empresa_id', 'id', 'fecha');
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON pagos TO cuadra_app;
--> statement-breakpoint
-- El gasto enlaza con su asiento y al revés: se comprueba al final
ALTER TABLE documentos_compra ADD CONSTRAINT compras_asiento FOREIGN KEY (empresa_id, asiento_id)
  REFERENCES asientos (empresa_id, id) DEFERRABLE INITIALLY DEFERRED;
--> statement-breakpoint
-- Confirmado, un gasto no se cambia: solo se puede volver a abrir, y antes hay que deshacer sus pagos
CREATE FUNCTION proteger_compra() RETURNS trigger LANGUAGE plpgsql
AS $$
DECLARE suyo text[] := ARRAY['estado', 'asiento_id', 'confirmado_en', 'cuenta_proveedor', 'proveedor', 'actualizado_en'];
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF borrando_ejemplo(OLD.empresa_id) THEN RETURN OLD; END IF;
    RAISE EXCEPTION 'Los gastos no se borran' USING ERRCODE = 'CU003';
  END IF;
  IF OLD.codigo IS NOT NULL AND NEW.codigo IS DISTINCT FROM OLD.codigo THEN
    RAISE EXCEPTION 'El número de un gasto no cambia' USING ERRCODE = 'CU003';
  END IF;
  IF OLD.estado = 'borrador' THEN RETURN NEW; END IF;
  IF NEW.estado = 'borrador' AND to_jsonb(NEW) - suyo = to_jsonb(OLD) - suyo
    AND NOT EXISTS (SELECT 1 FROM pagos WHERE documento_id = OLD.id AND anulado_en IS NULL) THEN RETURN NEW; END IF;
  RAISE EXCEPTION 'Un gasto confirmado no se modifica' USING ERRCODE = 'CU003';
END $$;
--> statement-breakpoint
CREATE TRIGGER documentos_compra_proteger BEFORE UPDATE OR DELETE ON documentos_compra
  FOR EACH ROW EXECUTE FUNCTION proteger_compra();
--> statement-breakpoint
CREATE FUNCTION proteger_linea_compra() RETURNS trigger LANGUAGE plpgsql
AS $$
DECLARE fila record;
BEGIN
  IF TG_OP = 'DELETE' THEN fila := OLD; ELSE fila := NEW; END IF;
  IF TG_OP = 'DELETE' AND borrando_ejemplo(fila.empresa_id) THEN RETURN OLD; END IF;
  IF EXISTS (SELECT 1 FROM documentos_compra WHERE estado = 'confirmado'
             AND (id = fila.documento_id OR (TG_OP = 'UPDATE' AND id = OLD.documento_id))) THEN
    RAISE EXCEPTION 'Un gasto confirmado no se modifica' USING ERRCODE = 'CU003';
  END IF;
  RETURN fila;
END $$;
--> statement-breakpoint
CREATE TRIGGER lineas_compra_proteger BEFORE INSERT OR UPDATE OR DELETE ON lineas_compra
  FOR EACH ROW EXECUTE FUNCTION proteger_linea_compra();
--> statement-breakpoint
-- Como un cobro: solo admite quedar anulado, una vez
CREATE TRIGGER pagos_proteger BEFORE UPDATE OR DELETE ON pagos
  FOR EACH ROW EXECUTE FUNCTION proteger_cobro();
--> statement-breakpoint
-- Lo pagado nunca supera el total. En un abono, el dinero viene: los dos son negativos
CREATE FUNCTION comprobar_pagado() RETURNS trigger LANGUAGE plpgsql
AS $$
DECLARE limite bigint; pagado bigint;
BEGIN
  SELECT total INTO limite FROM documentos_compra WHERE id = NEW.documento_id AND estado = 'confirmado' FOR UPDATE;
  SELECT coalesce(sum(importe), 0) INTO pagado FROM pagos WHERE documento_id = NEW.documento_id AND anulado_en IS NULL;
  IF limite IS NULL OR sign(NEW.importe) <> sign(limite) OR abs(pagado) > abs(limite) THEN
    RAISE EXCEPTION 'El pago supera lo pendiente' USING ERRCODE = 'CU004';
  END IF;
  RETURN NULL;
END $$;
--> statement-breakpoint
CREATE TRIGGER pagos_limite AFTER INSERT ON pagos
  FOR EACH ROW EXECUTE FUNCTION comprobar_pagado();
--> statement-breakpoint
CREATE VIEW compras_resumen WITH (security_invoker = true) AS
SELECT d.id, d.empresa_id, d.clase, d.estado, d.codigo, d.numero, d.fecha, d.vence, d.contacto_id, d.base, d.total, d.creado_por, d.creado_en,
  coalesce(d.proveedor ->> 'razonSocial', c.razon_social) AS proveedor,
  coalesce(p.pagado, 0)::bigint AS pagado,
  (CASE WHEN d.estado = 'confirmado' THEN d.total - coalesce(p.pagado, 0) ELSE 0 END)::bigint AS pendiente
FROM documentos_compra d
LEFT JOIN contactos c ON c.id = d.contacto_id
LEFT JOIN LATERAL (SELECT sum(importe) AS pagado FROM pagos WHERE documento_id = d.id AND anulado_en IS NULL) p ON true
WHERE d.eliminado_en IS NULL;
--> statement-breakpoint
GRANT SELECT ON compras_resumen TO cuadra_app;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION borrar_ejemplo(empresa uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$ BEGIN
  IF rol_en(empresa) IS DISTINCT FROM 'administrador' OR NOT EXISTS (SELECT 1 FROM empresas WHERE id = empresa AND es_ejemplo) THEN
    RAISE EXCEPTION 'No es una empresa de ejemplo que administres' USING ERRCODE = 'CU007';
  END IF;
  PERFORM set_config('app.borrar_ejemplo', empresa::text, true);
  SET CONSTRAINTS documentos_asiento, compras_asiento DEFERRED;
  DELETE FROM envios WHERE empresa_id = empresa;
  DELETE FROM registros_facturacion WHERE empresa_id = empresa;
  DELETE FROM eventos_facturacion WHERE empresa_id = empresa;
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
