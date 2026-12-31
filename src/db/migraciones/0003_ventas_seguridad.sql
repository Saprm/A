-- Fase 1: separación entre empresas, historial y reglas que la base de datos garantiza por sí sola.

-- La empresa abierta, solo si se es miembro. En las políticas va dentro de un SELECT para que
-- PostgreSQL la calcule una vez por consulta y no una vez por fila (importa con 20.000 facturas).
CREATE FUNCTION empresa_permitida() RETURNS uuid LANGUAGE sql STABLE
AS $$ SELECT CASE WHEN rol_en(empresa_actual()) IS NOT NULL THEN empresa_actual() END $$;
--> statement-breakpoint
ALTER TABLE contactos ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY contactos_empresa ON contactos USING (empresa_id = (SELECT empresa_permitida())) WITH CHECK (empresa_id = (SELECT empresa_permitida()));
--> statement-breakpoint
CREATE TRIGGER contactos_historial AFTER INSERT OR UPDATE OR DELETE ON contactos
  FOR EACH ROW EXECUTE FUNCTION registrar_historial('empresa_id', 'id', 'razon_social');
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON contactos TO cuadra_app;
--> statement-breakpoint
ALTER TABLE productos ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY productos_empresa ON productos USING (empresa_id = (SELECT empresa_permitida())) WITH CHECK (empresa_id = (SELECT empresa_permitida()));
--> statement-breakpoint
CREATE TRIGGER productos_historial AFTER INSERT OR UPDATE OR DELETE ON productos
  FOR EACH ROW EXECUTE FUNCTION registrar_historial('empresa_id', 'id', 'nombre');
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON productos TO cuadra_app;
--> statement-breakpoint
ALTER TABLE cuentas ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY cuentas_empresa ON cuentas USING (empresa_id = (SELECT empresa_permitida())) WITH CHECK (empresa_id = (SELECT empresa_permitida()));
--> statement-breakpoint
CREATE TRIGGER cuentas_historial AFTER INSERT OR UPDATE OR DELETE ON cuentas
  FOR EACH ROW EXECUTE FUNCTION registrar_historial('empresa_id', 'codigo', 'codigo');
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON cuentas TO cuadra_app;
--> statement-breakpoint
ALTER TABLE contadores ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY contadores_empresa ON contadores USING (empresa_id = (SELECT empresa_permitida())) WITH CHECK (empresa_id = (SELECT empresa_permitida()));
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON contadores TO cuadra_app;
--> statement-breakpoint
ALTER TABLE asientos ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY asientos_empresa ON asientos USING (empresa_id = (SELECT empresa_permitida())) WITH CHECK (empresa_id = (SELECT empresa_permitida()));
--> statement-breakpoint
GRANT SELECT, INSERT ON asientos TO cuadra_app;
--> statement-breakpoint
ALTER TABLE apuntes ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY apuntes_empresa ON apuntes USING (empresa_id = (SELECT empresa_permitida())) WITH CHECK (empresa_id = (SELECT empresa_permitida()));
--> statement-breakpoint
GRANT SELECT, INSERT ON apuntes TO cuadra_app;
--> statement-breakpoint
ALTER TABLE series ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY series_empresa ON series USING (empresa_id = (SELECT empresa_permitida())) WITH CHECK (empresa_id = (SELECT empresa_permitida()));
--> statement-breakpoint
CREATE TRIGGER series_historial AFTER INSERT OR UPDATE OR DELETE ON series
  FOR EACH ROW EXECUTE FUNCTION registrar_historial('empresa_id', 'id', 'nombre');
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON series TO cuadra_app;
--> statement-breakpoint
ALTER TABLE documentos_venta ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY documentos_venta_empresa ON documentos_venta USING (empresa_id = (SELECT empresa_permitida())) WITH CHECK (empresa_id = (SELECT empresa_permitida()));
--> statement-breakpoint
CREATE TRIGGER documentos_venta_historial AFTER INSERT OR UPDATE OR DELETE ON documentos_venta
  FOR EACH ROW EXECUTE FUNCTION registrar_historial('empresa_id', 'id', 'codigo');
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON documentos_venta TO cuadra_app;
--> statement-breakpoint
ALTER TABLE lineas_venta ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY lineas_venta_empresa ON lineas_venta USING (empresa_id = (SELECT empresa_permitida())) WITH CHECK (empresa_id = (SELECT empresa_permitida()));
--> statement-breakpoint
CREATE TRIGGER lineas_venta_historial AFTER INSERT OR UPDATE OR DELETE ON lineas_venta
  FOR EACH ROW EXECUTE FUNCTION registrar_historial('empresa_id', 'id', 'concepto');
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON lineas_venta TO cuadra_app;
--> statement-breakpoint
ALTER TABLE vencimientos ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY vencimientos_empresa ON vencimientos USING (empresa_id = (SELECT empresa_permitida())) WITH CHECK (empresa_id = (SELECT empresa_permitida()));
--> statement-breakpoint
GRANT SELECT, INSERT ON vencimientos TO cuadra_app;
--> statement-breakpoint
ALTER TABLE cobros ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY cobros_empresa ON cobros USING (empresa_id = (SELECT empresa_permitida())) WITH CHECK (empresa_id = (SELECT empresa_permitida()));
--> statement-breakpoint
CREATE TRIGGER cobros_historial AFTER INSERT OR UPDATE OR DELETE ON cobros
  FOR EACH ROW EXECUTE FUNCTION registrar_historial('empresa_id', 'id', 'fecha');
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON cobros TO cuadra_app;
--> statement-breakpoint
ALTER TABLE registros_facturacion ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY registros_facturacion_empresa ON registros_facturacion USING (empresa_id = (SELECT empresa_permitida())) WITH CHECK (empresa_id = (SELECT empresa_permitida()));
--> statement-breakpoint
GRANT SELECT, INSERT ON registros_facturacion TO cuadra_app;
--> statement-breakpoint
ALTER TABLE eventos_facturacion ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY eventos_facturacion_empresa ON eventos_facturacion USING (empresa_id = (SELECT empresa_permitida())) WITH CHECK (empresa_id = (SELECT empresa_permitida()));
--> statement-breakpoint
GRANT SELECT, INSERT ON eventos_facturacion TO cuadra_app;
--> statement-breakpoint
GRANT SELECT ON tipos_impuesto, plan_cuentas TO cuadra_app;
--> statement-breakpoint
GRANT USAGE ON SEQUENCE apuntes_id_seq, registros_facturacion_id_seq, eventos_facturacion_id_seq TO cuadra_app;
--> statement-breakpoint
-- El documento enlaza con su asiento. Se comprueba al final, porque cada uno necesita al otro
ALTER TABLE documentos_venta ADD CONSTRAINT documentos_asiento FOREIGN KEY (empresa_id, asiento_id)
  REFERENCES asientos (empresa_id, id) DEFERRABLE INITIALLY DEFERRED;
