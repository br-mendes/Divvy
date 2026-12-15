type GroupRecord = Record<string, unknown>;

export type GroupOverview<T> =
  | { kind: 'ready'; group: GroupRecord; members: T[]; userId?: string; canClose?: true; canEditFixed?: true }
  | { kind: 'signed-out' | 'unavailable' | 'error' };

export async function readGroupOverview<T>(id: string, signal: AbortSignal): Promise<GroupOverview<T> | undefined> {
  try {
    const response = await fetch(`/api/groups/${encodeURIComponent(id)}`, { cache: 'no-store', signal });
    if (signal.aborted) return;
    if (response.status === 401) return { kind: 'signed-out' };
    if (response.status === 403 || response.status === 404) return { kind: 'unavailable' };
    if (!response.ok) return { kind: 'error' };
    const body = await response.json();
    if (signal.aborted) return;
    const group = body?.group ?? body?.data ?? body;
    if (body?.ok === false || typeof group?.id !== 'string' ||
        group.id.toLowerCase() !== id.toLowerCase() || !Array.isArray(body?.members)) {
      return { kind: 'error' };
    }
    return { kind: 'ready', group, members: body.members,
      ...(typeof body.userId==='string' && body.userId.trim() ? {userId:body.userId.trim()} : {}),
      ...(body.canClose===true && group.isarchived!==true ? {canClose:true as const} : {}),
      ...(body.canEditFixed===true && typeof group.is_fixed==='boolean' && group.isarchived!==true ? {canEditFixed:true as const} : {}),
    };
  } catch {
    if (!signal.aborted) return { kind: 'error' };
  }
}
