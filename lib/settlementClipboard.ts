export function settlementClipboardText(period: string, disclaimer: string, transferLines: readonly string[]) {
  return ['Sugestão de liquidação · ' + period, disclaimer, ...transferLines].join('\n');
}

export async function tryCopySettlement(text: string, clipboard?: Pick<Clipboard, 'writeText'>): Promise<boolean> {
  if (!clipboard) return false;
  try {
    await clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
