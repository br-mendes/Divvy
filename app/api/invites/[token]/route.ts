import { invitation } from '@/app/api/_utils/invitations';

export const dynamic = 'force-dynamic';
export async function GET(_: Request, { params }: { params: { token: string } }) {
  return invitation(params.token, false);
}
