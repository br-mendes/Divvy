import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

// Legacy endpoint without a verified implementation. Never claim success.
function unavailable() {
  return NextResponse.json({ok:false,message:'Operação indisponível nesta rota.'},
    {status:501,headers:{'Cache-Control':'no-store'}});
}

export {unavailable as GET,unavailable as POST,unavailable as PUT,unavailable as PATCH,unavailable as DELETE};
