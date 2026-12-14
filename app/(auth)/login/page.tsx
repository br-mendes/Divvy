import { redirect } from 'next/navigation';

export default async function LoginRedirect(
  props: {
    searchParams?: Promise<{ [key: string]: string | string[] | undefined }>;
  }
) {
  const searchParams = await props.searchParams;
  const raw = searchParams?.redirect ?? searchParams?.next;
  const redirectParam = Array.isArray(raw) ? raw[0] : raw;

  const suffix = redirectParam ? `?redirect=${encodeURIComponent(redirectParam)}` : '';
  redirect(`/auth/login${suffix}`);
}
