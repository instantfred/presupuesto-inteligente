/** No asumir que PostgREST devuelve todas las filas ni que su límite es 1000. */
export async function fetchAllRows<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>) {
  const data: T[] = []
  for (;;) {
    const result = await page(data.length, data.length + 499)
    if (result.error) throw result.error
    if (!result.data?.length) return { data, error: null }
    data.push(...result.data)
  }
}
