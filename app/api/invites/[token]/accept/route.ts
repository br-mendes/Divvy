import { invitation } from '@/app/api/_utils/invitations';

export async function POST(_: Request, { params }: { params: { token: string } }) {
  return invitation(params.token, true);
}
