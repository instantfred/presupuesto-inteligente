import { InputError } from '@/utils/validation'
import { NO_ADMIN_PERMISSION, NO_EDIT_PERMISSION } from '@/utils/roles'

/** Nunca serializar al cliente mensajes internos de Postgres o del proveedor. */
export function actionError(error: unknown) {
  if (error instanceof InputError || (error instanceof Error && [NO_ADMIN_PERMISSION, NO_EDIT_PERMISSION, 'No autenticado'].includes(error.message))) {
    return { error: error.message }
  }
  // No registrar payloads, correos, detalles financieros ni tokens.
  console.error('Falló una operación de datos', {
    code: typeof error === 'object' && error !== null && 'code' in error ? String(error.code) : 'INTERNAL',
  })
  return { error: 'No se pudo completar la operación. Inténtalo de nuevo.' }
}
