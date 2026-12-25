import { invitation, inviteFailure } from '@/app/api/_utils/invitations';

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  if (body?.inviteToken !== undefined && body?.token !== undefined && body.inviteToken !== body.token) {
    return inviteFailure(400, 'Link de convite inválido.');
  }
  // Older clients submit only a token; the SQL still binds it to the session.
  return invitation(body?.inviteToken ?? body?.token, true, body?.divvyId);
}
