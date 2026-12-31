export const CANALES = ['email', 'whatsapp'] as const
export type Canal = (typeof CANALES)[number]
export const CLASES_ENVIO = ['documento', 'recordatorio'] as const
export type ClaseEnvio = (typeof CLASES_ENVIO)[number]
