import { invitation } from '@/app/api/_utils/invitations';

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  return invitation(body?.inviteToken ?? body?.token, true);
}
