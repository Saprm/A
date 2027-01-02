-- Fase 4, parte 2: bienes que duran años, préstamos, etiquetas y saldos iniciales.
--> statement-breakpoint
-- Las etiquetas que se escribían sueltas en los gastos pasan a ser etiquetas de verdad: la primera de cada línea, al grupo «Etiquetas»; la segunda, a «Etiquetas 2»
INSERT INTO grupos_etiquetas (empresa_id, nombre)
  SELECT DISTINCT l.empresa_id, CASE e.n WHEN 1 THEN 'Etiquetas' ELSE 'Etiquetas ' || e.n END FROM lineas_compra l, unnest(l.etiquetas) WITH ORDINALITY AS e(nombre, n);
--> statement-breakpoint
INSERT INTO etiquetas (empresa_id, grupo_id, nombre)
  SELECT DISTINCT l.empresa_id, g.id, e.nombre FROM lineas_compra l, unnest(l.etiquetas) WITH ORDINALITY AS e(nombre, n)
    JOIN grupos_etiquetas g ON g.nombre = CASE e.n WHEN 1 THEN 'Etiquetas' ELSE 'Etiquetas ' || e.n END WHERE g.empresa_id = l.empresa_id;
--> statement-breakpoint
ALTER TABLE lineas_compra DISABLE TRIGGER USER;
--> statement-breakpoint
UPDATE lineas_compra l SET reparto = (SELECT jsonb_agg(jsonb_build_object('etiqueta', t.id, 'pct', '100') ORDER BY e.n) FROM unnest(l.etiquetas) WITH ORDINALITY AS e(nombre, n)
    JOIN grupos_etiquetas g ON g.empresa_id = l.empresa_id AND g.nombre = CASE e.n WHEN 1 THEN 'Etiquetas' ELSE 'Etiquetas ' || e.n END
    JOIN etiquetas t ON t.grupo_id = g.id AND t.nombre = e.nombre)
  WHERE cardinality(l.etiquetas) > 0;
