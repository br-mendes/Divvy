import { getAppUrl, sendWithResend } from '@/lib/email/resend';

export async function sendRemovalRequestEmail(args: {
  to: string[];
  groupName: string;
  requesterEmail: string;
  targetEmail: string;
  groupId: string;
}) {
  const { to, groupName, requesterEmail, targetEmail, groupId } = args;

  const subject = `Divvy: aprovação para remover membro em "${groupName}"`;
  const link = `${getAppUrl().replace(/\/$/, '')}/groups/${groupId}?tab=requests`;

  const text =
`Olá!

${requesterEmail} solicitou remover ${targetEmail} do grupo "${groupName}".

Abra para aprovar/rejeitar:
${link}
`;

  const recipients = [...new Set(to.map(address => address.trim()).filter(Boolean))];
  if (!recipients.length) throw new Error('Nenhum destinatário de e-mail informado.');

  // Do not expose the list of recipients to other group members.
  for (const address of recipients) {
    await sendWithResend({ to: address, subject, text });
  }
}
