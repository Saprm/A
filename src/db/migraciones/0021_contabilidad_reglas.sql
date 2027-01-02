-- Fase 4, parte 1: asientos escritos a mano, plantillas, meses cerrados y tarjetas de crédito.
--> statement-breakpoint
ALTER TABLE plantillas_asiento ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY plantillas_asiento_empresa ON plantillas_asiento USING (empresa_id = (SELECT empresa_permitida())) WITH CHECK (empresa_id = (SELECT empresa_permitida()));
--> statement-breakpoint
CREATE TRIGGER plantillas_asiento_historial AFTER INSERT OR UPDATE OR DELETE ON plantillas_asiento
  FOR EACH ROW EXECUTE FUNCTION registrar_historial('empresa_id', 'id', 'nombre');
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON plantillas_asiento TO cuadra_app;
--> statement-breakpoint
ALTER TABLE bloqueos ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY bloqueos_empresa ON bloqueos USING (empresa_id = (SELECT empresa_permitida())) WITH CHECK (empresa_id = (SELECT empresa_permitida()));
--> statement-breakpoint
CREATE TRIGGER bloqueos_historial AFTER INSERT OR UPDATE OR DELETE ON bloqueos
  FOR EACH ROW EXECUTE FUNCTION registrar_historial('empresa_id', 'id', 'mes');
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON bloqueos TO cuadra_app;
--> statement-breakpoint
ALTER TABLE tarjetas ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tarjetas_empresa ON tarjetas USING (empresa_id = (SELECT empresa_permitida())) WITH CHECK (empresa_id = (SELECT empresa_permitida()));
--> statement-breakpoint
CREATE TRIGGER tarjetas_historial AFTER INSERT OR UPDATE OR DELETE ON tarjetas
  FOR EACH ROW EXECUTE FUNCTION registrar_historial('empresa_id', 'id', 'nombre');
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON tarjetas TO cuadra_app;
--> statement-breakpoint
-- Un asiento escrito a mano se puede cambiar, salvo su número y su año, mientras no se haya deshecho. Los demás no se tocan
CREATE FUNCTION proteger_asiento() RETURNS trigger LANGUAGE plpgsql
AS $$ BEGIN
  IF TG_OP = 'DELETE' THEN
    IF borrando_ejemplo(OLD.empresa_id) THEN RETURN OLD; END IF;
  ELSIF OLD.tipo = 'manual' AND OLD.anula_id IS NULL AND to_jsonb(NEW) - 'fecha' - 'concepto' - 'detalle' = to_jsonb(OLD) - 'fecha' - 'concepto' - 'detalle'
    AND NOT EXISTS (SELECT 1 FROM asientos WHERE anula_id = OLD.id) THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'Lo contabilizado no se modifica ni se borra' USING ERRCODE = 'CU003';
END $$;
--> statement-breakpoint
DROP TRIGGER asientos_inalterable ON asientos;
--> statement-breakpoint
CREATE TRIGGER asientos_inalterable BEFORE UPDATE OR DELETE ON asientos
  FOR EACH ROW EXECUTE FUNCTION proteger_asiento();
--> statement-breakpoint
-- En el asiento de una factura emitida solo puede cambiar la cuenta de ingreso
CREATE FUNCTION proteger_apunte() RETURNS trigger LANGUAGE plpgsql
AS $$
DECLARE a asientos;
BEGIN
  IF TG_OP = 'DELETE' AND borrando_ejemplo(OLD.empresa_id) THEN RETURN OLD; END IF;
  SELECT * INTO a FROM asientos WHERE id = OLD.asiento_id;
  IF a.tipo = 'manual' AND a.anula_id IS NULL AND NOT EXISTS (SELECT 1 FROM asientos WHERE anula_id = a.id) THEN
    IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
    IF NEW.asiento_id = OLD.asiento_id AND NEW.empresa_id = OLD.empresa_id THEN RETURN NEW; END IF;
  ELSIF TG_OP = 'UPDATE' AND a.tipo IN ('factura_emitida', 'rectificativa') AND left(OLD.cuenta, 1) = '7' AND left(NEW.cuenta, 1) = '7'
    AND to_jsonb(NEW) - 'cuenta' = to_jsonb(OLD) - 'cuenta' THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'Lo contabilizado no se modifica ni se borra' USING ERRCODE = 'CU003';
