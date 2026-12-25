// Vercel previews are never allowed to inherit the production provider.
const productionSupabaseHost = 'jpgifiumxqzbroejhudc.supabase.co';
const previewError = 'Homologação bloqueada: confirme o ambiente isolado de teste antes de criar a prévia.';

function httpsOrigin(value) {
  if (typeof value !== 'string' || !/^https:\/\/[a-z0-9.-]+$/.test(value)) return null;
  try {
    const url = new URL(value);
    return url.origin === value ? url : null;
  } catch { return null; }
}

export function assertPreviewIsolation(env) {
  if (env.VERCEL_ENV !== 'preview') return false;
  const supabase = httpsOrigin(env.NEXT_PUBLIC_SUPABASE_URL);
  const site = httpsOrigin(env.NEXT_PUBLIC_SITE_URL);
  const allowedSite = site && [env.VERCEL_URL, env.VERCEL_BRANCH_URL].includes(site.hostname);
  const publicKey = env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY;
  const forbiddenMail = ['MAILJET_API_KEY','MAILJET_SECRET_KEY','RESEND_API_KEY',
    'NEXT_PUBLIC_MAILJET_API_KEY','NEXT_PUBLIC_MAILJET_SECRET_KEY','NEXT_PUBLIC_RESEND_API_KEY'];
  if (env.DIVVY_PREVIEW_ISOLATED !== '1'
      || !supabase || !/^[a-z0-9]{20}\.supabase\.co$/.test(supabase.hostname)
      || supabase.hostname === productionSupabaseHost
      || env.DIVVY_PREVIEW_SUPABASE_URL !== supabase.origin
      || (env.SUPABASE_URL && env.SUPABASE_URL !== supabase.origin)
      || typeof publicKey !== 'string' || !publicKey || publicKey.trim() !== publicKey || env.DIVVY_PREVIEW_SUPABASE_ANON_KEY !== publicKey
      || (env.SUPABASE_ANON_KEY && env.SUPABASE_ANON_KEY !== publicKey)
      || !site || !/^[a-z0-9-]+\.vercel\.app$/.test(site.hostname) || !allowedSite
      || env.NEXT_PUBLIC_APP_URL !== site.origin
      || (env.NEXT_PUBLIC_SITEURL && env.NEXT_PUBLIC_SITEURL !== site.origin)
      || forbiddenMail.some(key => Boolean(env[key]))
      || (serviceKey && (typeof serviceKey !== 'string' || serviceKey.trim() !== serviceKey || env.DIVVY_PREVIEW_SERVICE_ROLE_KEY !== serviceKey))) {
    throw new Error(previewError);
  }
  return true;
}
