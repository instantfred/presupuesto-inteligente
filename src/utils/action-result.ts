import type { TransactionFeedback } from '@/utils/envelope-feedback'

export type ActionResult = {
  error?: string
  success?: boolean | string
  feedback?: TransactionFeedback
  envelopeCount?: number
}
