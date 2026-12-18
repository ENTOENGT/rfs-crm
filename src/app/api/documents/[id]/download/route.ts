import { NextResponse } from 'next/server';
import { requireActor } from '@/server/auth';
import { downloadUrl } from '@/server/documents';
import { route, redirect } from '@/server/http';
export const dynamic = 'force-dynamic';
export const fetchCache = 'force-no-store';   // storage links must always be fresh
// Permission is checked on every click; the storage link it redirects to expires in 2 minutes.
export const GET = route(async (req, { params }) => {
  const url = await downloadUrl(await requireActor(req), params.id, new URL(req.url).searchParams.get('view') === '1');
  return redirect(url, 302, { 'Cache-Control': 'no-store' });
});
