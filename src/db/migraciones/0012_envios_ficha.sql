CREATE TABLE "adjuntos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"empresa_id" uuid NOT NULL,
	"contacto_id" uuid NOT NULL,
	"nombre" text NOT NULL,
	"bytes" integer NOT NULL,
	"huella" text NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"eliminado_en" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "campos_propios" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"empresa_id" uuid NOT NULL,
	"nombre" text NOT NULL,
	"tipo" text NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"actualizado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "campos_nombre" UNIQUE("empresa_id","nombre"),
	CONSTRAINT "campos_tipo" CHECK ("campos_propios"."tipo" in ('texto', 'numero', 'fecha'))
);
--> statement-breakpoint
CREATE TABLE "correo_empresa" (
	"empresa_id" uuid PRIMARY KEY NOT NULL,
	"direccion" text NOT NULL,
	"nombre" text NOT NULL,
	"servidor" text NOT NULL,
	"puerto" integer NOT NULL,
	"usuario" text NOT NULL,
	"clave_cifrada" text NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"actualizado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "correo_puerto" CHECK ("correo_empresa"."puerto" between 1 and 65535)
);
--> statement-breakpoint
CREATE TABLE "direcciones" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"empresa_id" uuid NOT NULL,
	"contacto_id" uuid NOT NULL,
	"nombre" text NOT NULL,
	"direccion" text NOT NULL,
	"codigo_postal" text,
	"municipio" text NOT NULL,
	"provincia" text,
	"pais" text DEFAULT 'ES' NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"actualizado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "direcciones_pais" CHECK ("direcciones"."pais" ~ '^[A-Z]{2}$')
);
--> statement-breakpoint
CREATE TABLE "envios" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"empresa_id" uuid NOT NULL,
	"documento_id" uuid,
	"previo_id" uuid,
	"clase" text NOT NULL,
	"canal" text NOT NULL,
	"para" text NOT NULL,
	"asunto" text,
	"texto" text NOT NULL,
	"usuario_nombre" text,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "envios_uno" CHECK (("envios"."documento_id" is null) <> ("envios"."previo_id" is null)),
	CONSTRAINT "envios_clase" CHECK ("envios"."clase" in ('documento', 'recordatorio') and "envios"."canal" in ('email', 'whatsapp'))
);
--> statement-breakpoint
CREATE TABLE "personas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"empresa_id" uuid NOT NULL,
	"contacto_id" uuid NOT NULL,
	"nombre" text NOT NULL,
	"cargo" text,
	"email" text,
	"telefono" text,
	"recibe" boolean DEFAULT false NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"actualizado_en" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "contactos" ADD COLUMN "campos" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "contactos" ADD COLUMN "vies_nif" text;--> statement-breakpoint
ALTER TABLE "contactos" ADD COLUMN "vies_valido" boolean;--> statement-breakpoint
ALTER TABLE "contactos" ADD COLUMN "vies_nombre" text;--> statement-breakpoint
ALTER TABLE "contactos" ADD COLUMN "vies_en" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "documentos_previos" ADD COLUMN "direccion_id" uuid;--> statement-breakpoint
ALTER TABLE "documentos_previos" ADD COLUMN "entrega" jsonb;--> statement-breakpoint
ALTER TABLE "adjuntos" ADD CONSTRAINT "adjuntos_empresa_id_empresas_id_fk" FOREIGN KEY ("empresa_id") REFERENCES "public"."empresas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "adjuntos" ADD CONSTRAINT "adjuntos_de_contacto" FOREIGN KEY ("empresa_id","contacto_id") REFERENCES "public"."contactos"("empresa_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "campos_propios" ADD CONSTRAINT "campos_propios_empresa_id_empresas_id_fk" FOREIGN KEY ("empresa_id") REFERENCES "public"."empresas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "correo_empresa" ADD CONSTRAINT "correo_empresa_empresa_id_empresas_id_fk" FOREIGN KEY ("empresa_id") REFERENCES "public"."empresas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "direcciones" ADD CONSTRAINT "direcciones_empresa_id_empresas_id_fk" FOREIGN KEY ("empresa_id") REFERENCES "public"."empresas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "direcciones" ADD CONSTRAINT "direcciones_de_contacto" FOREIGN KEY ("empresa_id","contacto_id") REFERENCES "public"."contactos"("empresa_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "envios" ADD CONSTRAINT "envios_empresa_id_empresas_id_fk" FOREIGN KEY ("empresa_id") REFERENCES "public"."empresas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "envios" ADD CONSTRAINT "envios_de_documento" FOREIGN KEY ("empresa_id","documento_id") REFERENCES "public"."documentos_venta"("empresa_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "envios" ADD CONSTRAINT "envios_de_previo" FOREIGN KEY ("empresa_id","previo_id") REFERENCES "public"."documentos_previos"("empresa_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "personas" ADD CONSTRAINT "personas_empresa_id_empresas_id_fk" FOREIGN KEY ("empresa_id") REFERENCES "public"."empresas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "personas" ADD CONSTRAINT "personas_de_contacto" FOREIGN KEY ("empresa_id","contacto_id") REFERENCES "public"."contactos"("empresa_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "adjuntos_contacto" ON "adjuntos" USING btree ("empresa_id","contacto_id");--> statement-breakpoint
CREATE INDEX "direcciones_contacto" ON "direcciones" USING btree ("empresa_id","contacto_id");--> statement-breakpoint
CREATE INDEX "envios_documento" ON "envios" USING btree ("empresa_id","documento_id");--> statement-breakpoint
CREATE INDEX "envios_previo" ON "envios" USING btree ("empresa_id","previo_id");--> statement-breakpoint
CREATE INDEX "personas_contacto" ON "personas" USING btree ("empresa_id","contacto_id");