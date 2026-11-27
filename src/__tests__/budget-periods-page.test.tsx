import { StrictMode } from 'react'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import BudgetsPage from '@/app/dashboard/budgets/page'

const mocks = vi.hoisted(() => ({
  canEdit: true, rows: [] as Record<string, unknown>[],
  pages: [] as { archived: boolean | undefined; from: number; to: number }[],
  heads: [] as boolean[], failNextPage: false, pageGate: null as Promise<void> | null,
  create: vi.fn(), update: vi.fn(), clone: vi.fn(), archive: vi.fn(), restore: vi.fn(), remove: vi.fn(),
  toast: vi.fn(), confirm: vi.fn(),
}))
vi.mock('@/utils/date', async importOriginal => ({ ...await importOriginal<typeof import('@/utils/date')>(), todayLocal: () => '2026-11-27' }))
vi.mock('@/utils/auth-guard', () => ({ requireAuth: async () => ({ id: 'user' }) }))
vi.mock('@/hooks/use-my-role', () => ({ useMyRole: () => ({ canEdit: mocks.canEdit, groupName: 'Familia' }) }))
vi.mock('@/components/toast', () => ({ useToast: () => ({ toast: mocks.toast }) }))
vi.mock('@/components/confirm-dialog', () => ({ useConfirm: () => mocks.confirm }))
vi.mock('@/app/actions/budgets', () => ({
  createBudget: (...args: unknown[]) => mocks.create(...args), updateBudget: (...args: unknown[]) => mocks.update(...args),
  cloneBudget: (...args: unknown[]) => mocks.clone(...args), archiveBudget: (...args: unknown[]) => mocks.archive(...args),
  unarchiveBudget: (...args: unknown[]) => mocks.restore(...args), deleteBudget: (...args: unknown[]) => mocks.remove(...args),
}))
vi.mock('@/utils/supabase/client', () => ({ createClient: () => ({
  rpc: async () => ({ data: 'group', error: null }),
  from: () => {
    let archived: boolean | undefined
    let fromDate: string | undefined
    let toDate: string | undefined
    let head = false
    const matching = () => mocks.rows.filter(row => (archived === undefined || row.archived === archived)
      && (!fromDate || String(row.start_date) <= fromDate) && (!toDate || String(row.end_date) >= toDate))
      .sort((a, b) => String(b.start_date).localeCompare(String(a.start_date)) || String(b.id).localeCompare(String(a.id)))
    const builder = {
      select: (_columns: string, options?: { head?: boolean }) => { head = Boolean(options?.head); return builder },
      eq: (field: string, value: unknown) => { if (field === 'archived') archived = value as boolean; return builder },
      lte: (_field: string, value: string) => { fromDate = value; return builder },
      gte: (_field: string, value: string) => { toDate = value; return builder },
      order: () => builder,
      range: async (from: number, to: number) => {
        mocks.pages.push({ archived, from, to })
        if (mocks.failNextPage) { mocks.failNextPage = false; return { data: null, count: null, error: new Error('Sin conexión') } }
        const response = { data: matching().slice(from, to + 1), count: matching().length, error: null }
        const gate = mocks.pageGate
        mocks.pageGate = null
        if (gate) await gate
        return response
      },
      then: (resolve: (value: unknown) => unknown) => {
        if (head) mocks.heads.push(Boolean(archived))
        return Promise.resolve({ data: head ? null : matching(), count: matching().length, error: null }).then(resolve)
      },
    }
    return builder
  },
}) }))

const current = { id: 'nov', name: 'Noviembre', frequency: 'monthly', start_date: '2026-11-01', end_date: '2026-11-30', archived: false }
const archived = { id: 'oct', name: 'Octubre', frequency: 'bi-weekly', start_date: '2026-10-01', end_date: '2026-10-15', archived: true }

beforeEach(() => {
  cleanup()
  vi.clearAllMocks()
  mocks.canEdit = true
  mocks.pages = []; mocks.heads = []; mocks.failNextPage = false; mocks.pageGate = null
  mocks.rows = [current, { ...current, id: 'dec', name: 'Diciembre', start_date: '2026-12-01', end_date: '2026-12-31' },
    { ...current, id: 'sep', name: 'Septiembre', start_date: '2026-09-01', end_date: '2026-09-30' }, archived]
  mocks.confirm.mockResolvedValue(true)
  mocks.create.mockResolvedValue({ success: 'Período creado' })
  mocks.update.mockResolvedValue({ success: true })
  mocks.clone.mockResolvedValue({ success: true, envelopeCount: 3 })
  mocks.archive.mockImplementation(async (id: string) => { mocks.rows = mocks.rows.map(row => row.id === id ? { ...row, archived: true } : row); return { success: true } })
  mocks.restore.mockImplementation(async (id: string) => { mocks.rows = mocks.rows.map(row => row.id === id ? { ...row, archived: false } : row); return { success: true } })
  mocks.remove.mockImplementation(async (id: string) => { mocks.rows = mocks.rows.filter(row => row.id !== id); return { success: true } })
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); this.querySelector<HTMLElement>('input, button')?.focus() }
  HTMLDialogElement.prototype.close = function () { this.removeAttribute('open'); queueMicrotask(() => this.dispatchEvent(new Event('close'))) }
})

