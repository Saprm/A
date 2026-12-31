-- Fase 2, parte 2: seguridad, historial y series de presupuestos, proformas, pedidos y albaranes.
--> statement-breakpoint
ALTER TABLE documentos_previos ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY documentos_previos_empresa ON documentos_previos USING (empresa_id = (SELECT empresa_permitida())) WITH CHECK (empresa_id = (SELECT empresa_permitida()));
--> statement-breakpoint
CREATE TRIGGER documentos_previos_historial AFTER INSERT OR UPDATE OR DELETE ON documentos_previos
  FOR EACH ROW EXECUTE FUNCTION registrar_historial('empresa_id', 'id', 'codigo');
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON documentos_previos TO cuadra_app;
--> statement-breakpoint
ALTER TABLE lineas_previas ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY lineas_previas_empresa ON lineas_previas USING (empresa_id = (SELECT empresa_permitida())) WITH CHECK (empresa_id = (SELECT empresa_permitida()));
--> statement-breakpoint
CREATE TRIGGER lineas_previas_historial AFTER INSERT OR UPDATE OR DELETE ON lineas_previas
  FOR EACH ROW EXECUTE FUNCTION registrar_historial('empresa_id', 'id', 'concepto');
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON lineas_previas TO cuadra_app;
--> statement-breakpoint
-- Cuánto se ha servido o facturado se deduce de los demás documentos: no es un cambio hecho por nadie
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
  SELECT coalesce(jsonb_object_agg(k, jsonb_build_object('antes', antes -> k, 'despues', despues -> k)), '{}'::jsonb)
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
  DELETE FROM registros_facturacion WHERE empresa_id = empresa;
  DELETE FROM eventos_facturacion WHERE empresa_id = empresa;
  DELETE FROM cobros WHERE empresa_id = empresa;
  DELETE FROM vencimientos WHERE empresa_id = empresa;
  DELETE FROM lineas_venta WHERE empresa_id = empresa;
  DELETE FROM lineas_previas WHERE empresa_id = empresa;
  DELETE FROM documentos_previos WHERE empresa_id = empresa;
  DELETE FROM apuntes WHERE empresa_id = empresa;
  -- Factura y asiento se enlazan entre sí: el enlace de la factura se comprueba al terminar
  DELETE FROM asientos WHERE empresa_id = empresa;
  DELETE FROM documentos_venta WHERE empresa_id = empresa;
  DELETE FROM series WHERE empresa_id = empresa;
  DELETE FROM contactos WHERE empresa_id = empresa;
  DELETE FROM productos WHERE empresa_id = empresa;
  DELETE FROM cuentas WHERE empresa_id = empresa;
  DELETE FROM contadores WHERE empresa_id = empresa;
  DELETE FROM miembros WHERE empresa_id = empresa;
  DELETE FROM historial WHERE empresa_id = empresa;
  DELETE FROM empresas WHERE id = empresa;
  PERFORM set_config('app.borrar_ejemplo', '', true);
END $$;
--> statement-breakpoint
-- Cada empresa que ya existía recibe sus series, con el primer prefijo que tenga libre
INSERT INTO series (empresa_id, nombre, prefijo, clase, predeterminada)
SELECT e.id, n.nombre, (SELECT p FROM unnest(n.prefijos) WITH ORDINALITY x (p, i) WHERE NOT EXISTS (SELECT 1 FROM series s WHERE s.empresa_id = e.id AND s.prefijo = p) ORDER BY i LIMIT 1), n.clase, true
FROM empresas e CROSS JOIN (VALUES ('Presupuestos', 'presupuesto', ARRAY['P', 'PRE', 'PRES', 'PRESU']), ('Proformas', 'proforma', ARRAY['PF', 'PRO', 'PROF', 'PROFO']),
  ('Pedidos', 'pedido', ARRAY['PD', 'PED', 'PEDI', 'PEDID']), ('Albaranes', 'albaran', ARRAY['A', 'AL', 'ALB', 'ALBA'])) n (nombre, clase, prefijos);
