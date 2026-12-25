import { NextResponse } from 'next/server';
import { expenseClient } from '@/lib/supabase/server';
import { uuid, inviteFailure, inviteHeaders, inviteObject, inviteAuthUnavailable } from '@/app/api/_utils/invitations';

export async function POST(req: Request) {
  try {
    const db = await expenseClient();
    const { data: { user }, error:authError } = await db.auth.getUser();
    if (authError && (user || inviteAuthUnavailable(authError))) return inviteFailure(503,'Não foi possível confirmar a sessão.');
    if (!user) return inviteFailure(401, 'Entre novamente.');
    const body = await req.json().catch(() => null);
    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
    if (!uuid(body?.divvyId) || !/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(email) || email.length > 254) {
      return inviteFailure(400, 'Confira o grupo e o e-mail.');
    }
    const group = body.divvyId.toLowerCase();
    const { data, error } = await db.rpc('divvy_issue_invite_receipt', {p_group:group,p_email:email});
    if (error?.code === '42501') return inviteFailure(403, 'Somente administradores podem gerar convites.');
    if (error?.code === '22023') return inviteFailure(400, 'Confira o e-mail.');
    if (error?.code === '55P03') return inviteFailure(409, 'O grupo está sendo atualizado. Revise o convite e tente novamente.');
    if (error || !inviteObject(data) || !uuid(data.token) || data.divvyId !== group || data.userId !== user.id || data.email !== email) {
      return inviteFailure(503, 'Não foi possível confirmar a criação do convite.');
    }
    const token = data.token.toLowerCase();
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
            TextPart: 'Para entrar no grupo, acesse https://divvyapp.online/invite/' + token +
              '\n\nEntre com o e-mail convidado em até sete dias. Se não reconhecer o convite, ignore esta mensagem.',
            TrackClicks: 'disabled',
            TrackOpens: 'disabled',
          }] }),
        });
        if (response.status === 200) {
          const messages = (await response.json())?.Messages;
          const message = Array.isArray(messages) && messages.length === 1 ? messages[0] : null;
          const recipient = Array.isArray(message?.To) && message.To.length === 1 ? message.To[0] : null;
          const noOtherRecipients = ['Cc','Bcc'].every(key => message?.[key] === undefined ||
            (Array.isArray(message[key]) && message[key].length === 0));
          emailAccepted = message?.Status === 'success' && noOtherRecipients &&
            (message.Errors === undefined || (Array.isArray(message.Errors) && message.Errors.length === 0)) &&
            typeof recipient?.Email === 'string' && recipient.Email.toLowerCase() === email &&
            typeof recipient.MessageUUID === 'string' && !!recipient.MessageUUID.trim();
        }
      }
    } catch { /* The link exists; a lost provider response must not trigger a resend. */ }
    return NextResponse.json({ok:true,divvyId:group,email,emailAccepted,inviteLink:'/invite/'+token}, {headers:inviteHeaders});
  } catch {
    return inviteFailure(503, 'Não foi possível confirmar a criação do convite.');
  }
}
