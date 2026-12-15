import { sanitizeNextPath } from '../../../lib/getURL';

export function readAuthDestination(params: URLSearchParams): string | null {
  const value = params.get('redirect') || params.get('next');
  return value ? sanitizeNextPath(value) : null;
}

export function authSwitchHref(path: '/auth/login' | '/auth/signup', destination: string | null) {
  if (!destination) return path;
  return path + '?' + new URLSearchParams({ redirect: sanitizeNextPath(destination) }).toString();
}
