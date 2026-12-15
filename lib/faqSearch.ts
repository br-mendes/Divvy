const fold = (value: string) => value.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('pt-BR');
type FAQGroup = { name: string; faqs: {q: string; a: string}[] };
export function matchingFaqs(groups: FAQGroup[], query: string) {
  const terms = fold(query).trim().split(/\s+/).filter(Boolean);
  return groups.map((category, index) => ({name: category.name,index,
    faqs: category.faqs.map((faq, i)=>({...faq, id:index+'-'+i})).filter(faq=>{
      if (!terms.length) return true;
      const text = fold([category.name,faq.q,faq.a].join(' '));
      return terms.every(term=>text.includes(term));
    })})).filter(category=>category.faqs.length);
}
