import { NextResponse } from 'next/server';
import { expenseClient } from '@/lib/supabase/server';
import { uuid } from '@/app/api/_utils/invitations';
import { failure } from '@/app/api/_utils/expenses';

export async function POST(req: Request) {
  const db = await expenseClient();
  const { data: { user } } = await db.auth.getUser();
  if (!user) return failure(401, 'Entre novamente.');
  const body = await req.json().catch(() => null);
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
  if (!uuid(body?.divvyId) || !/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(email) || email.length > 254) return failure(400, 'Confira o grupo e o e-mail.');
  const { data, error } = await db.rpc('divvy_invite', { p_group: body.divvyId, p_email: email });
  if (error?.code === '42501') return failure(403, 'Somente administradores podem gerar convites.');
  if (error?.code === '22023') return failure(400, 'Confira o e-mail.');
  if (error || !uuid(data)) return failure(503, 'Não foi possível gerar o convite.');
  let emailAccepted = false;
  try {
    const key = process.env.MAILJET_API_KEY;
    const secret = process.env.MAILJET_SECRET_KEY;
    if (key && secret) {
      const response = await fetch('https://api.mailjet.com/v3.1/send', {
        method: 'POST',
        redirect: 'error',
        signal: AbortSignal.timeout(10000),
        headers: {
          Authorization: 'Basic ' + Buffer.from(key + ':' + secret).toString('base64'),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ Messages: [{
          From: { Email: 'noreply@divvyapp.online', Name: 'DivvyApp' },
          To: [{ Email: email }],
          Subject: 'Convite para entrar em um grupo do Divvy',
          TextPart: 'Para entrar no grupo, acesse https://divvyapp.online/invite/' + data +
            '\n\nEntre com o e-mail convidado em até sete dias. Se não reconhecer o convite, ignore esta mensagem.',
          TrackClicks: 'disabled',
          TrackOpens: 'disabled',
        }] }),
      });
      if (response.ok) {
        const message = (await response.json())?.Messages?.[0];
        emailAccepted = message?.Status === 'success' && Boolean(message.To?.[0]?.MessageUUID);
      }
    }
  } catch { /* Preserve manual sharing if the provider is unavailable. */ }
  return NextResponse.json({ ok: true, emailAccepted, inviteLink: '/invite/' + data }, { headers: { 'Cache-Control': 'no-store' } });
}
