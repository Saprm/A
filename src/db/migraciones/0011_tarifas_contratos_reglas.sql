-- Fase 2, parte 3: seguridad e historial de tarifas, y serie de contratos.
--> statement-breakpoint
ALTER TABLE tarifas ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tarifas_empresa ON tarifas USING (empresa_id = (SELECT empresa_permitida())) WITH CHECK (empresa_id = (SELECT empresa_permitida()));
--> statement-breakpoint
CREATE TRIGGER tarifas_historial AFTER INSERT OR UPDATE OR DELETE ON tarifas
  FOR EACH ROW EXECUTE FUNCTION registrar_historial('empresa_id', 'id', 'nombre');
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON tarifas TO cuadra_app;
--> statement-breakpoint
ALTER TABLE precios_tarifa ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY precios_tarifa_empresa ON precios_tarifa USING (empresa_id = (SELECT empresa_permitida())) WITH CHECK (empresa_id = (SELECT empresa_permitida()));
--> statement-breakpoint
CREATE TRIGGER precios_tarifa_historial AFTER INSERT OR UPDATE OR DELETE ON precios_tarifa
  FOR EACH ROW EXECUTE FUNCTION registrar_historial('empresa_id', 'id', 'precio');
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON precios_tarifa TO cuadra_app;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION borrar_ejemplo(empresa uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$ BEGIN
  IF rol_en(empresa) IS DISTINCT FROM 'administrador' OR NOT EXISTS (SELECT 1 FROM empresas WHERE id = empresa AND es_ejemplo) THEN
    RAISE EXCEPTION 'No es una empresa de ejemplo que administres' USING ERRCODE = 'CU007';
  END IF;
  PERFORM set_config('app.borrar_ejemplo', empresa::text, true);
  SET CONSTRAINTS documentos_asiento DEFERRED;
  DELETE FROM registros_facturacion WHERE empresa_id = empresa;
  DELETE FROM eventos_facturacion WHERE empresa_id = empresa;
  DELETE FROM cobros WHERE empresa_id = empresa;
  DELETE FROM vencimientos WHERE empresa_id = empresa;
  DELETE FROM lineas_venta WHERE empresa_id = empresa;
  DELETE FROM lineas_previas WHERE empresa_id = empresa;
  DELETE FROM apuntes WHERE empresa_id = empresa;
  -- Factura y asiento se enlazan entre sí: el enlace de la factura se comprueba al terminar
  DELETE FROM asientos WHERE empresa_id = empresa;
  DELETE FROM documentos_venta WHERE empresa_id = empresa;
  DELETE FROM documentos_previos WHERE empresa_id = empresa;
  DELETE FROM series WHERE empresa_id = empresa;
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
--> statement-breakpoint
INSERT INTO series (empresa_id, nombre, prefijo, clase, predeterminada)
SELECT e.id, 'Contratos', (SELECT p FROM unnest(ARRAY['CT', 'CON', 'CONT', 'CONTR']) WITH ORDINALITY x (p, i) WHERE NOT EXISTS (SELECT 1 FROM series s WHERE s.empresa_id = e.id AND s.prefijo = p) ORDER BY i LIMIT 1), 'contrato', true FROM empresas e;
