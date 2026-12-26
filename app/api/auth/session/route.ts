import { NextRequest, NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';
const headers = { 'Cache-Control': 'private, no-store' };

export async function GET() {
  try {
    const supabase = await createSupabaseServerClient();
    const { data: { user }, error } = await supabase.auth.getUser();
    return NextResponse.json({ ok: true, authenticated: !error && !!user }, {
      headers,
    });
  } catch {
    return NextResponse.json({ ok: false, error: 'SESSION_UNAVAILABLE' }, { status: 503, headers });
  }
}

/**
 * POST /api/auth/session
 * Body: { access_token, refresh_token }
 * Objetivo: gravar cookies SSR do Supabase no dominio,
 * para que middleware (server) reconheca a sessao.
 */
export async function POST(req: NextRequest) {
  try {
    if (req.headers.get('origin') !== req.nextUrl.origin ||
        req.headers.get('content-type')?.split(';')[0].trim() !== 'application/json') {
      return NextResponse.json({ ok: false, error: 'INVALID_REQUEST' }, { status: 403, headers });
    }
    const body = await req.json().catch(() => null);

    const access_token = body?.access_token;
    const refresh_token = body?.refresh_token;

    if (typeof access_token !== 'string' || !access_token || typeof refresh_token !== 'string' || !refresh_token) {
      return NextResponse.json({ ok: false, error: 'MISSING_TOKENS' }, { status: 400, headers });
    }

    const supabase = await createSupabaseServerClient();

    const { data, error } = await supabase.auth.setSession({
      access_token,
      refresh_token,
    });

    if (error) {
      return NextResponse.json({ ok: false, error: 'INVALID_SESSION' }, { status: 401, headers });
    }

    if (!data.session) {
      return NextResponse.json({ ok: false, error: 'NO_SESSION' }, { status: 401, headers });
    }

    return NextResponse.json({
      ok: true,
      authenticated: true,
    }, { headers });
  } catch {
    return NextResponse.json({ ok: false, error: 'SESSION_UNAVAILABLE' }, { status: 500, headers });
  }
}
