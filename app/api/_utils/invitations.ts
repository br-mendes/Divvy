import { NextResponse } from 'next/server';
import { expenseClient } from '@/lib/supabase/server';

export const uuid = (value: unknown): value is string =>
  typeof value === 'string' && value.length === 36 && /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(value);
export const inviteHeaders = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
export const inviteFailure = (status: number, message: string) =>
  NextResponse.json({ ok: false, message, error: message }, { status, headers: inviteHeaders });
export const inviteObject = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value);

// Missing or expired credentials are different from an unavailable Auth service.
export const inviteAuthUnavailable = (error: unknown) => !!error && (!inviteObject(error) ||
  (error.name !== 'AuthSessionMissingError' && error.status !== 400 && error.status !== 401 && error.status !== 403));

export async function invitation(token: unknown, accept: boolean, expectedGroup?: unknown, requireGroup = false) {
  if (!uuid(token)) return inviteFailure(400, 'Link de convite inválido.');
  const normalizedToken = token.toLowerCase();
  try {
    const db = await expenseClient();
    const { data: { user }, error:authError } = await db.auth.getUser();
    if (authError && (user || inviteAuthUnavailable(authError))) return inviteFailure(503,'Não foi possível confirmar a sessão.');
    if (!user) return inviteFailure(401, 'Entre com o e-mail convidado.');
    if (accept && (requireGroup || expectedGroup !== undefined) && !uuid(expectedGroup)) {
      return inviteFailure(400, 'Revise o grupo do convite antes de confirmar.');
    }
    const group = uuid(expectedGroup) ? expectedGroup.toLowerCase() : null;
    const { data, error } = accept
      ? await db.rpc('divvy_redeem_invite_receipt', {p_token: normalizedToken,p_group:group})
      : await db.rpc('divvy_invite_preview_receipt', {p_token: normalizedToken});
    if (error?.code === '55P03' || error?.code === 'P1520') {
      return inviteFailure(409, 'O convite ou o grupo mudou. Consulte o convite novamente.');
    }
    if (error?.code === '42501' || (!accept && !error && data === null)) {
      return inviteFailure(403, 'Convite indisponível. Confira a validade e a conta conectada.');
    }
    if (error || !inviteObject(data) || data.token !== normalizedToken || data.userId !== user.id ||
        !uuid(data.divvyId) || (group !== null && data.divvyId.toLowerCase() !== group)) {
      return inviteFailure(503, 'Não foi possível confirmar a operação do convite.');
    }
    if (accept) return NextResponse.json({ ok: true, token: normalizedToken, divvyId: data.divvyId }, {headers:inviteHeaders});
    if (typeof data.name !== 'string' || !data.name.trim()) return inviteFailure(503, 'Não foi possível consultar o nome do grupo.');
    return NextResponse.json({ ok: true, invite: {valid:true,token:normalizedToken,divvy:{id:data.divvyId,name:data.name}} }, {headers:inviteHeaders});
  } catch {
    return inviteFailure(503, 'Não foi possível confirmar a operação do convite.');
  }
}