async function ready() { await screen.findByRole('link', { name: 'Noviembre' }) }
function setField(name: string, value: string, root: HTMLElement = document.body) {
  fireEvent.change(within(root).getByLabelText(name, { exact: true }), { target: { value } })
}

describe('Presupuestos: períodos, formularios y permisos', () => {
  it('muestra estados por fecha, mantiene los enlaces y no ofrece edición a lectores', async () => {
    mocks.canEdit = false
    render(<BudgetsPage />)
    await ready()
    for (const status of ['En curso', 'Próximo', 'Finalizado']) expect(screen.getAllByText(status).length).toBeGreaterThan(0)
    expect(screen.getByRole('link', { name: 'Ver sobres de Noviembre' })).toHaveAttribute('href', '/dashboard/envelopes?budget=nov')
    expect(screen.getByRole('link', { name: 'Ver reporte de Noviembre' })).toHaveAttribute('href', '/dashboard/budgets/nov/report')
    expect(screen.queryByRole('heading', { name: 'Crear período' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Editar|Duplicar|Archivar / })).not.toBeInTheDocument()
    const toggle = screen.getByRole('button', { name: /Archivados/ })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    fireEvent.click(toggle)
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    expect(await screen.findByRole('link', { name: 'Ver sobres de Octubre' })).toHaveAttribute('href', '/dashboard/envelopes?budget=oct')
    expect(screen.queryByRole('button', { name: /Restaurar|Eliminar permanentemente/ })).not.toBeInTheDocument()
  })

  it('valida fechas antes de crear y envía el mismo contrato de formulario', async () => {
    render(<BudgetsPage />)
    await ready()
    setField('Nombre del período', 'Enero')
    setField('Frecuencia', 'bi-weekly')
    setField('Fecha Inicio', '2027-01-15')
    setField('Fecha Fin', '2027-01-01')
    fireEvent.submit(screen.getByRole('button', { name: 'Crear Período' }).closest('form')!)
    expect(await screen.findByRole('alert')).toHaveTextContent('La fecha fin debe ser posterior')
    expect(mocks.create).not.toHaveBeenCalled()
    expect(screen.getByLabelText('Nombre del período')).toHaveValue('Enero')
    setField('Nombre del período', 'Enero')
    setField('Frecuencia', 'bi-weekly')
    setField('Fecha Inicio', '2027-01-01')
    setField('Fecha Fin', '2027-01-15')
    fireEvent.submit(screen.getByRole('button', { name: 'Crear Período' }).closest('form')!)
    await waitFor(() => expect(mocks.create).toHaveBeenCalled())
    expect(Object.fromEntries(mocks.create.mock.calls[0][1])).toEqual({ name: 'Enero', frequency: 'bi-weekly', startDate: '2027-01-01', endDate: '2027-01-15' })
    expect(await screen.findByRole('status')).toHaveTextContent('Período creado')
  })

  it('permite editar sin perder datos si falla el guardado y cierra tras guardar', async () => {
    mocks.update.mockResolvedValueOnce({ error: 'No se pudo guardar' }).mockResolvedValueOnce({ success: true })
    render(<BudgetsPage />)
    fireEvent.click(await screen.findByRole('button', { name: 'Editar Noviembre' }))
    const dialog = screen.getByRole('dialog', { name: 'Editar presupuesto' })
    expect(within(dialog).getByLabelText('Nombre')).toHaveValue('Noviembre')
    setField('Nombre', 'Noviembre familiar', dialog)
    fireEvent.submit(within(dialog).getByRole('button', { name: 'Guardar cambios' }).closest('form')!)
    await waitFor(() => expect(mocks.toast).toHaveBeenCalledWith('No se pudo guardar', 'error'))
    expect(within(dialog).getByLabelText('Nombre')).toHaveValue('Noviembre familiar')
    fireEvent.submit(within(dialog).getByRole('button', { name: 'Guardar cambios' }).closest('form')!)
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(mocks.update).toHaveBeenLastCalledWith('nov', 'Noviembre familiar', 'monthly', '2026-11-01', '2026-11-30')
  })

  it('duplica un período conservando el origen y las nuevas fechas', async () => {
    mocks.clone.mockResolvedValueOnce({ error: 'No se pudo duplicar' }).mockResolvedValueOnce({ success: true, envelopeCount: 3 })
    render(<BudgetsPage />)
    fireEvent.click(await screen.findByRole('button', { name: 'Duplicar Noviembre' }))
    const dialog = screen.getByRole('dialog', { name: 'Duplicar presupuesto' })
    setField('Nombre del nuevo presupuesto', 'Enero', dialog)
    setField('Inicio', '2027-01-01', dialog)
    setField('Fin', '2027-01-31', dialog)
    fireEvent.submit(within(dialog).getByRole('button', { name: 'Crear con sobres' }).closest('form')!)
    await waitFor(() => expect(mocks.clone).toHaveBeenCalledWith('nov', 'Enero', '2027-01-01', '2027-01-31'))
    await waitFor(() => expect(mocks.toast).toHaveBeenCalledWith('No se pudo duplicar', 'error'))
    expect(within(dialog).getByLabelText('Nombre del nuevo presupuesto')).toHaveValue('Enero')
    fireEvent.submit(within(dialog).getByRole('button', { name: 'Crear con sobres' }).closest('form')!)
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(mocks.toast).toHaveBeenCalledWith('Presupuesto creado con 3 sobres copiados')
  })

  it('confirma el archivo y conserva el período si el servidor lo rechaza', async () => {
    mocks.confirm.mockResolvedValueOnce(false)
    mocks.archive.mockResolvedValue({ error: 'No se pudo archivar' })
    render(<BudgetsPage />)
    fireEvent.click(await screen.findByRole('button', { name: 'Archivar Noviembre' }))
    await waitFor(() => expect(mocks.confirm).toHaveBeenCalled())
    expect(mocks.archive).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Archivar Noviembre' }))
    await waitFor(() => expect(mocks.toast).toHaveBeenCalledWith('No se pudo archivar', 'error'))
    expect(screen.getByRole('button', { name: 'Archivar Noviembre' })).toBeInTheDocument()
  })

  it('restaura archivados y conserva la confirmación para eliminar permanentemente', async () => {
    render(<BudgetsPage />)
    await ready()
    fireEvent.click(screen.getByRole('button', { name: /Archivados/ }))
    fireEvent.click(await screen.findByRole('button', { name: 'Restaurar Octubre' }))
    await waitFor(() => expect(mocks.restore).toHaveBeenCalledWith('oct'))
    expect(await screen.findByRole('button', { name: 'Archivar Octubre' })).toBeEnabled()
    fireEvent.click(screen.getByRole('button', { name: 'Archivar Octubre' }))
    await waitFor(() => expect(mocks.toast).toHaveBeenCalledWith('Presupuesto archivado'))
    const remove = await screen.findByRole('button', { name: 'Eliminar permanentemente Octubre' })
    await waitFor(() => expect(remove).toBeEnabled())
    fireEvent.click(remove)
    await waitFor(() => expect(mocks.remove).toHaveBeenCalledWith('oct'))
    expect(mocks.confirm).toHaveBeenLastCalledWith(expect.objectContaining({ variant: 'danger', title: 'Eliminar presupuesto' }))
    await waitFor(() => expect(screen.queryByRole('link', { name: 'Octubre' })).not.toBeInTheDocument())
  })

  it('mantiene el diálogo abierto en Strict Mode y restaura el foco al cerrar', async () => {
    render(<StrictMode><BudgetsPage /></StrictMode>)
    const trigger = await screen.findByRole('button', { name: 'Editar Noviembre' })
    trigger.focus()
    await act(async () => { fireEvent.click(trigger) })
    expect(screen.getByRole('dialog', { name: 'Editar presupuesto' })).toHaveAttribute('open')
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(trigger).toHaveFocus()
    await act(async () => { fireEvent.click(trigger) })
    fireEvent(screen.getByRole('dialog'), new Event('cancel', { cancelable: true }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})


function history(count: number, archived = false) {
  return Array.from({ length: count }, (_, index) => ({ ...current, id: `period-${index + 1}`, name: `Período ${index + 1}`,
    start_date: `2026-11-${String(index + 1).padStart(2, '0')}`, archived }))
}

describe('Carga gradual de presupuestos', () => {
  it('pide los últimos cuatro y obtiene cada página sólo al solicitarla, con totales completos', async () => {
    mocks.rows = history(12)
    render(<BudgetsPage />)
    await screen.findByRole('link', { name: 'Período 12' })
    const list = screen.getByRole('region', { name: 'Tus períodos' })
    expect(within(list).getAllByRole('listitem')).toHaveLength(4)
    expect(screen.queryByRole('link', { name: 'Período 8' })).not.toBeInTheDocument()
    expect(mocks.pages).toEqual([{ archived: false, from: 0, to: 3 }])
    expect(screen.getByText('Mostrando 4 de 12 períodos')).toBeInTheDocument()
    const overview = screen.getByLabelText('Resumen de períodos')
    expect(within(overview).getByText('En curso').nextElementSibling).toHaveTextContent('12')
    fireEvent.click(screen.getByRole('button', { name: 'Cargar más períodos' }))
    await screen.findByText('Mostrando 8 de 12 períodos')
    expect(mocks.pages.at(-1)).toEqual({ archived: false, from: 4, to: 7 })
    fireEvent.click(screen.getByRole('button', { name: 'Cargar más períodos' }))
    await screen.findByText('Mostrando 12 de 12 períodos')
    expect(within(list).getAllByRole('listitem')).toHaveLength(12)
    expect(mocks.pages.at(-1)).toEqual({ archived: false, from: 8, to: 11 })
    expect(screen.queryByRole('button', { name: 'Cargar más períodos' })).not.toBeInTheDocument()
  })

  it('cuenta los archivados sin descargarlos y carga cuatro al abrir, reutilizando los ya consultados', async () => {
    mocks.rows = [current, ...history(9, true)]
    render(<BudgetsPage />)
    await ready()
    expect(mocks.pages).toEqual([{ archived: false, from: 0, to: 3 }])
    expect(mocks.heads).toContain(true)
    fireEvent.click(screen.getByRole('button', { name: /Archivados/ }))
    await screen.findByText('Mostrando 4 de 9 archivados')
    expect(screen.queryByRole('link', { name: 'Período 5' })).not.toBeInTheDocument()
    expect(mocks.pages.at(-1)).toEqual({ archived: true, from: 0, to: 3 })
    fireEvent.click(screen.getByRole('button', { name: /Archivados/ }))
    fireEvent.click(screen.getByRole('button', { name: /Archivados/ }))
    expect(mocks.pages).toHaveLength(2)
    fireEvent.click(screen.getByRole('button', { name: 'Cargar más archivados' }))
    await screen.findByText('Mostrando 8 de 9 archivados')
    expect(mocks.pages.at(-1)).toEqual({ archived: true, from: 4, to: 7 })
  })

  it('conserva las filas al fallar una página y reintenta sin saltarse períodos', async () => {
    mocks.rows = history(8)
    render(<BudgetsPage />)
    await screen.findByRole('link', { name: 'Período 8' })
    mocks.failNextPage = true
    fireEvent.click(screen.getByRole('button', { name: 'Cargar más períodos' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudieron cargar')
    expect(screen.getByText('Mostrando 4 de 8 períodos')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar cargar períodos' }))
    await screen.findByText('Mostrando 8 de 8 períodos')
    expect(mocks.pages.slice(-2)).toEqual([{ archived: false, from: 4, to: 7 }, { archived: false, from: 4, to: 7 }])
  })

  it('ignora una página pendiente cuando una creación renueva la lista', async () => {
    mocks.rows = history(8)
    mocks.create.mockImplementation(async () => {
      mocks.rows.push({ ...current, id: 'new', name: 'Nuevo período', start_date: '2027-01-01', end_date: '2027-01-31' })
      return { success: 'Período creado' }
    })
    render(<BudgetsPage />)
    await screen.findByRole('link', { name: 'Período 8' })
    let release!: () => void
    mocks.pageGate = new Promise<void>(resolve => { release = resolve })
    fireEvent.click(screen.getByRole('button', { name: 'Cargar más períodos' }))
    await waitFor(() => expect(mocks.pages).toHaveLength(2))
    setField('Nombre del período', 'Nuevo período')
    setField('Fecha Inicio', '2027-01-01')
    setField('Fecha Fin', '2027-01-31')
    fireEvent.submit(screen.getByRole('button', { name: 'Crear Período' }).closest('form')!)
    await screen.findByRole('link', { name: 'Nuevo período' })
    await act(async () => { release() })
    expect(screen.getByText('Mostrando 4 de 9 períodos')).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Tus períodos' })).getAllByRole('listitem')).toHaveLength(4)
    expect(screen.queryByRole('link', { name: 'Período 1' })).not.toBeInTheDocument()
  })
})
