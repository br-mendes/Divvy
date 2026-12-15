export type DashboardGroup = {id: string; name: string; type?: string | null};
type DashboardGroupsResult =
  | {kind: 'success'; groups: DashboardGroup[]}
  | {kind: 'unauthenticated' | 'unavailable'};

function isDashboardGroup(value: unknown): value is DashboardGroup {
  if (!value || typeof value !== 'object') return false;
  const { id, name, type } = value as Record<string, unknown>;
  return typeof id === 'string' && id.length > 0 && typeof name === 'string'
    && (type == null || typeof type === 'string');
}

export async function readDashboardGroups(response: Response): Promise<DashboardGroupsResult> {
  if (response.status === 401) return {kind: 'unauthenticated'};
  if (!response.ok) return {kind: 'unavailable'};
  const payload = await response.json().catch(() => null);
  if (payload?.ok !== true || !Array.isArray(payload.groups) || !payload.groups.every(isDashboardGroup)) {
    return {kind: 'unavailable'};
  }
  return {kind: 'success', groups: payload.groups};
}
