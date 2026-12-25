import { listRequests } from '@/app/api/_utils/requestListing';

export const dynamic = 'force-dynamic';

export async function GET(_req: Request, ctx: { params: Promise<{ divvyId: string }> }) {
  return listRequests((await ctx.params).divvyId, false);
}
