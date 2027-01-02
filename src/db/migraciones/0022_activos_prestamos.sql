CREATE TABLE "activos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"empresa_id" uuid NOT NULL,
	"nombre" text NOT NULL,
	"tipo" text NOT NULL,
	"cuenta" text NOT NULL,
	"cuenta_amortizacion" text,
	"cuenta_gasto" text,
	"valor" bigint NOT NULL,
	"residual" bigint NOT NULL,
	"porcentaje" numeric(12, 9) NOT NULL,
	"fecha_compra" date NOT NULL,
	"inicio" date NOT NULL,
	"previo" bigint NOT NULL,
	"previo_hasta" date,
	"compra_id" uuid,
	"notas" text,
	"baja_fecha" date,
	"baja_motivo" text,
	"baja_precio" bigint,
	"baja_factura_id" uuid,
	"baja_asiento_id" uuid,
	"eliminado_en" timestamp with time zone,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"actualizado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "activos_de_empresa" UNIQUE("empresa_id","id"),
	CONSTRAINT "activos_importes" CHECK ("activos"."valor" > 0 and "activos"."residual" between 0 and "activos"."valor" and "activos"."previo" between 0 and "activos"."valor" - "activos"."residual" and "activos"."porcentaje" between 0 and 100),
	CONSTRAINT "activos_amortiza" CHECK (("activos"."porcentaje" = 0) = ("activos"."cuenta_amortizacion" is null) and ("activos"."cuenta_amortizacion" is null) = ("activos"."cuenta_gasto" is null)),
	CONSTRAINT "activos_fechas" CHECK ("activos"."inicio" >= "activos"."fecha_compra" and ("activos"."previo" = 0 or "activos"."previo_hasta" is not null)),
	CONSTRAINT "activos_baja" CHECK (num_nonnulls("activos"."baja_fecha", "activos"."baja_motivo", "activos"."baja_precio", "activos"."baja_asiento_id") in (0, 4))
);
--> statement-breakpoint
CREATE TABLE "amortizaciones" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"empresa_id" uuid NOT NULL,
	"activo_id" uuid NOT NULL,
	"hasta" date NOT NULL,
	"importe" bigint NOT NULL,
	"asiento_id" uuid NOT NULL,
	"anulada_en" timestamp with time zone,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "amortizaciones_importe" CHECK ("amortizaciones"."importe" > 0)
);
--> statement-breakpoint
CREATE TABLE "cuotas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"empresa_id" uuid NOT NULL,
	"prestamo_id" uuid NOT NULL,
	"numero" integer NOT NULL,
	"fecha" date NOT NULL,
	"capital" bigint NOT NULL,
	"interes" bigint NOT NULL,
	"tipo_interes" numeric(7, 4) NOT NULL,
	"pagada_en" date,
	"asiento_id" uuid,
	CONSTRAINT "cuotas_numero" UNIQUE("prestamo_id","numero"),
	CONSTRAINT "cuotas_importes" CHECK ("cuotas"."capital" >= 0 and "cuotas"."interes" >= 0 and ("cuotas"."pagada_en" is null) = ("cuotas"."asiento_id" is null))
);
--> statement-breakpoint
CREATE TABLE "etiquetas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"empresa_id" uuid NOT NULL,
	"grupo_id" uuid NOT NULL,
	"nombre" text NOT NULL,
	"activa" boolean DEFAULT true NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"actualizado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "etiquetas_nombre" UNIQUE("grupo_id","nombre")
);
--> statement-breakpoint
CREATE TABLE "grupos_etiquetas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"empresa_id" uuid NOT NULL,
	"nombre" text NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"actualizado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "grupos_de_empresa" UNIQUE("empresa_id","id"),
	CONSTRAINT "grupos_nombre" UNIQUE("empresa_id","nombre")
);
--> statement-breakpoint
CREATE TABLE "prestamos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"empresa_id" uuid NOT NULL,
	"clase" text NOT NULL,
	"nombre" text NOT NULL,
	"importe" bigint NOT NULL,
	"fecha" date NOT NULL,
	"tipo_interes" numeric(7, 4) NOT NULL,
	"cada" integer,
	"vence" date NOT NULL,
	"cuenta_corto" text NOT NULL,
	"cuenta_largo" text,
	"asiento_id" uuid,
	"eliminado_en" timestamp with time zone,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"actualizado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "prestamos_de_empresa" UNIQUE("empresa_id","id"),
	CONSTRAINT "prestamos_corto" UNIQUE("empresa_id","cuenta_corto"),
	CONSTRAINT "prestamos_largo" UNIQUE("empresa_id","cuenta_largo"),
	CONSTRAINT "prestamos_importe" CHECK ("prestamos"."importe" > 0 and "prestamos"."tipo_interes" between 0 and 100),
	CONSTRAINT "prestamos_clase" CHECK (("prestamos"."clase" = 'prestamo') = ("prestamos"."cada" is not null) and ("prestamos"."clase" = 'prestamo') = ("prestamos"."cuenta_largo" is not null))
);
--> statement-breakpoint
ALTER TABLE "asientos" DROP CONSTRAINT "asientos_origen";--> statement-breakpoint
ALTER TABLE "asientos" DROP CONSTRAINT "asientos_tipo";--> statement-breakpoint
ALTER TABLE "apuntes" ADD COLUMN "reparto" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "asientos" ADD COLUMN "activo_id" uuid;--> statement-breakpoint
ALTER TABLE "asientos" ADD COLUMN "prestamo_id" uuid;--> statement-breakpoint
ALTER TABLE "lineas_compra" ADD COLUMN "reparto" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "lineas_venta" ADD COLUMN "reparto" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "activos" ADD CONSTRAINT "activos_empresa_id_empresas_id_fk" FOREIGN KEY ("empresa_id") REFERENCES "public"."empresas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "activos" ADD CONSTRAINT "activos_cuenta" FOREIGN KEY ("empresa_id","cuenta") REFERENCES "public"."cuentas"("empresa_id","codigo") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "activos" ADD CONSTRAINT "activos_compra" FOREIGN KEY ("empresa_id","compra_id") REFERENCES "public"."documentos_compra"("empresa_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "activos" ADD CONSTRAINT "activos_factura" FOREIGN KEY ("empresa_id","baja_factura_id") REFERENCES "public"."documentos_venta"("empresa_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "amortizaciones" ADD CONSTRAINT "amortizaciones_empresa_id_empresas_id_fk" FOREIGN KEY ("empresa_id") REFERENCES "public"."empresas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "amortizaciones" ADD CONSTRAINT "amortizaciones_de_activo" FOREIGN KEY ("empresa_id","activo_id") REFERENCES "public"."activos"("empresa_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "amortizaciones" ADD CONSTRAINT "amortizaciones_asiento" FOREIGN KEY ("empresa_id","asiento_id") REFERENCES "public"."asientos"("empresa_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cuotas" ADD CONSTRAINT "cuotas_empresa_id_empresas_id_fk" FOREIGN KEY ("empresa_id") REFERENCES "public"."empresas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cuotas" ADD CONSTRAINT "cuotas_de_prestamo" FOREIGN KEY ("empresa_id","prestamo_id") REFERENCES "public"."prestamos"("empresa_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cuotas" ADD CONSTRAINT "cuotas_asiento" FOREIGN KEY ("empresa_id","asiento_id") REFERENCES "public"."asientos"("empresa_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "etiquetas" ADD CONSTRAINT "etiquetas_empresa_id_empresas_id_fk" FOREIGN KEY ("empresa_id") REFERENCES "public"."empresas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "etiquetas" ADD CONSTRAINT "etiquetas_de_grupo" FOREIGN KEY ("empresa_id","grupo_id") REFERENCES "public"."grupos_etiquetas"("empresa_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "grupos_etiquetas" ADD CONSTRAINT "grupos_etiquetas_empresa_id_empresas_id_fk" FOREIGN KEY ("empresa_id") REFERENCES "public"."empresas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "prestamos" ADD CONSTRAINT "prestamos_empresa_id_empresas_id_fk" FOREIGN KEY ("empresa_id") REFERENCES "public"."empresas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "prestamos" ADD CONSTRAINT "prestamos_cuenta_corto" FOREIGN KEY ("empresa_id","cuenta_corto") REFERENCES "public"."cuentas"("empresa_id","codigo") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "prestamos" ADD CONSTRAINT "prestamos_cuenta_largo" FOREIGN KEY ("empresa_id","cuenta_largo") REFERENCES "public"."cuentas"("empresa_id","codigo") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "amortizaciones_activo" ON "amortizaciones" USING btree ("activo_id");--> statement-breakpoint
ALTER TABLE "asientos" ADD CONSTRAINT "asientos_activo" FOREIGN KEY ("empresa_id","activo_id") REFERENCES "public"."activos"("empresa_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "asientos" ADD CONSTRAINT "asientos_prestamo" FOREIGN KEY ("empresa_id","prestamo_id") REFERENCES "public"."prestamos"("empresa_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "asientos_de_activo" ON "asientos" USING btree ("activo_id");--> statement-breakpoint
CREATE INDEX "asientos_de_prestamo" ON "asientos" USING btree ("prestamo_id");--> statement-breakpoint
ALTER TABLE "asientos" ADD CONSTRAINT "asientos_origen" CHECK (num_nonnulls("asientos"."documento_id", "asientos"."compra_id", "asientos"."reembolso_id", "asientos"."activo_id", "asientos"."prestamo_id") = case when "asientos"."tipo" in ('manual', 'apertura') then 0 else 1 end and ("asientos"."tipo" in ('manual', 'apertura')) = ("asientos"."detalle" is not null) and ("asientos"."anula_id" is null or "asientos"."tipo" in ('manual', 'apertura', 'anulacion_activo', 'anulacion_prestamo')));--> statement-breakpoint
ALTER TABLE "asientos" ADD CONSTRAINT "asientos_tipo" CHECK ("asientos"."tipo" in ('factura_emitida', 'cobro', 'anulacion_cobro', 'rectificativa', 'devolucion', 'gasto', 'anulacion_gasto', 'pago', 'anulacion_pago', 'devolucion_gasto', 'reembolso', 'anulacion_reembolso', 'manual', 'apertura', 'amortizacion', 'venta_activo', 'baja_activo', 'anulacion_activo', 'prestamo', 'cuota', 'poliza', 'reclasificacion', 'anulacion_prestamo'));