// Generates an opt-in first stage; this script never connects to a database.
import { readFileSync } from 'node:fs'

const sources = [
  ['20261212160000_atomic_expenses.sql', 'divvy_save_expense', 'uuid,uuid,jsonb,jsonb'],
  ['20261212163000_membership_bridge.sql', 'divvy_invite', 'uuid,text'],
  ['20261212163000_membership_bridge.sql', 'divvy_redeem', 'uuid'],
  ['20261212163000_membership_bridge.sql', 'divvy_invite_name', 'uuid'],
]
const statements = ['begin;', "set local lock_timeout = '3s';", "set local statement_timeout = '15s';"]
const signatures = sources.map(([, name, args]) => `public.${name}(${args})`)
for (const [file, name] of sources) {
  const sql = readFileSync(new URL(`../supabase/migrations/${file}`, import.meta.url), 'utf8')
  const matches = [...sql.matchAll(/^create or replace function public\.([a-z_]+)\([\s\S]*?\$\$;\s*$/gm)]
    .filter((m) => m[1] === name)
  if (matches.length !== 1) throw new Error(`Função não identificada de forma única: ${name}`)
  statements.push(matches[0][0].trim().replace(/^create or replace /, 'create '))
}
for (const signature of signatures)
  statements.push(`revoke all on function ${signature} from public,anon,authenticated,service_role;`)
statements.push(`do $audit$
begin
  if exists (
    select 1 from pg_proc p
    cross join lateral aclexplode(coalesce(p.proacl, acldefault('f',p.proowner))) a
    where p.oid in (${signatures.map((s) => `'${s}'::regprocedure`).join(',')})
      and a.privilege_type = 'EXECUTE' and a.grantee <> p.proowner
  ) then raise exception 'Unexpected EXECUTE grant: pre-installation rolled back'; end if;
  if exists (
    select 1 from unnest(array['anon','authenticated','service_role']) role_name
    cross join unnest(array[${signatures.map((s) => `'${s}'`).join(',')}]) signature
    where has_function_privilege(role_name, signature, 'EXECUTE')
  ) then raise exception 'Unexpected inherited grant: pre-installation rolled back'; end if;
end
$audit$;`, 'commit;')
process.stdout.write(statements.join('\n\n') + '\n')
