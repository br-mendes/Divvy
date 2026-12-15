import { sanitizeNextPath } from './getURL';

export type CallbackFailure = 'cancelled' | 'provider' | 'timeout' | 'session';

export const callbackFailures:Record<CallbackFailure,string> = {
  cancelled:'O acesso não foi autorizado. Volte ao login se quiser tentar de novo.',
  provider:'O provedor não conseguiu concluir o acesso. Volte ao login para começar de novo.',
  timeout:'A confirmação demorou mais que o esperado. Confira a conexão e tente novamente.',
  session:'Não foi possível confirmar a sessão do Divvy. Confira a conexão e tente novamente.',
};

export function callbackPresentation(search:string,fragment:string) {
  const query=new URLSearchParams(search);
  const hash=new URLSearchParams(fragment.replace(/^#/,''));
  const providerError=query.get('error')||hash.get('error');
  const failure:CallbackFailure|null=providerError==='access_denied'?'cancelled'
    : (providerError||query.has('error_code')||query.has('error_description')
      ||hash.has('error_code')||hash.has('error_description'))?'provider':null;
  const next=sanitizeNextPath(query.get('next')||query.get('redirect'));
  return {failure,next,login:'/auth/login?'+new URLSearchParams({redirect:next})};
}

export function confirmsCallbackSession(responseOk:boolean, data:unknown) {
  return responseOk && !!data && typeof data==='object' && 'ok' in data && data.ok===true
    && 'authenticated' in data && data.authenticated===true;
}
