export function legacyInvitePath(token: string): string | null {
  return token.length === 36 && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(token)
    ? '/invite/' + encodeURIComponent(token) : null;
}
