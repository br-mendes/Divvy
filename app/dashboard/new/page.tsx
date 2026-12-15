import { redirect } from 'next/navigation';
import { groupCreationLocation } from '../create-divvy/groupCreationDraft';

export const dynamic = 'force-dynamic';

export default async function LegacyNewGroup({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  redirect(groupCreationLocation(await searchParams));
}
