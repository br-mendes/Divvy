export async function readGroupCsvDownload(url: string, signal: AbortSignal): Promise<Blob | null> {
  try {
    const response = await fetch(url, { cache: 'no-store', signal });
    if (signal.aborted) return null;
    if (response.status === 401) throw new Error('Entre novamente para exportar as despesas.');
    if (!response.ok) {
      const body = await response.json().catch(() => null);
      throw new Error(typeof body?.message === 'string' && body.message.trim()
        ? body.message : 'Não foi possível exportar as despesas.');
    }
    if (response.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase() !== 'text/csv') {
      throw new Error('O servidor não retornou o arquivo CSV.');
    }
    const blob = await response.blob();
    return signal.aborted ? null : blob;
  } catch (error) {
    if (signal.aborted) return null;
    if (error instanceof TypeError) throw new Error('Falha de conexão ao exportar. Tente novamente.');
    throw error;
  }
}