--> statement-breakpoint
-- Única excepción a «no se borra»: las empresas de ejemplo, y solo desde borrar_ejemplo().
-- El programa no puede fingirlo: dentro de esa función se actúa como cuadra_dueno y fuera no.
CREATE FUNCTION borrando_ejemplo(empresa uuid) RETURNS boolean LANGUAGE sql STABLE
SET search_path = public, pg_temp
AS $$ SELECT current_user = (SELECT tableowner FROM pg_tables WHERE schemaname = 'public' AND tablename = 'empresas')
  AND current_setting('app.borrar_ejemplo', true) = empresa::text
  AND EXISTS (SELECT 1 FROM empresas WHERE id = empresa AND es_ejemplo) $$;
--> statement-breakpoint
-- Asientos, apuntes, registros y eventos: se escriben una vez y no se tocan
CREATE FUNCTION inalterable() RETURNS trigger LANGUAGE plpgsql
AS $$ BEGIN
  IF TG_OP = 'DELETE' AND borrando_ejemplo(OLD.empresa_id) THEN RETURN OLD; END IF;
  RAISE EXCEPTION 'Lo contabilizado no se modifica ni se borra' USING ERRCODE = 'CU003';
END $$;
--> statement-breakpoint
CREATE TRIGGER asientos_inalterable BEFORE UPDATE OR DELETE ON asientos
  FOR EACH ROW EXECUTE FUNCTION inalterable();
--> statement-breakpoint
CREATE TRIGGER apuntes_inalterable BEFORE UPDATE OR DELETE ON apuntes
  FOR EACH ROW EXECUTE FUNCTION inalterable();
--> statement-breakpoint
CREATE TRIGGER registros_facturacion_inalterable BEFORE UPDATE OR DELETE ON registros_facturacion
  FOR EACH ROW EXECUTE FUNCTION inalterable();
--> statement-breakpoint
CREATE TRIGGER eventos_facturacion_inalterable BEFORE UPDATE OR DELETE ON eventos_facturacion
  FOR EACH ROW EXECUTE FUNCTION inalterable();
