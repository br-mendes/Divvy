import GroupPageClient from '@/components/groups/GroupPageClient';

export const dynamic = 'force-dynamic';

export default async function GroupPage(props: { params: Promise<{ divvyId: string }> }) {
  const params = await props.params;
  return <GroupPageClient key={params.divvyId} divvyId={params.divvyId} recurringRules={process.env.DIVVY_RECURRING_RULES_ENABLED==='1'} recurring={process.env.DIVVY_RECURRING_ENABLED === '1'} settlementLedger={process.env.DIVVY_SETTLEMENT_LEDGER_ENABLED === '1'} />;
}
