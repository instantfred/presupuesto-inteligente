import { Suspense } from 'react'
import { PageSkeleton } from '@/components/skeletons'
import { EnvelopesView } from './EnvelopesView'

// La vista lee el período de la URL con useSearchParams, que necesita un
// límite de Suspense para no bloquear el prerender de la ruta.
export default function EnvelopesPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <EnvelopesView />
    </Suspense>
  )
}
