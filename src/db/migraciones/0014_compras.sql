CREATE TABLE "documentos_compra" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"empresa_id" uuid NOT NULL,
	"clase" text DEFAULT 'factura' NOT NULL,
	"estado" text DEFAULT 'borrador' NOT NULL,
	"codigo" text,
	"contacto_id" uuid,
	"numero" text,
	"fecha" date NOT NULL,
	"vence" date,
	"regimen" text DEFAULT 'nacional' NOT NULL,
	"con_datos" boolean DEFAULT true NOT NULL,
	"retencion" text,
	"retencion_pct" numeric(7, 4) DEFAULT '0' NOT NULL,
	"base" bigint DEFAULT 0 NOT NULL,
	"cuota_iva" bigint DEFAULT 0 NOT NULL,
	"no_deducible" bigint DEFAULT 0 NOT NULL,
	"cuota_retencion" bigint DEFAULT 0 NOT NULL,
	"total" bigint DEFAULT 0 NOT NULL,
	"pagado_medio" text,
	"pagado_fecha" date,
	"no_duplicado" boolean DEFAULT false NOT NULL,
	"notas" text,
	"proveedor" jsonb,
	"cuenta_proveedor" text,
	"asiento_id" uuid,
	"confirmado_en" timestamp with time zone,
	"creado_por" text NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"actualizado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"eliminado_en" timestamp with time zone,
	CONSTRAINT "compras_de_empresa" UNIQUE("empresa_id","id"),
	CONSTRAINT "compras_codigo" UNIQUE("empresa_id","codigo"),
	CONSTRAINT "compras_clase" CHECK ("documentos_compra"."clase" in ('factura', 'tique') and "documentos_compra"."regimen" in ('nacional', 'intracomunitaria', 'inversion')),
	CONSTRAINT "compras_medio" CHECK ("documentos_compra"."pagado_medio" in ('banco', 'caja') and ("documentos_compra"."pagado_medio" is null) = ("documentos_compra"."pagado_fecha" is null)),
	CONSTRAINT "compras_estado" CHECK (case "documentos_compra"."estado" when 'confirmado'
    then num_nulls("documentos_compra"."codigo", "documentos_compra"."cuenta_proveedor", "documentos_compra"."asiento_id", "documentos_compra"."confirmado_en") = 0 and "documentos_compra"."eliminado_en" is null and "documentos_compra"."total" <> 0
      and "documentos_compra"."total" = "documentos_compra"."base" + case when "documentos_compra"."regimen" = 'nacional' then "documentos_compra"."cuota_iva" else 0 end - "documentos_compra"."cuota_retencion"
    when 'borrador' then num_nonnulls("documentos_compra"."cuenta_proveedor", "documentos_compra"."asiento_id", "documentos_compra"."confirmado_en") = 0 else false end)
);
--> statement-breakpoint
CREATE TABLE "lineas_compra" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"empresa_id" uuid NOT NULL,
	"documento_id" uuid NOT NULL,
	"orden" integer NOT NULL,
	"concepto" text NOT NULL,
	"cuenta" text NOT NULL,
	"base" bigint NOT NULL,
	"iva" text NOT NULL,
	"iva_pct" numeric(7, 4) NOT NULL,
	"cuota" bigint NOT NULL,
	"deducible_pct" numeric(7, 4) DEFAULT '100' NOT NULL,
	"etiquetas" text[] DEFAULT '{}'::text[] NOT NULL,
	CONSTRAINT "lineas_compra_deducible" CHECK ("lineas_compra"."deducible_pct" between 0 and 100)
);
--> statement-breakpoint
CREATE TABLE "pagos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"empresa_id" uuid NOT NULL,
	"documento_id" uuid NOT NULL,
	"fecha" date NOT NULL,
	"importe" bigint NOT NULL,
	"medio" text NOT NULL,
	"asiento_id" uuid NOT NULL,
	"anulado_en" timestamp with time zone,
	"asiento_anulacion_id" uuid,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pagos_importe" CHECK ("pagos"."importe" <> 0),
	CONSTRAINT "pagos_medio" CHECK ("pagos"."medio" in ('banco', 'caja')),
	CONSTRAINT "pagos_anulado" CHECK (("pagos"."anulado_en" is null) = ("pagos"."asiento_anulacion_id" is null))
);
--> statement-breakpoint
ALTER TABLE "asientos" DROP CONSTRAINT "asientos_tipo";--> statement-breakpoint
ALTER TABLE "asientos" ALTER COLUMN "documento_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "asientos" ADD COLUMN "compra_id" uuid;--> statement-breakpoint
ALTER TABLE "contactos" ADD COLUMN "cuenta_proveedor" text;--> statement-breakpoint
ALTER TABLE "contactos" ADD COLUMN "cuenta_inmovilizado" text;--> statement-breakpoint
ALTER TABLE "documentos_compra" ADD CONSTRAINT "documentos_compra_empresa_id_empresas_id_fk" FOREIGN KEY ("empresa_id") REFERENCES "public"."empresas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documentos_compra" ADD CONSTRAINT "documentos_compra_creado_por_usuarios_id_fk" FOREIGN KEY ("creado_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documentos_compra" ADD CONSTRAINT "compras_contacto_fk" FOREIGN KEY ("empresa_id","contacto_id") REFERENCES "public"."contactos"("empresa_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documentos_compra" ADD CONSTRAINT "compras_cuenta_fk" FOREIGN KEY ("empresa_id","cuenta_proveedor") REFERENCES "public"."cuentas"("empresa_id","codigo") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lineas_compra" ADD CONSTRAINT "lineas_compra_empresa_id_empresas_id_fk" FOREIGN KEY ("empresa_id") REFERENCES "public"."empresas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lineas_compra" ADD CONSTRAINT "lineas_de_compra" FOREIGN KEY ("empresa_id","documento_id") REFERENCES "public"."documentos_compra"("empresa_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pagos" ADD CONSTRAINT "pagos_empresa_id_empresas_id_fk" FOREIGN KEY ("empresa_id") REFERENCES "public"."empresas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pagos" ADD CONSTRAINT "pagos_de_documento" FOREIGN KEY ("empresa_id","documento_id") REFERENCES "public"."documentos_compra"("empresa_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pagos" ADD CONSTRAINT "pagos_asiento" FOREIGN KEY ("empresa_id","asiento_id") REFERENCES "public"."asientos"("empresa_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pagos" ADD CONSTRAINT "pagos_asiento_anulacion" FOREIGN KEY ("empresa_id","asiento_anulacion_id") REFERENCES "public"."asientos"("empresa_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "compras_fecha" ON "documentos_compra" USING btree ("empresa_id","fecha");--> statement-breakpoint
CREATE INDEX "compras_contacto" ON "documentos_compra" USING btree ("empresa_id","contacto_id");--> statement-breakpoint
CREATE INDEX "lineas_compra_documento" ON "lineas_compra" USING btree ("documento_id");--> statement-breakpoint
CREATE INDEX "pagos_documento" ON "pagos" USING btree ("documento_id");--> statement-breakpoint
CREATE INDEX "pagos_fecha" ON "pagos" USING btree ("empresa_id","fecha");--> statement-breakpoint
ALTER TABLE "asientos" ADD CONSTRAINT "asientos_compra" FOREIGN KEY ("empresa_id","compra_id") REFERENCES "public"."documentos_compra"("empresa_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "asientos_de_compra" ON "asientos" USING btree ("compra_id");--> statement-breakpoint
ALTER TABLE "contactos" ADD CONSTRAINT "contactos_cuenta_proveedor" UNIQUE("empresa_id","cuenta_proveedor");--> statement-breakpoint
ALTER TABLE "contactos" ADD CONSTRAINT "contactos_cuenta_inmovilizado" UNIQUE("empresa_id","cuenta_inmovilizado");--> statement-breakpoint
ALTER TABLE "asientos" ADD CONSTRAINT "asientos_origen" CHECK (num_nonnulls("asientos"."documento_id", "asientos"."compra_id") = 1);--> statement-breakpoint
ALTER TABLE "asientos" ADD CONSTRAINT "asientos_tipo" CHECK ("asientos"."tipo" in ('factura_emitida', 'cobro', 'anulacion_cobro', 'rectificativa', 'devolucion', 'gasto', 'anulacion_gasto', 'pago', 'anulacion_pago', 'devolucion_gasto'));