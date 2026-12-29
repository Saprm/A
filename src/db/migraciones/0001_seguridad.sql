-- Separación entre empresas, historial inalterable y permisos del programa.
-- El programa entra como cuadra_app, que no es dueño de las tablas y por eso queda
-- sujeto a las políticas de filas. Cada tabla de negocio nueva repite el patrón de abajo.

GRANT USAGE ON SCHEMA public TO cuadra_app;
--> statement-breakpoint
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
--> statement-breakpoint
CREATE SCHEMA IF NOT EXISTS pgboss AUTHORIZATION cuadra_app;
--> statement-breakpoint

-- Quién y en qué empresa: lo fija el programa al abrir cada transacción
CREATE FUNCTION usuario_actual() RETURNS text LANGUAGE sql STABLE
AS $$ SELECT nullif(current_setting('app.usuario_id', true), '') $$;
--> statement-breakpoint
CREATE FUNCTION empresa_actual() RETURNS uuid LANGUAGE sql STABLE
AS $$ SELECT nullif(current_setting('app.empresa_id', true), '')::uuid $$;
--> statement-breakpoint
-- SECURITY DEFINER: consultan miembros sin pasar por su propia política (evita el bucle)
CREATE FUNCTION rol_en(empresa uuid) RETURNS text LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$ SELECT rol FROM miembros WHERE empresa_id = empresa AND usuario_id = usuario_actual() $$;
--> statement-breakpoint
CREATE FUNCTION empresa_sin_miembros(empresa uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$ SELECT NOT EXISTS (SELECT 1 FROM miembros WHERE empresa_id = empresa) $$;
--> statement-breakpoint
-- La que usan todas las tablas de negocio: la empresa abierta, y solo si se es miembro
CREATE FUNCTION puede_ver_empresa(empresa uuid) RETURNS boolean LANGUAGE sql STABLE
AS $$ SELECT empresa = empresa_actual() AND rol_en(empresa) IS NOT NULL $$;
--> statement-breakpoint

ALTER TABLE empresas ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY empresas_ver ON empresas FOR SELECT USING (rol_en(id) IS NOT NULL);
--> statement-breakpoint
CREATE POLICY empresas_crear ON empresas FOR INSERT
  WITH CHECK (id = empresa_actual() AND usuario_actual() IS NOT NULL);
--> statement-breakpoint
CREATE POLICY empresas_cambiar ON empresas FOR UPDATE
  USING (id = empresa_actual() AND rol_en(id) = 'administrador')
  WITH CHECK (id = empresa_actual() AND rol_en(id) = 'administrador');
--> statement-breakpoint

ALTER TABLE miembros ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY miembros_ver ON miembros FOR SELECT
  USING (usuario_id = usuario_actual() OR puede_ver_empresa(empresa_id));
--> statement-breakpoint
-- Quien crea la empresa entra como primer administrador; después solo añade un administrador
CREATE POLICY miembros_crear ON miembros FOR INSERT WITH CHECK (
  empresa_id = empresa_actual() AND (
    rol_en(empresa_id) = 'administrador'
    OR (usuario_id = usuario_actual() AND rol = 'administrador' AND empresa_sin_miembros(empresa_id))
  )
);
--> statement-breakpoint
CREATE POLICY miembros_cambiar ON miembros FOR UPDATE
  USING (empresa_id = empresa_actual() AND rol_en(empresa_id) = 'administrador')
  WITH CHECK (empresa_id = empresa_actual());
--> statement-breakpoint
CREATE POLICY miembros_quitar ON miembros FOR DELETE
  USING (empresa_id = empresa_actual() AND rol_en(empresa_id) = 'administrador');
--> statement-breakpoint

ALTER TABLE historial ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY historial_ver ON historial FOR SELECT
  USING (empresa_id = empresa_actual() AND rol_en(empresa_id) = 'administrador');
--> statement-breakpoint

-- Una empresa nunca se queda sin administrador, ni aunque dos personas cambien a la vez
CREATE FUNCTION exigir_administrador() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  PERFORM 1 FROM empresas WHERE id = OLD.empresa_id FOR UPDATE;
  IF NOT EXISTS (SELECT 1 FROM miembros WHERE empresa_id = OLD.empresa_id AND rol = 'administrador') THEN
    RAISE EXCEPTION 'La empresa se quedaría sin administrador' USING ERRCODE = 'CU001';
  END IF;
  RETURN NULL;
END $$;
--> statement-breakpoint
CREATE TRIGGER miembros_exigir_administrador AFTER UPDATE OR DELETE ON miembros
  FOR EACH ROW EXECUTE FUNCTION exigir_administrador();
--> statement-breakpoint

-- Historial: lo escribe la base de datos, con el valor anterior y el nuevo de cada campo.
-- Argumentos: columna de la empresa, columna que identifica la fila y columna que la describe.
CREATE FUNCTION registrar_historial() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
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
   WHERE k NOT IN ('creado_en', 'actualizado_en')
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
CREATE TRIGGER empresas_historial AFTER INSERT OR UPDATE OR DELETE ON empresas
  FOR EACH ROW EXECUTE FUNCTION registrar_historial('id', 'id', 'razon_social');
--> statement-breakpoint
CREATE TRIGGER miembros_historial AFTER INSERT OR UPDATE OR DELETE ON miembros
  FOR EACH ROW EXECUTE FUNCTION registrar_historial('empresa_id', 'usuario_id', 'usuario_id');
--> statement-breakpoint

-- Ni siquiera el dueño de la base de datos puede editar el historial por descuido
CREATE FUNCTION impedir_cambios() RETURNS trigger LANGUAGE plpgsql
AS $$ BEGIN RAISE EXCEPTION 'El historial no se puede modificar' USING ERRCODE = 'CU002'; END $$;
--> statement-breakpoint
CREATE TRIGGER historial_inalterable BEFORE UPDATE OR DELETE ON historial
  FOR EACH ROW EXECUTE FUNCTION impedir_cambios();
--> statement-breakpoint
CREATE TRIGGER historial_sin_vaciar BEFORE TRUNCATE ON historial
  FOR EACH STATEMENT EXECUTE FUNCTION impedir_cambios();
--> statement-breakpoint

-- Permisos del programa: solo los necesarios
GRANT SELECT, INSERT, UPDATE, DELETE ON usuarios, sesiones, cuentas_acceso, verificaciones, dos_pasos, limites_intentos TO cuadra_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON empresas TO cuadra_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON miembros TO cuadra_app;
--> statement-breakpoint
GRANT SELECT ON historial, copias TO cuadra_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON ajustes_programa TO cuadra_app;
--> statement-breakpoint
REVOKE EXECUTE ON FUNCTION registrar_historial(), exigir_administrador() FROM PUBLIC;