--> statement-breakpoint
-- Emitida, una factura no se modifica
CREATE FUNCTION proteger_factura() RETURNS trigger LANGUAGE plpgsql
AS $$ BEGIN
  IF OLD.estado = 'borrador' THEN
    IF TG_OP = 'DELETE' THEN
      IF borrando_ejemplo(OLD.empresa_id) THEN RETURN OLD; END IF;
      RAISE EXCEPTION 'Los borradores van a la papelera' USING ERRCODE = 'CU003';
    END IF;
    RETURN NEW;
  END IF;
  IF TG_OP = 'DELETE' AND borrando_ejemplo(OLD.empresa_id) THEN RETURN OLD; END IF;
  RAISE EXCEPTION 'Una factura emitida no se modifica' USING ERRCODE = 'CU003';
END $$;
--> statement-breakpoint
CREATE TRIGGER documentos_venta_proteger BEFORE UPDATE OR DELETE ON documentos_venta
  FOR EACH ROW EXECUTE FUNCTION proteger_factura();
--> statement-breakpoint
-- Ni sus líneas ni sus vencimientos
CREATE FUNCTION proteger_detalle() RETURNS trigger LANGUAGE plpgsql
AS $$
DECLARE fila record;
BEGIN
  IF TG_OP = 'DELETE' THEN fila := OLD; ELSE fila := NEW; END IF;
  IF TG_OP = 'DELETE' AND borrando_ejemplo(fila.empresa_id) THEN RETURN OLD; END IF;
  IF EXISTS (SELECT 1 FROM documentos_venta WHERE estado = 'emitida'
             AND (id = fila.documento_id OR (TG_OP = 'UPDATE' AND id = OLD.documento_id))) THEN
    RAISE EXCEPTION 'Una factura emitida no se modifica' USING ERRCODE = 'CU003';
  END IF;
  RETURN fila;
END $$;
--> statement-breakpoint
CREATE TRIGGER lineas_venta_proteger BEFORE INSERT OR UPDATE OR DELETE ON lineas_venta
  FOR EACH ROW EXECUTE FUNCTION proteger_detalle();
--> statement-breakpoint
CREATE TRIGGER vencimientos_proteger BEFORE INSERT OR UPDATE OR DELETE ON vencimientos
  FOR EACH ROW EXECUTE FUNCTION proteger_detalle();
--> statement-breakpoint
-- Un cobro solo admite un cambio: quedar anulado, una vez
CREATE FUNCTION proteger_cobro() RETURNS trigger LANGUAGE plpgsql
AS $$ BEGIN
  IF TG_OP = 'DELETE' THEN
    IF borrando_ejemplo(OLD.empresa_id) THEN RETURN OLD; END IF;
  ELSIF OLD.anulado_en IS NULL AND NEW.anulado_en IS NOT NULL
    AND to_jsonb(NEW) - 'anulado_en' - 'asiento_anulacion_id' = to_jsonb(OLD) - 'anulado_en' - 'asiento_anulacion_id' THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'Un cobro no se modifica: se anula' USING ERRCODE = 'CU003';
END $$;
--> statement-breakpoint
CREATE TRIGGER cobros_proteger BEFORE UPDATE OR DELETE ON cobros
  FOR EACH ROW EXECUTE FUNCTION proteger_cobro();
--> statement-breakpoint
-- Lo cobrado nunca supera el total de la factura
CREATE FUNCTION comprobar_cobrado() RETURNS trigger LANGUAGE plpgsql
AS $$
DECLARE limite bigint;
BEGIN
  SELECT total INTO limite FROM documentos_venta WHERE id = NEW.documento_id AND estado = 'emitida' FOR UPDATE;
  IF limite IS NULL OR limite < (SELECT coalesce(sum(importe), 0) FROM cobros WHERE documento_id = NEW.documento_id AND anulado_en IS NULL) THEN
    RAISE EXCEPTION 'El cobro supera lo pendiente' USING ERRCODE = 'CU004';
  END IF;
  RETURN NULL;
END $$;
--> statement-breakpoint
CREATE TRIGGER cobros_limite AFTER INSERT ON cobros
  FOR EACH ROW EXECUTE FUNCTION comprobar_cobrado();
