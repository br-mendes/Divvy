export function getURL() {
  // Client: window is source of truth.
  if (typeof window !== 'undefined') {
    return window.location.origin.replace(/\/$/, '');
  }

  // Server: prefer explicit site URL.
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL;
  if (siteUrl) {
    const u = siteUrl.startsWith('http') ? siteUrl : `https://${siteUrl}`;
    return u.replace(/\/$/, '');
  }

  // Vercel provides VERCEL_URL (no scheme).
  const vercelUrl = process.env.VERCEL_URL;
  if (vercelUrl) {
    return `https://${vercelUrl}`.replace(/\/$/, '');
  }

  return 'http://localhost:3000';
}

export function sanitizeNextPath(nextPath?: string | null) {
  const raw = (nextPath ?? '').toString().trim();
  const fallback = '/dashboard';
  if (!raw.startsWith('/') || /[\\\u0000-\u001f\u007f]/.test(raw)) return fallback;
  try {
    const url = new URL(raw, 'https://divvy.invalid');
    if (url.origin !== 'https://divvy.invalid' || raw.startsWith('//') || url.pathname.startsWith('//')) return fallback;
    return url.pathname + url.search + url.hash;
  } catch {
    return fallback;
  }
}
