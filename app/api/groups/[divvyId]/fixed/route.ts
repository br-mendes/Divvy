import { NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { uuid } from '@/lib/recurrence';

export async function PATCH(req: Request, ctx: { params: Promise<{ divvyId: string }> }) {
  if (process.env.DIVVY_RECURRING_RULES_ENABLED !== '1') {
    return NextResponse.json({ ok: false }, { status: 404 });
  }

  const { divvyId } = await ctx.params;
  const body: unknown = await req.json().catch(() => null);
  if (!uuid(divvyId) || !body || typeof body !== 'object' || !('is_fixed' in body) || typeof body.is_fixed !== 'boolean') {
    return NextResponse.json({ ok: false }, { status: 400 });
  }

  const supabase = await createSupabaseServerClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return NextResponse.json({ ok: false }, { status: 401 });

  // Use the signed-in client and existing RLS. Bind owner and open status to the
  // mutation itself, so a concurrent archive cannot be bypassed by a stale form.
  // The legacy generated client does not describe this additive column.
  const groups = supabase.from('divvies') as unknown as {
    update(payload:{is_fixed:boolean}): {
      eq(column:string,value:unknown): {
        eq(column:string,value:unknown): {
          or(filter:string): {
            select(columns:string): {maybeSingle():Promise<{data:{id:string;is_fixed:boolean}|null;error:{code?:string}|null}>}
          }
        }
      }
    };
  };
  const { data, error } = await groups
    .update({ is_fixed: body.is_fixed })
    .eq('id', divvyId)
    .eq('creatorid', user.id)
    .or('isarchived.is.null,isarchived.eq.false')
    .select('id,is_fixed')
    .maybeSingle();
  if (error) return NextResponse.json({ ok: false }, { status: error.code === '42501' ? 403 : 503 });
  if (!data) return NextResponse.json({ ok: false }, { status: 404 });
  const saved = data as { id: string; is_fixed: boolean };
  if (saved.id !== divvyId.toLowerCase() || saved.is_fixed !== body.is_fixed) {
    return NextResponse.json({ ok: false }, { status: 503 });
  }
  return NextResponse.json({ ok: true, group: saved }, { headers: { 'Cache-Control': 'private, no-store' } });
}
