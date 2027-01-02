-- Fase 4, parte 3: cierre del año, cuentas anuales y contabilidad simplificada.
--> statement-breakpoint
ALTER TABLE ejercicios ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY ejercicios_empresa ON ejercicios USING (empresa_id = (SELECT empresa_permitida())) WITH CHECK (empresa_id = (SELECT empresa_permitida()));
--> statement-breakpoint
CREATE TRIGGER ejercicios_historial AFTER INSERT OR UPDATE ON ejercicios
  FOR EACH ROW EXECUTE FUNCTION registrar_historial('empresa_id', 'id', 'anio');
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON ejercicios TO cuadra_app;
--> statement-breakpoint
ALTER TABLE provisiones ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY provisiones_empresa ON provisiones USING (empresa_id = (SELECT empresa_permitida())) WITH CHECK (empresa_id = (SELECT empresa_permitida()));
--> statement-breakpoint
CREATE TRIGGER provisiones_historial AFTER INSERT OR UPDATE ON provisiones
  FOR EACH ROW EXECUTE FUNCTION registrar_historial('empresa_id', 'id', 'concepto');
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON provisiones TO cuadra_app;
--> statement-breakpoint
-- Con el año cerrado no se crea, cambia ni anula nada suyo: antes hay que deshacer el cierre. Quien apunta y quien cierra se esperan el uno al otro
CREATE FUNCTION exigir_anio_abierto(empresa uuid, anio integer, cerrando boolean) RETURNS void LANGUAGE plpgsql
AS $$
DECLARE llave bigint := hashtextextended(empresa::text || 'cierre' || anio, 0);
BEGIN
  IF cerrando THEN PERFORM pg_advisory_xact_lock(llave); ELSE PERFORM pg_advisory_xact_lock_shared(llave); END IF;
  IF EXISTS (SELECT 1 FROM asientos s WHERE s.empresa_id = empresa AND s.ejercicio = anio AND s.tipo = 'cierre' AND s.anula_id IS NULL AND NOT EXISTS (SELECT 1 FROM asientos x WHERE x.anula_id = s.id))
    -- Lo de antes de pasar a la contabilidad completa está ya dentro de sus saldos iniciales
    OR EXISTS (SELECT 1 FROM empresas WHERE id = empresa AND completa_desde > make_date(anio, 12, 31)) THEN
    RAISE EXCEPTION 'El año está cerrado' USING ERRCODE = 'CU010', DETAIL = anio::text;
  END IF;
END $$;
--> statement-breakpoint
CREATE FUNCTION respetar_cierre() RETURNS trigger LANGUAGE plpgsql
AS $$ BEGIN
  IF TG_OP = 'DELETE' AND borrando_ejemplo(OLD.empresa_id) THEN RETURN OLD; END IF;
  IF TG_OP <> 'INSERT' THEN PERFORM exigir_anio_abierto(OLD.empresa_id, OLD.ejercicio, false); END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  -- Deshacer el propio cierre es lo único que se puede hacer
  IF NEW.tipo <> 'cierre' OR NEW.anula_id IS NULL THEN PERFORM exigir_anio_abierto(NEW.empresa_id, NEW.ejercicio, NEW.tipo = 'cierre'); END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER asientos_cierre BEFORE INSERT OR UPDATE OR DELETE ON asientos
  FOR EACH ROW EXECUTE FUNCTION respetar_cierre();
--> statement-breakpoint
-- Los apuntes del propio cierre se escriben justo después de él. Cambiar solo las etiquetas no altera ninguna cifra
CREATE FUNCTION respetar_cierre_apunte() RETURNS trigger LANGUAGE plpgsql
AS $$
DECLARE fila record; a asientos;
BEGIN
  IF TG_OP = 'INSERT' THEN fila := NEW; ELSE fila := OLD; END IF;
  IF TG_OP = 'DELETE' AND borrando_ejemplo(fila.empresa_id) THEN RETURN OLD; END IF;
  IF TG_OP = 'UPDATE' AND to_jsonb(NEW) - 'reparto' = to_jsonb(OLD) - 'reparto' THEN RETURN NEW; END IF;
  SELECT * INTO a FROM asientos WHERE id = fila.asiento_id;
  IF a.id IS NOT NULL AND a.tipo <> 'cierre' THEN PERFORM exigir_anio_abierto(fila.empresa_id, a.ejercicio, false); END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER apuntes_cierre BEFORE INSERT OR UPDATE OR DELETE ON apuntes
  FOR EACH ROW EXECUTE FUNCTION respetar_cierre_apunte();
--> statement-breakpoint
DROP TRIGGER asientos_historial ON asientos;
--> statement-breakpoint
CREATE TRIGGER asientos_historial AFTER INSERT OR UPDATE ON asientos
  FOR EACH ROW WHEN (NEW.tipo IN ('manual', 'apertura', 'liquidacion_iva', 'existencias', 'impuesto', 'titular', 'regularizacion', 'cierre', 'reapertura', 'cambio_modo')) EXECUTE FUNCTION registrar_historial('empresa_id', 'id', 'concepto');
--> statement-breakpoint
-- Una fila más para cada año y cada provisión al borrar la empresa de ejemplo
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
  DELETE FROM provisiones WHERE empresa_id = empresa;
  DELETE FROM adjuntos WHERE empresa_id = empresa;
  DELETE FROM correo_empresa WHERE empresa_id = empresa;
  DELETE FROM contactos WHERE empresa_id = empresa;
  DELETE FROM precios_tarifa WHERE empresa_id = empresa;
  DELETE FROM tarifas WHERE empresa_id = empresa;
  DELETE FROM productos WHERE empresa_id = empresa;
  DELETE FROM tarjetas WHERE empresa_id = empresa;
  DELETE FROM plantillas_asiento WHERE empresa_id = empresa;
  DELETE FROM ejercicios WHERE empresa_id = empresa;
  DELETE FROM bloqueos WHERE empresa_id = empresa;
  DELETE FROM cuentas WHERE empresa_id = empresa;
  DELETE FROM contadores WHERE empresa_id = empresa;
  DELETE FROM miembros WHERE empresa_id = empresa;
  DELETE FROM historial WHERE empresa_id = empresa;
  DELETE FROM empresas WHERE id = empresa;
  PERFORM set_config('app.borrar_ejemplo', '', true);
END $$;
