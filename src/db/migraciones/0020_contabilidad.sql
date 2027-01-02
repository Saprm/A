CREATE TABLE "bloqueos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"empresa_id" uuid NOT NULL,
	"mes" date NOT NULL,
	"cerrado_por" text NOT NULL,
	"cerrado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"reabierto_por" text,
	"reabierto_en" timestamp with time zone,
	"motivo" text,
	CONSTRAINT "bloqueos_mes" CHECK (extract(day from "bloqueos"."mes") = 1),
	CONSTRAINT "bloqueos_reabierto" CHECK (num_nulls("bloqueos"."reabierto_por", "bloqueos"."reabierto_en", "bloqueos"."motivo") in (0, 3) and "bloqueos"."motivo" <> '')
);
--> statement-breakpoint
CREATE TABLE "plantillas_asiento" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"empresa_id" uuid NOT NULL,
	"nombre" text NOT NULL,
	"concepto" text NOT NULL,
	"apuntes" jsonb NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"actualizado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "plantillas_nombre" UNIQUE("empresa_id","nombre")
);
--> statement-breakpoint
CREATE TABLE "tarjetas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"empresa_id" uuid NOT NULL,
	"nombre" text NOT NULL,
	"cuenta" text NOT NULL,
	"activa" boolean DEFAULT true NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"actualizado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "tarjetas_de_empresa" UNIQUE("empresa_id","id"),
	CONSTRAINT "tarjetas_nombre" UNIQUE("empresa_id","nombre"),
	CONSTRAINT "tarjetas_cuenta" UNIQUE("empresa_id","cuenta")
);
--> statement-breakpoint
ALTER TABLE "asientos" DROP CONSTRAINT "asientos_origen";--> statement-breakpoint
ALTER TABLE "asientos" DROP CONSTRAINT "asientos_tipo";--> statement-breakpoint
ALTER TABLE "documentos_compra" DROP CONSTRAINT "compras_medio";--> statement-breakpoint
ALTER TABLE "pagos" DROP CONSTRAINT "pagos_medio";--> statement-breakpoint
ALTER TABLE "asientos" ADD COLUMN "anula_id" uuid;--> statement-breakpoint
ALTER TABLE "asientos" ADD COLUMN "detalle" text;--> statement-breakpoint
ALTER TABLE "documentos_compra" ADD COLUMN "tarjeta_id" uuid;--> statement-breakpoint
ALTER TABLE "pagos" ADD COLUMN "tarjeta_id" uuid;--> statement-breakpoint
ALTER TABLE "bloqueos" ADD CONSTRAINT "bloqueos_empresa_id_empresas_id_fk" FOREIGN KEY ("empresa_id") REFERENCES "public"."empresas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bloqueos" ADD CONSTRAINT "bloqueos_cerrado_por_usuarios_id_fk" FOREIGN KEY ("cerrado_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bloqueos" ADD CONSTRAINT "bloqueos_reabierto_por_usuarios_id_fk" FOREIGN KEY ("reabierto_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plantillas_asiento" ADD CONSTRAINT "plantillas_asiento_empresa_id_empresas_id_fk" FOREIGN KEY ("empresa_id") REFERENCES "public"."empresas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tarjetas" ADD CONSTRAINT "tarjetas_empresa_id_empresas_id_fk" FOREIGN KEY ("empresa_id") REFERENCES "public"."empresas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tarjetas" ADD CONSTRAINT "tarjetas_de_cuenta" FOREIGN KEY ("empresa_id","cuenta") REFERENCES "public"."cuentas"("empresa_id","codigo") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "bloqueos_vigente" ON "bloqueos" USING btree ("empresa_id","mes") WHERE "bloqueos"."reabierto_en" is null;--> statement-breakpoint
ALTER TABLE "asientos" ADD CONSTRAINT "asientos_anulado" FOREIGN KEY ("empresa_id","anula_id") REFERENCES "public"."asientos"("empresa_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documentos_compra" ADD CONSTRAINT "compras_tarjeta_fk" FOREIGN KEY ("empresa_id","tarjeta_id") REFERENCES "public"."tarjetas"("empresa_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pagos" ADD CONSTRAINT "pagos_de_tarjeta" FOREIGN KEY ("empresa_id","tarjeta_id") REFERENCES "public"."tarjetas"("empresa_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "asientos" ADD CONSTRAINT "asientos_anula" UNIQUE("anula_id");--> statement-breakpoint
ALTER TABLE "asientos" ADD CONSTRAINT "asientos_origen" CHECK (num_nonnulls("asientos"."documento_id", "asientos"."compra_id", "asientos"."reembolso_id") = case when "asientos"."tipo" = 'manual' then 0 else 1 end and ("asientos"."tipo" = 'manual') = ("asientos"."detalle" is not null) and ("asientos"."anula_id" is null or "asientos"."tipo" = 'manual'));--> statement-breakpoint
ALTER TABLE "asientos" ADD CONSTRAINT "asientos_tipo" CHECK ("asientos"."tipo" in ('factura_emitida', 'cobro', 'anulacion_cobro', 'rectificativa', 'devolucion', 'gasto', 'anulacion_gasto', 'pago', 'anulacion_pago', 'devolucion_gasto', 'reembolso', 'anulacion_reembolso', 'manual'));--> statement-breakpoint
ALTER TABLE "documentos_compra" ADD CONSTRAINT "compras_de_tarjeta" CHECK (("documentos_compra"."tarjeta_id" is null or "documentos_compra"."pagado_medio" = 'tarjeta') and ("documentos_compra"."estado" = 'borrador' or "documentos_compra"."pagado_medio" is distinct from 'tarjeta' or "documentos_compra"."tarjeta_id" is not null));--> statement-breakpoint
ALTER TABLE "documentos_compra" ADD CONSTRAINT "compras_medio" CHECK ("documentos_compra"."pagado_medio" in ('banco', 'caja', 'tarjeta', 'empleado') and ("documentos_compra"."pagado_medio" is null) = ("documentos_compra"."pagado_fecha" is null));--> statement-breakpoint
ALTER TABLE "pagos" ADD CONSTRAINT "pagos_medio" CHECK ("pagos"."medio" in ('banco', 'caja', 'tarjeta', 'empleado') and ("pagos"."medio" = 'tarjeta') = ("pagos"."tarjeta_id" is not null));