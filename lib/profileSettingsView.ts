export const PROFILE_NAME_LIMIT = 120;

export function profileNameDraft(raw: string, saved: string) {
  const value = raw.trim();
  const length = Array.from(value).length;
  const error = !value ? 'Informe um nome ou apelido para salvar.'
    : /[\p{Cc}\u202a-\u202e\u2066-\u2069]/u.test(value) || !/[^\p{Cf}\p{Z}\p{M}]/u.test(value)
      ? 'Digite um nome com caracteres visíveis, sem comandos de formatação.'
      : length > PROFILE_NAME_LIMIT ? `Use até ${PROFILE_NAME_LIMIT} caracteres.` : null;
  return { value, length, error, changed: value !== saved, hasDraft: raw !== saved };
}

export type ProfileNameExitMode = 'clear'|'draft'|'working'|'unconfirmed';

export function profileNameExitMode(
  draft:ReturnType<typeof profileNameDraft>, writing:boolean, checking:boolean, pending:boolean,
):ProfileNameExitMode {
  if (writing||checking) return 'working';
  if (pending) return 'unconfirmed';
  return draft.changed ? 'draft' : 'clear';
}

type ProfileVisibleRow = { id: string; displayname: string | null; fullname: string | null; avatarurl?: string | null };

/** Accept an absent row, but never a malformed SDK row or a different account. */
export function validProfileVisibleRow(row: unknown, userId: string, includeAvatar = false): row is ProfileVisibleRow | null {
  if (row === null) return true;
  if (typeof row !== 'object' || !row || Array.isArray(row) || !('id' in row) || row.id !== userId) return false;
  const nullableText = (key: string) => key in row && (typeof (row as Record<string, unknown>)[key] === 'string' || (row as Record<string, unknown>)[key] === null);
  return nullableText('displayname') && nullableText('fullname') && (!includeAvatar || nullableText('avatarurl'));
}

/** Keep the same visible baseline on initial load and after an uncertain save. */
export function profileVisibleName(
  row: { displayname?: unknown; fullname?: unknown } | null | undefined,
  authFallback: unknown,
): string {
  for (const raw of [row?.displayname, row?.fullname, authFallback]) {
    if (typeof raw === 'string' && raw.trim()) return raw.trim();
  }
  return '';
}

export function profileNameReceipt(
  row: unknown, userId: string, submittedName: string,
): 'confirmed' | 'different' | 'invalid' {
  if (row === null) return 'different';
  if (typeof row !== 'object' || !row || !('id' in row) || row.id !== userId
      || !('displayname' in row) || (typeof row.displayname !== 'string' && row.displayname !== null)) return 'invalid';
  return row.displayname === submittedName ? 'confirmed' : 'different';
}

/** Use only the Auth response (never user_metadata or profile fields). Don't display raw provider names. */
export function profileSignInMethods(user: {
  identities?: { provider?: string }[];
  app_metadata?: { providers?: unknown; provider?: unknown };
}): Array<'Google' | 'E-mail'> {
  const providers = new Set<unknown>();
  const linked = user.identities;
  if (Array.isArray(linked)) {
    for (const identity of linked) providers.add(identity?.provider);
  } else {
    if (Array.isArray(user.app_metadata?.providers)) {
      for (const provider of user.app_metadata.providers) providers.add(provider);
    }
    providers.add(user.app_metadata?.provider);
  }
  return [
    ...(providers.has('google') ? ['Google' as const] : []),
    ...(providers.has('email') ? ['E-mail' as const] : []),
  ];
}
