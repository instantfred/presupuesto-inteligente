/** Escapar todas las celdas y neutralizar fórmulas, incluso tras espacios/control. */
export function csvCell(value: string | number | null | undefined): string {
  let cell = String(value ?? '')
  if (/^[\u0000-\u0020]*[=+@-]/.test(cell) || /^[\t\r\n]/.test(cell)) cell = `'${cell}`
  return `"${cell.replace(/"/g, '""')}"`
}

export function serializeCSV(rows: (string | number | null | undefined)[][]): string {
  return '\uFEFF' + rows.map(row => row.map(csvCell).join(',')).join('\r\n')
}
