export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs' || process.env.CUADRA_SIN_TAREAS || process.env.CUADRA_DEMOSTRACION === '1') return
  const { iniciarTareas } = await import('@/modulos/tareas/servicio')
  void iniciarTareas()
}
