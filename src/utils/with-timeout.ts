/** Error lanzado cuando una promesa excede el tiempo límite. */
export class TimeoutError extends Error {
  constructor(message = 'La operación tardó demasiado.') {
    super(message)
    this.name = 'TimeoutError'
  }
}

/**
 * Envuelve una promesa con un tiempo límite. Si no resuelve antes de `ms`,
 * rechaza con un TimeoutError. Útil para evitar estados de carga infinitos
 * cuando la red o Supabase no responden (p. ej. proyecto "frío").
 */
export function withTimeout<T>(promise: Promise<T>, ms = 15000, message?: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new TimeoutError(message)), ms)
    promise.then(
      value => { clearTimeout(timer); resolve(value) },
      error => { clearTimeout(timer); reject(error) },
    )
  })
}
