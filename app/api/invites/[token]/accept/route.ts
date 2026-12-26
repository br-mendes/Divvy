import { invitation } from '@/app/api/_utils/invitations';

export async function POST(req: Request, props: { params: Promise<{ token: string }> }) {
  const params = await props.params;
  const body = await req.json().catch(() => null);
  return invitation(params.token, true, body?.divvyId, true);
}
