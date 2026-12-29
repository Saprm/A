import { auth } from '@/modulos/sesion/auth'

const atender = (r: Request) => auth().handler(r)
export { atender as GET, atender as POST }
