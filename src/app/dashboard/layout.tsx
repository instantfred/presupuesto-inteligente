import { ReactNode } from 'react'
import { DashboardNav } from '@/components/dashboard-nav'
import { ConfirmProvider } from '@/components/confirm-dialog'
import { ToastProvider } from '@/components/toast'

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return (
    <ConfirmProvider>
      <ToastProvider>
        <div className="min-h-screen bg-background pb-[calc(5rem+env(safe-area-inset-bottom))] md:pb-0">
          <main className="max-w-4xl mx-auto p-4 pt-16 md:pt-8 md:p-8 md:ml-64">
            {children}
          </main>
          <DashboardNav />
        </div>
      </ToastProvider>
    </ConfirmProvider>
  )
}
