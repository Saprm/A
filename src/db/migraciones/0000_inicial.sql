CREATE TABLE "ajustes_programa" (
	"clave" text PRIMARY KEY NOT NULL,
	"valor" text NOT NULL,
	"actualizado_en" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "copias" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"fecha" timestamp with time zone DEFAULT now() NOT NULL,
	"tipo" text NOT NULL,
	"archivo" text,
	"bytes" bigint,
	"correcta" boolean NOT NULL,
	"error" text,
	"segunda_ubicacion" text NOT NULL,
	CONSTRAINT "copias_tipo" CHECK ("copias"."tipo" in ('automatica', 'manual', 'antes_de_actualizar', 'antes_de_restaurar'))
);
--> statement-breakpoint
CREATE TABLE "cuentas_acceso" (
	"id" text PRIMARY KEY NOT NULL,
	"cuenta_id" text NOT NULL,
	"proveedor" text NOT NULL,
	"usuario_id" text NOT NULL,
	"access_token" text,
	"refresh_token" text,
	"id_token" text,
	"access_token_caduca_en" timestamp with time zone,
	"refresh_token_caduca_en" timestamp with time zone,
	"ambito" text,
	"clave" text,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"actualizado_en" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "dos_pasos" (
	"id" text PRIMARY KEY NOT NULL,
	"secreto" text NOT NULL,
	"codigos_reserva" text NOT NULL,
	"usuario_id" text NOT NULL,
	"verificado" boolean DEFAULT true,
	"fallos" integer DEFAULT 0,
	"bloqueado_hasta" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "empresas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tipo" text NOT NULL,
	"razon_social" text NOT NULL,
	"nombre_comercial" text,
	"nif" text,
	"direccion" text,
	"codigo_postal" text,
	"municipio" text,
	"provincia" text,
	"email" text,
	"telefono" text,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"actualizado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"eliminado_en" timestamp with time zone,
	CONSTRAINT "empresas_tipo" CHECK ("empresas"."tipo" in ('sl', 'sa', 'autonomo')),
	CONSTRAINT "empresas_razon_social" CHECK (length(trim("empresas"."razon_social")) > 0)
);
--> statement-breakpoint
CREATE TABLE "historial" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"empresa_id" uuid NOT NULL,
	"fecha" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
	"usuario_id" text,
	"usuario_nombre" text,
	"origen" text NOT NULL,
	"accion" text NOT NULL,
	"entidad" text NOT NULL,
	"entidad_id" text NOT NULL,
	"descripcion" text,
	"cambios" jsonb NOT NULL,
	CONSTRAINT "historial_origen" CHECK ("historial"."origen" in ('web', 'movil', 'tarea', 'ia', 'mcp', 'sistema'))
);
--> statement-breakpoint
CREATE TABLE "limites_intentos" (
	"id" text PRIMARY KEY NOT NULL,
	"clave" text NOT NULL,
	"cuenta" integer NOT NULL,
	"ultimo" bigint NOT NULL,
	CONSTRAINT "limites_intentos_clave_unique" UNIQUE("clave")
);
--> statement-breakpoint
CREATE TABLE "miembros" (
	"empresa_id" uuid NOT NULL,
	"usuario_id" text NOT NULL,
	"rol" text NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"actualizado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "miembros_empresa_id_usuario_id_pk" PRIMARY KEY("empresa_id","usuario_id"),
	CONSTRAINT "miembros_rol" CHECK ("miembros"."rol" in ('administrador', 'contable', 'comercial', 'empleado', 'asesor'))
);
--> statement-breakpoint
CREATE TABLE "sesiones" (
	"id" text PRIMARY KEY NOT NULL,
	"caduca_en" timestamp with time zone NOT NULL,
	"token" text NOT NULL,
	"ip" text,
	"navegador" text,
	"usuario_id" text NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"actualizado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sesiones_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "usuarios" (
	"id" text PRIMARY KEY NOT NULL,
	"nombre" text NOT NULL,
	"email" text NOT NULL,
	"email_verificado" boolean DEFAULT false NOT NULL,
	"imagen" text,
	"dos_pasos" boolean DEFAULT false,
	"es_propietario" boolean DEFAULT false NOT NULL,
	"debe_cambiar_clave" boolean DEFAULT false NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"actualizado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "usuarios_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "verificaciones" (
	"id" text PRIMARY KEY NOT NULL,
	"identificador" text NOT NULL,
	"valor" text NOT NULL,
	"caduca_en" timestamp with time zone NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"actualizado_en" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "cuentas_acceso" ADD CONSTRAINT "cuentas_acceso_usuario_id_usuarios_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuarios"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dos_pasos" ADD CONSTRAINT "dos_pasos_usuario_id_usuarios_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuarios"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "historial" ADD CONSTRAINT "historial_empresa_id_empresas_id_fk" FOREIGN KEY ("empresa_id") REFERENCES "public"."empresas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "miembros" ADD CONSTRAINT "miembros_empresa_id_empresas_id_fk" FOREIGN KEY ("empresa_id") REFERENCES "public"."empresas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "miembros" ADD CONSTRAINT "miembros_usuario_id_usuarios_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sesiones" ADD CONSTRAINT "sesiones_usuario_id_usuarios_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuarios"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "cuentas_acceso_usuario" ON "cuentas_acceso" USING btree ("usuario_id");--> statement-breakpoint
CREATE INDEX "dos_pasos_usuario" ON "dos_pasos" USING btree ("usuario_id");--> statement-breakpoint
CREATE INDEX "historial_empresa_fecha" ON "historial" USING btree ("empresa_id","id");--> statement-breakpoint
CREATE INDEX "miembros_usuario" ON "miembros" USING btree ("usuario_id");--> statement-breakpoint
CREATE INDEX "sesiones_usuario" ON "sesiones" USING btree ("usuario_id");--> statement-breakpoint
CREATE UNIQUE INDEX "usuarios_un_propietario" ON "usuarios" USING btree ("es_propietario") WHERE "usuarios"."es_propietario";--> statement-breakpoint
CREATE INDEX "verificaciones_identificador" ON "verificaciones" USING btree ("identificador");