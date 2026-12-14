import GroupPageClient from '@/components/groups/GroupPageClient';

export const dynamic = 'force-dynamic';

export default async function GroupPage(props: { params: Promise<{ divvyId: string }> }) {
  const params = await props.params;
  return <GroupPageClient divvyId={params.divvyId} />;
}
