import { redirect } from 'next/navigation';

export const dynamic = 'force-dynamic';

export default async function DashboardDivvyRedirectPage(props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  redirect(`/groups/${params.id}`);
}
