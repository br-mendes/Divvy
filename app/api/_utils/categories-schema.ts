// Only the guarded expense_categories relation is supported. Probe scoped
// columns, and tolerate only an explicitly missing known column before writes.
const groupColumns = ['divvyid', 'divvy_id'] as const;
type GroupColumn = typeof groupColumns[number];
export type CategorySchema = { table: 'expense_categories'; divvyCol: GroupColumn; idCol: 'id'; timeColumn: string | null };

function missingColumn(error: any, column: string) {
  if (typeof error?.message !== 'string') return false;
  if (error.code==='42703') {
    return new RegExp('\\bcolumn\\s+(?:(?:"?public"?\\.)?"?expense_categories"?\\.)?"?'+column+'"?\\s+does not exist\\b','i').test(error.message);
  }
  return error.code==='PGRST204' && new RegExp("Could not find the ['\"]"+column+"['\"] column of ['\"]expense_categories['\"]",'i').test(error.message);
}

export async function pickCategoriesSchema(supabase: any, group: string, operation: 'item' | 'update' | 'list' = 'item'): Promise<CategorySchema | null> {
  let divvyCol: GroupColumn = 'divvyid';
  const table = 'expense_categories';
  const probe = async (columns: string) => {
    const response=await supabase.from(table).select(columns).eq(divvyCol,group).limit(1);
    if (response?.error) return {error:response.error};
    if (response?.error!==null || !Array.isArray(response.data) || response.data.length>1 ||
        response.data.some((row:any)=>typeof row?.id!=='string' || row[divvyCol]!==group)) {
      return {error:{code:'INVALID_CATEGORY_PROBE'}};
    }
    return {error:null};
  };
  let {error} = await probe('id,' + divvyCol);
  if (error) {
    if (!missingColumn(error, divvyCol)) return null;
    divvyCol = 'divvy_id';
    ({error} = await probe('id,' + divvyCol));
    if (error) return null;
  }
  if (operation === 'item') return {table,divvyCol,idCol:'id',timeColumn:null};

  let timeColumn = operation === 'list' ? 'createdat' : 'updatedat';
  const temporalProbe = () => probe(['id',divvyCol,operation === 'list' ? 'sortorder' : null,timeColumn].filter(Boolean).join(','));
  ({error} = await temporalProbe());
  if (error) {
    if (!missingColumn(error, timeColumn)) return null;
    timeColumn = operation === 'list' ? 'created_at' : 'updated_at';
    ({error} = await temporalProbe());
    if (error) return null;
  }
  return {table,divvyCol,idCol:'id',timeColumn};
}
