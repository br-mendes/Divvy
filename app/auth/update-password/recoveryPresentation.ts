export function passwordIssue(password: string, confirmation: string) {
  if (!password.trim()) return 'missing';
  if (password !== confirmation) return 'mismatch';
  return null;
}

export function recoveryUpdateIssue(error: unknown): 'session' | 'same' | 'weak' | 'limit' | 'unknown' {
  if (!error || typeof error !== 'object') return 'unknown';
  if ('name' in error && error.name === 'AuthSessionMissingError') return 'session';
  if (!('code' in error)) return 'unknown';
  switch (error.code) {
    case 'session_not_found':
    case 'session_expired':
    case 'refresh_token_not_found':
    case 'reauthentication_needed':
      return 'session';
    case 'weak_password':
      return 'weak';
    case 'same_password':
      return 'same';
    case 'over_request_rate_limit':
      return 'limit';
    default:
      return 'unknown';
  }
}
