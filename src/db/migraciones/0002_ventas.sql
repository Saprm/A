CREATE TABLE "apuntes" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"empresa_id" uuid NOT NULL,
	"asiento_id" uuid NOT NULL,
	"orden" integer NOT NULL,
	"cuenta" text NOT NULL,
	"debe" bigint NOT NULL,
	"haber" bigint NOT NULL,
	CONSTRAINT "apuntes_un_lado" CHECK (("apuntes"."debe" > 0 and "apuntes"."haber" = 0) or ("apuntes"."haber" > 0 and "apuntes"."debe" = 0))
);
--> statement-breakpoint
CREATE TABLE "asientos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"empresa_id" uuid NOT NULL,
	"ejercicio" integer NOT NULL,
	"numero" integer NOT NULL,
	"fecha" date NOT NULL,
	"tipo" text NOT NULL,
	"concepto" text NOT NULL,
	"documento_id" uuid NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "asientos_de_empresa" UNIQUE("empresa_id","id"),
	CONSTRAINT "asientos_numero" UNIQUE("empresa_id","ejercicio","numero"),
	CONSTRAINT "asientos_tipo" CHECK ("asientos"."tipo" in ('factura_emitida', 'cobro', 'anulacion_cobro')),
	CONSTRAINT "asientos_ejercicio" CHECK ("asientos"."ejercicio" = extract(year from "asientos"."fecha"))
);
--> statement-breakpoint
CREATE TABLE "cobros" (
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
	CONSTRAINT "cobros_importe" CHECK ("cobros"."importe" > 0),
	CONSTRAINT "cobros_medio" CHECK ("cobros"."medio" in ('banco', 'caja')),
	CONSTRAINT "cobros_anulado" CHECK (("cobros"."anulado_en" is null) = ("cobros"."asiento_anulacion_id" is null))
);
--> statement-breakpoint
CREATE TABLE "contactos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"empresa_id" uuid NOT NULL,
	"es_cliente" boolean DEFAULT true NOT NULL,
	"es_proveedor" boolean DEFAULT false NOT NULL,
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
	"forma_pago" text DEFAULT 'transferencia' NOT NULL,
	"dias_vencimiento" integer DEFAULT 0 NOT NULL,
	"iban" text,
	"retencion" text,
	"etiquetas" text[] DEFAULT '{}'::text[] NOT NULL,
	"notas" text,
	"cuenta_cliente" text,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"actualizado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"eliminado_en" timestamp with time zone,
	CONSTRAINT "contactos_de_empresa" UNIQUE("empresa_id","id"),
	CONSTRAINT "contactos_cuenta_cliente" UNIQUE("empresa_id","cuenta_cliente"),
	CONSTRAINT "contactos_tipo" CHECK ("contactos"."tipo" in ('empresa', 'autonomo', 'particular')),
	CONSTRAINT "contactos_uso" CHECK ("contactos"."es_cliente" or "contactos"."es_proveedor"),
	CONSTRAINT "contactos_dias" CHECK ("contactos"."dias_vencimiento" between 0 and 365)
);
--> statement-breakpoint
CREATE TABLE "contadores" (
	"empresa_id" uuid NOT NULL,
	"clave" text NOT NULL,
	"anio" integer NOT NULL,
	"ultimo" integer NOT NULL,
	CONSTRAINT "contadores_empresa_id_clave_anio_pk" PRIMARY KEY("empresa_id","clave","anio")
);
--> statement-breakpoint
CREATE TABLE "cuentas" (
	"empresa_id" uuid NOT NULL,
	"codigo" text NOT NULL,
	"nombre" text NOT NULL,
	"activa" boolean DEFAULT true NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"actualizado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "cuentas_empresa_id_codigo_pk" PRIMARY KEY("empresa_id","codigo"),
	CONSTRAINT "cuentas_codigo" CHECK ("cuentas"."codigo" ~ '^[1-9][0-9]{3,11}$')
);
--> statement-breakpoint
CREATE TABLE "documentos_venta" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"empresa_id" uuid NOT NULL,
	"estado" text DEFAULT 'borrador' NOT NULL,
	"serie_id" uuid NOT NULL,
	"anio" integer,
	"numero" integer,
	"codigo" text,
	"fecha" date NOT NULL,
	"fecha_operacion" date,
	"contacto_id" uuid,
	"descuento" numeric(7, 4) DEFAULT '0' NOT NULL,
	"precios_con_iva" boolean DEFAULT false NOT NULL,
	"retencion" text,
	"retencion_pct" numeric(7, 4) DEFAULT '0' NOT NULL,
	"forma_pago" text DEFAULT 'transferencia' NOT NULL,
	"plazos" jsonb DEFAULT '[{"dias":0,"pct":"100"}]'::jsonb NOT NULL,
	"notas" text,
	"base" bigint DEFAULT 0 NOT NULL,
	"cuota_iva" bigint DEFAULT 0 NOT NULL,
	"cuota_retencion" bigint DEFAULT 0 NOT NULL,
	"total" bigint DEFAULT 0 NOT NULL,
	"desglose" jsonb,
	"emisor" jsonb,
	"cliente" jsonb,
	"emitida_en" timestamp with time zone,
	"asiento_id" uuid,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"actualizado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"eliminado_en" timestamp with time zone,
	CONSTRAINT "documentos_de_empresa" UNIQUE("empresa_id","id"),
	CONSTRAINT "documentos_numero" UNIQUE("empresa_id","serie_id","anio","numero"),
	CONSTRAINT "documentos_codigo" UNIQUE("empresa_id","codigo"),
	CONSTRAINT "documentos_estado" CHECK ("documentos_venta"."estado" in ('borrador', 'emitida')),
	CONSTRAINT "documentos_emitida" CHECK (case "documentos_venta"."estado" when 'emitida'
    then num_nulls("documentos_venta"."anio", "documentos_venta"."numero", "documentos_venta"."codigo", "documentos_venta"."contacto_id", "documentos_venta"."desglose", "documentos_venta"."emisor", "documentos_venta"."cliente", "documentos_venta"."emitida_en", "documentos_venta"."asiento_id") = 0 and "documentos_venta"."eliminado_en" is null and "documentos_venta"."total" > 0
    else num_nonnulls("documentos_venta"."numero", "documentos_venta"."codigo", "documentos_venta"."emitida_en", "documentos_venta"."asiento_id") = 0 end),
	CONSTRAINT "documentos_total" CHECK ("documentos_venta"."total" = "documentos_venta"."base" + "documentos_venta"."cuota_iva" - "documentos_venta"."cuota_retencion")
);
--> statement-breakpoint
CREATE TABLE "eventos_facturacion" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"empresa_id" uuid NOT NULL,
	"secuencia" integer NOT NULL,
	"tipo" text NOT NULL,
	"detalle" text,
	"generado_en" text NOT NULL,
	"huella" text NOT NULL,
	"huella_anterior" text NOT NULL,
	CONSTRAINT "eventos_secuencia" UNIQUE("empresa_id","secuencia")
);
--> statement-breakpoint
CREATE TABLE "lineas_venta" (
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
	"iva" text NOT NULL,
	"iva_pct" numeric(7, 4) NOT NULL,
	"importe" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "plan_cuentas" (
	"plan" text NOT NULL,
	"codigo" text NOT NULL,
	"nombre" text NOT NULL,
	CONSTRAINT "plan_cuentas_plan_codigo_pk" PRIMARY KEY("plan","codigo")
);
--> statement-breakpoint
CREATE TABLE "productos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"empresa_id" uuid NOT NULL,
	"tipo" text NOT NULL,
	"referencia" text,
	"nombre" text NOT NULL,
	"descripcion" text,
	"precio" numeric(18, 6) NOT NULL,
	"iva" text NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"actualizado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"eliminado_en" timestamp with time zone,
	CONSTRAINT "productos_de_empresa" UNIQUE("empresa_id","id"),
	CONSTRAINT "productos_tipo" CHECK ("productos"."tipo" in ('producto', 'servicio'))
);
--> statement-breakpoint
CREATE TABLE "registros_facturacion" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"empresa_id" uuid NOT NULL,
	"secuencia" integer NOT NULL,
	"tipo" text NOT NULL,
	"documento_id" uuid NOT NULL,
	"datos" jsonb NOT NULL,
	"huella" text NOT NULL,
	"huella_anterior" text NOT NULL,
	CONSTRAINT "registros_secuencia" UNIQUE("empresa_id","secuencia")
);
--> statement-breakpoint
CREATE TABLE "series" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"empresa_id" uuid NOT NULL,
	"nombre" text NOT NULL,
	"prefijo" text NOT NULL,
	"predeterminada" boolean DEFAULT false NOT NULL,
	"activa" boolean DEFAULT true NOT NULL,
	"ultima_fecha" date,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"actualizado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "series_de_empresa" UNIQUE("empresa_id","id"),
	CONSTRAINT "series_prefijo" UNIQUE("empresa_id","prefijo"),
	CONSTRAINT "series_forma" CHECK ("series"."prefijo" ~ '^[A-Z]{1,5}$')
);
--> statement-breakpoint
CREATE TABLE "tipos_impuesto" (
	"clave" text NOT NULL,
	"desde" date NOT NULL,
	"hasta" date,
	"clase" text NOT NULL,
	"nombre" text NOT NULL,
	"porcentaje" numeric(7, 4) NOT NULL,
	"mencion" text,
	"orden" integer NOT NULL,
	"fuente" text NOT NULL,
	CONSTRAINT "tipos_impuesto_clave_desde_pk" PRIMARY KEY("clave","desde")
);
--> statement-breakpoint
CREATE TABLE "vencimientos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"empresa_id" uuid NOT NULL,
	"documento_id" uuid NOT NULL,
	"orden" integer NOT NULL,
	"fecha" date NOT NULL,
	"importe" bigint NOT NULL
);
--> statement-breakpoint
ALTER TABLE "empresas" ADD COLUMN "plan" text DEFAULT 'pymes' NOT NULL;--> statement-breakpoint
ALTER TABLE "empresas" ADD COLUMN "longitud_cuenta" integer DEFAULT 8 NOT NULL;--> statement-breakpoint
ALTER TABLE "empresas" ADD COLUMN "iban" text;--> statement-breakpoint
ALTER TABLE "empresas" ADD COLUMN "logo" text;--> statement-breakpoint
ALTER TABLE "empresas" ADD COLUMN "color_factura" text;--> statement-breakpoint
ALTER TABLE "empresas" ADD COLUMN "pie_factura" text;--> statement-breakpoint
ALTER TABLE "empresas" ADD COLUMN "es_ejemplo" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "apuntes" ADD CONSTRAINT "apuntes_empresa_id_empresas_id_fk" FOREIGN KEY ("empresa_id") REFERENCES "public"."empresas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "apuntes" ADD CONSTRAINT "apuntes_de_asiento" FOREIGN KEY ("empresa_id","asiento_id") REFERENCES "public"."asientos"("empresa_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "apuntes" ADD CONSTRAINT "apuntes_de_cuenta" FOREIGN KEY ("empresa_id","cuenta") REFERENCES "public"."cuentas"("empresa_id","codigo") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "asientos" ADD CONSTRAINT "asientos_empresa_id_empresas_id_fk" FOREIGN KEY ("empresa_id") REFERENCES "public"."empresas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "asientos" ADD CONSTRAINT "asientos_documento" FOREIGN KEY ("empresa_id","documento_id") REFERENCES "public"."documentos_venta"("empresa_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cobros" ADD CONSTRAINT "cobros_empresa_id_empresas_id_fk" FOREIGN KEY ("empresa_id") REFERENCES "public"."empresas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cobros" ADD CONSTRAINT "cobros_de_documento" FOREIGN KEY ("empresa_id","documento_id") REFERENCES "public"."documentos_venta"("empresa_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cobros" ADD CONSTRAINT "cobros_asiento" FOREIGN KEY ("empresa_id","asiento_id") REFERENCES "public"."asientos"("empresa_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cobros" ADD CONSTRAINT "cobros_asiento_anulacion" FOREIGN KEY ("empresa_id","asiento_anulacion_id") REFERENCES "public"."asientos"("empresa_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contactos" ADD CONSTRAINT "contactos_empresa_id_empresas_id_fk" FOREIGN KEY ("empresa_id") REFERENCES "public"."empresas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contadores" ADD CONSTRAINT "contadores_empresa_id_empresas_id_fk" FOREIGN KEY ("empresa_id") REFERENCES "public"."empresas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cuentas" ADD CONSTRAINT "cuentas_empresa_id_empresas_id_fk" FOREIGN KEY ("empresa_id") REFERENCES "public"."empresas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documentos_venta" ADD CONSTRAINT "documentos_venta_empresa_id_empresas_id_fk" FOREIGN KEY ("empresa_id") REFERENCES "public"."empresas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documentos_venta" ADD CONSTRAINT "documentos_serie" FOREIGN KEY ("empresa_id","serie_id") REFERENCES "public"."series"("empresa_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documentos_venta" ADD CONSTRAINT "documentos_contacto_fk" FOREIGN KEY ("empresa_id","contacto_id") REFERENCES "public"."contactos"("empresa_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "eventos_facturacion" ADD CONSTRAINT "eventos_facturacion_empresa_id_empresas_id_fk" FOREIGN KEY ("empresa_id") REFERENCES "public"."empresas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lineas_venta" ADD CONSTRAINT "lineas_venta_empresa_id_empresas_id_fk" FOREIGN KEY ("empresa_id") REFERENCES "public"."empresas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lineas_venta" ADD CONSTRAINT "lineas_de_documento" FOREIGN KEY ("empresa_id","documento_id") REFERENCES "public"."documentos_venta"("empresa_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lineas_venta" ADD CONSTRAINT "lineas_producto" FOREIGN KEY ("empresa_id","producto_id") REFERENCES "public"."productos"("empresa_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "productos" ADD CONSTRAINT "productos_empresa_id_empresas_id_fk" FOREIGN KEY ("empresa_id") REFERENCES "public"."empresas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "registros_facturacion" ADD CONSTRAINT "registros_facturacion_empresa_id_empresas_id_fk" FOREIGN KEY ("empresa_id") REFERENCES "public"."empresas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "registros_facturacion" ADD CONSTRAINT "registros_de_documento" FOREIGN KEY ("empresa_id","documento_id") REFERENCES "public"."documentos_venta"("empresa_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "series" ADD CONSTRAINT "series_empresa_id_empresas_id_fk" FOREIGN KEY ("empresa_id") REFERENCES "public"."empresas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vencimientos" ADD CONSTRAINT "vencimientos_empresa_id_empresas_id_fk" FOREIGN KEY ("empresa_id") REFERENCES "public"."empresas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vencimientos" ADD CONSTRAINT "vencimientos_de_documento" FOREIGN KEY ("empresa_id","documento_id") REFERENCES "public"."documentos_venta"("empresa_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "apuntes_cuenta" ON "apuntes" USING btree ("empresa_id","cuenta");--> statement-breakpoint
CREATE INDEX "apuntes_asiento" ON "apuntes" USING btree ("asiento_id");--> statement-breakpoint
CREATE INDEX "asientos_fecha" ON "asientos" USING btree ("empresa_id","fecha");--> statement-breakpoint
CREATE INDEX "cobros_documento" ON "cobros" USING btree ("documento_id");--> statement-breakpoint
CREATE INDEX "cobros_fecha" ON "cobros" USING btree ("empresa_id","fecha");--> statement-breakpoint
CREATE INDEX "contactos_nif" ON "contactos" USING btree ("empresa_id","nif");--> statement-breakpoint
CREATE INDEX "contactos_nombre" ON "contactos" USING btree ("empresa_id","razon_social");--> statement-breakpoint
CREATE INDEX "documentos_fecha" ON "documentos_venta" USING btree ("empresa_id","fecha");--> statement-breakpoint
CREATE INDEX "documentos_contacto" ON "documentos_venta" USING btree ("empresa_id","contacto_id");--> statement-breakpoint
CREATE INDEX "lineas_documento" ON "lineas_venta" USING btree ("documento_id");--> statement-breakpoint
CREATE INDEX "productos_nombre" ON "productos" USING btree ("empresa_id","nombre");--> statement-breakpoint
CREATE INDEX "vencimientos_documento" ON "vencimientos" USING btree ("documento_id");--> statement-breakpoint
CREATE INDEX "vencimientos_fecha" ON "vencimientos" USING btree ("empresa_id","fecha");--> statement-breakpoint
ALTER TABLE "empresas" ADD CONSTRAINT "empresas_plan" CHECK ("empresas"."plan" in ('pymes', 'normal') and "empresas"."longitud_cuenta" between 6 and 12);