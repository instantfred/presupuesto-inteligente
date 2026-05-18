import { ReactNode } from 'react'
import Link from 'next/link'
import { Home, PieChart, PlusCircle, Settings, ListPlus, Target } from 'lucide-react'

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-zinc-50 pb-20 md:pb-0">
      <main className="max-w-4xl mx-auto p-4 md:p-8 md:ml-64">
        {children}
      </main>

      {/* Bottom Navigation for Mobile */}
      <nav className="fixed bottom-0 left-0 right-0 bg-white border-t border-zinc-200 flex justify-around items-center h-16 md:hidden z-50 px-2 pb-safe">
        <Link href="/dashboard" className="flex flex-col items-center justify-center w-full h-full text-zinc-500 hover:text-black transition-colors">
          <Home className="h-5 w-5 mb-1" />
          <span className="text-[10px] font-medium">Inicio</span>
        </Link>
        <Link href="/dashboard/transactions" className="flex flex-col items-center justify-center w-full h-full text-zinc-500 hover:text-black transition-colors">
          <ListPlus className="h-5 w-5 mb-1" />
          <span className="text-[10px] font-medium">Movimientos</span>
        </Link>
        
        {/* Floating Action Button Style for adding transaction */}
        <div className="relative -top-5">
          <Link href="/dashboard/transactions/new" className="flex items-center justify-center bg-black text-white h-14 w-14 rounded-full shadow-lg hover:scale-105 transition-transform">
            <PlusCircle className="h-6 w-6" />
          </Link>
        </div>

        <Link href="/dashboard/categories" className="flex flex-col items-center justify-center w-full h-full text-zinc-500 hover:text-black transition-colors">
          <PieChart className="h-5 w-5 mb-1" />
          <span className="text-[10px] font-medium hidden md:block">Categorías</span>
        </Link>
        <Link href="/dashboard/savings" className="flex flex-col items-center justify-center w-full h-full text-zinc-500 hover:text-black transition-colors">
          <Target className="h-5 w-5 mb-1" />
          <span className="text-[10px] font-medium">Ahorros</span>
        </Link>
        <Link href="/dashboard/settings" className="flex flex-col items-center justify-center w-full h-full text-zinc-500 hover:text-black transition-colors">
          <Settings className="h-5 w-5 mb-1" />
          <span className="text-[10px] font-medium">Ajustes</span>
        </Link>
      </nav>

      {/* Side Navigation for Desktop */}
      <nav className="hidden md:flex fixed left-0 top-0 bottom-0 w-64 bg-white border-r flex-col p-4">
        <div className="font-bold text-xl mb-8 flex items-center">
          <PieChart className="mr-2" /> Presupuesto
        </div>
        <div className="flex flex-col space-y-2">
          <Link href="/dashboard" className="flex items-center p-3 rounded-lg hover:bg-zinc-100 text-zinc-700">
            <Home className="h-5 w-5 mr-3" /> Inicio
          </Link>
          <Link href="/dashboard/transactions" className="flex items-center p-3 rounded-lg hover:bg-zinc-100 text-zinc-700">
            <ListPlus className="h-5 w-5 mr-3" /> Movimientos
          </Link>
          <Link href="/dashboard/categories" className="flex items-center p-3 rounded-lg hover:bg-zinc-100 text-zinc-700">
            <PieChart className="h-5 w-5 mr-3" /> Categorías
          </Link>
          <Link href="/dashboard/savings" className="flex items-center p-3 rounded-lg hover:bg-zinc-100 text-zinc-700">
            <Target className="h-5 w-5 mr-3" /> Ahorros
          </Link>
          <Link href="/dashboard/settings" className="flex items-center p-3 rounded-lg hover:bg-zinc-100 text-zinc-700">
            <Settings className="h-5 w-5 mr-3" /> Ajustes
          </Link>
        </div>
      </nav>
      
      {/* Spacer for desktop layout */}
      <div className="hidden md:block md:pl-64">
        {/* Children render within main wrapper above, so we can adjust it via CSS. We'll add md:ml-64 to the body or main */}
      </div>
    </div>
  )
}
