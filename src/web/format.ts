import type { Currency } from '../shared/types'

// Cents as people read them, with the currency's symbol: 12850 EUR → €128.50
export function formatMoney(amountCents: number, currency: Currency) {
  return new Intl.NumberFormat('en-GB', { style: 'currency', currency }).format(amountCents / 100)
}

export function formatDate(iso: string) {
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).format(
    new Date(iso)
  )
}
