import { redirect } from 'next/navigation'

/**
 * El detalle del presupuesto pasó a ser la página de Sobres. Esta ruta se
 * queda como redirección para no romper enlaces guardados ni el acceso
 * directo de la PWA.
 */
export default async function BudgetDetailRedirect({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  redirect(`/dashboard/envelopes?budget=${id}`)
}
