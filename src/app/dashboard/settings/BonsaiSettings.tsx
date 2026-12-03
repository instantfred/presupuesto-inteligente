'use client'

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { useBonsaiPreferences } from '@/hooks/use-bonsai-preferences'

export function BonsaiSettings() {
  const { preferences, updatePreferences } = useBonsaiPreferences()
  return <Card>
    <CardHeader>
      <CardTitle>Apariencia de los sobres</CardTitle>
      <CardDescription>Preferencias personales guardadas en este navegador. Disponibles para todos los miembros.</CardDescription>
    </CardHeader>
    <CardContent className="space-y-4">
      <label className="flex min-h-11 cursor-pointer items-center justify-between gap-4">
        <span><span className="block text-sm font-medium">Ilustraciones de sobres</span><span className="block text-xs text-muted-foreground">Muestra un bonsái que acompaña el estado de cada sobre.</span></span>
        <input type="checkbox" className="h-5 w-5 shrink-0 accent-brand-foreground" checked={preferences.illustrations}
          onChange={event => updatePreferences({ illustrations: event.target.checked })} />
      </label>
      <label className="flex min-h-11 flex-wrap items-center justify-between gap-3">
        <span><span className="block text-sm font-medium">Movimiento de los bonsáis</span><span className="block text-xs text-muted-foreground">Respeta la preferencia de movimiento reducido de tu dispositivo.</span></span>
        <select className="min-h-11 max-w-full rounded-md border border-input bg-background px-3 text-sm" value={preferences.motion}
          onChange={event => updatePreferences({ motion: event.target.value === 'off' ? 'off' : 'system' })}>
          <option value="system">Según el sistema</option><option value="off">Desactivado</option>
        </select>
      </label>
      <p className="text-xs text-muted-foreground">Los montos y estados siguen visibles al ocultar las ilustraciones. Los cambios se aplican automáticamente.</p>
    </CardContent>
  </Card>
}
