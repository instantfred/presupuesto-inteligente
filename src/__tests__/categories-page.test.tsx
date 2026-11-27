import { beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import CategoriesPage from '@/app/dashboard/categories/page'

const mocks = vi.hoisted(() => ({
  canEdit: true, failLoad: false, rows: [] as Record<string, unknown>[],
  create: vi.fn(), update: vi.fn(), remove: vi.fn(), confirm: vi.fn(), toast: vi.fn(),
}))
vi.mock('@/utils/auth-guard', () => ({ requireAuth: async () => ({ id: 'user' }) }))
vi.mock('@/hooks/use-my-role', () => ({ useMyRole: () => ({ canEdit: mocks.canEdit, groupName: 'Familia' }) }))
vi.mock('@/components/confirm-dialog', () => ({ useConfirm: () => mocks.confirm }))
vi.mock('@/components/toast', () => ({ useToast: () => ({ toast: mocks.toast }) }))
vi.mock('@/app/actions/categories', () => ({
  createCategory: (...args: unknown[]) => mocks.create(...args), updateCategory: (...args: unknown[]) => mocks.update(...args),
  deleteCategory: (...args: unknown[]) => mocks.remove(...args),
}))
vi.mock('@/utils/supabase/client', () => ({ createClient: () => ({
  rpc: async () => ({ data: 'group', error: null }),
  from: () => {
    const builder = { select: () => builder, eq: () => builder, order: () => builder,
      range: async (from: number, to: number) => mocks.failLoad ? { data: null, error: new Error('Sin conexión') }
        : { data: mocks.rows.slice(from, to + 1), error: null },
    }
    return builder
  },
}) }))

const food = { id: 'food', group_id: 'group', name: 'Alimentación', type: 'expense', parent_id: null, color: '#166b57', icon: '🍽️', created_at: null }
const grocery = { ...food, id: 'grocery', name: 'Supermercado', parent_id: 'food', icon: '🛒' }
const salary = { ...food, id: 'salary', name: 'Salario', type: 'income', icon: '💰' }
const transfer = { ...food, id: 'transfer', name: 'Entre cuentas', type: 'transfer', icon: null }

beforeEach(() => {
  cleanup()
  vi.resetAllMocks()
  mocks.canEdit = true; mocks.failLoad = false
  mocks.rows = [food, grocery, salary, transfer]
  mocks.confirm.mockResolvedValue(true)
  mocks.create.mockResolvedValue({ success: 'Categoría creada' })
  mocks.update.mockImplementation(async (_previous: unknown, form: FormData) => {
    mocks.rows = mocks.rows.map(row => row.id === form.get('id') ? { ...row, name: form.get('name'), type: form.get('type'), parent_id: form.get('parentId') || null, icon: form.get('icon') || null, color: form.get('color') } : row)
    return { success: 'Categoría actualizada' }
  })
  mocks.remove.mockImplementation(async (id: string) => {
    mocks.rows = mocks.rows.filter(row => row.id !== id && row.parent_id !== id)
    return { success: true }
  })
})

async function ready() {
  await within(screen.getByRole('region', { name: 'Tus categorías' })).findByText('Alimentación')
}
function field(label: string, value: string) { fireEvent.change(screen.getByLabelText(label, { exact: true }), { target: { value } }) }
function submit(label: string) { fireEvent.submit(screen.getByRole('button', { name: label }).closest('form')!) }

describe('Categorías con la nueva presentación', () => {
  it('conserva la jerarquía y los tres tipos sin ofrecer acciones de escritura al lector', async () => {
    mocks.canEdit = false
    render(<CategoriesPage />)
    await ready()
    expect(screen.getByRole('heading', { name: 'Categorías', level: 1 })).toBeInTheDocument()
    expect(screen.getByText('3 principales · 1 subcategoría')).toBeInTheDocument()
    expect(within(screen.getByRole('list', { name: 'Subcategorías de Alimentación' })).getByText('Supermercado')).toBeInTheDocument()
    for (const type of ['Gasto', 'Ingreso', 'Transferencia']) expect(screen.getAllByText(type).length).toBeGreaterThan(0)
    expect(screen.queryByRole('button', { name: /Editar |Eliminar / })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Nueva categoría' })).not.toBeInTheDocument()
    expect(screen.queryByRole('textbox', { name: 'Nombre' })).not.toBeInTheDocument()
  })

  it('carga los datos de una subcategoría al editar y empieza limpia al cancelar', async () => {
    render(<CategoriesPage />)
    fireEvent.click(await screen.findByRole('button', { name: 'Editar Supermercado' }))
    expect(screen.getByRole('textbox', { name: 'Nombre' })).toHaveValue('Supermercado')
    expect(screen.getByRole('textbox', { name: 'Nombre' })).toHaveFocus()
    expect(screen.getByLabelText('Subcategoría de (opcional)')).toHaveValue('food')
    const form = screen.getByRole('button', { name: 'Guardar cambios' }).closest('form')!
    expect(new FormData(form).get('icon')).toBe('🛒')
    expect(screen.getByLabelText('Color')).toHaveValue('#166b57')
    fireEvent.click(screen.getAllByRole('button', { name: 'Cancelar edición' })[0])
    expect(screen.getByRole('textbox', { name: 'Nombre' })).toHaveValue('')
    expect(new FormData(screen.getByRole('button', { name: 'Crear categoría' }).closest('form')!).get('icon')).toBe('')
    fireEvent.click(screen.getByRole('button', { name: 'Editar Alimentación' }))
    expect(within(screen.getByLabelText('Subcategoría de (opcional)')).queryByRole('option', { name: 'Alimentación' })).not.toBeInTheDocument()
  })

  it('mantiene nombre, color, tipo e icono si falla el guardado y permite reintentar', async () => {
    mocks.update.mockResolvedValueOnce({ error: 'No se pudo guardar' })
    render(<CategoriesPage />)
    fireEvent.click(await screen.findByRole('button', { name: 'Editar Supermercado' }))
    field('Nombre', 'Compras del hogar'); field('Color', '#112233'); field('Tipo', 'transfer')
    submit('Guardar cambios')
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo guardar')
    expect(screen.getByRole('textbox', { name: 'Nombre' })).toHaveValue('Compras del hogar')
    expect(screen.getByLabelText('Color')).toHaveValue('#112233')
    expect(screen.getByLabelText('Tipo')).toHaveValue('transfer')
    submit('Guardar cambios')
    await screen.findByRole('button', { name: 'Editar Compras del hogar' })
    expect(mocks.toast).toHaveBeenCalledWith('Categoría actualizada')
    const data = mocks.update.mock.calls[1][1] as FormData
    expect(Object.fromEntries(data)).toEqual({ id: 'grocery', name: 'Compras del hogar', type: 'transfer', icon: '🛒', color: '#112233', parentId: 'food' })
    expect(screen.getByRole('button', { name: 'Crear categoría' })).toBeInTheDocument()
  })

  it('crea con la misma relación padre, tipo, color e icono y limpia el formulario al terminar', async () => {
    render(<CategoriesPage />)
    await ready()
    field('Nombre', 'Bono'); field('Tipo', 'income'); field('Color', '#22c55e'); field('Subcategoría de (opcional)', 'salary')
    fireEvent.click(screen.getByRole('button', { name: 'Elegir icono' }))
    fireEvent.click(screen.getByRole('button', { name: 'Finanzas' }))
    fireEvent.click(screen.getByRole('button', { name: '💵' }))
    submit('Crear categoría')
    expect(await screen.findByRole('status')).toHaveTextContent('Categoría creada')
    const data = mocks.create.mock.calls[0][1] as FormData
    expect(Object.fromEntries(data)).toEqual({ name: 'Bono', type: 'income', icon: '💵', color: '#22c55e', parentId: 'salary' })
    expect(screen.getByRole('textbox', { name: 'Nombre' })).toHaveValue('')
    expect(screen.getByLabelText('Tipo')).toHaveValue('expense')
    expect(new FormData(screen.getByRole('button', { name: 'Crear categoría' }).closest('form')!).get('icon')).toBe('')
  })

  it('confirma antes de eliminar y conserva la categoría si se cancela o falla el servidor', async () => {
    mocks.confirm.mockResolvedValueOnce(false)
    mocks.remove.mockResolvedValueOnce({ error: 'No se pudo eliminar' })
    render(<CategoriesPage />)
    fireEvent.click(await screen.findByRole('button', { name: 'Eliminar Alimentación' }))
    await waitFor(() => expect(mocks.confirm).toHaveBeenCalled())
    expect(mocks.remove).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Eliminar Alimentación' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo eliminar')
    expect(screen.getByRole('button', { name: 'Editar Alimentación' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Eliminar Alimentación' }))
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Editar Alimentación' })).not.toBeInTheDocument())
    expect(screen.queryByRole('button', { name: 'Editar Supermercado' })).not.toBeInTheDocument()
    expect(mocks.confirm).toHaveBeenLastCalledWith(expect.objectContaining({ variant: 'danger', description: expect.stringContaining('sus subcategorías') }))
  })

  it('ofrece reintentar una carga fallida y luego muestra las categorías', async () => {
    mocks.failLoad = true
    render(<CategoriesPage />)
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudieron cargar las categorías')
    mocks.failLoad = false
    fireEvent.click(screen.getByRole('button', { name: 'Intentar de nuevo' }))
    await ready()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})
