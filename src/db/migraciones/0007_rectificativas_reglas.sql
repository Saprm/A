-- Fase 2, parte 1: series propias, todos los tipos de IVA y saldos con rectificativas.

-- Recargo de equivalencia: artículo 161 de la Ley 37/1992. El 1,75 % es solo del tabaco y no se ofrece
UPDATE tipos_impuesto SET calificacion = 'S1', recargo = CASE clave WHEN 'iva21' THEN 5.2 WHEN 'iva10' THEN 1.4 WHEN 'iva4' THEN 0.5 ELSE 0 END WHERE clase = 'iva' AND clave <> 'exenta20';
--> statement-breakpoint
UPDATE tipos_impuesto SET calificacion = 'E1' WHERE clave = 'exenta20';
--> statement-breakpoint
INSERT INTO tipos_impuesto (clave, desde, clase, nombre, porcentaje, mencion, calificacion, exige, solo, orden, fuente) VALUES
  ('ue_bienes', '2026-01-01', 'iva', 'Entrega a la UE', 0, 'Entrega intracomunitaria exenta de IVA según el artículo 25 de la Ley 37/1992.', 'E5', 'nif_iva', 'producto', 6, 'https://www.boe.es/buscar/act.php?id=BOE-A-1992-28740#a25'),
  ('ue_servicios', '2026-01-01', 'iva', 'Servicio a la UE', 0, 'Inversión del sujeto pasivo. Servicio no sujeto al IVA español según el artículo 69 de la Ley 37/1992.', 'N2', 'nif_iva', 'servicio', 7, 'https://www.boe.es/buscar/act.php?id=BOE-A-1992-28740#a69'),
  ('exportacion', '2026-01-01', 'iva', 'Exportación', 0, 'Exportación exenta de IVA según el artículo 21 de la Ley 37/1992.', 'E2', NULL, 'producto', 8, 'https://www.boe.es/buscar/act.php?id=BOE-A-1992-28740#a21'),
  ('fuera_servicios', '2026-01-01', 'iva', 'Servicio fuera de la UE', 0, 'Servicio no sujeto al IVA español según el artículo 69 de la Ley 37/1992.', 'N2', 'fuera_ue', 'servicio', 9, 'https://www.boe.es/buscar/act.php?id=BOE-A-1992-28740#a69'),
  ('inversion', '2026-01-01', 'iva', 'Inversión del sujeto pasivo', 0, 'Inversión del sujeto pasivo según el artículo 84.Uno.2.º de la Ley 37/1992.', 'S2', 'nif', NULL, 10, 'https://www.boe.es/buscar/act.php?id=BOE-A-1992-28740#a84');
--> statement-breakpoint
-- Cada empresa recibe su serie de tiques y la de rectificativas, con la primera letra que tenga libre
INSERT INTO series (empresa_id, nombre, prefijo, clase, predeterminada)
SELECT e.id, n.nombre, (SELECT p FROM unnest(n.prefijos) WITH ORDINALITY x (p, i) WHERE NOT EXISTS (SELECT 1 FROM series s WHERE s.empresa_id = e.id AND s.prefijo = p) ORDER BY i LIMIT 1), n.clase, true
FROM empresas e CROSS JOIN (VALUES ('Facturas simplificadas', 'simplificada', ARRAY['S', 'TQ', 'SIMP', 'SIMPL']), ('Rectificativas', 'rectificativa', ARRAY['R', 'RC', 'RECT', 'RECTI'])) n (nombre, clase, prefijos);
--> statement-breakpoint
-- Una sola serie habitual por clase
CREATE UNIQUE INDEX series_habitual ON series (empresa_id, clase) WHERE predeterminada;
--> statement-breakpoint
-- Lo cobrado no supera lo que queda de la factura con sus rectificativas, y no se devuelve más de lo cobrado de más
CREATE OR REPLACE FUNCTION comprobar_cobrado() RETURNS trigger LANGUAGE plpgsql
AS $$
DECLARE neto bigint; cobrado bigint;
BEGIN
  SELECT total INTO neto FROM documentos_venta WHERE id = NEW.documento_id AND estado = 'emitida' AND rectifica_id IS NULL FOR UPDATE;
  SELECT neto + coalesce(sum(total), 0) INTO neto FROM documentos_venta WHERE rectifica_id = NEW.documento_id AND estado = 'emitida';
  SELECT coalesce(sum(importe), 0) INTO cobrado FROM cobros WHERE documento_id = NEW.documento_id AND anulado_en IS NULL;
  IF neto IS NULL OR (NEW.importe > 0 AND cobrado > neto) OR (NEW.importe < 0 AND cobrado < greatest(neto, 0)) THEN
    RAISE EXCEPTION 'El cobro supera lo pendiente' USING ERRCODE = 'CU004';
  END IF;
  RETURN NULL;
END $$;
--> statement-breakpoint
-- La factura original lleva la cuenta de lo pendiente, con sus rectificativas. Estas no tienen saldo propio.
-- Una rectificativa en contra cubre vencimientos, como un cobro; una a favor añade el suyo
DROP VIEW ventas_resumen;
--> statement-breakpoint
CREATE VIEW ventas_resumen WITH (security_invoker = true) AS
SELECT d.id, d.empresa_id, d.clase, d.estado, d.codigo, d.fecha, d.contacto_id, d.base, d.total, d.creado_en,
  coalesce(d.cliente ->> 'razonSocial', c.razon_social) AS cliente,
  coalesce(k.cobrado, 0)::bigint AS cobrado, coalesce(r.rectificado, 0)::bigint AS rectificado,
  (CASE WHEN d.estado = 'emitida' AND d.rectifica_id IS NULL THEN d.total + coalesce(r.rectificado, 0) - coalesce(k.cobrado, 0) ELSE 0 END)::bigint AS pendiente,
  v.fecha AS vence
FROM documentos_venta d
LEFT JOIN contactos c ON c.id = d.contacto_id
LEFT JOIN LATERAL (SELECT sum(importe) AS cobrado FROM cobros WHERE documento_id = d.id AND anulado_en IS NULL) k ON true
LEFT JOIN LATERAL (
  SELECT sum(total) AS rectificado, -sum(total) FILTER (WHERE total < 0) AS rebaja
  FROM documentos_venta WHERE rectifica_id = d.id AND estado = 'emitida'
) r ON true
LEFT JOIN LATERAL (
  SELECT x.fecha FROM (SELECT fecha, orden, sum(importe) OVER (ORDER BY fecha, orden, id) AS acumulado FROM (
    SELECT id, fecha, orden, importe FROM vencimientos WHERE documento_id = d.id
    UNION ALL SELECT m.id, m.fecha, m.orden, m.importe FROM documentos_venta n JOIN vencimientos m ON m.documento_id = n.id WHERE n.rectifica_id = d.id AND n.estado = 'emitida') y) x
  WHERE d.rectifica_id IS NULL AND d.total + coalesce(r.rectificado, 0) > coalesce(k.cobrado, 0) AND x.acumulado > coalesce(k.cobrado, 0) + coalesce(r.rebaja, 0) ORDER BY x.fecha, x.orden LIMIT 1
) v ON true
WHERE d.eliminado_en IS NULL;
--> statement-breakpoint
GRANT SELECT ON ventas_resumen TO cuadra_app;
