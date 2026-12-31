-- Fase 2, parte 4: seguridad e historial de personas, direcciones, campos propios, adjuntos, correo y envíos.
--> statement-breakpoint
ALTER TABLE personas ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY personas_empresa ON personas USING (empresa_id = (SELECT empresa_permitida())) WITH CHECK (empresa_id = (SELECT empresa_permitida()));
--> statement-breakpoint
CREATE TRIGGER personas_historial AFTER INSERT OR UPDATE OR DELETE ON personas
  FOR EACH ROW EXECUTE FUNCTION registrar_historial('empresa_id', 'id', 'nombre');
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON personas TO cuadra_app;
--> statement-breakpoint
ALTER TABLE direcciones ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY direcciones_empresa ON direcciones USING (empresa_id = (SELECT empresa_permitida())) WITH CHECK (empresa_id = (SELECT empresa_permitida()));
--> statement-breakpoint
CREATE TRIGGER direcciones_historial AFTER INSERT OR UPDATE OR DELETE ON direcciones
  FOR EACH ROW EXECUTE FUNCTION registrar_historial('empresa_id', 'id', 'nombre');
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON direcciones TO cuadra_app;
--> statement-breakpoint
ALTER TABLE campos_propios ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY campos_propios_empresa ON campos_propios USING (empresa_id = (SELECT empresa_permitida())) WITH CHECK (empresa_id = (SELECT empresa_permitida()));
--> statement-breakpoint
CREATE TRIGGER campos_propios_historial AFTER INSERT OR UPDATE OR DELETE ON campos_propios
  FOR EACH ROW EXECUTE FUNCTION registrar_historial('empresa_id', 'id', 'nombre');
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON campos_propios TO cuadra_app;
--> statement-breakpoint
ALTER TABLE adjuntos ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY adjuntos_empresa ON adjuntos USING (empresa_id = (SELECT empresa_permitida())) WITH CHECK (empresa_id = (SELECT empresa_permitida()));
--> statement-breakpoint
CREATE TRIGGER adjuntos_historial AFTER INSERT OR UPDATE OR DELETE ON adjuntos
  FOR EACH ROW EXECUTE FUNCTION registrar_historial('empresa_id', 'id', 'nombre');
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON adjuntos TO cuadra_app;
--> statement-breakpoint
ALTER TABLE correo_empresa ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY correo_empresa_empresa ON correo_empresa USING (empresa_id = (SELECT empresa_permitida())) WITH CHECK (empresa_id = (SELECT empresa_permitida()));
--> statement-breakpoint
CREATE TRIGGER correo_empresa_historial AFTER INSERT OR UPDATE OR DELETE ON correo_empresa
  FOR EACH ROW EXECUTE FUNCTION registrar_historial('empresa_id', 'empresa_id', 'direccion');
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON correo_empresa TO cuadra_app;
--> statement-breakpoint
ALTER TABLE envios ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY envios_empresa ON envios USING (empresa_id = (SELECT empresa_permitida())) WITH CHECK (empresa_id = (SELECT empresa_permitida()));
--> statement-breakpoint
GRANT SELECT, INSERT ON envios TO cuadra_app;
--> statement-breakpoint
-- La contraseña del correo, ni cifrada, sale en el historial: solo que ha cambiado
CREATE OR REPLACE FUNCTION registrar_historial() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  antes jsonb := CASE WHEN TG_OP = 'INSERT' THEN '{}'::jsonb ELSE to_jsonb(OLD) END;
  despues jsonb := CASE WHEN TG_OP = 'DELETE' THEN '{}'::jsonb ELSE to_jsonb(NEW) END;
  fila jsonb := antes || despues;
  cambios jsonb;
  texto text := fila ->> TG_ARGV[2];
BEGIN
  SELECT coalesce(jsonb_object_agg(k, CASE WHEN k = 'clave_cifrada' THEN '{"antes": "•••", "despues": "•••"}'::jsonb ELSE jsonb_build_object('antes', antes -> k, 'despues', despues -> k) END), '{}'::jsonb)
    INTO cambios
    FROM jsonb_object_keys(fila) AS k
   WHERE k NOT IN ('creado_en', 'actualizado_en', 'tomado', 'servido', 'facturado')
     AND coalesce(antes -> k, 'null'::jsonb) IS DISTINCT FROM coalesce(despues -> k, 'null'::jsonb);
  IF TG_OP = 'UPDATE' AND cambios = '{}'::jsonb THEN RETURN NULL; END IF;
  IF TG_ARGV[2] = 'usuario_id' THEN SELECT nombre INTO texto FROM usuarios WHERE id = texto; END IF;
  INSERT INTO historial (empresa_id, usuario_id, usuario_nombre, origen, accion, entidad, entidad_id, descripcion, cambios)
  VALUES (
    (fila ->> TG_ARGV[0])::uuid,
    usuario_actual(),
    (SELECT nombre FROM usuarios WHERE id = usuario_actual()),
    coalesce(nullif(current_setting('app.origen', true), ''), 'sistema'),
    CASE TG_OP WHEN 'INSERT' THEN 'crear' WHEN 'UPDATE' THEN 'cambiar' ELSE 'borrar' END,
    TG_TABLE_NAME, fila ->> TG_ARGV[1], texto, cambios
  );
  RETURN NULL;
END $$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION borrar_ejemplo(empresa uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$ BEGIN
  IF rol_en(empresa) IS DISTINCT FROM 'administrador' OR NOT EXISTS (SELECT 1 FROM empresas WHERE id = empresa AND es_ejemplo) THEN
    RAISE EXCEPTION 'No es una empresa de ejemplo que administres' USING ERRCODE = 'CU007';
  END IF;
  PERFORM set_config('app.borrar_ejemplo', empresa::text, true);
  SET CONSTRAINTS documentos_asiento DEFERRED;
  DELETE FROM envios WHERE empresa_id = empresa;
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
