const address = 'suporte@divvyapp.online';

export const supportTopics = [
  { id: 'google', label: 'Login com Google', subject: 'Divvy: problema no login com Google' },
  { id: 'password', label: 'Redefinição de senha', subject: 'Divvy: problema na redefinição de senha' },
  { id: 'access', label: 'Acesso à conta', subject: 'Divvy: problema de acesso à conta' },
] as const;

export type SupportTopic = (typeof supportTopics)[number]['id'];

export function supportDraft(topicId: SupportTopic) {
  const topic = supportTopics.find(option => option.id === topicId);
  if (!topic) return 'mailto:' + address;
  const body = [
    'Olá, suporte do Divvy,',
    '',
    'Etapa em que ocorreu o problema:',
    'Data, horário aproximado e fuso:',
    'Navegador ou aplicativo usado:',
    'Mensagem exibida (sem dados pessoais):',
    '',
    'Não inclua senhas, códigos, links de recuperação, dados bancários ou capturas com dados pessoais.',
  ].join('\r\n');
  return 'mailto:' + address + '?subject=' + encodeURIComponent(topic.subject) + '&body=' + encodeURIComponent(body);
}
