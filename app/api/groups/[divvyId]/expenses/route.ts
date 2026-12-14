import { failure, writeExpense } from '@/app/api/_utils/expenses';
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

type Supa = Awaited<ReturnType<typeof createSupabaseServerClient>>;

function pickFirst<T>(...vals: Array<T | null | undefined>): T | null {
  for (const v of vals) if (v !== null && v !== undefined) return v;
  return null;
}

async function getAuthedUser(supabase: Supa) {
  const { data, error } = await supabase.auth.getUser();
  if (error || !data?.user) return null;
  return data.user;
}

type MembershipShape = {
  table: string;
  groupIdCol: string;
  userIdCol: string;
  roleCol?: string;
};

const MEMBERSHIP_SHAPES: MembershipShape[] = [
  // seu caso mais provável (você já citou divvy_members)
  { table: "divvy_members", groupIdCol: "divvy_id", userIdCol: "user_id", roleCol: "role" },

  // variações comuns
  { table: "divvymembers", groupIdCol: "divvyid", userIdCol: "userid", roleCol: "role" },
  { table: "divvy_memberships", groupIdCol: "divvy_id", userIdCol: "user_id", roleCol: "role" },
  { table: "group_members", groupIdCol: "group_id", userIdCol: "user_id", roleCol: "role" },
];

async function assertMembership(supabase: Supa, userId: string, divvyId: string) {
  // tenta shape por shape; se tabela não existir ou policy bloquear select, segue tentando
  let lastErr: any = null;

  for (const s of MEMBERSHIP_SHAPES) {
    const { data, error } = await supabase
      .from(s.table)
      .select("id")
      .eq(s.groupIdCol, divvyId)
      .eq(s.userIdCol, userId)
      .maybeSingle();

    if (!error) {
      return {
        ok: !!data,
        via: s.table,
        shape: s,
        error: null,
      };
    }

    lastErr = error;
  }

  return {
    ok: false,
    via: "unknown",
    shape: null as any,
    error: lastErr?.message ?? "membership lookup failed",
  };
}

async function isCreatorOfDivvy(supabase: Supa, userId: string, divvyId: string) {
  // schema que você mostrou: divvies.creatorid
  const { data, error } = await supabase
    .from("divvies")
    .select("creatorid")
    .eq("id", divvyId)
    .maybeSingle();

  if (error) return false;
  return (data as any)?.creatorid === userId;
}

async function listExpensesTolerant(
  supabase: Supa,
  divvyId: string,
  filters?: { from?: string | null; to?: string | null }
) {
  const from = (filters?.from ?? '').toString().trim();
  const to = (filters?.to ?? '').toString().trim();

  const candidates = [
    {
      select: "id,divvyid,paidbyuserid,amount,category,description,date,createdat,locked",
      divvyCol: "divvyid",
      createdCol: "createdat",
      descCol: "description",
    },
    {
      select: "id,divvy_id,paidbyuserid,amount,category,description,date,created_at,locked",
      divvyCol: "divvy_id",
      createdCol: "created_at",
      descCol: "description",
    },
    {
      select: "id,divvyid,paidbyuserid,amount,category,title,date,createdat,locked",
      divvyCol: "divvyid",
      createdCol: "createdat",
      descCol: "title",
    },
    {
      select: "id,divvy_id,paidbyuserid,amount,category,title,date,created_at,locked",
      divvyCol: "divvy_id",
      createdCol: "created_at",
      descCol: "title",
    },
  ] as const;

  let lastErr: any = null;

  for (const c of candidates) {
    let q: any = supabase
      .from("expenses")
      .select(c.select)
      .eq(c.divvyCol, divvyId)
      .order("date", { ascending: false, nullsFirst: false });

    // Optional date filtering (YYYY-MM-DD). Column is always named `date` in our tolerant selects.
    if (from) q = q.gte('date', from);
    if (to) q = q.lte('date', to);

    const { data, error } = await q;

    if (!error) {
      const rows = (data ?? []) as any[];
      return {
        ok: true as const,
        rows: rows.map((r) => ({
          id: r.id,
          divvyId: r[c.divvyCol],
          paidByUserId: r.paidbyuserid ?? null,
          amount: r.amount ?? 0,
          category: r.category ?? null,
          description: r[c.descCol] ?? "",
          date: r.date ?? null,
          createdAt: r[c.createdCol] ?? null,
          locked: r.locked ?? false,
        })),
        meta: c,
      };
    }

    lastErr = error;
  }

  return { ok: false as const, error: lastErr };
}

export async function GET(req: Request, ctx: { params: Promise<{ divvyId: string }> }) {
  const supabase = await createSupabaseServerClient();
  const user = await getAuthedUser(supabase);

  if (!user) {
    return NextResponse.json({ ok: false, code: "UNAUTHENTICATED", message: "You must be logged in" }, { status: 401 });
  }

  const divvyId = (await ctx.params).divvyId;

  const url = new URL(req.url);
  const from = url.searchParams.get('from');
  const to = url.searchParams.get('to');

  // authz: membro OU creator
  const mem = await assertMembership(supabase, user.id, divvyId);
  const creator = mem.ok ? false : await isCreatorOfDivvy(supabase, user.id, divvyId);

  if (!mem.ok && !creator) {
    return NextResponse.json({ ok: false, code: "FORBIDDEN", message: "Forbidden" }, { status: 403 });
  }

  const list = await listExpensesTolerant(supabase, divvyId, { from, to });
  if (!list.ok) return failure(500, 'Não foi possível carregar as despesas.');
  return NextResponse.json({ ok: true, divvyId, expenses: list.rows });
}

export async function POST(req: Request, ctx: { params: Promise<{ divvyId: string }> }) {
  return writeExpense(req, (await ctx.params).divvyId, null);
}
