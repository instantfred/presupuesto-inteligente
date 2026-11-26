/** Validación de entradas no confiables, compartida por las acciones. */
export class InputError extends Error {}

export function text(value: unknown, label: string, max = 200, optional = false): string {
  if (typeof value !== 'string') {
    if (optional && value == null) return ''
    throw new InputError(`${label} inválido.`)
  }
  const result = value.trim()
  if ((!optional && !result) || result.length > max) throw new InputError(`${label} inválido (máximo ${max} caracteres).`)
  return result
}

export function uuid(value: unknown, label = 'Identificador'): string {
  const result = text(value, label, 36)
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(result)) throw new InputError(`${label} inválido.`)
  return result
}

export function money(value: unknown, allowZero = false): number {
  if (typeof value !== 'string' || !/^\d{1,10}(\.\d{1,2})?$/.test(value.trim())) {
    throw new InputError('El monto debe ser un número válido con máximo dos decimales.')
  }
  const amount = Number(value)
  if (!Number.isFinite(amount) || amount > 9999999999.99 || (allowZero ? amount < 0 : amount <= 0)) {
    throw new InputError('El monto debe ser mayor a 0.')
  }
  return amount
}

export function date(value: unknown): string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value < '0001-01-01') throw new InputError('Fecha inválida.')
  const parsed = new Date(`${value}T00:00:00Z`)
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) throw new InputError('Fecha inválida.')
  return value
}

export function oneOf<const T extends readonly string[]>(value: unknown, values: T, label: string): T[number] {
  if (typeof value !== 'string' || !values.includes(value)) throw new InputError(`${label} inválido.`)
  return value
}

export function budgetInput(name: unknown, frequency: unknown, start: unknown, end: unknown) {
  const startDate = date(start)
  const endDate = date(end)
  if (endDate < startDate) throw new InputError('La fecha de fin no puede ser anterior a la de inicio.')
  return { name: text(name, 'Nombre'), frequency: oneOf(frequency, ['monthly', 'bi-weekly'], 'Frecuencia'), start_date: startDate, end_date: endDate }
}

export function transactionInput(form: FormData) {
  return {
    amount: money(form.get('amount')),
    category_id: uuid(form.get('categoryId'), 'Categoría'),
    budget_id: uuid(form.get('budgetId'), 'Presupuesto'),
    date: date(form.get('date')),
    detail: text(form.get('detail'), 'Detalle', 2000, true) || null,
    type: oneOf(form.get('type'), ['income', 'expense'], 'Tipo de movimiento'),
  }
}
