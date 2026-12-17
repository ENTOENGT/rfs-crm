// Files passed through the CRM: the local driver (development and tests) and Azure Blob storage,
// which is closed to the internet so the browser cannot reach it directly (17 Dec 2026).
// Every link is signed by the server after it checked the user's permission, and lasts 10 minutes.
import { NextResponse } from 'next/server';
import { readFile } from 'fs/promises';
import { fileStore, localPath, localWrite, verifyLocalSig } from '@/server/storage';
export const dynamic = 'force-dynamic';
export const fetchCache = 'force-no-store';   // storage links must always be fresh
const azure = () => !!process.env.AZURE_STORAGE_CONNECTION_STRING;
const enabled = () => azure() || (process.env.STORAGE_DRIVER === 'local' && !process.env.SUPABASE_URL);
const check = (req: Request, action: 'put' | 'get') => {
  const u = new URL(req.url);
  const key = u.searchParams.get('key') ?? '';
  const ok = enabled() && verifyLocalSig(key, action, Number(u.searchParams.get('exp')), u.searchParams.get('sig') ?? '');
  return { ok, key, name: u.searchParams.get('name') ?? 'file', inline: u.searchParams.get('inline') === '1' };
};
export async function PUT(req: Request) {
  const { ok, key } = check(req, 'put');
  if (!ok) return new NextResponse('Forbidden', { status: 403 });
  const buf = Buffer.from(await req.arrayBuffer());
  if (buf.length > 10 * 1024 * 1024) return new NextResponse('Too large', { status: 413 });
  const type = req.headers.get('content-type') ?? 'application/octet-stream';
  if (azure()) await fileStore().write(key, buf, type);
  else await localWrite(key, buf, type);
  return NextResponse.json({ Key: key });
}
export async function GET(req: Request) {
  const { ok, key, name, inline } = check(req, 'get');
  if (!ok) return new NextResponse('Forbidden', { status: 403 });
  try {
    const store = fileStore();
    const [buf, type] = azure()
      ? await Promise.all([store.read(key), store.stat(key).then((s) => s?.contentType ?? 'application/octet-stream')])
      : await Promise.all([readFile(localPath(key)), readFile(localPath(key) + '.type', 'utf8')]);
    return new NextResponse(new Uint8Array(buf), { headers: { 'content-type': type, 'cache-control': 'private, no-store',
      'content-disposition': `${inline ? 'inline' : 'attachment'}; filename="${name.replace(/"/g, '')}"` } });
  } catch { return new NextResponse('Not found', { status: 404 }); }
}
