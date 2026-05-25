/** Safely parse a value that may be string or number (Supabase decimal columns) */
export function parseAmount(val: string | number): number {
  const n = typeof val === 'string' ? parseFloat(val) : val
  return isNaN(n) ? 0 : n
}

export function formatCurrency(amount: number | string, currency: string = 'USD', decimals: number = 2) {
  const numAmount = parseAmount(amount)
  
  // Format based on currency
  const locale = currency === 'CRC' ? 'es-CR' : 'en-US'
  
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: currency,
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals
  }).format(numAmount)
}
