import 'server-only';
import { Resend } from 'resend';

function pickFirst(...values: Array<string | undefined | null>) {
  for (const v of values) {
    const s = (v ?? '').toString().trim();
    if (s) return s;
  }
  return '';
}

export function getAppUrl() {
  // Prefer explicit public URLs
  const explicit = pickFirst(
    process.env.NEXT_PUBLIC_APP_URL,
    process.env.NEXT_PUBLIC_SITE_URL,
    process.env.NEXT_PUBLIC_SITEURL
  );

  if (explicit) return explicit;

  // Vercel runtime URL
  const vercelUrl = pickFirst(process.env.VERCEL_URL);
  if (vercelUrl) return `https://${vercelUrl}`;

  return 'http://localhost:3000';
}

export function getFromEmail() {
  // Try multiple env names for compatibility
  const from = pickFirst(
    process.env.RESEND_FROM,
    process.env.RESEND_FROM_EMAIL,
    process.env.NEXT_PUBLIC_RESEND_FROM_EMAIL,
    process.env.NEXT_PUBLIC_RESEND_FROM,
    process.env.FROM_EMAIL,
    process.env.EMAIL_FROM
  );

  return from || 'Divvy <no-reply@divvy.local>';
}

export function getResendClient() {
  const key = pickFirst(process.env.RESEND_API_KEY);
  if (!key) return null;
  return new Resend(key);
}

// The provider acknowledging a message is not proof of delivery.
export async function sendWithResend(message: {
  to: string;
  subject: string;
  text: string;
}): Promise<string> {
  const client = getResendClient();
  if (!client) throw new Error('Envio de e-mail não configurado.');

  let result: Awaited<ReturnType<typeof client.emails.send>>;
  try {
    result = await client.emails.send({ ...message, from: getFromEmail() });
  } catch {
    throw new Error('Não foi possível confirmar o envio do e-mail.');
  }
  if (result.error || !result.data?.id) {
    // Provider errors may include private addresses or configuration.
    throw new Error('Não foi possível confirmar o envio do e-mail.');
  }
  return result.data.id;
}
