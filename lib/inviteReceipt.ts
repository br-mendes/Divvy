const invitation = /^\/invite\/[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

export function inviteReceipt(status: number, body: unknown) {
  const data = body && typeof body === 'object' ? body as Record<string, unknown> : null;
  if (status >= 200 && status < 300 && data?.ok === true &&
      typeof data.inviteLink === 'string' && data.inviteLink.length === 44 && invitation.test(data.inviteLink)) {
    return { kind: 'confirmed', path: data.inviteLink } as const;
  }
  if (data?.ok === false) {
    if (status === 400) return { kind: 'rejected', message: 'Confira o e-mail do convidado.' } as const;
    if (status === 401) return { kind: 'rejected', message: 'Sua sessão expirou. Entre novamente.' } as const;
    if (status === 403) return { kind: 'rejected', message: 'Somente administradores podem gerar convites.' } as const;
  }
  return { kind: 'uncertain' } as const;
}
