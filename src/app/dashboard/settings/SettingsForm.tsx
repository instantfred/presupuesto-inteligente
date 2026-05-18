'use client'

import { useActionState } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { updateGroupSettings } from '@/app/actions/settings'
import { CheckCircle } from 'lucide-react'

export function SettingsForm({ initialCurrency, initialDecimals }: { initialCurrency: string, initialDecimals: number }) {
  const [state, formAction, isPending] = useActionState(updateGroupSettings, null)

  return (
    <Card>
      <CardHeader>
        <CardTitle>Preferencias Regionales</CardTitle>
        <CardDescription>
          Ajusta la moneda y formato para todos los miembros de tu presupuesto.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form action={formAction} className="space-y-4 max-w-sm">
          <div className="space-y-2">
            <Label htmlFor="currency">Moneda</Label>
            <select id="currency" name="currency" className="flex h-10 w-full rounded-md border border-zinc-200 bg-white px-3 py-2 text-sm" defaultValue={initialCurrency}>
              <option value="USD">Dólares (USD $)</option>
              <option value="CRC">Colones (CRC ₡)</option>
            </select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="decimals">Decimales</Label>
            <select id="decimals" name="decimals" className="flex h-10 w-full rounded-md border border-zinc-200 bg-white px-3 py-2 text-sm" defaultValue={initialDecimals}>
              <option value="0">0 (Ej: $1,500)</option>
              <option value="2">2 (Ej: $1,500.00)</option>
            </select>
          </div>

          {state?.error && (
            <div className="p-3 bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg">{state.error}</div>
          )}
          {state?.success && (
            <div className="p-3 bg-green-50 border border-green-200 text-green-700 text-sm rounded-lg flex items-center gap-2">
              <CheckCircle className="w-4 h-4" /> {state.success}
            </div>
          )}

          <Button type="submit" disabled={isPending}>
            {isPending ? 'Guardando...' : 'Guardar Preferencias'}
          </Button>
        </form>
      </CardContent>
    </Card>
  )
}
