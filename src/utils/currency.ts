export function formatCurrency(amount: number | string, currency: string = 'USD', decimals: number = 2) {
  const numAmount = typeof amount === 'string' ? parseFloat(amount) : amount
  
  // Format based on currency
  const locale = currency === 'CRC' ? 'es-CR' : 'en-US'
  
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: currency,
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals
  }).format(numAmount)
}
