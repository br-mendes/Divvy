import DashboardClient from './DashboardClient';

export const dynamic = 'force-dynamic';

export default function DashboardPage() {
  // Protecao agora e 100% pelo middleware (server).
  return <DashboardClient monthly={process.env.DIVVY_RECURRING_RULES_ENABLED==='1'&&process.env.DIVVY_SETTLEMENT_LEDGER_ENABLED==='1'} />;
}
