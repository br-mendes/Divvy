import { invitation } from '@/app/api/_utils/invitations';

export async function POST(_: Request, props: { params: Promise<{ token: string }> }) {
  const params = await props.params;
  return invitation(params.token, true);
}
