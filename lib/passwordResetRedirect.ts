const productionRedirect = 'https://divvyapp.online/auth/update-password';

export function passwordResetRedirect(preview: boolean, enabled: boolean, origin: string, configuredOrigin?: string) {
  if (!preview) return productionRedirect;
  // No fallback to production in a preview, including direct deployment URLs
  // other than the configured/allowlisted preview origin.
  if (!enabled || origin !== configuredOrigin || !/^https:\/\/[a-z0-9-]+\.vercel\.app$/.test(origin)) return null;
  return origin + '/auth/update-password';
}
