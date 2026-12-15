import { redirect } from 'next/navigation';
import { groupDetailLocation, type GroupRouteSearch } from '@/lib/groupsIndexRoute';

export default async function GroupDetailRedirect({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<GroupRouteSearch>;
}) {
  const [{ id }, search] = await Promise.all([params, searchParams]);
  redirect(groupDetailLocation(id, search));
}
