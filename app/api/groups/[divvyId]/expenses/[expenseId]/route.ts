import { failure, readExpense, writeExpense } from '@/app/api/_utils/expenses';
import { NextResponse } from 'next/server';
import { expenseClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';
type Context = {params: Promise<{divvyId:string;expenseId:string}>};

export async function GET(_: Request, ctx: Context) {
  const {divvyId,expenseId}=await ctx.params;
  return readExpense(divvyId,expenseId);
}

// Existing deletion contract is separate from supported revision-based edits.
export async function DELETE(_: Request, ctx: Context) {
  const db=await expenseClient();
  const {data:{user}}=await db.auth.getUser();
  if (!user) return failure(401,'Entre novamente.');
  const {divvyId,expenseId}=await ctx.params;
  const {data,error}=await db.from('expenses').delete().eq('id',expenseId)
    .eq('divvyid',divvyId).eq('locked',false).select('id').maybeSingle();
  if (error) return failure(500,'Não foi possível excluir a despesa.');
  if (!data) return failure(404,'Despesa indisponível ou bloqueada.');
  return NextResponse.json({ok:true},{headers:{'Cache-Control':'private, no-store'}});
}

export async function PUT(req: Request, ctx: Context) {
  const {divvyId,expenseId}=await ctx.params;
  return writeExpense(req,divvyId,expenseId);
}
