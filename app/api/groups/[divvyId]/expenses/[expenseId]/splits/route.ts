import { readExpense, writeExpense } from '@/app/api/_utils/expenses';

export const dynamic='force-dynamic';
type Context={params:Promise<{divvyId:string;expenseId:string}>};

export async function GET(_:Request,ctx:Context) {
  const {divvyId,expenseId}=await ctx.params;
  return readExpense(divvyId,expenseId,true);
}

export async function POST(req:Request,ctx:Context) {
  const {divvyId,expenseId}=await ctx.params;
  return writeExpense(req,divvyId,expenseId,true);
}
