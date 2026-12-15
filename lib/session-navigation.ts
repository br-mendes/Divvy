const authenticatedSections = ['/dashboard', '/groups', '/profile', '/divvy', '/admin'];

export function showSessionLogout(pathname: string | null, signedIn: boolean, loading: boolean): boolean {
  return signedIn && !loading && pathname !== null
    && authenticatedSections.some(section => pathname === section || pathname.startsWith(section + '/'));
}
