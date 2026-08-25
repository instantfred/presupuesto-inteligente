/**
 * Ruta interna a la que es seguro redirigir después del login o del correo de
 * recuperación. El valor viene del query string (`?next=`), así que sólo se
 * aceptan rutas propias: nada de host ajeno ni caracteres de control que
 * puedan colarse en la cabecera Location.
 */
export function safeNextPath(next: string | null | undefined, fallback = '/dashboard'): string {
  if (!next) return fallback
  if (!next.startsWith('/')) return fallback
  // "//host" y "/\host" los interpretan algunos navegadores como otro sitio
  if (next.startsWith('//') || next.includes('\\')) return fallback
  if (/[\x00-\x1f\x7f]/.test(next)) return fallback
  return next
}
