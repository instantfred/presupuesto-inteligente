import { describe, expect, it, vi } from 'vitest'
import { money, date, budgetInput, transactionInput } from '@/utils/validation'
import { csvCell, serializeCSV } from '@/utils/csv'
import { fetchAllRows } from '@/utils/fetch-all-rows'

describe('Entradas financieras no confiables', () => {
  it.each(['100basura','1e2','0x10','Infinity','NaN','-1','0','1.001','10000000000','1,000',''])('rechaza monto %s', value => {
    expect(() => money(value)).toThrow()
  })
  it('acepta montos decimales exactos y cero solo en asignaciones', () => {
    expect(money('9999999999.99')).toBe(9999999999.99)
    expect(money('0',true)).toBe(0)
    expect(() => money(new File(['1'], 'monto'))).toThrow()
  })
  it.each(['2026-02-29','2026-02-30','2026-13-01','2026-1-1','0000-01-01'])('rechaza fecha %s', value => expect(() => date(value)).toThrow())
  it('rechaza períodos invertidos', () => expect(() => budgetInput('Mes','monthly','2026-02-01','2026-01-01')).toThrow())
  it('rechaza un archivo usado como detalle de un movimiento', () => {
    const form = new FormData()
    for (const [key,value] of Object.entries({ amount:'10',categoryId:'30000000-0000-0000-0000-000000000001',budgetId:'20000000-0000-0000-0000-000000000001',date:'2026-01-01',type:'expense' })) form.set(key,value)
    form.set('detail', new File(['x'],'detalle'))
    expect(() => transactionInput(form)).toThrow()
  })
})

describe('CSV seguro', () => {
  it.each(['=1+1','+SUM(A1)','-1+2','@SUM(A1)','  =1+1','\t=1+1','\r=1+1'])('neutraliza fórmula %s', value => {
    expect(csvCell(value)).toBe(`"'${value}"`)
  })
  it('escapa comillas de cualquier columna y conserva saltos dentro de celdas', () => {
    expect(serializeCSV([['Nombre','Detalle'],['A "B"','línea 1\nlínea 2']])).toBe('\uFEFF"Nombre","Detalle"\r\n"A ""B""","línea 1\nlínea 2"')
  })
})

describe('Lecturas paginadas', () => {
  it('continúa aunque el servidor imponga un límite inferior al solicitado', async () => {
    const source = Array.from({length: 1201},(_,id)=>({id}))
    const page = vi.fn((from:number) => Promise.resolve({ data: source.slice(from,from+200),error:null }))
    const result = await fetchAllRows(page)
    expect(result.data).toEqual(source)
    expect(page).toHaveBeenCalledTimes(8)
  })
  it('falla si una página intermedia falla, sin devolver totales parciales', async () => {
    const page = vi.fn().mockResolvedValueOnce({data:[1],error:null}).mockResolvedValueOnce({data:null,error:new Error('offline')})
    await expect(fetchAllRows(page)).rejects.toThrow('offline')
  })
})
