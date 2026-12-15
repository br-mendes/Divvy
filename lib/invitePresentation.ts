export function normalizeInviteRecipient(value: string): string | null {
  const email = value.trim().toLowerCase();
  return email.length <= 254 && /^[^@\s]+@[^@\s]+[.][^@\s]+$/.test(email) ? email : null;
}

export function inviteShareMessage(groupName: string, link: string): string {
  return `Convite para o grupo “${groupName}” no Divvy: ${link}\nAbra com a conta de e-mail confirmada para a qual o convite foi criado.`;
}
