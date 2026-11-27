import { beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import SavingsPage from '@/app/dashboard/savings/page'
import { formatCurrency } from '@/utils/currency'

const mocks = vi.hoisted(() => ({
  canEdit: true, failLoad: false, goals: [] as Record<string, unknown>[], contributions: [] as Record<string, unknown>[],
  create: vi.fn(), update: vi.fn(), remove: vi.fn(), complete: vi.fn(), archive: vi.fn(), add: vi.fn(), removeContribution: vi.fn(), confirm: vi.fn(), toast: vi.fn(),
}))
vi.mock('@/utils/auth-guard', () => ({ requireAuth: async () => ({ id: 'user' }) }))
vi.mock('@/utils/date', async importOriginal => ({ ...await importOriginal<typeof import('@/utils/date')>(), todayLocal: () => '2026-11-27', daysFromToday: () => 60 }))
vi.mock('@/hooks/use-my-role', () => ({ useMyRole: () => ({ canEdit: mocks.canEdit, groupName: 'Familia' }) }))
vi.mock('@/components/confirm-dialog', () => ({ useConfirm: () => mocks.confirm }))
vi.mock('@/components/toast', () => ({ useToast: () => ({ toast: mocks.toast }) }))
vi.mock('@/app/actions/savings', () => ({
  createSavingsGoal: (...args: unknown[]) => mocks.create(...args), updateSavingsGoal: (...args: unknown[]) => mocks.update(...args),
  deleteSavingsGoal: (...args: unknown[]) => mocks.remove(...args), completeSavingsGoal: (...args: unknown[]) => mocks.complete(...args),
  archiveSavingsGoal: (...args: unknown[]) => mocks.archive(...args), addContribution: (...args: unknown[]) => mocks.add(...args),
  deleteContribution: (...args: unknown[]) => mocks.removeContribution(...args),
}))
vi.mock('@/utils/supabase/client', () => ({ createClient: () => ({
  rpc: async () => ({ data: 'group', error: null }),
  from: (table: string) => {
    const builder = { select: () => builder, eq: () => builder, order: () => builder,
      single: async () => ({ data: { currency: 'CRC', decimals: 0 }, error: null }),
      range: async (from: number, to: number) => mocks.failLoad ? { data: null, error: new Error('Sin conexión') }
        : { data: (table === 'savings_goals' ? mocks.goals : mocks.contributions).slice(from, to + 1), error: null },
    }
    return builder
  },
}) }))

const goal = { id: 'trip', name: 'Viaje', target_amount: 1000, mode: 1, frequency: 'monthly', deadline: '2026-12-31', periodic_capacity: null, status: 'active', created_at: '2026-11-01' }
const contrib = { id: 'c1', goal_id: 'trip', amount: 250, date: '2026-11-27', note: 'Primer paso' }

beforeEach(() => {
  cleanup(); vi.resetAllMocks(); mocks.canEdit = true; mocks.failLoad = false
  mocks.goals = [goal, { ...goal, id: 'fund', name: 'Fondo', target_amount: 2000, mode: 2, deadline: null, periodic_capacity: 100 },
    { ...goal, id: 'ready', name: 'Equipo', target_amount: 100 }, { ...goal, id: 'done', name: 'Bicicleta', status: 'completed', target_amount: 500 },
    { ...goal, id: 'old', name: 'Navidad', status: 'archived' }]
  mocks.contributions = [contrib, { ...contrib, id: 'c2', goal_id: 'fund', amount: 1500 }, { ...contrib, id: 'c3', goal_id: 'ready', amount: 100 },
    { ...contrib, id: 'c4', goal_id: 'done', amount: 500 }, { ...contrib, id: 'c5', goal_id: 'old', amount: 1000 }]
  mocks.confirm.mockResolvedValue(true)
  mocks.create.mockImplementation(async (_previous: unknown, form: FormData) => {
    mocks.goals.push({ ...goal, id: 'new', name: form.get('name'), target_amount: Number(form.get('targetAmount')), mode: Number(form.get('mode')), frequency: form.get('frequency'), deadline: form.get('deadline'), periodic_capacity: form.get('periodicCapacity') })
    return { success: 'Meta creada' }
  })
  mocks.update.mockImplementation(async (_previous: unknown, form: FormData) => {
    mocks.goals = mocks.goals.map(item => item.id === form.get('id') ? { ...item, name: form.get('name'), target_amount: Number(form.get('targetAmount')), frequency: form.get('frequency'), deadline: form.get('deadline') } : item)
    return { success: true }
  })
  mocks.add.mockImplementation(async (_previous: unknown, form: FormData) => {
    mocks.contributions.unshift({ id: 'new-contribution', goal_id: form.get('goalId'), amount: Number(form.get('amount')), date: form.get('date'), note: form.get('note') })
    return { success: true }
  })
  mocks.complete.mockImplementation(async (id: string) => { mocks.goals = mocks.goals.map(item => item.id === id ? { ...item, status: 'completed' } : item); return { success: true } })
  mocks.archive.mockImplementation(async (id: string) => { mocks.goals = mocks.goals.map(item => item.id === id ? { ...item, status: 'archived' } : item); return { success: true } })
  mocks.remove.mockImplementation(async (id: string) => { mocks.goals = mocks.goals.filter(item => item.id !== id); mocks.contributions = mocks.contributions.filter(item => item.goal_id !== id); return { success: true } })
  mocks.removeContribution.mockImplementation(async (id: string) => { mocks.contributions = mocks.contributions.filter(item => item.id !== id); return { success: true } })
})
async function ready() { return screen.findByRole('article', { name: 'Viaje' }) }
function field(name: string, value: string) { fireEvent.change(screen.getByLabelText(name, { exact: true }), { target: { value } }) }
function submit(label: string) { fireEvent.submit(screen.getByRole('button', { name: label }).closest('form')!) }

describe('Ahorros: progreso, planificación y permisos', () => {
  it('calcula el resumen sólo con metas activas y permite al lector revisar todo el historial', async () => {
    mocks.canEdit = false
    render(<SavingsPage />); const trip = await ready()
    const summary = screen.getByRole('region', { name: 'Mirá todo lo que ya construiste.' })
    expect(within(summary).getByText(formatCurrency(1850, 'CRC', 0).replace(/\s/g, ' '))).toBeInTheDocument()
    expect(within(summary).getByText(formatCurrency(1250, 'CRC', 0).replace(/\s/g, ' '))).toBeInTheDocument()
    expect(within(trip).getByRole('progressbar')).toHaveAttribute('aria-valuenow', '25')
    expect(screen.queryByRole('button', { name: /Nueva meta|Agregar aporte|Editar |Eliminar |Completar meta|Archivar / })).not.toBeInTheDocument()
    fireEvent.click(within(trip).getByRole('button', { name: 'Ver aportes de Viaje' }))
    expect(within(screen.getByRole('list', { name: 'Aportes de Viaje' })).getByText('Primer paso')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '1 meta archivada' }))
    expect(screen.getByRole('article', { name: 'Meta archivada: Navidad' })).toBeInTheDocument()
  })

  it('lleva desde el próximo hito al formulario de aporte correspondiente', async () => {
    render(<SavingsPage />); await ready()
    fireEvent.click(screen.getByRole('button', { name: 'Dar el siguiente paso' }))
    expect(screen.getByRole('form', { name: 'Registrar aporte a Fondo' })).toBeInTheDocument()
    expect(screen.getByLabelText('Monto del aporte')).toHaveFocus()
    expect(screen.getByLabelText('Fecha')).toHaveValue('2026-11-27')
  })

  it('conserva un aporte fallido y actualiza progreso e historial al reintentar', async () => {
    mocks.add.mockResolvedValueOnce({ error: 'No se pudo guardar el aporte' })
    render(<SavingsPage />); const trip = await ready()
    fireEvent.click(within(trip).getByRole('button', { name: 'Agregar aporte' }))
    field('Monto del aporte', '50'); field('Nota (opcional)', 'Ahorro semanal')
    submit('Guardar aporte')
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo guardar el aporte')
    expect(screen.getByLabelText('Monto del aporte')).toHaveValue(50)
    expect(screen.getByLabelText('Nota (opcional)')).toHaveValue('Ahorro semanal')
    submit('Guardar aporte')
    await waitFor(() => expect(within(trip).getByRole('progressbar')).toHaveAttribute('aria-valuenow', '30'))
    expect(Object.fromEntries(mocks.add.mock.calls[1][1])).toEqual({ goalId: 'trip', amount: '50', date: '2026-11-27', note: 'Ahorro semanal' })
    expect(screen.queryByRole('form', { name: 'Registrar aporte a Viaje' })).not.toBeInTheDocument()
    fireEvent.click(within(trip).getByRole('button', { name: 'Ver aportes de Viaje' }))
    expect(screen.getByText('Ahorro semanal')).toBeInTheDocument()
  })

  it('crea con fecha y muestra una proyección válida antes de guardar', async () => {
    render(<SavingsPage />); await ready(); fireEvent.click(screen.getByRole('button', { name: 'Nueva meta' }))
    expect(screen.getByRole('region', { name: 'Nueva meta' })).toBeInTheDocument()
    expect(screen.getByLabelText('Nombre de la meta')).toHaveFocus()
    field('Nombre de la meta', 'Curso'); field('Monto objetivo', '1200'); field('Fecha límite', '2026-12-31')
    expect(within(screen.getByRole('complementary', { name: 'Proyección de la meta' })).getByText(formatCurrency(600, 'CRC', 0))).toBeInTheDocument()
    submit('Crear meta'); await screen.findByRole('article', { name: 'Curso' })
    expect(Object.fromEntries(mocks.create.mock.calls[0][1])).toEqual({ name: 'Curso', mode: '1', targetAmount: '1200', frequency: 'monthly', deadline: '2026-12-31' })
    expect(screen.queryByRole('form', { name: 'Crear meta de ahorro' })).not.toBeInTheDocument()
  })

  it('conserva el modo por capacidad y la frecuencia quincenal', async () => {
    render(<SavingsPage />); await ready(); fireEvent.click(screen.getByRole('button', { name: 'Nueva meta' }))
    fireEvent.click(screen.getByRole('button', { name: /Sé cuánto aportar/ }))
    field('Nombre de la meta', 'Curso'); field('Monto objetivo', '1200'); field('Frecuencia', 'bi-weekly'); field('Capacidad de ahorro por período', '200')
    submit('Crear meta'); await screen.findByRole('article', { name: 'Curso' })
    expect(Object.fromEntries(mocks.create.mock.calls[0][1])).toEqual({ name: 'Curso', mode: '2', targetAmount: '1200', frequency: 'bi-weekly', periodicCapacity: '200' })
  })

  it('permite editar sin perder datos por un error del servidor', async () => {
    mocks.update.mockResolvedValueOnce({ error: 'No se pudo actualizar' })
    render(<SavingsPage />); const trip = await ready(); fireEvent.click(within(trip).getByRole('button', { name: 'Editar Viaje' }))
    field('Nombre de la meta', 'Viaje familiar'); field('Frecuencia', 'bi-weekly')
    submit('Guardar cambios'); expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo actualizar')
    expect(screen.getByLabelText('Nombre de la meta')).toHaveValue('Viaje familiar')
    expect(screen.getByLabelText('Frecuencia')).toHaveValue('bi-weekly')
    submit('Guardar cambios'); await screen.findByRole('article', { name: 'Viaje familiar' })
    expect(Object.fromEntries(mocks.update.mock.calls[1][1])).toMatchObject({ id: 'trip', name: 'Viaje familiar', mode: '1', frequency: 'bi-weekly' })
  })

  it('confirma la eliminación de aportes y conserva los datos si falla', async () => {
    mocks.confirm.mockResolvedValueOnce(false)
    mocks.removeContribution.mockResolvedValueOnce({ error: 'No se pudo eliminar' })
    render(<SavingsPage />); const trip = await ready(); fireEvent.click(within(trip).getByRole('button', { name: 'Ver aportes de Viaje' }))
    const remove = () => screen.getByRole('button', { name: 'Eliminar aporte del 2026-11-27 de Viaje' })
    fireEvent.click(remove()); await waitFor(() => expect(mocks.confirm).toHaveBeenCalled()); expect(mocks.removeContribution).not.toHaveBeenCalled()
    fireEvent.click(remove()); await waitFor(() => expect(mocks.toast).toHaveBeenCalledWith('No se pudo eliminar', 'error'))
    expect(within(trip).getByRole('progressbar')).toHaveAttribute('aria-valuenow', '25')
    fireEvent.click(remove()); await waitFor(() => expect(within(trip).getByRole('progressbar')).toHaveAttribute('aria-valuenow', '0'))
  })

  it('completa, archiva y elimina una meta conservando las confirmaciones', async () => {
    render(<SavingsPage />); await ready()
    expect(within(screen.getByRole('article', { name: 'Viaje' })).queryByRole('button', { name: 'Completar meta' })).not.toBeInTheDocument()
    fireEvent.click(within(screen.getByRole('article', { name: 'Equipo' })).getByRole('button', { name: 'Completar meta' }))
    await screen.findByRole('article', { name: 'Meta completada: Equipo' })
    expect(mocks.complete).toHaveBeenCalledWith('ready')
    fireEvent.click(screen.getByRole('button', { name: 'Archivar Equipo' }))
    await waitFor(() => expect(screen.queryByRole('article', { name: 'Meta completada: Equipo' })).not.toBeInTheDocument())
    fireEvent.click(screen.getByRole('button', { name: '2 metas archivadas' }))
    const archived = screen.getByRole('article', { name: 'Meta archivada: Equipo' })
    fireEvent.click(within(archived).getByRole('button', { name: 'Eliminar Equipo' }))
    await waitFor(() => expect(screen.queryByRole('article', { name: 'Meta archivada: Equipo' })).not.toBeInTheDocument())
    expect(mocks.confirm).toHaveBeenLastCalledWith(expect.objectContaining({ variant: 'danger', description: expect.stringContaining('todos los aportes') }))
  })

  it('ofrece reintentar una carga fallida', async () => {
    mocks.failLoad = true; render(<SavingsPage />)
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudieron cargar tus metas')
    mocks.failLoad = false; fireEvent.click(screen.getByRole('button', { name: 'Intentar de nuevo' })); await ready()
  })
})
