CREATE TABLE "documentos_previos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"empresa_id" uuid NOT NULL,
	"clase" text NOT NULL,
	"estado" text DEFAULT 'borrador' NOT NULL,
	"serie_id" uuid NOT NULL,
	"codigo" text,
	"fecha" date NOT NULL,
	"fecha_limite" date,
	"contacto_id" uuid,
	"descuento" numeric(7, 4) DEFAULT '0' NOT NULL,
	"tipo_descuento" text,
	"precios_con_iva" boolean DEFAULT false NOT NULL,
	"retencion" text,
	"retencion_pct" numeric(7, 4) DEFAULT '0' NOT NULL,
	"forma_pago" text DEFAULT 'transferencia' NOT NULL,
	"plazos" jsonb DEFAULT '[{"dias":0,"pct":"100"}]'::jsonb NOT NULL,
	"notas" text,
	"base" bigint DEFAULT 0 NOT NULL,
	"cuota_iva" bigint DEFAULT 0 NOT NULL,
	"cuota_retencion" bigint DEFAULT 0 NOT NULL,
	"con_recargo" boolean DEFAULT false NOT NULL,
	"cuota_recargo" bigint DEFAULT 0 NOT NULL,
	"total" bigint DEFAULT 0 NOT NULL,
	"desglose" jsonb,
	"emisor" jsonb,
	"cliente" jsonb,
	"tomado" text DEFAULT 'nada' NOT NULL,
	"servido" text DEFAULT 'nada' NOT NULL,
	"facturado" text DEFAULT 'nada' NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"actualizado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"eliminado_en" timestamp with time zone,
	CONSTRAINT "previos_de_empresa" UNIQUE("empresa_id","id"),
	CONSTRAINT "previos_codigo" UNIQUE("empresa_id","codigo"),
	CONSTRAINT "previos_clase" CHECK ("documentos_previos"."clase" in ('presupuesto', 'proforma', 'pedido', 'albaran')),
	CONSTRAINT "previos_estado" CHECK ("documentos_previos"."estado" = 'borrador' or (num_nulls("documentos_previos"."codigo", "documentos_previos"."contacto_id", "documentos_previos"."cliente", "documentos_previos"."emisor", "documentos_previos"."desglose") = 0 and "documentos_previos"."eliminado_en" is null and case "documentos_previos"."clase"
    when 'presupuesto' then "documentos_previos"."estado" in ('enviado', 'aceptado', 'rechazado') when 'proforma' then "documentos_previos"."estado" = 'enviado' when 'pedido' then "documentos_previos"."estado" in ('confirmado', 'cancelado') else "documentos_previos"."estado" = 'entregado' end)),
	CONSTRAINT "previos_total" CHECK ("documentos_previos"."total" = "documentos_previos"."base" + "documentos_previos"."cuota_iva" + "documentos_previos"."cuota_recargo" - "documentos_previos"."cuota_retencion"),
	CONSTRAINT "previos_avance" CHECK ("documentos_previos"."tomado" in ('nada', 'parte', 'todo') and "documentos_previos"."servido" in ('nada', 'parte', 'todo') and "documentos_previos"."facturado" in ('nada', 'parte', 'todo'))
);
--> statement-breakpoint
CREATE TABLE "lineas_previas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"empresa_id" uuid NOT NULL,
	"documento_id" uuid NOT NULL,
	"orden" integer NOT NULL,
	"producto_id" uuid,
	"tipo" text DEFAULT 'servicio' NOT NULL,
	"concepto" text NOT NULL,
	"cantidad" numeric(18, 6) NOT NULL,
	"precio" numeric(18, 6) NOT NULL,
	"descuento" numeric(7, 4) DEFAULT '0' NOT NULL,
	"tipo_descuento" text,
	"iva" text NOT NULL,
	"iva_pct" numeric(7, 4) NOT NULL,
	"importe" bigint NOT NULL,
	"origen_id" uuid,
	"tomado" numeric(18, 6) DEFAULT '0' NOT NULL,
	"servido" numeric(18, 6) DEFAULT '0' NOT NULL,
	"facturado" numeric(18, 6) DEFAULT '0' NOT NULL,
	CONSTRAINT "previas_de_empresa" UNIQUE("empresa_id","id")
);
--> statement-breakpoint
ALTER TABLE "series" DROP CONSTRAINT "series_clase";--> statement-breakpoint
ALTER TABLE "lineas_venta" ADD COLUMN "origen_id" uuid;--> statement-breakpoint
ALTER TABLE "documentos_previos" ADD CONSTRAINT "documentos_previos_empresa_id_empresas_id_fk" FOREIGN KEY ("empresa_id") REFERENCES "public"."empresas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documentos_previos" ADD CONSTRAINT "previos_serie" FOREIGN KEY ("empresa_id","serie_id") REFERENCES "public"."series"("empresa_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documentos_previos" ADD CONSTRAINT "previos_contacto_fk" FOREIGN KEY ("empresa_id","contacto_id") REFERENCES "public"."contactos"("empresa_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lineas_previas" ADD CONSTRAINT "lineas_previas_empresa_id_empresas_id_fk" FOREIGN KEY ("empresa_id") REFERENCES "public"."empresas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lineas_previas" ADD CONSTRAINT "previas_de_documento" FOREIGN KEY ("empresa_id","documento_id") REFERENCES "public"."documentos_previos"("empresa_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lineas_previas" ADD CONSTRAINT "previas_producto" FOREIGN KEY ("empresa_id","producto_id") REFERENCES "public"."productos"("empresa_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lineas_previas" ADD CONSTRAINT "previas_de_origen" FOREIGN KEY ("empresa_id","origen_id") REFERENCES "public"."lineas_previas"("empresa_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "previos_fecha" ON "documentos_previos" USING btree ("empresa_id","clase","fecha");--> statement-breakpoint
CREATE INDEX "previos_contacto" ON "documentos_previos" USING btree ("empresa_id","contacto_id");--> statement-breakpoint
CREATE INDEX "previas_documento" ON "lineas_previas" USING btree ("documento_id");--> statement-breakpoint
CREATE INDEX "previas_origen" ON "lineas_previas" USING btree ("origen_id");--> statement-breakpoint
ALTER TABLE "lineas_venta" ADD CONSTRAINT "lineas_de_origen" FOREIGN KEY ("empresa_id","origen_id") REFERENCES "public"."lineas_previas"("empresa_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "lineas_origen" ON "lineas_venta" USING btree ("origen_id");--> statement-breakpoint
ALTER TABLE "series" ADD CONSTRAINT "series_clase" CHECK ("series"."clase" in ('factura', 'simplificada', 'rectificativa', 'presupuesto', 'proforma', 'pedido', 'albaran'));