--> statement-breakpoint
ALTER TABLE lineas_compra ENABLE TRIGGER USER;
--> statement-breakpoint
ALTER TABLE grupos_etiquetas ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY grupos_etiquetas_empresa ON grupos_etiquetas USING (empresa_id = (SELECT empresa_permitida())) WITH CHECK (empresa_id = (SELECT empresa_permitida()));
--> statement-breakpoint
CREATE TRIGGER grupos_etiquetas_historial AFTER INSERT OR UPDATE OR DELETE ON grupos_etiquetas
  FOR EACH ROW EXECUTE FUNCTION registrar_historial('empresa_id', 'id', 'nombre');
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON grupos_etiquetas TO cuadra_app;
--> statement-breakpoint
ALTER TABLE etiquetas ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY etiquetas_empresa ON etiquetas USING (empresa_id = (SELECT empresa_permitida())) WITH CHECK (empresa_id = (SELECT empresa_permitida()));
--> statement-breakpoint
CREATE TRIGGER etiquetas_historial AFTER INSERT OR UPDATE OR DELETE ON etiquetas
  FOR EACH ROW EXECUTE FUNCTION registrar_historial('empresa_id', 'id', 'nombre');
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON etiquetas TO cuadra_app;
--> statement-breakpoint
ALTER TABLE activos ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY activos_empresa ON activos USING (empresa_id = (SELECT empresa_permitida())) WITH CHECK (empresa_id = (SELECT empresa_permitida()));
--> statement-breakpoint
CREATE TRIGGER activos_historial AFTER INSERT OR UPDATE OR DELETE ON activos
  FOR EACH ROW EXECUTE FUNCTION registrar_historial('empresa_id', 'id', 'nombre');
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON activos TO cuadra_app;
--> statement-breakpoint
ALTER TABLE amortizaciones ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY amortizaciones_empresa ON amortizaciones USING (empresa_id = (SELECT empresa_permitida())) WITH CHECK (empresa_id = (SELECT empresa_permitida()));
--> statement-breakpoint
CREATE TRIGGER amortizaciones_historial AFTER INSERT OR UPDATE ON amortizaciones
  FOR EACH ROW EXECUTE FUNCTION registrar_historial('empresa_id', 'id', 'hasta');
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE (anulada_en) ON amortizaciones TO cuadra_app;
--> statement-breakpoint
ALTER TABLE prestamos ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY prestamos_empresa ON prestamos USING (empresa_id = (SELECT empresa_permitida())) WITH CHECK (empresa_id = (SELECT empresa_permitida()));
--> statement-breakpoint
CREATE TRIGGER prestamos_historial AFTER INSERT OR UPDATE OR DELETE ON prestamos
  FOR EACH ROW EXECUTE FUNCTION registrar_historial('empresa_id', 'id', 'nombre');
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON prestamos TO cuadra_app;
--> statement-breakpoint
-- Las cuotas que calcula el programa no van al historial: solo lo que se paga o se deshace
ALTER TABLE cuotas ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY cuotas_empresa ON cuotas USING (empresa_id = (SELECT empresa_permitida())) WITH CHECK (empresa_id = (SELECT empresa_permitida()));
--> statement-breakpoint
CREATE TRIGGER cuotas_historial AFTER UPDATE ON cuotas
  FOR EACH ROW EXECUTE FUNCTION registrar_historial('empresa_id', 'id', 'fecha');
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON cuotas TO cuadra_app;
--> statement-breakpoint
GRANT UPDATE (reparto) ON apuntes TO cuadra_app;
--> statement-breakpoint
-- Cada etiqueta es de la empresa, y dentro de cada grupo los porcentajes suman 100
CREATE FUNCTION comprobar_reparto() RETURNS trigger LANGUAGE plpgsql
AS $$ BEGIN
  IF NEW.reparto = '[]'::jsonb THEN RETURN NEW; END IF;
  IF EXISTS (SELECT 1 FROM jsonb_to_recordset(NEW.reparto) AS r(etiqueta uuid, pct numeric) LEFT JOIN etiquetas e ON e.id = r.etiqueta AND e.empresa_id = NEW.empresa_id WHERE e.id IS NULL OR r.pct IS NULL OR r.pct <= 0)
    OR EXISTS (SELECT 1 FROM jsonb_to_recordset(NEW.reparto) AS r(etiqueta uuid, pct numeric) JOIN etiquetas e ON e.id = r.etiqueta GROUP BY e.grupo_id HAVING sum(r.pct) <> 100 OR count(*) <> count(DISTINCT e.id)) THEN
    RAISE EXCEPTION 'El reparto entre etiquetas no suma 100' USING ERRCODE = 'CU009';
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER lineas_compra_reparto BEFORE INSERT OR UPDATE OF reparto ON lineas_compra
  FOR EACH ROW EXECUTE FUNCTION comprobar_reparto();
--> statement-breakpoint
CREATE TRIGGER lineas_venta_reparto BEFORE INSERT OR UPDATE OF reparto ON lineas_venta
  FOR EACH ROW EXECUTE FUNCTION comprobar_reparto();
--> statement-breakpoint
CREATE TRIGGER apuntes_reparto BEFORE INSERT OR UPDATE OF reparto ON apuntes
  FOR EACH ROW EXECUTE FUNCTION comprobar_reparto();
--> statement-breakpoint
-- Una etiqueta que ya se ha usado se desactiva, no se borra, y no cambia de grupo
CREATE FUNCTION proteger_etiqueta() RETURNS trigger LANGUAGE plpgsql
AS $$
DECLARE esta jsonb := jsonb_build_array(jsonb_build_object('etiqueta', OLD.id));
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW.grupo_id = OLD.grupo_id AND NEW.empresa_id = OLD.empresa_id THEN RETURN NEW; END IF;
  ELSIF borrando_ejemplo(OLD.empresa_id) OR NOT (EXISTS (SELECT 1 FROM apuntes WHERE empresa_id = OLD.empresa_id AND reparto @> esta)
    OR EXISTS (SELECT 1 FROM lineas_compra WHERE empresa_id = OLD.empresa_id AND reparto @> esta) OR EXISTS (SELECT 1 FROM lineas_venta WHERE empresa_id = OLD.empresa_id AND reparto @> esta)) THEN
    RETURN OLD;
  END IF;
  RAISE EXCEPTION 'La etiqueta se está usando' USING ERRCODE = 'CU003';
