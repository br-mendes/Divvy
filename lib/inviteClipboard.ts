export async function copyInviteLink(link: string, clipboard?: Pick<Clipboard, 'writeText'>): Promise<boolean> {
  if (!link || !clipboard) return false;
  try {
    await clipboard.writeText(link);
    return true;
  } catch {
    return false;
  }
}
