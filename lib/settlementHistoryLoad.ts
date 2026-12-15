export type SettlementHistoryFailure = 'session' | 'forbidden' | 'not-found' | 'unavailable' | 'invalid';

export function settlementHistoryFailure(status: number): SettlementHistoryFailure {
  return status === 401 ? 'session' : status === 403 ? 'forbidden'
    : status >= 400 && status < 500 && status !== 429 ? 'not-found' : 'unavailable';
}

export function canShowLastSettlementPage(
  failure: SettlementHistoryFailure | null, lastPage: string | null, requestedPage: string,
) {
  return (failure === 'unavailable' || failure === 'invalid') && lastPage === requestedPage;
}

export const settlementHistoryErrorText: Record<SettlementHistoryFailure,string> = {
  session: 'Sua sessão não está disponível. Entre novamente em outra guia e tente carregar o histórico nesta guia para manter o rascunho.',
  forbidden: 'A conta atual não tem acesso ao histórico de acertos deste grupo. Confira a conta ou a participação no grupo.',
  'not-found': 'O histórico desta página está indisponível. Volte à primeira página ou confira se o grupo continua disponível.',
  unavailable: 'Não foi possível carregar o histórico agora. Tente novamente.',
  invalid: 'O histórico veio incompleto. Tente carregar novamente antes de registrar ou decidir um acerto.',
};
