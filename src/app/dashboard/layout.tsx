import { ReactNode } from 'react'
import { Instrument_Serif } from 'next/font/google'
import { DashboardNav } from '@/components/dashboard-nav'
import { ConfirmProvider } from '@/components/confirm-dialog'
import { ToastProvider } from '@/components/toast'
import './summary.css'
import './sections.css'

const instrumentSerif = Instrument_Serif({
  variable: '--font-summary-display',
  subsets: ['latin'],
  weight: '400',
  display: 'swap',
  preload: false,
})

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return (
    <ConfirmProvider>
      <ToastProvider>
        <div className={`${instrumentSerif.variable} dashboard-shell min-h-screen bg-background pb-[calc(5rem+env(safe-area-inset-bottom))] md:pb-0 md:pl-56`}>
          <main className="dashboard-content max-w-6xl mx-auto min-w-0 px-4 pb-6 pt-[calc(4.5rem+env(safe-area-inset-top))] md:p-8 lg:px-10">
            {children}
          </main>
          <DashboardNav />
        </div>
      </ToastProvider>
    </ConfirmProvider>
  )
}
