import Link from 'next/link';

const links = [
  ['/faq','Perguntas frequentes'], ['/support','Suporte'], ['/privacy','Privacidade'],
  ['/terms','Termos'], ['/about','Sobre'],
] as const;
export default function PublicHelpNav({ active }: { active:'/faq'|'/support' }) {
  return <nav aria-label="Navegação institucional" className="mb-4 flex flex-wrap justify-center gap-x-6 gap-y-2">
    {links.map(([href,label])=><Link key={href} href={href} aria-current={href===active?'page':undefined}
      className={(href===active?'font-semibold underline ':'')+'rounded-sm hover:underline focus-visible:outline focus-visible:outline-2'}>{label}</Link>)}
  </nav>;
}