END $$;
--> statement-breakpoint
DROP TRIGGER apuntes_inalterable ON apuntes;
--> statement-breakpoint
CREATE TRIGGER apuntes_inalterable BEFORE UPDATE OR DELETE ON apuntes
  FOR EACH ROW EXECUTE FUNCTION proteger_apunte();
--> statement-breakpoint
GRANT UPDATE (fecha, concepto, detalle) ON asientos TO cuadra_app;
--> statement-breakpoint
GRANT UPDATE (cuenta), DELETE ON apuntes TO cuadra_app;
--> statement-breakpoint
-- El cuadre se comprueba también al cambiar o quitar apuntes
CREATE OR REPLACE FUNCTION exigir_cuadre() RETURNS trigger LANGUAGE plpgsql
AS $$
DECLARE cual uuid; d bigint; h bigint;
BEGIN
  IF TG_TABLE_NAME = 'asientos' THEN cual := NEW.id; ELSIF TG_OP = 'DELETE' THEN cual := OLD.asiento_id; ELSE cual := NEW.asiento_id; END IF;
  IF TG_OP = 'DELETE' AND NOT EXISTS (SELECT 1 FROM asientos WHERE id = cual) THEN RETURN NULL; END IF;
  SELECT coalesce(sum(debe), 0), coalesce(sum(haber), 0) INTO d, h FROM apuntes WHERE asiento_id = cual;
  IF d <> h OR d = 0 THEN
    RAISE EXCEPTION 'El asiento no cuadra: Debe %, Haber %', d, h USING ERRCODE = 'CU005';
  END IF;
  RETURN NULL;
END $$;
--> statement-breakpoint
DROP TRIGGER apuntes_cuadre ON apuntes;
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER apuntes_cuadre AFTER INSERT OR UPDATE OR DELETE ON apuntes DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION exigir_cuadre();
--> statement-breakpoint
-- Al historial van los asientos escritos a mano y los cambios de cuenta. Los automáticos ya constan por su factura, su cobro o su pago
CREATE TRIGGER asientos_historial AFTER INSERT OR UPDATE ON asientos
  FOR EACH ROW WHEN (NEW.tipo = 'manual') EXECUTE FUNCTION registrar_historial('empresa_id', 'id', 'concepto');
--> statement-breakpoint
CREATE TRIGGER apuntes_historial AFTER UPDATE ON apuntes
  FOR EACH ROW EXECUTE FUNCTION registrar_historial('empresa_id', 'id', 'cuenta');
--> statement-breakpoint
-- En un mes cerrado no se crea, cambia ni anula nada. Quien apunta y quien cierra se esperan el uno al otro
CREATE FUNCTION llave_mes(empresa uuid, dia date) RETURNS bigint LANGUAGE sql IMMUTABLE
AS $$ SELECT hashtextextended(empresa::text || to_char(dia::timestamp, 'YYYYMM'), 0) $$;
--> statement-breakpoint
CREATE FUNCTION exigir_mes_abierto(empresa uuid, dia date) RETURNS void LANGUAGE plpgsql
AS $$ BEGIN
  PERFORM pg_advisory_xact_lock_shared(llave_mes(empresa, dia));
  IF EXISTS (SELECT 1 FROM bloqueos WHERE empresa_id = empresa AND mes = date_trunc('month', dia::timestamp)::date AND reabierto_en IS NULL) THEN
    RAISE EXCEPTION 'El mes está cerrado' USING ERRCODE = 'CU008', DETAIL = dia::text;
  END IF;
