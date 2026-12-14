import { redirect } from 'next/navigation';

export default function Join({ params }: { params: { token: string } }) {
  redirect('/invite/' + encodeURIComponent(params.token));
}
