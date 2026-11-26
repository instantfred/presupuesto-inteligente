'use client'

import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { AlertTriangle } from 'lucide-react'

export default function DashboardError({
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  const router = useRouter()
  return (
    <div className="flex flex-col items-center justify-center py-20 px-4 text-center">
      <div className="h-12 w-12 rounded-full bg-destructive/10 flex items-center justify-center mb-4">
        <AlertTriangle className="h-6 w-6 text-destructive" />
      </div>
      <h2 className="text-lg font-semibold mb-1">Algo salió mal</h2>
      <p className="text-sm text-muted-foreground mb-6 max-w-sm">
        Ocurrió un error al cargar esta página. Puedes intentar de nuevo o volver al inicio.
      </p>
      <div className="flex gap-3">
        <Button variant="outline" onClick={() => router.push('/dashboard')}>
          Ir al inicio
        </Button>
        <Button onClick={reset}>
          Intentar de nuevo
        </Button>
      </div>
    </div>
  )
}
