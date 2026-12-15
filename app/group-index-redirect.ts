import { redirect } from 'next/navigation';
import { groupsIndexLocation, type GroupRouteSearch } from '@/lib/groupsIndexRoute';

export default async function GroupIndexRedirect({ searchParams }: { searchParams: Promise<GroupRouteSearch> }) {
  redirect(groupsIndexLocation(await searchParams));
}
