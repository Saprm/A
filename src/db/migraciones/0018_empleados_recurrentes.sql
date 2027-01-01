CREATE TABLE "empleados" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"empresa_id" uuid NOT NULL,
	"nombre" text NOT NULL,
	"tipo" text DEFAULT 'empleado' NOT NULL,
	"usuario_id" text,
	"cuenta" text,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"actualizado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"eliminado_en" timestamp with time zone,
	CONSTRAINT "empleados_de_empresa" UNIQUE("empresa_id","id"),
	CONSTRAINT "empleados_usuario" UNIQUE("empresa_id","usuario_id"),
	CONSTRAINT "empleados_cuenta" UNIQUE("empresa_id","cuenta"),
	CONSTRAINT "empleados_tipo" CHECK ("empleados"."tipo" in ('empleado', 'socio', 'titular'))
);
--> statement-breakpoint
CREATE TABLE "gastos_recurrentes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"empresa_id" uuid NOT NULL,
	"modelo_id" uuid NOT NULL,
	"cada_meses" integer NOT NULL,
	"inicio" date NOT NULL,
	"proxima" date,
	"hasta" date,
	"pausado" boolean DEFAULT false NOT NULL,
	"creado_por" text NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"actualizado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"eliminado_en" timestamp with time zone,
	CONSTRAINT "recurrentes_de_empresa" UNIQUE("empresa_id","id"),
	CONSTRAINT "recurrentes_cadencia" CHECK ("gastos_recurrentes"."cada_meses" in (1, 2, 3, 6, 12))
);
--> statement-breakpoint
CREATE TABLE "reembolsos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"empresa_id" uuid NOT NULL,
	"empleado_id" uuid NOT NULL,
	"fecha" date NOT NULL,
	"importe" bigint NOT NULL,
	"medio" text NOT NULL,
	"asiento_id" uuid NOT NULL,
	"anulado_en" timestamp with time zone,
	"asiento_anulacion_id" uuid,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "reembolsos_de_empresa" UNIQUE("empresa_id","id"),
	CONSTRAINT "reembolsos_importe" CHECK ("reembolsos"."importe" > 0),
	CONSTRAINT "reembolsos_medio" CHECK ("reembolsos"."medio" in ('banco', 'caja')),
	CONSTRAINT "reembolsos_anulado" CHECK (("reembolsos"."anulado_en" is null) = ("reembolsos"."asiento_anulacion_id" is null))
);
--> statement-breakpoint
CREATE TABLE "tramos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"empresa_id" uuid NOT NULL,
	"documento_id" uuid NOT NULL,
	"orden" integer NOT NULL,
	"tipo" text NOT NULL,
	"fecha" date NOT NULL,
	"lugar" text NOT NULL,
	"motivo" text NOT NULL,
	"cantidad" numeric(18, 6) NOT NULL,
	"precio" numeric(18, 6) NOT NULL,
	"noche" boolean DEFAULT false NOT NULL,
	"extranjero" boolean DEFAULT false NOT NULL,
	"importe" bigint NOT NULL,
	"exceso" bigint DEFAULT 0 NOT NULL,
	CONSTRAINT "tramos_tipo" CHECK ("tramos"."tipo" in ('km', 'dieta') and "tramos"."exceso" between 0 and "tramos"."importe")
);
--> statement-breakpoint
ALTER TABLE "asientos" DROP CONSTRAINT "asientos_origen";--> statement-breakpoint
ALTER TABLE "asientos" DROP CONSTRAINT "asientos_tipo";--> statement-breakpoint
ALTER TABLE "documentos_compra" DROP CONSTRAINT "compras_clase";--> statement-breakpoint
ALTER TABLE "documentos_compra" DROP CONSTRAINT "compras_medio";--> statement-breakpoint
ALTER TABLE "pagos" DROP CONSTRAINT "pagos_medio";--> statement-breakpoint
ALTER TABLE "asientos" ADD COLUMN "reembolso_id" uuid;--> statement-breakpoint
ALTER TABLE "documentos_compra" ADD COLUMN "empleado_id" uuid;--> statement-breakpoint
ALTER TABLE "documentos_compra" ADD COLUMN "recurrente_id" uuid;--> statement-breakpoint
ALTER TABLE "empleados" ADD CONSTRAINT "empleados_empresa_id_empresas_id_fk" FOREIGN KEY ("empresa_id") REFERENCES "public"."empresas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "empleados" ADD CONSTRAINT "empleados_usuario_id_usuarios_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "empleados" ADD CONSTRAINT "empleados_cuenta_fk" FOREIGN KEY ("empresa_id","cuenta") REFERENCES "public"."cuentas"("empresa_id","codigo") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gastos_recurrentes" ADD CONSTRAINT "gastos_recurrentes_empresa_id_empresas_id_fk" FOREIGN KEY ("empresa_id") REFERENCES "public"."empresas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gastos_recurrentes" ADD CONSTRAINT "gastos_recurrentes_creado_por_usuarios_id_fk" FOREIGN KEY ("creado_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reembolsos" ADD CONSTRAINT "reembolsos_empresa_id_empresas_id_fk" FOREIGN KEY ("empresa_id") REFERENCES "public"."empresas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reembolsos" ADD CONSTRAINT "reembolsos_de_empleado" FOREIGN KEY ("empresa_id","empleado_id") REFERENCES "public"."empleados"("empresa_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reembolsos" ADD CONSTRAINT "reembolsos_asiento" FOREIGN KEY ("empresa_id","asiento_id") REFERENCES "public"."asientos"("empresa_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reembolsos" ADD CONSTRAINT "reembolsos_asiento_anulacion" FOREIGN KEY ("empresa_id","asiento_anulacion_id") REFERENCES "public"."asientos"("empresa_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tramos" ADD CONSTRAINT "tramos_empresa_id_empresas_id_fk" FOREIGN KEY ("empresa_id") REFERENCES "public"."empresas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tramos" ADD CONSTRAINT "tramos_de_compra" FOREIGN KEY ("empresa_id","documento_id") REFERENCES "public"."documentos_compra"("empresa_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "recurrentes_proxima" ON "gastos_recurrentes" USING btree ("empresa_id","proxima");--> statement-breakpoint
CREATE INDEX "reembolsos_empleado" ON "reembolsos" USING btree ("empresa_id","empleado_id");--> statement-breakpoint
CREATE INDEX "tramos_documento" ON "tramos" USING btree ("documento_id");--> statement-breakpoint
ALTER TABLE "documentos_compra" ADD CONSTRAINT "compras_empleado_fk" FOREIGN KEY ("empresa_id","empleado_id") REFERENCES "public"."empleados"("empresa_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documentos_compra" ADD CONSTRAINT "compras_recurrente_fk" FOREIGN KEY ("empresa_id","recurrente_id") REFERENCES "public"."gastos_recurrentes"("empresa_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "compras_empleado" ON "documentos_compra" USING btree ("empresa_id","empleado_id");--> statement-breakpoint
CREATE INDEX "compras_recurrente" ON "documentos_compra" USING btree ("recurrente_id");--> statement-breakpoint
ALTER TABLE "asientos" ADD CONSTRAINT "asientos_origen" CHECK (num_nonnulls("asientos"."documento_id", "asientos"."compra_id", "asientos"."reembolso_id") = 1);--> statement-breakpoint
ALTER TABLE "asientos" ADD CONSTRAINT "asientos_tipo" CHECK ("asientos"."tipo" in ('factura_emitida', 'cobro', 'anulacion_cobro', 'rectificativa', 'devolucion', 'gasto', 'anulacion_gasto', 'pago', 'anulacion_pago', 'devolucion_gasto', 'reembolso', 'anulacion_reembolso'));--> statement-breakpoint
ALTER TABLE "documentos_compra" ADD CONSTRAINT "compras_de_empleado" CHECK (case when "documentos_compra"."clase" = 'desplazamiento' then "documentos_compra"."pagado_medio" is null and "documentos_compra"."contacto_id" is null and ("documentos_compra"."estado" = 'borrador' or "documentos_compra"."empleado_id" is not null)
    else "documentos_compra"."empleado_id" is null or "documentos_compra"."pagado_medio" = 'empleado' end and ("documentos_compra"."estado" = 'borrador' or "documentos_compra"."pagado_medio" is distinct from 'empleado' or "documentos_compra"."empleado_id" is not null));--> statement-breakpoint
ALTER TABLE "documentos_compra" ADD CONSTRAINT "compras_clase" CHECK ("documentos_compra"."clase" in ('factura', 'tique', 'desplazamiento') and "documentos_compra"."regimen" in ('nacional', 'intracomunitaria', 'inversion'));--> statement-breakpoint
ALTER TABLE "documentos_compra" ADD CONSTRAINT "compras_medio" CHECK ("documentos_compra"."pagado_medio" in ('banco', 'caja', 'empleado') and ("documentos_compra"."pagado_medio" is null) = ("documentos_compra"."pagado_fecha" is null));--> statement-breakpoint
ALTER TABLE "pagos" ADD CONSTRAINT "pagos_medio" CHECK ("pagos"."medio" in ('banco', 'caja', 'empleado'));