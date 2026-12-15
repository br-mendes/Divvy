import type { PaymentMethodSummary } from './paymentMethods';

const PIX_KEY_FIELDS = {
  cpf: { label: 'CPF/CNPJ', inputMode: 'numeric', hint: 'Use o CPF ou CNPJ cadastrado como chave no seu banco.' },
  email: { label: 'E-mail', inputMode: 'email', hint: 'Use o e-mail cadastrado como chave no seu banco.' },
  phone: { label: 'Celular', inputMode: 'tel', hint: 'Use o celular cadastrado como chave, incluindo o DDD.' },
  random: { label: 'Chave aleatória', inputMode: 'text', hint: 'Cole a chave aleatória exatamente como aparece no seu banco.' },
} as const;

export function pixKeyFields(value: string) {
  return Object.prototype.hasOwnProperty.call(PIX_KEY_FIELDS, value) ? PIX_KEY_FIELDS[value as keyof typeof PIX_KEY_FIELDS] : null;
}

export function paymentMethodLabel(method: Pick<PaymentMethodSummary, 'type' | 'pix_key_type' | 'bank_id'>, banks: readonly { code: string; name: string }[]) {
  if (method.type === 'pix') {
    const label = method.pix_key_type ? pixKeyFields(method.pix_key_type)?.label : null;
    return label ? `Chave Pix · ${label}` : 'Chave Pix';
  }
  const bank = banks.find(candidate => candidate.code === method.bank_id);
  return bank ? `Conta bancária · ${bank.name}` : 'Conta bancária';
}
