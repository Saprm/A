CREATE TABLE "lecturas_ocr" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"empresa_id" uuid NOT NULL,
	"documento_id" uuid NOT NULL,
	"nombre" text NOT NULL,
	"tipo" text NOT NULL,
	"bytes" integer NOT NULL,
	"huella" text NOT NULL,
	"estado" text DEFAULT 'pendiente' NOT NULL,
	"modo" text,
	"proveedor" jsonb,
	"dudas" text[] DEFAULT '{}' NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"leido_en" timestamp with time zone,
	CONSTRAINT "lecturas_documento" UNIQUE("documento_id"),
	CONSTRAINT "lecturas_tipo" CHECK ("lecturas_ocr"."tipo" in ('pdf', 'jpg', 'png', 'webp', 'xml') and "lecturas_ocr"."estado" in ('pendiente', 'leida', 'fallida') and "lecturas_ocr"."modo" in ('texto', 'imagen', 'ubl', 'facturae'))
);
--> statement-breakpoint
ALTER TABLE "lecturas_ocr" ADD CONSTRAINT "lecturas_ocr_empresa_id_empresas_id_fk" FOREIGN KEY ("empresa_id") REFERENCES "public"."empresas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lecturas_ocr" ADD CONSTRAINT "lecturas_documento_fk" FOREIGN KEY ("empresa_id","documento_id") REFERENCES "public"."documentos_compra"("empresa_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "lecturas_huella" ON "lecturas_ocr" USING btree ("empresa_id","huella");