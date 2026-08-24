import Link from 'next/link'
import { Eye } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { NO_EDIT_PERMISSION } from '@/utils/roles'

/** Pantalla para cuando alguien con rol de lector entra a un formulario. */
export function ReadOnlyNotice({
  backHref = '/dashboard',
  backLabel = 'Volver',
  message = NO_EDIT_PERMISSION,
}: {
  backHref?: string
  backLabel?: string
  message?: string
}) {
  return (
    <div className="flex flex-col items-center justify-center py-20 px-4 text-center">
      <div className="h-12 w-12 rounded-full bg-secondary flex items-center justify-center mb-4">
        <Eye className="h-6 w-6 text-muted-foreground" />
      </div>
      <h2 className="text-xl font-bold mb-2">Solo lectura</h2>
      <p className="text-sm text-muted-foreground max-w-sm mb-6">{message}</p>
      <Link href={backHref}>
        <Button variant="outline" size="sm">{backLabel}</Button>
      </Link>
    </div>
  )
}
