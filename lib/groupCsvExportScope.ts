import { exportPeriod } from './expenseCsv';

export type GroupCsvScope='screen'|'all'|'custom';

export function groupCsvExportRange(scope:GroupCsvScope,query:Pick<URLSearchParams,'getAll'>, custom:{from:string;to:string}) {
  const params=new URLSearchParams();
  if(scope==='screen') {
    for(const key of ['from','to']) for(const value of query.getAll(key)) params.append(key,value);
  } else if(scope==='custom') {
    if(!custom.from||!custom.to) return {params,period:null,problem:'Informe as duas datas para exportar esse intervalo.'};
    params.set('from',custom.from);
    params.set('to',custom.to);
  }
  const period=exportPeriod(params);
  return {params,period,problem:period?null:'Confira as datas. O início deve ser igual ou anterior ao fim.'};
}
