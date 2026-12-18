import { createServerClient } from '@supabase/ssr';
import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

export async function middleware(req: NextRequest) {
  let res = NextResponse.next({ request: req });
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => req.cookies.getAll(),
        setAll(changes: Array<{ name: string; value: string; options: any }>) {
          changes.forEach(({ name, value }) => req.cookies.set(name, value));
          res = NextResponse.next({ request: req });
          changes.forEach(({ name, value, options }) => res.cookies.set(name, value, options));
        },
      },
    }
  );
  const redirect = (url: URL) => {
    const response = NextResponse.redirect(url);
    res.cookies.getAll().forEach(cookie => response.cookies.set(cookie));
    return response;
  };
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const path = req.nextUrl.pathname;

  const isAuthRoute = path === '/auth/login' || path === '/auth/signup';
  const isProtected =
    path.startsWith('/dashboard') ||
    path.startsWith('/groups') ||
    path === '/group' ||
    path.startsWith('/profile') ||
    path.startsWith('/divvy') ||
    path.startsWith('/admin');

  // /join e publico (a pagina ja lida com logado/nao-logado)
  if (!user && isProtected) {
    const redirectUrl = new URL('/auth/login', req.url);
    redirectUrl.searchParams.set('redirect', path + (req.nextUrl.search || ''));
    return redirect(redirectUrl);
  }

  // A tela de /admin consulta a API antes de exibir dados, inclusive no primeiro cadastro de MFA.
  if (user && isAuthRoute) {
    const destination = req.nextUrl.searchParams.get('redirect') || req.nextUrl.searchParams.get('next');
    if (destination === '/admin' || destination === '/admin/') {
      return redirect(new URL('/admin', req.url));
    }
    return redirect(new URL('/groups', req.url));
  }

  return res;
}

export const config = {
  matcher: [
    '/dashboard/:path*',
    '/groups/:path*',
    '/group',
    '/profile/:path*',
    '/divvy/:path*',
    '/admin/:path*',
    '/auth/:path*',
    '/join/:path*',
  ],
};