END $$;
--> statement-breakpoint
CREATE TRIGGER etiquetas_proteger BEFORE UPDATE OR DELETE ON etiquetas
  FOR EACH ROW EXECUTE FUNCTION proteger_etiqueta();
--> statement-breakpoint
-- Los saldos iniciales se cambian como un asiento escrito a mano
CREATE OR REPLACE FUNCTION proteger_asiento() RETURNS trigger LANGUAGE plpgsql
AS $$ BEGIN
  IF TG_OP = 'DELETE' THEN
    IF borrando_ejemplo(OLD.empresa_id) THEN RETURN OLD; END IF;
  ELSIF OLD.tipo IN ('manual', 'apertura') AND OLD.anula_id IS NULL AND to_jsonb(NEW) - 'fecha' - 'concepto' - 'detalle' = to_jsonb(OLD) - 'fecha' - 'concepto' - 'detalle'
    AND NOT EXISTS (SELECT 1 FROM asientos WHERE anula_id = OLD.id) THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'Lo contabilizado no se modifica ni se borra' USING ERRCODE = 'CU003';
END $$;
--> statement-breakpoint
-- Las etiquetas de un apunte se pueden cambiar siempre: no alteran ninguna cifra
CREATE OR REPLACE FUNCTION proteger_apunte() RETURNS trigger LANGUAGE plpgsql
AS $$
DECLARE a asientos;
BEGIN
  IF TG_OP = 'DELETE' AND borrando_ejemplo(OLD.empresa_id) THEN RETURN OLD; END IF;
  IF TG_OP = 'UPDATE' AND to_jsonb(NEW) - 'reparto' = to_jsonb(OLD) - 'reparto' THEN RETURN NEW; END IF;
  SELECT * INTO a FROM asientos WHERE id = OLD.asiento_id;
  IF a.tipo IN ('manual', 'apertura') AND a.anula_id IS NULL AND NOT EXISTS (SELECT 1 FROM asientos WHERE anula_id = a.id) THEN
    IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
    IF NEW.asiento_id = OLD.asiento_id AND NEW.empresa_id = OLD.empresa_id THEN RETURN NEW; END IF;
  ELSIF TG_OP = 'UPDATE' AND a.tipo IN ('factura_emitida', 'rectificativa') AND left(OLD.cuenta, 1) = '7' AND left(NEW.cuenta, 1) = '7'
    AND to_jsonb(NEW) - 'cuenta' - 'reparto' = to_jsonb(OLD) - 'cuenta' - 'reparto' THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'Lo contabilizado no se modifica ni se borra' USING ERRCODE = 'CU003';
END $$;
--> statement-breakpoint
DROP TRIGGER asientos_historial ON asientos;
--> statement-breakpoint
CREATE TRIGGER asientos_historial AFTER INSERT OR UPDATE ON asientos
  FOR EACH ROW WHEN (NEW.tipo IN ('manual', 'apertura')) EXECUTE FUNCTION registrar_historial('empresa_id', 'id', 'concepto');
--> statement-breakpoint
-- Lo amortizado no cambia: solo se anula, una vez
CREATE FUNCTION proteger_amortizacion() RETURNS trigger LANGUAGE plpgsql
AS $$ BEGIN
  IF TG_OP = 'DELETE' AND borrando_ejemplo(OLD.empresa_id) THEN RETURN OLD; END IF;
  IF TG_OP = 'UPDATE' AND OLD.anulada_en IS NULL AND NEW.anulada_en IS NOT NULL AND to_jsonb(NEW) - 'anulada_en' = to_jsonb(OLD) - 'anulada_en' THEN RETURN NEW; END IF;
  RAISE EXCEPTION 'Una amortización no se modifica' USING ERRCODE = 'CU003';
END $$;
--> statement-breakpoint
CREATE TRIGGER amortizaciones_proteger BEFORE UPDATE OR DELETE ON amortizaciones
  FOR EACH ROW EXECUTE FUNCTION proteger_amortizacion();
