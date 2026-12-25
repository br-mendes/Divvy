\set ON_ERROR_STOP on
\if :{?phase}
\else
\set phase invalid
\endif

-- Metadata-only gate for candidate 46bab66b6caa8d7b057ca6e952f7b30952feca6e.
-- Run by psql with phase=before or phase=after. No application records, Auth
-- users, tokens, object metadata/paths, financial rows or provider secrets read.
begin transaction isolation level repeatable read read only;
set local search_path = pg_catalog;
set local statement_timeout = '30s';
set local lock_timeout = '3s';
select set_config('divvy.preflight_phase', :'phase', true) as _phase \gset

do $preflight$
declare
  phase text := current_setting('divvy.preflight_phase');
  issues text[] := array[]::text[];
  spec record;
  rel regclass;
  proc regprocedure;
  acl_role text;
  db_oid oid := (select oid from pg_database where datname=current_database());
  authenticator_oid oid;
  configured text;
  exposed text[];
  coltype text;
  found_shape boolean;
  auth_oid oid;
  schema_oid oid;
  n int;
begin
  if phase not in ('before','after') then
    raise exception 'Informe phase=before ou phase=after';
  end if;
  if current_setting('server_version_num')::integer<150000 then
    issues:=array_append(issues,'PostgreSQL anterior a 15: compatibilidade não demonstrada');
  end if;
  if exists(select 1 from unnest(array['anon','authenticated','service_role','authenticator']) r(name)
      where not exists(select 1 from pg_roles where rolname=r.name)) then
    raise exception 'Papéis Supabase necessários não encontrados';
  end if;
  select oid into authenticator_oid from pg_roles where rolname='authenticator';
  select oid into auth_oid from pg_roles where rolname='authenticated';
  if exists(select 1 from pg_roles where rolname in ('anon','authenticated','authenticator')
      and (rolsuper or rolbypassrls)) then
    issues:=array_append(issues,'Papéis cliente/authenticator podem ignorar RLS');
  end if;
  if not pg_has_role('authenticator','anon','MEMBER') or not pg_has_role('authenticator','authenticated','MEMBER') then
    issues:=array_append(issues,'Auth/PostgREST sem vínculo com papéis cliente');
  end if;

  -- Read the actual authenticator/database role setting, not the operator's
  -- session GUC. A missing setting means the Data API's runtime configuration
  -- still needs independently verified evidence; never silently assume public.
  select substring(cfg from length('pgrst.db_schemas=')+1) into configured
  from pg_db_role_setting s cross join lateral unnest(s.setconfig) cfg
  where s.setrole in (0,authenticator_oid) and s.setdatabase in (0,db_oid)
    and cfg like 'pgrst.db_schemas=%'
  order by (s.setrole=authenticator_oid) desc,(s.setdatabase=db_oid) desc limit 1;
  if configured is null or trim(configured)='' then
    issues:=array_append(issues,'Exposição PostgREST não verificável em pg_db_role_setting (verificar no painel/Data API)');
  else
    select array_agg(trim(x,'" ')) into exposed from unnest(string_to_array(configured,',')) x;
    if not ('public'=any(exposed)) or exists(select 1 from unnest(exposed) x
        where x in ('auth','storage','vault') or x like 'divvy%private' or x='') then
      issues:=array_append(issues,'Schema público ausente ou schema protegido exposto no Data API');
    end if;
  end if;
  if has_schema_privilege('authenticated','public','CREATE') or has_schema_privilege('anon','public','CREATE') then
    issues:=array_append(issues,'Papel cliente pode criar objetos no schema public');
  end if;
  if to_regprocedure('auth.uid()') is null or not exists(select 1 from pg_proc
      where oid=to_regprocedure('auth.uid()') and prorettype='uuid'::regtype) then
    issues:=array_append(issues,'Função de identidade auth.uid() → UUID ausente');
  end if;

  -- No alternate exposed ledger can be silently ignored by the history,
  -- closure or archive rules. Review retired objects separately; no drops.
  for spec in select unnest(array['recurring_expenses','settlement_proposals','settlement_transactions',
      'user_balances','requests','broadcastmessages','categories','periods']) as name loop
    if to_regclass('public.'||spec.name) is not null then
      issues:=array_append(issues,'Relação legada precisa revisão: public.'||spec.name);
    end if;
  end loop;

  -- Check exact columns in canonical tables used by the actual migrations
  -- and committed application routes. Timestamp metadata may be civil or TZ;
  -- expense/period civil dates must be DATE for the existing locking/storage
  -- BETWEEN logic, even though the new snapshots alone support civil timestamps.
  for spec in select * from (values
    ('public.divvies','id','uuid'),('public.divvies','creatorid','uuid'),
    ('public.divvies','name','text'),('public.divvies','description','text'),('public.divvies','type','text'),
    ('public.divvies','isarchived','boolean'),('public.divvies','is_fixed','boolean'),
    ('public.divvies','createdat','timestamp'),('public.divvies','endedat','timestamp'),
    ('public.divvy_members','id','uuid'),('public.divvy_members','divvy_id','uuid'),
    ('public.divvy_members','user_id','uuid'),('public.divvy_members','role','text'),('public.divvy_members','created_at','timestamp'),
    ('public.divvymembers','divvyid','uuid'),('public.divvymembers','userid','uuid'),
    ('public.divvymembers','role','text'),('public.divvymembers','email','text'),
    ('public.userprofiles','id','uuid'),('public.userprofiles','email','text'),
    ('public.userprofiles','fullname','text'),('public.userprofiles','displayname','text'),
    ('public.divvyinvites','id','uuid'),('public.divvyinvites','divvyid','uuid'),
    ('public.divvyinvites','invitedemail','text'),('public.divvyinvites','invitedbyuserid','uuid'),
    ('public.divvyinvites','acceptedby','uuid'),('public.divvyinvites','status','text'),
    ('public.divvyinvites','createdat','timestamp'),('public.divvyinvites','acceptedat','timestamp'),('public.divvyinvites','expiresat','timestamp'),
    ('auth.users','id','uuid'),('auth.users','email','text'),('auth.users','email_confirmed_at','timestamp'),
    ('public.expenses','id','uuid'),('public.expenses','divvyid','uuid'),('public.expenses','paidbyuserid','uuid'),
    ('public.expenses','amount','numeric'),('public.expenses','category','text'),('public.expenses','description','text'),
    ('public.expenses','currency','text'),('public.expenses','locked','boolean'),
    ('public.expenses','date','date'),('public.expenses','createdat','timestamp'),('public.expenses','updatedat','timestamp'),
    ('public.expensesplits','expenseid','uuid'),('public.expensesplits','participantuserid','uuid'),
    ('public.expensesplits','amountowed','numeric'),
    ('public.divvy_periods','id','uuid'),('public.divvy_periods','divvyid','uuid'),
    ('public.divvy_periods','period_from','date'),('public.divvy_periods','period_to','date'),('public.divvy_periods','status','text'),
    ('public.divvy_periods','closed_at','timestamp'),('public.divvy_periods','closed_by','uuid'),
    ('public.divvy_periods','reopened_at','timestamp'),('public.divvy_periods','createdat','timestamp'),
    ('public.divvy_requests','id','uuid'),('public.divvy_requests','divvyid','uuid'),
    ('public.divvy_requests','type','text'),('public.divvy_requests','status','text'),
    ('public.divvy_requests','requested_by','uuid'),('public.divvy_requests','target_userid','uuid'),
    ('public.divvy_requests','reason','text'),('public.divvy_requests','note','text'),
    ('public.divvy_requests','decided_by','uuid'),('public.divvy_requests','decidedat','timestamp'),
    ('public.divvy_requests','createdat','timestamp'),('public.divvy_requests','updatedat','timestamp'),
    ('public.divvy_expense_schedules','id','uuid'),('public.divvy_expense_schedules','group_id','uuid'),
    ('public.divvy_expense_schedules','owner_id','uuid'),('public.divvy_expense_schedules','participant_ids','uuid[]'),
    ('public.divvy_expense_schedules','description','text'),('public.divvy_expense_schedules','category','text'),
    ('public.divvy_expense_schedules','amount_cents','bigint'),('public.divvy_expense_schedules','frequency','text'),
    ('public.divvy_expense_schedules','every','smallint'),('public.divvy_expense_schedules','start_on','date'),
    ('public.divvy_expense_schedules','next_on','date'),('public.divvy_expense_schedules','active','boolean'),
    ('public.divvy_expense_schedules','created_at','timestamp'),
    ('public.divvy_settlement_payments','id','uuid'),('public.divvy_settlement_payments','group_id','uuid'),
    ('public.divvy_settlement_payments','from_user_id','uuid'),('public.divvy_settlement_payments','to_user_id','uuid'),
    ('public.divvy_settlement_payments','request_id','uuid'),('public.divvy_settlement_payments','amount_cents','bigint'),
    ('public.divvy_settlement_payments','paid_on','date'),('public.divvy_settlement_payments','status','text'),
    ('public.divvy_settlement_payments','created_at','timestamp'),('public.divvy_settlement_payments','decided_at','timestamp'),
    ('public.divvy_settlement_payments','decided_by','uuid'),
    -- Reorder RPC requires the active divvyid/updatedat names, though ordinary
    -- category CRUD can read a proven legacy alias.
    ('public.expense_categories','id','uuid'),('public.expense_categories','divvyid','uuid'),
    ('public.expense_categories','name','text'),('public.expense_categories','slug','text'),
    ('public.expense_categories','icon','text'),('public.expense_categories','color','text'),
    ('public.expense_categories','sortorder','integer'),('public.expense_categories','isarchived','boolean'),
    ('public.expense_categories','updatedat','timestamp'),
    ('public.expense_attachments','id','uuid'),
    ('storage.objects','bucket_id','text'),('storage.objects','name','text'),
    ('storage.buckets','id','text'),('storage.buckets','public','boolean')
  ) v(tbl,col,kind) loop
    select a.atttypid::regtype::text into coltype from pg_attribute a
      where a.attrelid=to_regclass(spec.tbl) and a.attname=spec.col and a.attnum>0 and not a.attisdropped;
    if coltype is null or not (
      case spec.kind when 'text' then coltype in ('text','character varying')
      when 'timestamp' then coltype in ('timestamp without time zone','timestamp with time zone')
      else coltype=spec.kind end) then
      issues:=array_append(issues,'Coluna/tipo: '||spec.tbl||'.'||spec.col||' requer '||spec.kind);
    end if;
  end loop;
  if not exists(select 1 from pg_attribute where attrelid=to_regclass('public.expense_categories')
      and attname in ('createdat','created_at') and not attisdropped and atttypid in
      ('timestamp with time zone'::regtype,'timestamp without time zone'::regtype)) then
    issues:=array_append(issues,'Categorias sem data de criação compatível');
  end if;

  -- Optional legacy manual ledgers remain read-only/historical, with known
  -- UUID subjects. Do not infer a new financial source from arbitrary fields.
  for spec in select * from (values
    ('public.payments','divvyid'),('public.payments','from_userid'),('public.payments','to_userid'),
    ('public.transactions','divvyid'),('public.transactions','fromuserid'),('public.transactions','touserid'),
    ('public.expense_categories','divvy_id'),
    ('public.expense_attachments','divvyid'),('public.expense_attachments','divvy_id'),
    ('public.expense_attachments','expenseid'),('public.expense_attachments','expense_id')
  ) v(tbl,col) loop
    if (spec.tbl in ('public.payments','public.transactions') and to_regclass(spec.tbl) is not null
        and not exists(select 1 from pg_attribute where attrelid=to_regclass(spec.tbl) and attname=spec.col
             and attnum>0 and not attisdropped and atttypid='uuid'::regtype))
      or exists(select 1 from pg_attribute where attrelid=to_regclass(spec.tbl) and attname=spec.col
          and attnum>0 and not attisdropped and atttypid<>'uuid'::regtype) then
      issues:=array_append(issues,'Identidade legada incompatível: '||spec.tbl||'.'||spec.col);
    end if;
  end loop;
  -- The attachment API supports either complete field family, never an
  -- incomplete mixed schema; scope aliases, if present, must be UUID.
  select count(*)=9 into found_shape from pg_attribute a where a.attrelid=to_regclass('public.expense_attachments')
    and a.attnum>0 and not a.attisdropped and (
      (a.attname in ('divvy_id','expense_id','created_by') and a.atttypid='uuid'::regtype)
      or (a.attname in ('storage_bucket','storage_path','file_name','content_type') and a.atttypid in ('text'::regtype,'varchar'::regtype))
      or (a.attname='byte_size' and a.atttypid in ('bigint'::regtype,'integer'::regtype))
      or (a.attname='created_at' and a.atttypid in ('timestamp'::regtype,'timestamptz'::regtype)));
  if not found_shape then
    select count(*)=9 into found_shape from pg_attribute a where a.attrelid=to_regclass('public.expense_attachments')
      and a.attnum>0 and not a.attisdropped and (
        (a.attname in ('divvyid','expenseid','uploadedbyuserid') and a.atttypid='uuid'::regtype)
        or (a.attname in ('bucket','path','filename','mimetype') and a.atttypid in ('text'::regtype,'varchar'::regtype))
        or (a.attname='sizebytes' and a.atttypid in ('bigint'::regtype,'integer'::regtype))
        or (a.attname='createdat' and a.atttypid in ('timestamp'::regtype,'timestamptz'::regtype)));
  end if;
  if not found_shape then issues:=array_append(issues,'Família de metadados de comprovantes incompleta'); end if;

  -- Financial history must not depend on the live membership row via an
  -- FK, even a non-cascading foreign key (which can block a legitimate exit).
  if exists(select 1 from pg_constraint where contype='f' and confrelid in
      (to_regclass('public.divvy_members'),to_regclass('public.divvymembers'))) then
    issues:=array_append(issues,'FK para vínculo ativo exige revisão (inclusive NO ACTION/CASCADE/SET NULL)');
  end if;
  for spec in select * from (values
    ('public.divvies',array['id']),('public.divvy_members',array['divvy_id','user_id']),
    ('public.divvymembers',array['divvyid','userid']),('public.divvyinvites',array['divvyid','invitedemail']),
    ('public.expenses',array['id']),('public.expensesplits',array['expenseid','participantuserid']),
    ('public.divvy_periods',array['divvyid','period_from','period_to']),('public.divvy_requests',array['id']),
    ('public.expense_categories',array['id']),('public.expense_attachments',array['id']),
    ('public.divvy_settlement_payments',array['from_user_id','group_id','request_id'])
  ) v(tbl,cols) loop
    if not exists(select 1 from pg_index i where i.indrelid=to_regclass(spec.tbl) and i.indisunique
        and i.indisvalid and i.indisready and i.indpred is null and i.indexprs is null
        and (select array_agg(a.attname::text order by a.attname::text)
          from unnest(i.indkey) with ordinality k(attnum,pos)
          join pg_attribute a on a.attrelid=i.indrelid and a.attnum=k.attnum where k.pos<=i.indnkeyatts)=spec.cols) then
      issues:=array_append(issues,'Chave única ausente/inválida: '||spec.tbl||' ('||array_to_string(spec.cols,',')||')');
    end if;
  end loop;

  -- RLS and effective privilege checks (including inherited grants).
  for spec in select * from (values
    ('public.divvies',false,true),('public.divvy_members',false,true),('public.divvymembers',false,true),
    ('public.divvyinvites',false,false),('public.userprofiles',false,false),('public.expenses',false,true),
    ('public.expensesplits',false,true),('public.divvy_periods',false,true),('public.divvy_requests',false,true),
    ('public.divvy_expense_schedules',false,true),('public.divvy_settlement_payments',false,true),
    ('public.expense_categories',false,true),('public.expense_attachments',false,true),
    ('storage.objects',false,false),('public.payments',true,false),('public.transactions',true,false),
    ('divvy_expense_private.create_keys',false,true),('divvy_expense_private.create_receipts',false,true)
  ) v(tbl,optional,readable) loop
    rel:=to_regclass(spec.tbl);
    if rel is null and spec.optional then continue; end if;
    if rel is null then issues:=array_append(issues,'Relação necessária ausente: '||spec.tbl); continue; end if;
    if not exists(select 1 from pg_class c where c.oid=rel and c.relkind in ('r','p') and c.relrowsecurity
        and not pg_has_role(auth_oid,c.relowner,'MEMBER') and not pg_has_role('anon',c.relowner,'MEMBER')) then
      issues:=array_append(issues,'RLS/proprietário inseguro: '||spec.tbl);
    end if;
    if spec.readable and not has_table_privilege('authenticated',rel,'SELECT') then
      issues:=array_append(issues,'Grant SELECT autenticado ausente: '||spec.tbl);
    end if;
    if phase='after' and spec.tbl not in ('public.userprofiles','storage.objects','divvy_expense_private.create_keys','divvy_expense_private.create_receipts')
        and (has_table_privilege('anon',rel,'TRUNCATE') or has_table_privilege('authenticated',rel,'TRUNCATE')) then
      issues:=array_append(issues,'TRUNCATE direto ignora RLS: '||spec.tbl);
    end if;
  end loop;

  -- Direct operations needed by existing invoker APIs: do not request/widen
  -- any grant here; missing privileges stop the gate for operator review.
  for spec in select * from (values
    ('public.expenses','INSERT'),('public.expenses','UPDATE'),('public.expensesplits','INSERT'),
    ('public.expensesplits','DELETE'),('public.divvy_requests','INSERT'),('public.divvy_requests','UPDATE'),
    ('public.expense_categories','INSERT'),('public.expense_categories','UPDATE'),('public.expense_categories','DELETE'),
    ('public.expense_attachments','INSERT'),('public.expense_attachments','DELETE')
  ) v(tbl,priv) loop
    rel:=to_regclass(spec.tbl);
    if rel is not null and not has_table_privilege('authenticated',rel,spec.priv) then
      issues:=array_append(issues,'Grant de operação autenticada ausente: '||spec.tbl||' '||spec.priv);
    end if;
  end loop;
  for spec in select * from (values
    ('public.divvy_settlement_payments','group_id','INSERT'),('public.divvy_settlement_payments','to_user_id','INSERT'),
    ('public.divvy_settlement_payments','amount_cents','INSERT'),('public.divvy_settlement_payments','paid_on','INSERT'),
    ('public.divvy_settlement_payments','request_id','INSERT'),('public.divvy_settlement_payments','status','UPDATE'),
    ('public.divvy_expense_schedules','group_id','INSERT'),('public.divvy_expense_schedules','description','INSERT'),
    ('public.divvy_expense_schedules','category','INSERT'),('public.divvy_expense_schedules','amount_cents','INSERT'),
    ('public.divvy_expense_schedules','participant_ids','INSERT'),('public.divvy_expense_schedules','frequency','INSERT'),
    ('public.divvy_expense_schedules','every','INSERT'),('public.divvy_expense_schedules','start_on','INSERT'),
    ('public.divvy_expense_schedules','active','UPDATE'),
    ('public.userprofiles','id','SELECT'),('public.userprofiles','email','SELECT'),
    ('public.userprofiles','fullname','SELECT'),('public.userprofiles','displayname','SELECT')
  ) v(tbl,col,priv) loop
    rel:=to_regclass(spec.tbl);
    if exists(select 1 from pg_attribute where attrelid=rel and attname=spec.col and not attisdropped)
       and not has_column_privilege('authenticated',rel,spec.col,spec.priv) then
      issues:=array_append(issues,'Grant de coluna ausente: '||spec.tbl||'.'||spec.col||' '||spec.priv);
    end if;
  end loop;
  for spec in select * from (values
    ('public.divvy_members',true,phase='after'),('public.divvymembers',true,true),
    ('public.divvyinvites',true,true),('public.divvy_periods',true,true)
  ) v(tbl,nochange,nodelete) loop
    rel:=to_regclass(spec.tbl);
    if rel is null then continue; end if;
    foreach acl_role in array array['anon','authenticated'] loop
      if spec.nochange and (has_any_column_privilege(acl_role,rel,'INSERT') or has_any_column_privilege(acl_role,rel,'UPDATE'))
        or (spec.nodelete and has_table_privilege(acl_role,rel,'DELETE'))
        or has_table_privilege(acl_role,rel,'TRUNCATE') then
        issues:=array_append(issues,'Escrita direta indevida: '||spec.tbl||' / '||acl_role);
      end if;
    end loop;
  end loop;
  foreach acl_role in array array['anon','authenticated'] loop
    if to_regclass('public.divvyinvites') is not null and has_any_column_privilege(acl_role,'public.divvyinvites','SELECT') then
      issues:=array_append(issues,'Convites legíveis diretamente por '||acl_role);
    end if;
    if to_regclass('auth.users') is not null and (has_any_column_privilege(acl_role,'auth.users','SELECT')
        or has_any_column_privilege(acl_role,'auth.users','INSERT') or has_any_column_privilege(acl_role,'auth.users','UPDATE')
        or has_table_privilege(acl_role,'auth.users','DELETE')) then
      issues:=array_append(issues,'Identidades Auth diretamente acessíveis a '||acl_role);
    end if;
  end loop;

  -- Existing private schemas, and new ones only after the seven migrations:
  -- revision/expense/recurrence wrappers need authenticated USAGE but never
  -- CREATE and must not be exposed by PostgREST.
  for spec in select * from (values
    ('divvy_period_private',false,false),('divvy_recurrence_private',true,false),
    ('divvy_expense_private',true,false),('divvy_departure_private',false,true),
    ('divvy_revision_private',true,true)
  ) v(name,auth_usage,new_schema) loop
    schema_oid:=to_regnamespace(spec.name);
    if spec.new_schema and phase='before' then
      if schema_oid is not null then issues:=array_append(issues,'Aplicação parcial detectada: '||spec.name); end if;
      continue;
    end if;
    if schema_oid is null then issues:=array_append(issues,'Schema privado ausente: '||spec.name); continue; end if;
    if has_schema_privilege('anon',schema_oid,'USAGE') or has_schema_privilege('anon',schema_oid,'CREATE')
      or has_schema_privilege('authenticated',schema_oid,'CREATE')
      or has_schema_privilege('authenticated',schema_oid,'USAGE') is distinct from spec.auth_usage then
      issues:=array_append(issues,'ACL de schema privado divergente: '||spec.name);
    end if;
  end loop;

  -- Fingerprints are the SQL bodies/configuration from a fresh PostgreSQL 17
  -- replay of the exact migration files. They detect altered/recreated RPCs,
  -- not a semantic security proof. Formatting differences in policy/trigger
  -- deparsing on another core version require review rather than auto-bypass.
  for spec in select * from (values
    ('both', 'divvy_period_private.guard_expense_date()', 'b854cab989f80e477c1ed7da195e7b22', true, 'v', 'search_path=""', false, false),
    ('both', 'divvy_recurrence_private.claim(uuid, uuid, date)', 'e30d78c9aa533385190ac5d395a17814', true, 'v', 'search_path=""', true, false),
    ('both', 'divvy_recurrence_private.group_is_fixed(text, boolean)', '57651bf2aab8000020adf95b4bc092c6', false, 'i', 'search_path=""', false, false),
    ('both', 'divvy_recurrence_private.next_date(date, date, text, integer)', '6964d893dcfd629de0767163daf079a0', false, 'i', 'search_path=""', false, false),
    ('both', 'divvy_recurrence_private.require_eligible_group()', '651d76e9f6424b78005e27a56e304b4a', true, 'v', 'search_path=""', false, false),
    ('both', 'divvy_recurrence_private.seed_schedule()', '93bafeea57ddbe1ed4086041d98676ec', false, 'v', 'search_path=""', false, false),
    ('both', 'public.divvy_attachment_isolated_metadata(jsonb, boolean)', 'b379d6d43fc89685d0ff707ac151a01f', false, 's', 'search_path=""', true, false),
    ('both', 'public.divvy_attachment_object_access(text, boolean)', 'e15ae74035679a6b273d70f70bf1c364', false, 's', 'search_path=""', true, false),
    ('both', 'public.divvy_change_period(uuid, text, date, date, uuid)', '32907d60eaf415d11f3f3aa3962c7144', true, 'v', 'search_path="",lock_timeout=3s', true, false),
    ('both', 'public.divvy_close_group(uuid)', 'f7113c08ebb9303b334c324443217610', false, 'v', 'search_path=""', true, false),
    ('both', 'public.divvy_create_expense_once(uuid, uuid, jsonb, jsonb)', '478487e41c0600646a86d53a325f9cca', false, 'v', 'search_path=""', true, false),
    ('both', 'public.divvy_in_group(uuid)', 'ac78f2e52a083a49c408bdd938c8bdaf', true, 's', 'search_path=""', true, false),
    ('both', 'public.divvy_invite_name(uuid)', 'd2f8882f7b9108ea58827c91aea933dc', true, 's', 'search_path="",TimeZone=UTC', true, false),
    ('both', 'public.divvy_lock_open_group_for_settlement()', '839f37e59555dc78bf8bb22262ab311b', true, 'v', 'search_path=""', false, false),
    ('both', 'public.divvy_mirror_member()', 'b0d8617f01c43251bbdfffcec5b9da9c', true, 'v', 'search_path=""', false, false),
    ('both', 'public.divvy_owner_on_create()', '0052b2bb1216c7ad22d7e93368a77c1e', true, 'v', 'search_path=""', false, false),
    ('both', 'public.divvy_personal_monthly_recurrences(date)', '7f2f019ab1344a40a257d484242af56f', false, 's', 'search_path=""', true, false),
    ('both', 'public.divvy_project_recurrences(uuid, boolean, date)', '324f567d38a38f4468a1c67ea9a571f1', true, 's', 'search_path=""', true, false),
    ('both', 'public.divvy_run_expense_schedule(uuid, uuid, date)', '53912b622929ed2c5c0fc7310d1f7d34', false, 'v', 'search_path=""', true, false),
    ('both', 'public.divvy_settlement_decision()', 'bc2c228244c2f70de6324770a2bb7352', false, 'v', 'search_path=""', false, false),
    ('both', 'public.divvy_swap_category_order(uuid, uuid, uuid, integer, integer)', '6402cce037b91d347e69f482d9656f62', false, 'v', 'search_path=""', true, false),
    ('before', 'public.divvy_dashboard_obligations(date)', '02ff3f8fc2c217b18e89a6f46e4b85a8', true, 's', 'search_path="",row_security=off', true, false),
    ('before', 'public.divvy_invite(uuid, text)', 'c038d334fefb29bde262dc05796c37d9', true, 'v', 'search_path="",TimeZone=UTC', true, false),
    ('before', 'public.divvy_redeem(uuid)', '91357fb06115a864234aaf093ccaca07', true, 'v', 'search_path="",TimeZone=UTC', true, false),
    ('before', 'public.divvy_save_expense(uuid, uuid, jsonb, jsonb)', 'ada7c17f8528e3d284ef8768353131ec', false, 'v', 'search_path=""', true, false),
    ('before', 'public.divvy_validate_group_closure()', '739560b5590b0add39d6114cb3b80320', true, 'v', 'search_path="",row_security=off', false, false),
    ('before', 'public.divvy_validate_settlement_before_closure()', 'f37933037be4fca2df07e8ac4a7952e5', true, 'v', 'search_path="",row_security=off', false, false),
    ('after', 'divvy_departure_private.active_refs(uuid, uuid[])', '0136f93449ebb27cbebaac8935e06e8a', true, 'v', 'search_path="",row_security=off', false, false),
    ('after', 'divvy_departure_private.financial_blocked(uuid, uuid)', '636e8c7c4fb244a6580cff873d08ceb7', true, 's', 'search_path="",row_security=off', false, false),
    ('after', 'divvy_departure_private.guard_expense()', '62f76c7ebbd3c7673b3fb8afbb1e7a49', true, 'v', 'search_path="",row_security=off', false, false),
    ('after', 'divvy_departure_private.guard_legacy_refs()', 'e52a7796c6800ff329f5831127bd4ec3', true, 'v', 'search_path="",row_security=off', false, false),
    ('after', 'divvy_departure_private.guard_membership()', '17caa3dca2ad46047f27ea784085de31', true, 'v', 'search_path="",row_security=off', false, false),
    ('after', 'divvy_departure_private.guard_payment()', 'd33ae8554e1d702ab2aeeb6547f0f99b', true, 'v', 'search_path="",row_security=off', false, false),
    ('after', 'divvy_departure_private.guard_period()', 'c84bf85e44f64c871f49fd642e9199bc', true, 'v', 'search_path="",row_security=off', false, false),
    ('after', 'divvy_departure_private.guard_schedule()', '3d184e369bf394801a57088c9550a0c2', true, 'v', 'search_path="",row_security=off', false, false),
    ('after', 'divvy_departure_private.guard_split()', 'e0d86d52e9b28c982365ae98d9875527', true, 'v', 'search_path="",row_security=off', false, false),
    ('after', 'divvy_departure_private.lock_group(uuid, boolean)', '187e03a4e67bf714902a5b17b1380e28', true, 'v', 'search_path="",row_security=off', false, false),
    ('after', 'divvy_departure_private.lock_open_group(uuid, text)', 'fab14d29db83b38ceea3c59a32ef715a', true, 'v', 'search_path="",row_security=off', false, false),
    ('after', 'divvy_departure_private.require_current_snapshot()', 'fdfd1cd8255977e204d38ed7f2cb7e1e', false, 'v', 'search_path=""', false, false),
    ('after', 'divvy_departure_private.verify_removal_receipt()', 'ecc879bbd0554514d27888f2abf43631', false, 'v', 'search_path=""', false, false),
    ('after', 'divvy_revision_private.bump_expense()', '2e9d2449125aa13d72bd7c585af80d92', false, 'v', 'search_path=""', false, false),
    ('after', 'divvy_revision_private.bump_split_parent()', '05660c04001df146e397b184c91d9f5e', true, 'v', 'search_path=""', false, false),
    ('after', 'divvy_revision_private.divvy_save_expense(uuid, uuid, jsonb, jsonb)', 'ada7c17f8528e3d284ef8768353131ec', false, 'v', 'search_path=""', true, false),
    ('after', 'public.divvy_balance_snapshot(uuid, date, date, boolean)', 'e026c0c7189b7db206e78480d13a1da2', false, 's', 'search_path=""', true, false),
    ('after', 'public.divvy_dashboard_obligations(date)', '5c51b9c9551456396b89eb20a08f5c8e', true, 's', 'search_path="",row_security=off', true, false),
    ('after', 'public.divvy_departure_attachment_access(jsonb)', 'f52820340844c597f4121e20306d183f', false, 's', 'search_path=""', true, false),
    ('after', 'public.divvy_departure_scope_id(text, text)', 'abc8b40b5cb283bfe5dab45294352d06', false, 'i', 'search_path=""', true, false),
    ('after', 'public.divvy_expense_csv_snapshot(uuid, date, date)', '17e27a37717fd93f8689b298846659b0', false, 's', 'search_path=""', true, false),
    ('after', 'public.divvy_invite(uuid, text)', '6426ccd8e9e7afbb051b1635a034ef77', true, 'v', 'search_path="",TimeZone=UTC', true, false),
    ('after', 'public.divvy_invite_preview_receipt(uuid)', 'd028bf11b18834901499e5182558f9b8', true, 's', 'search_path="",TimeZone=UTC', true, false),
    ('after', 'public.divvy_issue_invite_receipt(uuid, text)', '5c1b27349272b54e20576ad071934305', false, 'v', 'search_path=""', true, false),
    ('after', 'public.divvy_leave_group(uuid)', 'cfbfc53ed17d048fbf007fb530130c94', true, 'v', 'search_path="",row_security=off', true, false),
    ('after', 'public.divvy_leave_group_status(uuid)', '3a8c1f2b2d5763898319dd25c6d56e78', true, 's', 'search_path="",row_security=off', true, false),
    ('after', 'public.divvy_read_expense_edit(uuid, uuid)', '0838b16fa52cba703cc7b7e87b52c17a', false, 's', 'search_path=""', true, false),
    ('after', 'public.divvy_redeem(uuid)', '32036014264df9a9bfc4aae1e2941477', true, 'v', 'search_path="",TimeZone=UTC', true, false),
    ('after', 'public.divvy_redeem_invite_receipt(uuid, uuid)', 'd5ecfc6f057e1e70288aca0658c6a72d', false, 'v', 'search_path=""', true, false),
    ('after', 'public.divvy_save_expense(uuid, uuid, jsonb, jsonb)', 'd8168621f62dddb1233ed77a1f2772d5', false, 'v', 'search_path=""', true, false),
    ('after', 'public.divvy_update_expense_revision(uuid, uuid, text, jsonb, jsonb)', '6a2b0b7612c8ec0b31bdac7e8a92a28d', false, 'v', 'search_path=""', true, false),
    ('after', 'public.divvy_validate_group_closure()', 'dfa92101a37ff5a6c827314ba49938d7', true, 'v', 'search_path="",row_security=off', false, false),
    ('after', 'public.divvy_validate_settlement_before_closure()', '082830b6eb724c6d6970c5a262d1307d', true, 'v', 'search_path="",row_security=off', false, false),
    ('after', 'public.is_divvy_admin_or_creator(uuid, uuid)', 'f86a0ee1e772fffd7839a9f885c7ec13', true, 's', 'search_path="",row_security=off', true, false),
    ('after', 'public.is_divvy_member(uuid, uuid)', '5c1e68503c9bfd407d0ac8b89a332143', true, 's', 'search_path="",row_security=off', true, false)
  ) v(stage,signature,body_md5,definer,volatility,config,auth_exec,anon_exec)
    where v.stage in ('both',phase) loop
    proc:=to_regprocedure(spec.signature);
    if proc is null or not exists(select 1 from pg_proc p where p.oid=proc
        and md5(p.prosrc)=spec.body_md5 and p.prosecdef=spec.definer and p.provolatile::text=spec.volatility
        and coalesce(array_to_string(p.proconfig,','),'')=spec.config
        and has_function_privilege('authenticated',p.oid,'EXECUTE')=spec.auth_exec
        and has_function_privilege('anon',p.oid,'EXECUTE')=spec.anon_exec
        and not pg_has_role(auth_oid,p.proowner,'MEMBER') and not pg_has_role('anon',p.proowner,'MEMBER')
        and (not ('row_security=off'=any(coalesce(p.proconfig,array[]::text[])))
          or exists(select 1 from pg_roles r where r.oid=p.proowner and (r.rolsuper or r.rolbypassrls)))) then
      issues:=array_append(issues,'Função/ACL/definição divergente: '||spec.signature);
    end if;
  end loop;

  for spec in select * from (values
    ('both', 'divvy_expense_private.create_keys', 'own_group_expense_keys', '*', true, 'authenticated', 'dfa00c4660fd70423c3ca8b5ab142681', 'd41d8cd98f00b204e9800998ecf8427e'),
    ('both', 'divvy_expense_private.create_receipts', 'own_group_expense_receipts', '*', true, 'authenticated', '01f7821b33107f7851911660bd48b9bc', 'd41d8cd98f00b204e9800998ecf8427e'),
    ('both', 'public.divvy_expense_schedules', 'recurring_insert', 'a', true, 'authenticated', 'd41d8cd98f00b204e9800998ecf8427e', '8525520c8f2f92acce4af1cb74d64423'),
    ('both', 'public.divvy_expense_schedules', 'recurring_pause', 'w', true, 'authenticated', '678f99157cd97d8a3c7aaa85ef86bc88', 'd59fee679aa8eb63e5f76a6b3643b787'),
    ('both', 'public.divvy_expense_schedules', 'recurring_read', 'r', true, 'authenticated', '678f99157cd97d8a3c7aaa85ef86bc88', 'd41d8cd98f00b204e9800998ecf8427e'),
    ('both', 'public.divvy_members', 'divvy_roster', 'r', true, 'authenticated', 'edf9fe8ec54c9f615d1c31f6e0b6ff3f', 'd41d8cd98f00b204e9800998ecf8427e'),
    ('both', 'public.divvy_members', 'keep_creator', 'd', false, 'authenticated', '76def9dc8ea5bd8563e864157fb2a55a', 'd41d8cd98f00b204e9800998ecf8427e'),
    ('both', 'public.divvy_settlement_payments', 'settlement_group_reads', 'r', true, 'authenticated', 'f5e37b9b6a41c4cbc05b978b97fd37d2', 'd41d8cd98f00b204e9800998ecf8427e'),
    ('both', 'public.divvy_settlement_payments', 'settlement_parties_decide', 'w', true, 'authenticated', '58db70cce8cc61a4d260658ad6c72821', 'd7b5fb631c6a493adee0c20b6d0f6644'),
    ('both', 'public.divvy_settlement_payments', 'settlement_payer_reports', 'a', true, 'authenticated', 'd41d8cd98f00b204e9800998ecf8427e', '91881c74c0abe25a927b14493833aa67'),
    ('both', 'public.expense_attachments', 'divvy_attachment_metadata_delete_guard', 'd', false, 'authenticated', 'e004d73993187f10a2d4b666230c7ca3', 'd41d8cd98f00b204e9800998ecf8427e'),
    ('both', 'public.expense_attachments', 'divvy_attachment_metadata_insert_guard', 'a', false, 'authenticated', 'd41d8cd98f00b204e9800998ecf8427e', '10aeb06f1df1db44695d93bea70dc57c'),
    ('both', 'public.expense_attachments', 'divvy_attachment_metadata_no_update', 'w', false, 'authenticated', '22a6e118cf3fc685e813c754762b888f', '22a6e118cf3fc685e813c754762b888f'),
    ('both', 'storage.objects', 'divvy_attachment_new_delete', 'd', true, 'authenticated', 'de3e842cf7246945eeb079f8dac5edd7', 'd41d8cd98f00b204e9800998ecf8427e'),
    ('both', 'storage.objects', 'divvy_attachment_new_delete_guard', 'd', false, 'authenticated', 'a27c8b531d2e5db0371e05bff816c155', 'd41d8cd98f00b204e9800998ecf8427e'),
    ('both', 'storage.objects', 'divvy_attachment_new_insert', 'a', true, 'authenticated', 'd41d8cd98f00b204e9800998ecf8427e', 'de3e842cf7246945eeb079f8dac5edd7'),
    ('both', 'storage.objects', 'divvy_attachment_new_insert_guard', 'a', false, 'authenticated', 'd41d8cd98f00b204e9800998ecf8427e', 'a27c8b531d2e5db0371e05bff816c155'),
    ('both', 'storage.objects', 'divvy_attachment_new_no_anon_delete', 'd', false, 'anon', 'ff5ee1ef17373e2801804316ce6ffe70', 'd41d8cd98f00b204e9800998ecf8427e'),
    ('both', 'storage.objects', 'divvy_attachment_new_no_anon_insert', 'a', false, 'anon', 'd41d8cd98f00b204e9800998ecf8427e', 'ff5ee1ef17373e2801804316ce6ffe70'),
    ('both', 'storage.objects', 'divvy_attachment_new_no_anon_read', 'r', false, 'anon', 'ff5ee1ef17373e2801804316ce6ffe70', 'd41d8cd98f00b204e9800998ecf8427e'),
    ('both', 'storage.objects', 'divvy_attachment_new_no_update', 'w', false, 'anon,authenticated', 'ff5ee1ef17373e2801804316ce6ffe70', 'ff5ee1ef17373e2801804316ce6ffe70'),
    ('both', 'storage.objects', 'divvy_attachment_new_read', 'r', true, 'authenticated', '4b69acd34deb8c4a958485dffa703be8', 'd41d8cd98f00b204e9800998ecf8427e'),
    ('both', 'storage.objects', 'divvy_attachment_new_read_guard', 'r', false, 'authenticated', 'b65af777cb52cd5d293d69e908346612', 'd41d8cd98f00b204e9800998ecf8427e'),
    ('after', 'public.divvies', 'departure_active_read', 'r', false, 'authenticated', '07f0c9c38902637b8fccb0d1b4df0a3c', 'd41d8cd98f00b204e9800998ecf8427e'),
    ('after', 'public.divvies', 'departure_anon_denied', '*', false, 'anon', '68934a3e9455fa72420237eb05902327', '68934a3e9455fa72420237eb05902327'),
    ('after', 'public.divvy_member_history', 'departure_history_current_members', 'r', true, 'authenticated', 'edf9fe8ec54c9f615d1c31f6e0b6ff3f', 'd41d8cd98f00b204e9800998ecf8427e'),
    ('after', 'public.divvy_members', 'departure_active_read', 'r', false, 'authenticated', 'edf9fe8ec54c9f615d1c31f6e0b6ff3f', 'd41d8cd98f00b204e9800998ecf8427e'),
    ('after', 'public.divvy_members', 'departure_anon_denied', '*', false, 'anon', '68934a3e9455fa72420237eb05902327', '68934a3e9455fa72420237eb05902327'),
    ('after', 'public.divvy_periods', 'departure_active_read', 'r', false, 'authenticated', '0fc819baae541609d03b37424bc40ac4', 'd41d8cd98f00b204e9800998ecf8427e'),
    ('after', 'public.divvy_periods', 'departure_anon_denied', '*', false, 'anon', '68934a3e9455fa72420237eb05902327', '68934a3e9455fa72420237eb05902327'),
    ('after', 'public.divvy_requests', 'departure_active_read', 'r', false, 'authenticated', '0fc819baae541609d03b37424bc40ac4', 'd41d8cd98f00b204e9800998ecf8427e'),
    ('after', 'public.divvy_requests', 'departure_anon_denied', '*', false, 'anon', '68934a3e9455fa72420237eb05902327', '68934a3e9455fa72420237eb05902327'),
    ('after', 'public.divvy_requests', 'divvy_requests_no_direct_delete', 'd', false, 'authenticated', '68934a3e9455fa72420237eb05902327', 'd41d8cd98f00b204e9800998ecf8427e'),
    ('after', 'public.divvy_requests', 'divvy_requests_own_pending_receipt', 'r', true, 'authenticated', 'c57e65c1523e9f89200867503ebc9d75', 'd41d8cd98f00b204e9800998ecf8427e'),
    ('after', 'public.divvy_requests', 'divvy_requests_receipt_insert_scope', 'a', false, 'authenticated', 'd41d8cd98f00b204e9800998ecf8427e', 'c57e65c1523e9f89200867503ebc9d75'),
    ('after', 'public.divvy_requests', 'divvy_requests_receipt_scope', 'r', false, 'authenticated', '84c0840d0468976c36d431bfbe8af24b', 'd41d8cd98f00b204e9800998ecf8427e'),
    ('after', 'public.divvymembers', 'departure_active_read', 'r', false, 'authenticated', '0fc819baae541609d03b37424bc40ac4', 'd41d8cd98f00b204e9800998ecf8427e'),
    ('after', 'public.divvymembers', 'departure_anon_denied', '*', false, 'anon', '68934a3e9455fa72420237eb05902327', '68934a3e9455fa72420237eb05902327'),
    ('after', 'public.expense_attachments', 'departure_attachment_anon_denied', '*', false, 'anon', '68934a3e9455fa72420237eb05902327', '68934a3e9455fa72420237eb05902327'),
    ('after', 'public.expense_attachments', 'departure_attachment_current_members', '*', false, 'authenticated', 'f5e0a3f5340d6cab5516d8f23359cb32', 'f5e0a3f5340d6cab5516d8f23359cb32'),
    ('after', 'public.expense_categories', 'departure_category_anon_denied', '*', false, 'anon', '68934a3e9455fa72420237eb05902327', '68934a3e9455fa72420237eb05902327'),
    ('after', 'public.expense_categories', 'departure_category_current_members', '*', false, 'authenticated', 'bcde289d61e001d0bad54be7b79e1fc0', 'bcde289d61e001d0bad54be7b79e1fc0'),
    ('after', 'public.expenses', 'departure_active_read', 'r', false, 'authenticated', '0fc819baae541609d03b37424bc40ac4', 'd41d8cd98f00b204e9800998ecf8427e'),
    ('after', 'public.expenses', 'departure_anon_denied', '*', false, 'anon', '68934a3e9455fa72420237eb05902327', '68934a3e9455fa72420237eb05902327'),
    ('after', 'public.expensesplits', 'departure_active_read', 'r', false, 'authenticated', '0e4e73c5546ce2440ec37712d455286a', 'd41d8cd98f00b204e9800998ecf8427e'),
    ('after', 'public.expensesplits', 'departure_anon_denied', '*', false, 'anon', '68934a3e9455fa72420237eb05902327', '68934a3e9455fa72420237eb05902327'),
    ('after', 'public.payments', 'departure_active_read', 'r', false, 'authenticated', '0fc819baae541609d03b37424bc40ac4', 'd41d8cd98f00b204e9800998ecf8427e'),
    ('after', 'public.payments', 'departure_anon_denied', '*', false, 'anon', '68934a3e9455fa72420237eb05902327', '68934a3e9455fa72420237eb05902327'),
    ('after', 'public.transactions', 'departure_active_read', 'r', false, 'authenticated', '0fc819baae541609d03b37424bc40ac4', 'd41d8cd98f00b204e9800998ecf8427e'),
    ('after', 'public.transactions', 'departure_anon_denied', '*', false, 'anon', '68934a3e9455fa72420237eb05902327', '68934a3e9455fa72420237eb05902327')
  ) v(stage,tbl,name,command,permissive,roles,qual_md5,check_md5)
    where v.stage in ('both',phase) loop
    rel:=to_regclass(spec.tbl);
    if rel is null and spec.tbl in ('public.payments','public.transactions') then continue; end if;
    if rel is null or not exists(select 1 from pg_policy pol where pol.polrelid=rel and pol.polname=spec.name
        and pol.polcmd::text=spec.command and pol.polpermissive=spec.permissive
        and array_to_string(array(select r.rolname from pg_roles r where r.oid=any(pol.polroles) order by r.rolname),',')=spec.roles
        and md5(regexp_replace(coalesce(pg_get_expr(pol.polqual,pol.polrelid),''),'[[:space:]]+','','g'))=spec.qual_md5
        and md5(regexp_replace(coalesce(pg_get_expr(pol.polwithcheck,pol.polrelid),''),'[[:space:]]+','','g'))=spec.check_md5) then
      issues:=array_append(issues,'Política RLS divergente: '||spec.tbl||' / '||spec.name);
    end if;
  end loop;

  for spec in select * from (values
    ('both', 'public.divvies', 'divvy_validate_group_closure', '4b94b8bfd1fa5951bce45261f81f12a8'),
    ('both', 'public.divvies', 'divvy_validate_settlement_before_closure', '0084b526210e3b03f1b5f1496f261ece'),
    ('both', 'public.divvies', 'trg_divvies_membership', 'fd6578e167fe6582b9e67a906edd298a'),
    ('both', 'public.divvy_expense_schedules', 'recurring_initial_date', '23f9df2bdbaa46bb665070eaee18bfa3'),
    ('both', 'public.divvy_expense_schedules', 'recurring_require_eligible_group', 'ad9a4ef75c467b5a9924e413bb4905ba'),
    ('both', 'public.divvy_members', 'divvy_mirror_member', '6e0427337dc15d83e1d5e82945b4edae'),
    ('both', 'public.divvy_settlement_payments', 'divvy_lock_open_group_for_settlement', '411afcfb1d44d53d7c15fc2e9e411f7d'),
    ('both', 'public.divvy_settlement_payments', 'divvy_settlement_decision', '582c31ed81ad3a8250674306666a6d58'),
    ('both', 'public.expenses', 'divvy_guard_expense_period', '47d2eca8f4de6f8f0f4fbf5f76e6de32'),
    ('after', 'public.divvy_expense_schedules', 'departure_guard_schedule', '96c0d2829a5b0786baab04e979c429e4'),
    ('after', 'public.divvy_members', 'departure_guard_membership', '954cae86768d349b7652c83c5e83b5c3'),
    ('after', 'public.divvy_periods', 'departure_guard_period', 'e86f3f676b9d1e04d9c6eb80a87309e7'),
    ('after', 'public.divvy_requests', 'departure_guard_request', 'ef3a0f463b65463a93fb15804cbc7d86'),
    ('after', 'public.divvy_requests', 'removal_receipt_provenance', '4750ed55d5e85024075af29076807f72'),
    ('after', 'public.divvy_settlement_payments', 'departure_guard_payment', '5d2a12bef8ad55e621e913353c3a63a6'),
    ('after', 'public.expenses', 'departure_guard_expense', 'dc04f53200aeb4b9309e5129c0fc65f1'),
    ('after', 'public.expenses', 'revision_expense', '45dc54008d45bbab515f792ee96149a8'),
    ('after', 'public.expensesplits', 'departure_guard_split', '62e80b28cd9cd33171fec1793073860f'),
    ('after', 'public.expensesplits', 'revision_split', '21e8be2fb6553a23e93005152696e895'),
    ('after', 'public.payments', 'departure_guard_legacy_payment', '1246e55069279b7a597ed07654489400'),
    ('after', 'public.transactions', 'departure_guard_legacy_transaction', '76c11573bccf6d8f466f0bd7d8285bf7')
  ) v(stage,tbl,name,definition_md5) where v.stage in ('both',phase) loop
    rel:=to_regclass(spec.tbl);
    if rel is null and spec.tbl in ('public.payments','public.transactions') then continue; end if;
    if rel is null or not exists(select 1 from pg_trigger t where t.tgrelid=rel and t.tgname=spec.name
      and not t.tgisinternal and t.tgenabled in ('O','A')
      and md5(regexp_replace(pg_get_triggerdef(t.oid),'[[:space:]]+','','g'))=spec.definition_md5) then
      issues:=array_append(issues,'Gatilho ausente/desativado/divergente: '||spec.tbl||' / '||spec.name);
    end if;
  end loop;

  -- No undocumented extra permissive policies on small purpose-built
  -- financial/receipt tables; they would bypass the known policies.
  for spec in select * from (values
    ('public.divvy_expense_schedules',3),('public.divvy_settlement_payments',3),
    ('divvy_expense_private.create_keys',1),('divvy_expense_private.create_receipts',1)
  ) v(tbl,expected) loop
    if (select count(*) from pg_policy where polrelid=to_regclass(spec.tbl) and polpermissive)<>spec.expected then
      issues:=array_append(issues,'Políticas permissivas inesperadas: '||spec.tbl);
    end if;
  end loop;
  if to_regclass('storage.buckets') is not null and exists(select 1 from pg_attribute
      where attrelid=to_regclass('storage.buckets') and attname='public' and atttypid='boolean'::regtype and not attisdropped) then
    -- One known service configuration flag, no personal objects or file paths.
    if not exists(select 1 from storage.buckets where id='expense-attachments' and public is false) then
      issues:=array_append(issues,'Bucket dedicado inexistente ou não privado');
    end if;
  end if;

  if phase='before' then
    if to_regclass('public.divvy_member_history') is not null
      or to_regprocedure('public.divvy_balance_snapshot(uuid,date,date,boolean)') is not null
      or to_regprocedure('public.divvy_expense_csv_snapshot(uuid,date,date)') is not null
      or to_regprocedure('public.divvy_invite_preview_receipt(uuid)') is not null
      or exists(select 1 from pg_attribute where not attisdropped and
        ((attrelid=to_regclass('public.expenses') and attname='revision')
        or (attrelid=to_regclass('public.divvy_requests') and attname='receipt_verified'))) then
      issues:=array_append(issues,'Artefato de candidata já presente: use fase after se todas as sete foram aplicadas');
    end if;
  else
    -- New receipt and revision columns must have the exact restrictive
    -- defaults; new historical identity never upgrades authorization.
    for spec in select * from (values
      ('public.expenses','revision','bigint','1'),
      ('public.divvy_requests','receipt_verified','boolean','false'),
      ('public.divvy_member_history','divvy_id','uuid',null),
      ('public.divvy_member_history','user_id','uuid',null),
      ('public.divvy_member_history','left_at','timestamp with time zone','clock_timestamp()')
    ) v(tbl,col,typ,default_expr) loop
      if not exists(select 1 from pg_attribute a left join pg_attrdef d on d.adrelid=a.attrelid and d.adnum=a.attnum
        where a.attrelid=to_regclass(spec.tbl) and a.attname=spec.col and not a.attisdropped and a.attnotnull
        and a.atttypid::regtype::text=spec.typ
        and pg_get_expr(d.adbin,d.adrelid) is not distinct from spec.default_expr) then
        issues:=array_append(issues,'Coluna de recibo/revisão/histórico divergente: '||spec.tbl||'.'||spec.col);
      end if;
    end loop;
    if not exists(select 1 from pg_constraint c where c.conrelid=to_regclass('public.expenses') and c.contype='c'
        and c.convalidated and regexp_replace(pg_get_constraintdef(c.oid),'[[:space:]]+','','g')='CHECK((revision>0))') then
      issues:=array_append(issues,'Restrição revision > 0 ausente');
    end if;
    if not exists(select 1 from pg_index i where i.indexrelid=to_regclass('public.divvy_requests_pending_removal_once')
        and i.indrelid=to_regclass('public.divvy_requests') and i.indisunique and i.indisvalid and i.indisready
        and i.indexprs is null and i.indnkeyatts=3
        and (select array_agg(a.attname::text order by k.pos) from unnest(i.indkey) with ordinality k(attnum,pos)
          join pg_attribute a on a.attrelid=i.indrelid and a.attnum=k.attnum where k.pos<=i.indnkeyatts)
          =array['divvyid','requested_by','target_userid']
        and regexp_replace(pg_get_expr(i.indpred,i.indrelid),'[[:space:]]+','','g')
          = '((type=''remove_member''::text)AND(status=''pending''::text)ANDreceipt_verified)') then
      issues:=array_append(issues,'Índice parcial do recibo pendente ausente ou divergente');
    end if;
    rel:=to_regclass('public.divvy_member_history');
    if rel is null then
      issues:=array_append(issues,'Histórico de integrantes ausente');
    else
      if not exists(select 1 from pg_class c where c.oid=rel and c.relrowsecurity
          and not pg_has_role(auth_oid,c.relowner,'MEMBER') and not pg_has_role('anon',c.relowner,'MEMBER'))
        or (select count(*) from pg_policy where polrelid=rel)<>1
        or not has_table_privilege('authenticated',rel,'SELECT') then
        issues:=array_append(issues,'Histórico: RLS/ACL de leitura ou política extra');
      end if;
      if not exists(select 1 from pg_index i where i.indrelid=rel and i.indisprimary and i.indisvalid
        and (select array_agg(a.attname::text order by a.attname) from unnest(i.indkey) k(attnum)
          join pg_attribute a on a.attrelid=i.indrelid and a.attnum=k.attnum)=array['divvy_id','user_id']) then
        issues:=array_append(issues,'Histórico sem identidade única grupo/usuário');
      end if;
      foreach acl_role in array array['anon','authenticated','service_role'] loop
        if has_any_column_privilege(acl_role,rel,'INSERT') or has_any_column_privilege(acl_role,rel,'UPDATE')
          or has_table_privilege(acl_role,rel,'DELETE') or has_table_privilege(acl_role,rel,'TRUNCATE')
          or (acl_role<>'authenticated' and has_any_column_privilege(acl_role,rel,'SELECT')) then
          issues:=array_append(issues,'Histórico com acesso direto indevido: '||acl_role);
        end if;
      end loop;
    end if;
    for spec in select * from (values
      ('public.divvy_leave_group(uuid)','jsonb'),('public.divvy_leave_group_status(uuid)','jsonb'),
      ('public.divvy_balance_snapshot(uuid,date,date,boolean)','jsonb'),('public.divvy_expense_csv_snapshot(uuid,date,date)','jsonb'),
      ('public.divvy_update_expense_revision(uuid,uuid,text,jsonb,jsonb)','jsonb'),('public.divvy_read_expense_edit(uuid,uuid)','jsonb'),
      ('public.divvy_invite_preview_receipt(uuid)','jsonb'),('public.divvy_issue_invite_receipt(uuid,text)','jsonb'),
      ('public.divvy_redeem_invite_receipt(uuid,uuid)','jsonb'),('public.is_divvy_member(uuid,uuid)','boolean'),
      ('public.is_divvy_admin_or_creator(uuid,uuid)','boolean')
    ) v(signature,typ) loop
      if not exists(select 1 from pg_proc where oid=to_regprocedure(spec.signature) and prorettype::regtype::text=spec.typ) then
        issues:=array_append(issues,'Tipo de retorno divergente: '||spec.signature);
      end if;
    end loop;
  end if;

  if cardinality(issues)>0 then
    foreach configured in array issues loop raise notice 'BLOQUEIO: %',configured; end loop;
    raise exception 'Preflight de metadados bloqueado (% pendências)',cardinality(issues);
  end if;
  raise notice 'PASS METADADOS %; PostgreSQL %; sem leitura de dados pessoais; não substitui Auth/PostgREST/Storage/UAT.',phase,current_setting('server_version_num');
end
$preflight$;
rollback;
