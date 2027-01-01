-- Fase 3, parte 2: seguridad e historial de los documentos escaneados.
--> statement-breakpoint
ALTER TABLE lecturas_ocr ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY lecturas_ocr_empresa ON lecturas_ocr USING (empresa_id = (SELECT empresa_permitida())) WITH CHECK (empresa_id = (SELECT empresa_permitida()));
--> statement-breakpoint
CREATE TRIGGER lecturas_ocr_historial AFTER INSERT OR UPDATE OR DELETE ON lecturas_ocr
  FOR EACH ROW EXECUTE FUNCTION registrar_historial('empresa_id', 'id', 'nombre');
--> statement-breakpoint
-- De qué archivo sale un gasto no cambia nunca: solo se anota lo leído
GRANT SELECT, INSERT, UPDATE (estado, modo, proveedor, dudas, leido_en) ON lecturas_ocr TO cuadra_app;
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
  DELETE FROM lecturas_ocr WHERE empresa_id = empresa;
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
