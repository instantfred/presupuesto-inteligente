'use client'

import { useActionState } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { updateGroupSettings } from '@/app/actions/settings'
import { CheckCircle, Lock } from 'lucide-react'
import { NO_ADMIN_PERMISSION } from '@/utils/roles'

const CURRENCY_LABELS: Record<string, string> = {
  USD: 'Dólares (USD $)',
  CRC: 'Colones (CRC ₡)',
}

export function SettingsForm({
  initialCurrency,
  initialDecimals,
  canEdit,
}: {
  initialCurrency: string
  initialDecimals: number
  canEdit: boolean
}) {
  const [state, formAction, isPending] = useActionState(updateGroupSettings, null)

  // Estos ajustes aplican a todo el grupo, así que sólo los cambia un admin.
  if (!canEdit) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Preferencias Regionales</CardTitle>
          <CardDescription className="flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5" /> {NO_ADMIN_PERMISSION}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          <p>
            <span className="text-muted-foreground">Moneda: </span>
            {CURRENCY_LABELS[initialCurrency] || initialCurrency}
          </p>
          <p>
            <span className="text-muted-foreground">Decimales: </span>
            {initialDecimals}
          </p>
        </CardContent>
      </Card>
    )
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Preferencias Regionales</CardTitle>
        <CardDescription>
          Ajusta la moneda y formato para todos los miembros de tu presupuesto.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form action={formAction} className="settings-format-form">
          <div className="settings-format-field space-y-2">
            <Label htmlFor="currency">Moneda</Label>
            <select id="currency" name="currency" defaultValue={initialCurrency}>
              <option value="USD">Dólares (USD $)</option>
              <option value="CRC">Colones (CRC ₡)</option>
            </select>
          </div>

          <div className="settings-format-field space-y-2">
            <Label htmlFor="decimals">Decimales</Label>
            <select id="decimals" name="decimals" defaultValue={initialDecimals}>
              <option value="0">0 (Ej: $1,500)</option>
              <option value="2">2 (Ej: $1,500.00)</option>
            </select>
          </div>

          {state?.error && (
            <div className="p-3 border surface-danger text-sm rounded-lg">{state.error}</div>
          )}
          {state?.success && (
            <div className="p-3 border surface-positive text-sm rounded-lg flex items-center gap-2">
              <CheckCircle className="w-4 h-4" /> {state.success}
            </div>
          )}

          <Button type="submit" disabled={isPending} className="settings-primary">
            {isPending ? 'Guardando...' : 'Guardar Preferencias'}
          </Button>
        </form>
      </CardContent>
    </Card>
  )
}
