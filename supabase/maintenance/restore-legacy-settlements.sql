-- Manual reversal of the empty legacy tables. Use their original owner.
-- Fails without partial recovery if either table is already present.
begin;
set local lock_timeout = '3s';
set local statement_timeout = '15s';

create table public.settlement_proposals (
  id uuid default gen_random_uuid() not null,
  divvy_id uuid,
  created_by uuid,
  title character varying(255) not null,
  description text,
  optimization_algorithm character varying(50) default 'minimum_transactions'::character varying,
  total_amount numeric(10,2),
  transaction_count integer,
  proposed_at timestamp with time zone default now(),
  expires_at timestamp with time zone,
  status character varying(20) default 'pending'::character varying,
  accepted_by uuid[],
  accepted_at timestamp with time zone,
  created_at timestamp with time zone default now(),
  constraint "settlement_proposals_created_by_fkey" FOREIGN KEY (created_by) REFERENCES public.user_profiles(id),
  constraint "settlement_proposals_divvy_id_fkey" FOREIGN KEY (divvy_id) REFERENCES public.divvies(id) ON DELETE CASCADE,
  constraint "settlement_proposals_pkey" PRIMARY KEY (id),
  constraint "settlement_proposals_status_check" CHECK (((status)::text = ANY ((ARRAY['pending'::character varying, 'accepted'::character varying, 'rejected'::character varying, 'expired'::character varying])::text[])))
);
create index idx_settlement_proposals_divvy on public.settlement_proposals using btree (divvy_id);
create index idx_settlement_proposals_status on public.settlement_proposals using btree (status);
alter table public.settlement_proposals enable row level security;
revoke all on table public.settlement_proposals from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger, maintain
  on table public.settlement_proposals to anon, authenticated, service_role;

create table public.settlement_transactions (
  id uuid default gen_random_uuid() not null,
  proposal_id uuid,
  from_user_id uuid,
  to_user_id uuid,
  amount numeric(10,2) not null,
  payment_method_id uuid,
  due_date date,
  status character varying(20) default 'pending'::character varying,
  confirmed_at timestamp with time zone,
  confirmed_by uuid,
  notes text,
  created_at timestamp with time zone default now(),
  constraint "settlement_transactions_confirmed_by_fkey" FOREIGN KEY (confirmed_by) REFERENCES public.user_profiles(id),
  constraint "settlement_transactions_from_user_id_fkey" FOREIGN KEY (from_user_id) REFERENCES public.user_profiles(id),
  constraint "settlement_transactions_payment_method_id_fkey" FOREIGN KEY (payment_method_id) REFERENCES public.payment_methods(id),
  constraint "settlement_transactions_pkey" PRIMARY KEY (id),
  constraint "settlement_transactions_proposal_id_fkey" FOREIGN KEY (proposal_id) REFERENCES public.settlement_proposals(id) ON DELETE CASCADE,
  constraint "settlement_transactions_status_check" CHECK (((status)::text = ANY ((ARRAY['pending'::character varying, 'confirmed'::character varying, 'disputed'::character varying])::text[]))),
  constraint "settlement_transactions_to_user_id_fkey" FOREIGN KEY (to_user_id) REFERENCES public.user_profiles(id)
);
create index idx_settlement_transactions_proposal on public.settlement_transactions using btree (proposal_id);
create index idx_settlement_transactions_status on public.settlement_transactions using btree (status);
alter table public.settlement_transactions enable row level security;
revoke all on table public.settlement_transactions from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger, maintain
  on table public.settlement_transactions to anon, authenticated, service_role;
commit;
