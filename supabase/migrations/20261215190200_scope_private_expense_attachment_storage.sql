begin;
set local lock_timeout = '5s';

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('expense-attachments','expense-attachments',false,10485760,
  array['application/pdf','image/jpeg','image/png','image/webp','image/gif','image/avif'])
on conflict (id) do nothing;
do $$ begin
  if exists (select 1 from storage.buckets where id='expense-attachments' and public is distinct from false)
  then raise exception 'Existing attachment bucket is not private'; end if;
end $$;

-- INVOKER: underlying group, expense and member reads stay subject to the caller's RLS.
create function public.divvy_attachment_object_access(object_name text, write_access boolean)
returns boolean language sql stable security invoker set search_path = '' as $$
  select auth.uid() is not null and cardinality(string_to_array(object_name,'/'))=3
    and split_part(object_name,'/',3) not in ('','.','..')
    and exists (
    select 1 from public.expenses e
    join public.divvies g on g.id=e.divvyid
    join public.divvy_members m on m.divvy_id=g.id and m.user_id=auth.uid()
    where g.id::text=split_part(object_name,'/',1) and e.id::text=split_part(object_name,'/',2)
    and (not write_access or (
      g.creatorid=auth.uid() and m.role::text in ('owner','admin')
      and g.isarchived is false and e.locked is false
      and not exists(select 1 from public.divvy_periods p where p.divvyid=g.id and p.status='closed'
        and e.date between p.period_from and p.period_to)
    ))
  );
$$;
revoke all on function public.divvy_attachment_object_access(text,boolean) from public,anon;
grant execute on function public.divvy_attachment_object_access(text,boolean) to authenticated;

-- A restrictive rule guards the new bucket even if an existing permissive rule is broader.
-- For every other bucket it is neutral; existing policies are left intact.
create policy divvy_attachment_new_read_guard on storage.objects as restrictive for select to authenticated
  using (bucket_id <> 'expense-attachments' or public.divvy_attachment_object_access(name,false));
create policy divvy_attachment_new_insert_guard on storage.objects as restrictive for insert to authenticated
  with check (bucket_id <> 'expense-attachments' or public.divvy_attachment_object_access(name,true));
create policy divvy_attachment_new_delete_guard on storage.objects as restrictive for delete to authenticated
  using (bucket_id <> 'expense-attachments' or public.divvy_attachment_object_access(name,true));
create policy divvy_attachment_new_no_update on storage.objects as restrictive for update to anon,authenticated
  using (bucket_id <> 'expense-attachments') with check (bucket_id <> 'expense-attachments');
create policy divvy_attachment_new_no_anon_read on storage.objects as restrictive for select to anon
  using (bucket_id <> 'expense-attachments');
create policy divvy_attachment_new_no_anon_insert on storage.objects as restrictive for insert to anon
  with check (bucket_id <> 'expense-attachments');
create policy divvy_attachment_new_no_anon_delete on storage.objects as restrictive for delete to anon
  using (bucket_id <> 'expense-attachments');
create policy divvy_attachment_new_read on storage.objects for select to authenticated
  using (bucket_id='expense-attachments' and public.divvy_attachment_object_access(name,false));
create policy divvy_attachment_new_insert on storage.objects for insert to authenticated
  with check (bucket_id='expense-attachments' and public.divvy_attachment_object_access(name,true));
create policy divvy_attachment_new_delete on storage.objects for delete to authenticated
  using (bucket_id='expense-attachments' and public.divvy_attachment_object_access(name,true));

-- Existing attachment-metadata policies are left in place, but cannot bypass
-- integrity checks for rows belonging to the newly introduced bucket.
create function public.divvy_attachment_isolated_metadata(row_data jsonb, inserting boolean)
returns boolean language sql stable security invoker set search_path = '' as $$
  select case when coalesce(row_data->>'bucket',row_data->>'storage_bucket') is distinct from 'expense-attachments'
    then true
    else
      split_part(coalesce(row_data->>'path',row_data->>'storage_path'), '/', 1)
        = coalesce(row_data->>'divvyid',row_data->>'divvy_id')
      and split_part(coalesce(row_data->>'path',row_data->>'storage_path'), '/', 2)
        = coalesce(row_data->>'expenseid',row_data->>'expense_id')
      and (not inserting or coalesce(row_data->>'uploadedbyuserid',row_data->>'created_by')=auth.uid()::text)
      and public.divvy_attachment_object_access(coalesce(row_data->>'path',row_data->>'storage_path'),true)
    end;
$$;
revoke all on function public.divvy_attachment_isolated_metadata(jsonb,boolean) from public,anon;
grant execute on function public.divvy_attachment_isolated_metadata(jsonb,boolean) to authenticated;

create policy divvy_attachment_metadata_insert_guard on public.expense_attachments as restrictive for insert to authenticated
  with check (public.divvy_attachment_isolated_metadata(to_jsonb(expense_attachments),true));
create policy divvy_attachment_metadata_delete_guard on public.expense_attachments as restrictive for delete to authenticated
  using (public.divvy_attachment_isolated_metadata(to_jsonb(expense_attachments),false));
create policy divvy_attachment_metadata_no_update on public.expense_attachments as restrictive for update to authenticated
  using (coalesce(to_jsonb(expense_attachments)->>'bucket',to_jsonb(expense_attachments)->>'storage_bucket') <> 'expense-attachments')
  with check (coalesce(to_jsonb(expense_attachments)->>'bucket',to_jsonb(expense_attachments)->>'storage_bucket') <> 'expense-attachments');

commit;
