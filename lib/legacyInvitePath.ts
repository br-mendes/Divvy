export function legacyInvitePath(token: string): string | null {
  return token.length === 36 && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(token)
    ? '/invite/' + encodeURIComponent(token) : null;
}

// Preserve only an actual invitation across the email-confirmation callback.
export function inviteSignupCallback(nextPath: string | null | undefined, origin: string): string | undefined {
  if (!nextPath?.startsWith('/invite/')) return undefined;
  const path = legacyInvitePath(nextPath.slice('/invite/'.length));
  return path ? origin + '/auth/callback?next=' + encodeURIComponent(path) : undefined;
}
