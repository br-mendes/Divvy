import { catalogUuid } from '@/app/api/_utils/catalogAccess';
import type { CategorySchema } from '@/app/api/_utils/categories-schema';

const nullableText = (value: unknown) => value === null || typeof value === 'string';
export function scopedCategory(row: any, schema: CategorySchema, group: string, id?: string) {
  return catalogUuid(row?.id) && (id===undefined || row.id.toLowerCase()===id.toLowerCase()) &&
    typeof row[schema.divvyCol]==='string' && row[schema.divvyCol].toLowerCase()===group &&
    [row.divvyid,row.divvy_id].every(value=>value==null || (typeof value==='string' && value.toLowerCase()===group));
}

export function validCategory(row: any, schema: CategorySchema, group: string, id?: string) {
  return scopedCategory(row,schema,group,id) && typeof row.name==='string' && !!row.name.trim() &&
    nullableText(row.slug) && nullableText(row.color) && nullableText(row.icon) &&
    typeof row.isarchived==='boolean' &&
    (row.sortorder===null || (Number.isInteger(row.sortorder) && row.sortorder>=-2147483648 && row.sortorder<=2147483647));
}

export function matchingCategory(row: any, schema: CategorySchema, group: string, patch: Record<string,unknown>, id?: string) {
  return validCategory(row,schema,group,id) && Object.entries(patch).every(([field,value])=>row[field]===value);
}
