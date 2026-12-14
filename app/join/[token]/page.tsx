import { redirect } from 'next/navigation';

export default async function Join(props: { params: Promise<{ token: string }> }) {
  const params = await props.params;
  redirect('/invite/' + encodeURIComponent(params.token));
}