--> statement-breakpoint
-- Con asientos hechos, un bien no cambia de cuentas ni de valor. Vendido o dado de baja, no cambia nada hasta que se deshaga
CREATE FUNCTION proteger_activo() RETURNS trigger LANGUAGE plpgsql
AS $$ BEGIN
  IF OLD.baja_fecha IS NOT NULL AND NEW.baja_fecha IS NOT NULL THEN RAISE EXCEPTION 'El bien ya no está en la empresa' USING ERRCODE = 'CU003'; END IF;
  IF (NEW.cuenta, NEW.cuenta_amortizacion, NEW.cuenta_gasto, NEW.valor) IS DISTINCT FROM (OLD.cuenta, OLD.cuenta_amortizacion, OLD.cuenta_gasto, OLD.valor)
    AND EXISTS (SELECT 1 FROM amortizaciones WHERE activo_id = OLD.id AND anulada_en IS NULL) THEN RAISE EXCEPTION 'El bien ya tiene amortizaciones' USING ERRCODE = 'CU003'; END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER activos_proteger BEFORE UPDATE ON activos
  FOR EACH ROW EXECUTE FUNCTION proteger_activo();
--> statement-breakpoint
-- Las cuentas de un préstamo no cambian: en ellas está lo que se debe
CREATE FUNCTION proteger_prestamo() RETURNS trigger LANGUAGE plpgsql
AS $$ BEGIN
  IF (NEW.cuenta_corto, NEW.cuenta_largo, NEW.importe, NEW.clase) IS DISTINCT FROM (OLD.cuenta_corto, OLD.cuenta_largo, OLD.importe, OLD.clase) AND NOT (OLD.clase = 'poliza' AND NEW.cuenta_corto = OLD.cuenta_corto AND NEW.clase = OLD.clase) THEN
    RAISE EXCEPTION 'La cuenta de un préstamo no cambia' USING ERRCODE = 'CU003';
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER prestamos_proteger BEFORE UPDATE ON prestamos
  FOR EACH ROW EXECUTE FUNCTION proteger_prestamo();
--> statement-breakpoint
-- Una cuota pagada no cambia ni se borra. Solo puede volver a estar por pagar
CREATE FUNCTION proteger_cuota() RETURNS trigger LANGUAGE plpgsql
AS $$ BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.asiento_id IS NULL OR borrando_ejemplo(OLD.empresa_id) THEN RETURN OLD; END IF;
  ELSIF OLD.asiento_id IS NULL OR (NEW.asiento_id IS NULL AND to_jsonb(NEW) - 'asiento_id' - 'pagada_en' = to_jsonb(OLD) - 'asiento_id' - 'pagada_en') THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'Una cuota pagada no se modifica' USING ERRCODE = 'CU003';
END $$;
--> statement-breakpoint
CREATE TRIGGER cuotas_proteger BEFORE UPDATE OR DELETE ON cuotas
  FOR EACH ROW EXECUTE FUNCTION proteger_cuota();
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
  DELETE FROM amortizaciones WHERE empresa_id = empresa;
  DELETE FROM cuotas WHERE empresa_id = empresa;
  DELETE FROM apuntes WHERE empresa_id = empresa;
  -- Factura y asiento se enlazan entre sí: el enlace de la factura se comprueba al terminar
  DELETE FROM asientos WHERE empresa_id = empresa;
  DELETE FROM activos WHERE empresa_id = empresa;
  DELETE FROM prestamos WHERE empresa_id = empresa;
  DELETE FROM etiquetas WHERE empresa_id = empresa;
  DELETE FROM grupos_etiquetas WHERE empresa_id = empresa;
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
  DELETE FROM tarjetas WHERE empresa_id = empresa;
  DELETE FROM plantillas_asiento WHERE empresa_id = empresa;
  DELETE FROM bloqueos WHERE empresa_id = empresa;
  DELETE FROM cuentas WHERE empresa_id = empresa;
  DELETE FROM contadores WHERE empresa_id = empresa;
  DELETE FROM miembros WHERE empresa_id = empresa;
  DELETE FROM historial WHERE empresa_id = empresa;
  DELETE FROM empresas WHERE id = empresa;
  PERFORM set_config('app.borrar_ejemplo', '', true);
END $$;
