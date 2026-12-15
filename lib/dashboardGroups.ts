export type DashboardGroup = {
  id: string;
  name: string;
  type?: string | null;
  description?: string | null;
  createdat?: string | null;
  created_at?: string | null;
  isarchived?: boolean | null;
  members_count?: number | null;
};
type DashboardGroupsResult =
  | {kind: 'success'; groups: DashboardGroup[]}
  | {kind: 'unauthenticated' | 'unavailable'};

function isDashboardGroup(value: unknown): value is DashboardGroup {
  if (!value || typeof value !== 'object') return false;
  const { id, name, type, description, createdat, created_at, members_count, isarchived } = value as Record<string, unknown>;
  return typeof id === 'string' && id.length > 0 && typeof name === 'string'
    && [type, description, createdat, created_at].every(field => field == null || typeof field === 'string')
    && (isarchived == null || typeof isarchived === 'boolean')
    && (members_count == null || typeof members_count === 'number');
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
