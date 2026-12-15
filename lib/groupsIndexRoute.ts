export const GROUPS_INDEX = '/groups';
export type GroupRouteSearch = Record<string, string | string[] | undefined>;

function withSearch(path: string, search: GroupRouteSearch) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(search)) {
    if (typeof value === 'string') query.append(key, value);
    else if (value) for (const item of value) query.append(key, item);
  }
  return query.size ? path + '?' + query.toString() : path;
}

export function groupsIndexLocation(search: GroupRouteSearch) {
  return withSearch(GROUPS_INDEX, search);
}

export function groupDetailLocation(groupId: string, search: GroupRouteSearch) {
  // Dot segments cannot identify a group and must not change the route.
  if (groupId === '.' || groupId === '..' || !groupId) return groupsIndexLocation(search);
  return withSearch(GROUPS_INDEX + '/' + encodeURIComponent(groupId), search);
}
