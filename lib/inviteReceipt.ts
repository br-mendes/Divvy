const invitation = /^\/invite\/[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

export function inviteReceipt(status: number, body: unknown, group: string, email: string) {
  const data = body && typeof body === 'object' ? body as Record<string, unknown> : null;
  if (status === 200 && data?.ok === true && data.divvyId === group.toLowerCase() &&
      data.email === email && typeof data.emailAccepted === 'boolean' &&
      typeof data.inviteLink === 'string' && data.inviteLink.length === 44 && invitation.test(data.inviteLink)) {
    return { kind: 'confirmed', path: data.inviteLink, emailAccepted:data.emailAccepted } as const;
  }
  if (data?.ok === false) {
    if (status === 400) return { kind: 'rejected', message: 'Confira o grupo e o e-mail do convidado.' } as const;
    if (status === 401) return { kind: 'rejected', message: 'Sua sessão expirou. Entre novamente.' } as const;
    if (status === 403) return { kind: 'rejected', message: 'Somente administradores podem gerar convites.' } as const;
    if (status === 409) return { kind: 'rejected', message: 'O grupo está sendo atualizado. Revise o convite e tente novamente.' } as const;
  }
  return { kind: 'uncertain' } as const;
}
