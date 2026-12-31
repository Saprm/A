ALTER TABLE "asientos" DROP CONSTRAINT "asientos_tipo";--> statement-breakpoint
ALTER TABLE "cobros" DROP CONSTRAINT "cobros_importe";--> statement-breakpoint
ALTER TABLE "documentos_venta" DROP CONSTRAINT "documentos_emitida";--> statement-breakpoint
ALTER TABLE "documentos_venta" DROP CONSTRAINT "documentos_total";--> statement-breakpoint
ALTER TABLE "empresas" ADD COLUMN "tique_amplio" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "contactos" ADD COLUMN "pais" text DEFAULT 'ES' NOT NULL;--> statement-breakpoint
ALTER TABLE "contactos" ADD COLUMN "recargo" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "documentos_venta" ADD COLUMN "clase" text DEFAULT 'factura' NOT NULL;--> statement-breakpoint
ALTER TABLE "documentos_venta" ADD COLUMN "rectifica_id" uuid;--> statement-breakpoint
ALTER TABLE "documentos_venta" ADD COLUMN "motivo" text;--> statement-breakpoint
ALTER TABLE "documentos_venta" ADD COLUMN "tipo_factura" text;--> statement-breakpoint
ALTER TABLE "documentos_venta" ADD COLUMN "con_recargo" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "documentos_venta" ADD COLUMN "cuota_recargo" bigint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "series" ADD COLUMN "clase" text DEFAULT 'factura' NOT NULL;--> statement-breakpoint
ALTER TABLE "tipos_impuesto" ADD COLUMN "recargo" numeric(7, 4);--> statement-breakpoint
ALTER TABLE "tipos_impuesto" ADD COLUMN "calificacion" text;--> statement-breakpoint
ALTER TABLE "tipos_impuesto" ADD COLUMN "exige" text;--> statement-breakpoint
ALTER TABLE "tipos_impuesto" ADD COLUMN "solo" text;--> statement-breakpoint
ALTER TABLE "documentos_venta" ADD CONSTRAINT "documentos_rectifica_fk" FOREIGN KEY ("empresa_id","rectifica_id") REFERENCES "public"."documentos_venta"("empresa_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "documentos_rectifica_id" ON "documentos_venta" USING btree ("rectifica_id");--> statement-breakpoint
ALTER TABLE "asientos" ADD CONSTRAINT "asientos_tipo" CHECK ("asientos"."tipo" in ('factura_emitida', 'cobro', 'anulacion_cobro', 'rectificativa', 'devolucion'));--> statement-breakpoint
ALTER TABLE "cobros" ADD CONSTRAINT "cobros_importe" CHECK ("cobros"."importe" <> 0);--> statement-breakpoint
ALTER TABLE "contactos" ADD CONSTRAINT "contactos_pais" CHECK ("contactos"."pais" ~ '^[A-Z]{2}$');--> statement-breakpoint
ALTER TABLE "documentos_venta" ADD CONSTRAINT "documentos_clase" CHECK ("documentos_venta"."clase" in ('factura', 'simplificada', 'rectificativa'));--> statement-breakpoint
ALTER TABLE "documentos_venta" ADD CONSTRAINT "documentos_rectifica" CHECK (("documentos_venta"."clase" = 'rectificativa') = ("documentos_venta"."rectifica_id" is not null) and ("documentos_venta"."clase" = 'rectificativa') = ("documentos_venta"."motivo" is not null));--> statement-breakpoint
ALTER TABLE "documentos_venta" ADD CONSTRAINT "documentos_emitida" CHECK (case "documentos_venta"."estado" when 'emitida'
    then num_nulls("documentos_venta"."anio", "documentos_venta"."numero", "documentos_venta"."codigo", "documentos_venta"."desglose", "documentos_venta"."emisor", "documentos_venta"."emitida_en", "documentos_venta"."asiento_id") = 0 and "documentos_venta"."eliminado_en" is null
      and ("documentos_venta"."clase" <> 'factura' or num_nulls("documentos_venta"."contacto_id", "documentos_venta"."cliente") = 0) and ("documentos_venta"."total" > 0 or ("documentos_venta"."clase" = 'rectificativa' and "documentos_venta"."total" <> 0))
    else num_nonnulls("documentos_venta"."numero", "documentos_venta"."codigo", "documentos_venta"."emitida_en", "documentos_venta"."asiento_id") = 0 end);--> statement-breakpoint
ALTER TABLE "documentos_venta" ADD CONSTRAINT "documentos_total" CHECK ("documentos_venta"."total" = "documentos_venta"."base" + "documentos_venta"."cuota_iva" + "documentos_venta"."cuota_recargo" - "documentos_venta"."cuota_retencion");--> statement-breakpoint
ALTER TABLE "series" ADD CONSTRAINT "series_clase" CHECK ("series"."clase" in ('factura', 'simplificada', 'rectificativa'));