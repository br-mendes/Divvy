import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import type { Database } from '@/types/database';

function mustEnv(name: string) {
  const v = process.env[name];
  if (!v) {
    throw new Error(`Missing env var: ${name}`);
  }
  return v;
}

export async function createSupabaseServerClient() {
  const url = mustEnv('NEXT_PUBLIC_SUPABASE_URL');
  const anonKey = mustEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY');

  const cookieStore = await cookies();

  return createServerClient<Database>(url, anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet: Array<{ name: string; value: string; options: any }>) {
        // In Route Handlers, cookies() is mutable.
        // In Server Components it may be read-only; this will be a no-op.
        try {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, options);
          });
        } catch {
          // ignore
        }
      },
    },
  });
}

// Helper for Middleware + auth callback route: writes cookies into NextResponse.
export function createSupabaseMiddlewareClient(req: NextRequest, res: NextResponse) {
  const url = mustEnv('NEXT_PUBLIC_SUPABASE_URL');
  const anonKey = mustEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY');

  return createServerClient<Database>(url, anonKey, {
    cookies: {
      getAll() {
        return req.cookies.getAll();
      },
      setAll(cookiesToSet: Array<{ name: string; value: string; options: any }>) {
        cookiesToSet.forEach(({ name, value, options }) => {
          res.cookies.set(name, value, options);
        });
      },
    },
  });
}

export const createServerSupabase = createSupabaseServerClient;

// The legacy SSR adapter exposes the old supabase-js generics. Scope the
// projection to finance reads and the new RPC, using the same cookie client.
export async function expenseClient() {
  return (await createSupabaseServerClient()) as unknown as import('@supabase/supabase-js').SupabaseClient<
    import('@/types/database').ExpenseDatabase
  >;
}