--> statement-breakpoint
-- Un asiento solo se guarda si tiene apuntes y Debe = Haber
CREATE FUNCTION exigir_cuadre() RETURNS trigger LANGUAGE plpgsql
AS $$
DECLARE cual uuid; d bigint; h bigint;
BEGIN
  IF TG_TABLE_NAME = 'asientos' THEN cual := NEW.id; ELSE cual := NEW.asiento_id; END IF;
  SELECT coalesce(sum(debe), 0), coalesce(sum(haber), 0) INTO d, h FROM apuntes WHERE asiento_id = cual;
  IF d <> h OR d = 0 THEN
    RAISE EXCEPTION 'El asiento no cuadra: Debe %, Haber %', d, h USING ERRCODE = 'CU005';
  END IF;
  RETURN NULL;
END $$;
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER asientos_cuadre AFTER INSERT ON asientos DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION exigir_cuadre();
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER apuntes_cuadre AFTER INSERT ON apuntes DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION exigir_cuadre();
--> statement-breakpoint
-- La marca de ejemplo se pone al crear la empresa y no cambia. El cuadro de cuentas, tampoco tras el primer asiento
CREATE FUNCTION proteger_empresa() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$ BEGIN
  IF NEW.es_ejemplo <> OLD.es_ejemplo THEN
    RAISE EXCEPTION 'La marca de ejemplo no cambia' USING ERRCODE = 'CU003';
  END IF;
  IF (NEW.plan, NEW.longitud_cuenta) IS DISTINCT FROM (OLD.plan, OLD.longitud_cuenta)
    AND EXISTS (SELECT 1 FROM cuentas WHERE empresa_id = OLD.id) THEN
    RAISE EXCEPTION 'El plan de cuentas ya está en uso' USING ERRCODE = 'CU006';
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER empresas_proteger BEFORE UPDATE ON empresas
  FOR EACH ROW EXECUTE FUNCTION proteger_empresa();
--> statement-breakpoint
CREATE OR REPLACE FUNCTION impedir_cambios() RETURNS trigger LANGUAGE plpgsql
AS $$ BEGIN
  IF TG_OP = 'DELETE' AND TG_LEVEL = 'ROW' AND borrando_ejemplo(OLD.empresa_id) THEN RETURN OLD; END IF;
  RAISE EXCEPTION 'El historial no se puede modificar' USING ERRCODE = 'CU002';
