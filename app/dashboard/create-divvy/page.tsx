import CreateDivvyClient from './CreateDivvyClient';

export const dynamic = 'force-dynamic';

export default function CreateDivvyPage() {
  return <CreateDivvyClient recurringRules={process.env.DIVVY_RECURRING_RULES_ENABLED === '1'} />;
}
