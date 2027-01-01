/** Dónde están las piezas del lector que descarga el navegador. Lleva las versiones: al cambiarlas, los navegadores descargan las nuevas. */
export const VERSIONES = { 'pdfjs-dist': '6.5.438', 'tesseract.js': '7.0.0', 'tesseract.js-core': '7.0.0', '@tesseract.js-data/spa': '1.0.0' }
export const LECTOR = `/lector/${VERSIONES['pdfjs-dist']}-${VERSIONES['tesseract.js']}`
