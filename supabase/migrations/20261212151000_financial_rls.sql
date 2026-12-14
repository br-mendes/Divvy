-- Mirrors the reviewed settings applied in the Divvy dashboard.
-- No grants or permissive policies are introduced.
BEGIN;
SET LOCAL lock_timeout = '5s';
ALTER TABLE IF EXISTS public.recurring_expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.settlement_proposals ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.settlement_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.user_balances ENABLE ROW LEVEL SECURITY;
COMMIT;
