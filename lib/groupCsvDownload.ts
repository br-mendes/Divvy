import { expenseCsvHeader } from './expenseCsv';

export class GroupCsvDownloadError extends Error {
  readonly kind:'auth'|'limit';
  constructor(message:string, kind:'auth'|'limit') { super(message); this.kind=kind; }
}

export async function readGroupCsvDownload(url: string, signal: AbortSignal): Promise<Blob | null> {
  try {
    const response = await fetch(url, { cache: 'no-store', signal });
    if (signal.aborted) return null;
    if (response.status === 401) throw new GroupCsvDownloadError('Sua sessão terminou. Entre novamente para exportar.', 'auth');
    if (response.status === 413) throw new GroupCsvDownloadError('Há muitas despesas nesse intervalo. Escolha um período menor para exportar.', 'limit');
    if (!response.ok) {
      const body = await response.json().catch(() => null);
      throw new Error(typeof body?.message === 'string' && body.message.trim()
        ? body.message : 'Não foi possível exportar as despesas.');
    }
    if (response.status !== 200 || response.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase() !== 'text/csv') {
      throw new Error('O servidor não retornou o arquivo CSV.');
    }
    const blob = await response.blob();
    if (signal.aborted) return null;
    if (blob.size === 0 || blob.size > 4 * 1024 * 1024) throw new Error('O servidor não retornou o arquivo CSV completo.');
    const bytes = await blob.arrayBuffer();
    if (signal.aborted) return null;
    let text: string;
    try { text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes); }
    catch { throw new Error('O arquivo CSV possui codificação inválida.'); }
    if (!text.startsWith(expenseCsvHeader) || !text.endsWith('\r\n')) {
      throw new Error('O servidor não retornou o arquivo CSV completo.');
    }
    return blob;
  } catch (error) {
    if (signal.aborted) return null;
    if (error instanceof TypeError) throw new Error('Falha de conexão ao exportar. Tente novamente.');
    throw error;
  }
}
