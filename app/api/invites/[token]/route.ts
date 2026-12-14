import { invitation } from '@/app/api/_utils/invitations';

export const dynamic = 'force-dynamic';
export async function GET(_: Request, props: { params: Promise<{ token: string }> }) {
  const params = await props.params;
  return invitation(params.token, false);
}