END $$;
--> statement-breakpoint
CREATE FUNCTION respetar_mes() RETURNS trigger LANGUAGE plpgsql
AS $$ BEGIN
  IF TG_OP = 'DELETE' AND borrando_ejemplo(OLD.empresa_id) THEN RETURN OLD; END IF;
  IF TG_OP <> 'INSERT' THEN PERFORM exigir_mes_abierto(OLD.empresa_id, OLD.fecha); END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  PERFORM exigir_mes_abierto(NEW.empresa_id, NEW.fecha);
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE FUNCTION respetar_mes_apunte() RETURNS trigger LANGUAGE plpgsql
AS $$
DECLARE fila record; dia date;
BEGIN
  IF TG_OP = 'INSERT' THEN fila := NEW; ELSE fila := OLD; END IF;
  IF TG_OP = 'DELETE' AND borrando_ejemplo(fila.empresa_id) THEN RETURN OLD; END IF;
  SELECT fecha INTO dia FROM asientos WHERE id = fila.asiento_id;
  IF dia IS NOT NULL THEN PERFORM exigir_mes_abierto(fila.empresa_id, dia); END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER asientos_mes BEFORE INSERT OR UPDATE OR DELETE ON asientos
  FOR EACH ROW EXECUTE FUNCTION respetar_mes();
--> statement-breakpoint
CREATE TRIGGER cobros_mes BEFORE INSERT OR UPDATE OR DELETE ON cobros
  FOR EACH ROW EXECUTE FUNCTION respetar_mes();
--> statement-breakpoint
CREATE TRIGGER pagos_mes BEFORE INSERT OR UPDATE OR DELETE ON pagos
  FOR EACH ROW EXECUTE FUNCTION respetar_mes();
--> statement-breakpoint
CREATE TRIGGER reembolsos_mes BEFORE INSERT OR UPDATE OR DELETE ON reembolsos
  FOR EACH ROW EXECUTE FUNCTION respetar_mes();
--> statement-breakpoint
CREATE TRIGGER apuntes_mes BEFORE INSERT OR UPDATE OR DELETE ON apuntes
  FOR EACH ROW EXECUTE FUNCTION respetar_mes_apunte();
--> statement-breakpoint
-- Solo se cierra un mes terminado. Reabrirlo es cosa de un administrador, con su motivo, y no se vuelve a tocar
CREATE FUNCTION proteger_bloqueo() RETURNS trigger LANGUAGE plpgsql
AS $$
DECLARE suyo text[] := ARRAY['reabierto_por', 'reabierto_en', 'motivo'];
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF borrando_ejemplo(OLD.empresa_id) THEN RETURN OLD; END IF;
    RAISE EXCEPTION 'Un mes cerrado se reabre, no se borra' USING ERRCODE = 'CU003';
  END IF;
  IF TG_OP = 'INSERT' THEN
    IF NEW.mes >= date_trunc('month', now() AT TIME ZONE 'Europe/Madrid')::date THEN RAISE EXCEPTION 'El mes no ha terminado' USING ERRCODE = 'CU003'; END IF;
    PERFORM pg_advisory_xact_lock(llave_mes(NEW.empresa_id, NEW.mes));
    RETURN NEW;
  END IF;
  IF OLD.reabierto_en IS NULL AND NEW.reabierto_en IS NOT NULL AND to_jsonb(NEW) - suyo = to_jsonb(OLD) - suyo AND rol_en(OLD.empresa_id) = 'administrador' THEN RETURN NEW; END IF;
  RAISE EXCEPTION 'Solo un administrador puede reabrir un mes' USING ERRCODE = 'CU003';
END $$;
--> statement-breakpoint
CREATE TRIGGER bloqueos_proteger BEFORE INSERT OR UPDATE OR DELETE ON bloqueos
  FOR EACH ROW EXECUTE FUNCTION proteger_bloqueo();
--> statement-breakpoint
-- La cuenta de una tarjeta no cambia: en ella está lo que se debe
CREATE FUNCTION proteger_tarjeta() RETURNS trigger LANGUAGE plpgsql
AS $$ BEGIN
  IF NEW.cuenta <> OLD.cuenta THEN RAISE EXCEPTION 'La cuenta de una tarjeta no cambia' USING ERRCODE = 'CU003'; END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER tarjetas_proteger BEFORE UPDATE ON tarjetas
  FOR EACH ROW EXECUTE FUNCTION proteger_tarjeta();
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