END $$;
--> statement-breakpoint
-- Borra una empresa de ejemplo entera. Solo quien la administra, y nunca una de verdad
CREATE FUNCTION borrar_ejemplo(empresa uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER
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
REVOKE EXECUTE ON FUNCTION proteger_empresa() FROM PUBLIC;
--> statement-breakpoint
-- Vigentes según la AEAT, consultado el 31/12/2026. Cuando cambien: poner «hasta» en la fila y añadir otra
INSERT INTO tipos_impuesto (clave, desde, clase, nombre, porcentaje, mencion, orden, fuente) VALUES
  ('iva21', '2026-01-01', 'iva', 'IVA 21 %', 21, NULL, 1, 'https://sede.agenciatributaria.gob.es/static_files/Sede/Tema/IVA/IVA_reperc/Tipos_IVA_2026_26_02_2026.pdf'),
  ('iva10', '2026-01-01', 'iva', 'IVA 10 %', 10, NULL, 2, 'https://sede.agenciatributaria.gob.es/static_files/Sede/Tema/IVA/IVA_reperc/Tipos_IVA_2026_26_02_2026.pdf'),
  ('iva4', '2026-01-01', 'iva', 'IVA 4 %', 4, NULL, 3, 'https://sede.agenciatributaria.gob.es/static_files/Sede/Tema/IVA/IVA_reperc/Tipos_IVA_2026_26_02_2026.pdf'),
  ('iva0', '2026-01-01', 'iva', 'IVA 0 % (donativos)', 0, NULL, 4, 'https://sede.agenciatributaria.gob.es/static_files/Sede/Tema/IVA/IVA_reperc/Tipos_IVA_2026_26_02_2026.pdf'),
  ('exenta20', '2026-01-01', 'iva', 'Exenta (artículo 20)', 0, 'Operación exenta de IVA según el artículo 20 de la Ley 37/1992.', 5, 'https://sede.agenciatributaria.gob.es/Sede/ayuda/manuales-videos-folletos/manuales-practicos/manual-iva-2026/capitulo-10-obligac-formales-suj-registro/obligaciones-materia-facturacion/contenido-general-facturas-ordinarias.html'),
  ('irpf15', '2026-01-01', 'retencion', '15 % · Profesionales', 15, NULL, 1, 'https://sede.agenciatributaria.gob.es/static_files/Sede/Programas_ayuda/Retenciones/2026/CUADRO_TIPOS_RETENCION_IRPF_2026.pdf'),
  ('irpf7', '2026-01-01', 'retencion', '7 % · Profesionales que empiezan', 7, NULL, 2, 'https://sede.agenciatributaria.gob.es/static_files/Sede/Programas_ayuda/Retenciones/2026/CUADRO_TIPOS_RETENCION_IRPF_2026.pdf'),
  ('irpf19', '2026-01-01', 'retencion', '19 % · Alquiler de locales', 19, NULL, 3, 'https://sede.agenciatributaria.gob.es/static_files/Sede/Programas_ayuda/Retenciones/2026/CUADRO_TIPOS_RETENCION_IRPF_2026.pdf'),
  ('irpf2', '2026-01-01', 'retencion', '2 % · Agricultura y ganadería', 2, NULL, 4, 'https://sede.agenciatributaria.gob.es/static_files/Sede/Programas_ayuda/Retenciones/2026/CUADRO_TIPOS_RETENCION_IRPF_2026.pdf'),
  ('irpf1', '2026-01-01', 'retencion', '1 % · Módulos', 1, NULL, 5, 'https://sede.agenciatributaria.gob.es/static_files/Sede/Programas_ayuda/Retenciones/2026/CUADRO_TIPOS_RETENCION_IRPF_2026.pdf');
--> statement-breakpoint
-- La empresa de ejemplo sí puede quedarse sin administrador, porque desaparece entera
CREATE OR REPLACE FUNCTION exigir_administrador() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF borrando_ejemplo(OLD.empresa_id) THEN RETURN NULL; END IF;
  PERFORM 1 FROM empresas WHERE id = OLD.empresa_id FOR UPDATE;
  IF NOT EXISTS (SELECT 1 FROM miembros WHERE empresa_id = OLD.empresa_id AND rol = 'administrador') THEN
    RAISE EXCEPTION 'La empresa se quedaría sin administrador' USING ERRCODE = 'CU001';
  END IF;
  RETURN NULL;
END $$;
--> statement-breakpoint
DROP TRIGGER empresas_historial ON empresas;
--> statement-breakpoint
CREATE TRIGGER empresas_historial AFTER INSERT OR UPDATE ON empresas
  FOR EACH ROW EXECUTE FUNCTION registrar_historial('id', 'id', 'razon_social');
--> statement-breakpoint
-- Para buscar sin que importen mayúsculas ni tildes
CREATE FUNCTION sin_tildes(texto text) RETURNS text LANGUAGE sql IMMUTABLE
AS $$ SELECT translate(lower(texto), 'áéíóúüñàèìòùïç', 'aeiouunaeiouic') $$;
--> statement-breakpoint
-- Cada factura con lo cobrado y su primer vencimiento sin cubrir. Lo cobrado se aplica al más antiguo
CREATE VIEW ventas_resumen WITH (security_invoker = true) AS
SELECT d.id, d.empresa_id, d.estado, d.codigo, d.fecha, d.contacto_id, d.base, d.total, d.creado_en,
  coalesce(d.cliente ->> 'razonSocial', c.razon_social) AS cliente,
  coalesce(k.cobrado, 0)::bigint AS cobrado,
  (CASE WHEN d.estado = 'emitida' THEN d.total - coalesce(k.cobrado, 0) ELSE 0 END)::bigint AS pendiente,
  v.fecha AS vence
FROM documentos_venta d
LEFT JOIN contactos c ON c.id = d.contacto_id
LEFT JOIN LATERAL (SELECT sum(importe) AS cobrado FROM cobros WHERE documento_id = d.id AND anulado_en IS NULL) k ON true
LEFT JOIN LATERAL (
  SELECT x.fecha FROM (SELECT fecha, orden, sum(importe) OVER (ORDER BY fecha, orden) AS acumulado FROM vencimientos WHERE documento_id = d.id) x
  WHERE x.acumulado > coalesce(k.cobrado, 0) ORDER BY x.fecha, x.orden LIMIT 1
) v ON true
WHERE d.eliminado_en IS NULL;
--> statement-breakpoint
GRANT SELECT ON ventas_resumen TO cuadra_app;
--> statement-breakpoint
-- Las empresas que ya existían reciben su serie de facturas, como las nuevas
INSERT INTO series (empresa_id, nombre, prefijo, predeterminada) SELECT id, 'Facturas', 'F', true FROM empresas;
