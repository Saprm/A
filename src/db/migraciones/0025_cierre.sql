CREATE TABLE "ejercicios" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"empresa_id" uuid NOT NULL,
	"anio" integer NOT NULL,
	"impuesto" jsonb,
	"memoria" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"actualizado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ejercicios_anio" UNIQUE("empresa_id","anio"),
	CONSTRAINT "ejercicios_valido" CHECK ("ejercicios"."anio" between 2000 and 2100)
);
--> statement-breakpoint
CREATE TABLE "provisiones" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"empresa_id" uuid NOT NULL,
	"fecha" date NOT NULL,
	"contacto_id" uuid NOT NULL,
	"importe" bigint NOT NULL,
	"concepto" text NOT NULL,
	"factura" text,
	"eliminado_en" timestamp with time zone,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"actualizado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "provisiones_importe" CHECK ("provisiones"."importe" > 0)
);
--> statement-breakpoint
ALTER TABLE "asientos" DROP CONSTRAINT "asientos_origen";--> statement-breakpoint
ALTER TABLE "asientos" DROP CONSTRAINT "asientos_tipo";--> statement-breakpoint
ALTER TABLE "empresas" ADD COLUMN "modo" text DEFAULT 'completa' NOT NULL;--> statement-breakpoint
ALTER TABLE "empresas" ADD COLUMN "completa_desde" date;--> statement-breakpoint
ALTER TABLE "ejercicios" ADD CONSTRAINT "ejercicios_empresa_id_empresas_id_fk" FOREIGN KEY ("empresa_id") REFERENCES "public"."empresas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "provisiones" ADD CONSTRAINT "provisiones_empresa_id_empresas_id_fk" FOREIGN KEY ("empresa_id") REFERENCES "public"."empresas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "provisiones" ADD CONSTRAINT "provisiones_contacto" FOREIGN KEY ("empresa_id","contacto_id") REFERENCES "public"."contactos"("empresa_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "provisiones_fecha" ON "provisiones" USING btree ("empresa_id","fecha");--> statement-breakpoint
ALTER TABLE "empresas" ADD CONSTRAINT "empresas_modo" CHECK ("empresas"."modo" = 'completa' or ("empresas"."modo" = 'simplificada' and "empresas"."tipo" = 'autonomo' and "empresas"."completa_desde" is null));--> statement-breakpoint
ALTER TABLE "asientos" ADD CONSTRAINT "asientos_origen" CHECK (num_nonnulls("asientos"."documento_id", "asientos"."compra_id", "asientos"."reembolso_id", "asientos"."activo_id", "asientos"."prestamo_id") = case when "asientos"."tipo" in ('manual', 'apertura', 'liquidacion_iva', 'existencias', 'impuesto', 'titular', 'regularizacion', 'cierre', 'reapertura', 'cambio_modo') then 0 else 1 end and ("asientos"."tipo" in ('manual', 'apertura')) = ("asientos"."detalle" is not null) and ("asientos"."anula_id" is null or "asientos"."tipo" in ('manual', 'apertura', 'anulacion_activo', 'anulacion_prestamo', 'liquidacion_iva', 'existencias', 'impuesto', 'titular', 'regularizacion', 'cierre', 'reapertura', 'cambio_modo')));--> statement-breakpoint
ALTER TABLE "asientos" ADD CONSTRAINT "asientos_tipo" CHECK ("asientos"."tipo" in ('factura_emitida', 'cobro', 'anulacion_cobro', 'rectificativa', 'devolucion', 'gasto', 'anulacion_gasto', 'pago', 'anulacion_pago', 'devolucion_gasto', 'reembolso', 'anulacion_reembolso', 'manual', 'apertura', 'amortizacion', 'venta_activo', 'baja_activo', 'anulacion_activo', 'prestamo', 'cuota', 'poliza', 'reclasificacion', 'anulacion_prestamo', 'liquidacion_iva', 'existencias', 'impuesto', 'titular', 'regularizacion', 'cierre', 'reapertura', 'cambio_modo'));