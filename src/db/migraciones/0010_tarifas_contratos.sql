CREATE TABLE "precios_tarifa" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"empresa_id" uuid NOT NULL,
	"tarifa_id" uuid NOT NULL,
	"producto_id" uuid NOT NULL,
	"precio" numeric(18, 6) NOT NULL,
	CONSTRAINT "precios_uno" UNIQUE("empresa_id","tarifa_id","producto_id")
);
--> statement-breakpoint
CREATE TABLE "tarifas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"empresa_id" uuid NOT NULL,
	"nombre" text NOT NULL,
	"descuento" numeric(7, 4) DEFAULT '0' NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"actualizado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"eliminado_en" timestamp with time zone,
	CONSTRAINT "tarifas_de_empresa" UNIQUE("empresa_id","id"),
	CONSTRAINT "tarifas_descuento" CHECK ("tarifas"."descuento" between 0 and 100)
);
--> statement-breakpoint
ALTER TABLE "documentos_previos" DROP CONSTRAINT "previos_clase";--> statement-breakpoint
ALTER TABLE "documentos_previos" DROP CONSTRAINT "previos_estado";--> statement-breakpoint
ALTER TABLE "documentos_previos" DROP CONSTRAINT "previos_total";--> statement-breakpoint
ALTER TABLE "documentos_venta" DROP CONSTRAINT "documentos_total";--> statement-breakpoint
ALTER TABLE "series" DROP CONSTRAINT "series_clase";--> statement-breakpoint
ALTER TABLE "contactos" ADD COLUMN "tarifa_id" uuid;--> statement-breakpoint
ALTER TABLE "documentos_previos" ADD COLUMN "suplidos" bigint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "documentos_previos" ADD COLUMN "cada_meses" integer;--> statement-breakpoint
ALTER TABLE "documentos_previos" ADD COLUMN "aviso_dias" integer DEFAULT 30 NOT NULL;--> statement-breakpoint
ALTER TABLE "documentos_previos" ADD COLUMN "proxima" date;--> statement-breakpoint
ALTER TABLE "documentos_previos" ADD COLUMN "ultima_cuota" date;--> statement-breakpoint
ALTER TABLE "documentos_venta" ADD COLUMN "suplidos" bigint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "documentos_venta" ADD COLUMN "contrato_id" uuid;--> statement-breakpoint
ALTER TABLE "precios_tarifa" ADD CONSTRAINT "precios_tarifa_empresa_id_empresas_id_fk" FOREIGN KEY ("empresa_id") REFERENCES "public"."empresas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "precios_tarifa" ADD CONSTRAINT "precios_de_tarifa" FOREIGN KEY ("empresa_id","tarifa_id") REFERENCES "public"."tarifas"("empresa_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "precios_tarifa" ADD CONSTRAINT "precios_de_producto" FOREIGN KEY ("empresa_id","producto_id") REFERENCES "public"."productos"("empresa_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tarifas" ADD CONSTRAINT "tarifas_empresa_id_empresas_id_fk" FOREIGN KEY ("empresa_id") REFERENCES "public"."empresas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contactos" ADD CONSTRAINT "contactos_tarifa" FOREIGN KEY ("empresa_id","tarifa_id") REFERENCES "public"."tarifas"("empresa_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documentos_venta" ADD CONSTRAINT "documentos_contrato_fk" FOREIGN KEY ("empresa_id","contrato_id") REFERENCES "public"."documentos_previos"("empresa_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "previos_proxima" ON "documentos_previos" USING btree ("empresa_id","proxima");--> statement-breakpoint
CREATE INDEX "documentos_contrato" ON "documentos_venta" USING btree ("contrato_id");--> statement-breakpoint
ALTER TABLE "documentos_previos" ADD CONSTRAINT "previos_clase" CHECK ("documentos_previos"."clase" in ('presupuesto', 'proforma', 'pedido', 'albaran', 'contrato'));--> statement-breakpoint
ALTER TABLE "documentos_previos" ADD CONSTRAINT "previos_estado" CHECK ("documentos_previos"."estado" = 'borrador' or (num_nulls("documentos_previos"."codigo", "documentos_previos"."contacto_id", "documentos_previos"."cliente", "documentos_previos"."emisor", "documentos_previos"."desglose") = 0 and "documentos_previos"."eliminado_en" is null and case "documentos_previos"."clase"
    when 'presupuesto' then "documentos_previos"."estado" in ('enviado', 'aceptado', 'rechazado') when 'proforma' then "documentos_previos"."estado" = 'enviado' when 'pedido' then "documentos_previos"."estado" in ('confirmado', 'cancelado') when 'contrato' then "documentos_previos"."estado" in ('activo', 'pausado') and "documentos_previos"."cada_meses" is not null else "documentos_previos"."estado" = 'entregado' end));--> statement-breakpoint
ALTER TABLE "documentos_previos" ADD CONSTRAINT "previos_total" CHECK ("documentos_previos"."total" = "documentos_previos"."base" + "documentos_previos"."cuota_iva" + "documentos_previos"."cuota_recargo" - "documentos_previos"."cuota_retencion" + "documentos_previos"."suplidos");--> statement-breakpoint
ALTER TABLE "documentos_venta" ADD CONSTRAINT "documentos_total" CHECK ("documentos_venta"."total" = "documentos_venta"."base" + "documentos_venta"."cuota_iva" + "documentos_venta"."cuota_recargo" - "documentos_venta"."cuota_retencion" + "documentos_venta"."suplidos");--> statement-breakpoint
ALTER TABLE "series" ADD CONSTRAINT "series_clase" CHECK ("series"."clase" in ('factura', 'simplificada', 'rectificativa', 'presupuesto', 'proforma', 'pedido', 'albaran', 'contrato'));