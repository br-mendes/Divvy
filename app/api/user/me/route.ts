import { NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

const noStore = { headers: { 'Cache-Control': 'private, no-store' } };
function jsonError(status: number, code: string, message: string) {
  return NextResponse.json({ ok: false, code, message }, { status, ...noStore });
}
const unauthenticated = () => jsonError(401, 'UNAUTHENTICATED', 'Entre novamente.');
const unavailable = () => jsonError(503, 'PROFILE_UNAVAILABLE', 'Não foi possível confirmar os dados do perfil.');

export async function GET() {
  try {
    const supabase = await createSupabaseServerClient();
    const { data: auth, error: authErr } = await supabase.auth.getUser();
    if (authErr) {
      return authErr.name === 'AuthSessionMissingError' || authErr.status === 401 || authErr.status === 403
        ? unauthenticated() : unavailable();
    }
    const user = auth?.user;
    if (!user) return unauthenticated();
    if (typeof user.id !== 'string' || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(user.id)) return unavailable();

    const { data, error } = await supabase.from('userprofiles').select('*').eq('id', user.id).maybeSingle();
    const profile: unknown = data;
    if (error || (profile !== null && (!profile || typeof profile !== 'object' || Array.isArray(profile) || !('id' in profile) || profile.id !== user.id))) {
      return unavailable();
    }
    return NextResponse.json({
      ok: true,
      user,
      profile,
      profileTable: 'userprofiles',
      profileError: null,
      authMode: 'cookie',
    }, noStore);
  } catch {
    return unavailable();
  }
}
