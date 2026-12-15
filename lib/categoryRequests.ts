// A failed request is never interpreted as an empty category list.
export async function requestCategoryApi(
  url: string, init?: RequestInit, fetcher: typeof fetch = fetch,
): Promise<Record<string, unknown>> {
  let response: Response;
  try {
    response = await fetcher(url, init);
  } catch (error) {
    if (init?.signal?.aborted) throw error;
    throw new Error('Sem conexão. Tente novamente.');
  }
  const data = await response.json().catch(() => null);
  if (!response.ok || data?.ok !== true) {
    throw new Error(typeof data?.error === 'string' ? data.error : 'Não foi possível concluir a solicitação.');
  }
  return data;
}

export async function loadCategoryRows(url: string, signal?: AbortSignal, fetcher: typeof fetch = fetch): Promise<unknown[]> {
  const data = await requestCategoryApi(url, {signal}, fetcher);
  if (!Array.isArray(data.categories)) throw new Error('A resposta de categorias está incompleta.');
  return data.categories;
}
