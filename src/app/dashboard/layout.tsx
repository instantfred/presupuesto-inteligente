import { ReactNode } from 'react'
import { DashboardNav } from '@/components/dashboard-nav'
import { ConfirmProvider } from '@/components/confirm-dialog'
import { ToastProvider } from '@/components/toast'

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return (
    <ConfirmProvider>
      <ToastProvider>
        <div className="min-h-screen bg-background pb-[calc(5rem+env(safe-area-inset-bottom))] md:pb-0 md:pl-56">
          <main className="max-w-6xl mx-auto min-w-0 px-4 pb-6 pt-[calc(4.5rem+env(safe-area-inset-top))] md:p-8 lg:px-10">
            {children}
          </main>
          <DashboardNav />
        </div>
      </ToastProvider>
    </ConfirmProvider>
  )
}
