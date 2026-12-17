// Azure Blob storage (17 Dec 2026). Runs against the Azurite emulator when AZURITE_CONN is set, e.g.
//   npx azurite-blob --inMemoryPersistence &  AZURITE_CONN='DefaultEndpointsProtocol=http;AccountName=devstoreaccount1;AccountKey=…;BlobEndpoint=http://127.0.0.1:10000/devstoreaccount1;'
// Skipped otherwise, so the normal test run needs no emulator.
import { test } from 'node:test'; import assert from 'node:assert/strict';

const conn = process.env.AZURITE_CONN;
test('Azure storage: files go through the CRM, folder made on first use, never overwritten', { skip: !conn }, async () => {
  process.env.AZURE_STORAGE_CONNECTION_STRING = conn;
  process.env.SUPABASE_URL = 'https://abcdefghijklmnop.supabase.co';   // Azure must win over Supabase
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'x';
  const { fileStore } = await import('../src/server/storage');
  const route = await import('../src/app/api/dev-storage/route');
  const store = fileStore();
  assert.equal(store.driver, 'azure');
  const key = `test/${Date.now()}/a.pdf`;

  // upload: the browser gets a link to our own server, not to Azure
  const up = await store.createUpload(key, 'application/pdf');
  assert.match(up.url, /^\/api\/dev-storage\?key=/);
  const put = await route.PUT(new Request('http://x' + up.url, { method: 'PUT', headers: up.headers, body: Buffer.from('%PDF-1 hello') }));
  assert.equal(put.status, 200);
  assert.deepEqual(await store.stat(key), { size: 12, contentType: 'application/pdf' });
  assert.equal((await store.read(key)).toString(), '%PDF-1 hello');

  // the same key is never overwritten
  await assert.rejects(store.write(key, Buffer.from('other'), 'text/plain'), /STORAGE_ERROR|File storage error/);
  assert.equal((await store.read(key)).toString(), '%PDF-1 hello');

  // download through the CRM, with the right name and type
  const get = await route.GET(new Request('http://x' + await store.downloadUrl(key, 'Invoice "1".pdf')));
  assert.equal(get.status, 200);
  assert.equal(get.headers.get('content-type'), 'application/pdf');
  assert.equal(get.headers.get('content-disposition'), 'attachment; filename="Invoice 1.pdf"');
  assert.equal(Buffer.from(await get.arrayBuffer()).toString(), '%PDF-1 hello');
  const inline = await route.GET(new Request('http://x' + await store.downloadUrl(key, 'a.pdf', true)));
  assert.match(inline.headers.get('content-disposition')!, /^inline/);

  // a changed or expired link is refused
  const bad = (await store.downloadUrl(key, 'a.pdf')).replace(/sig=[^&]+/, 'sig=nope');
  assert.equal((await route.GET(new Request('http://x' + bad))).status, 403);

  // delete; a missing file reads as "not there"
  await store.remove(key);
  assert.equal(await store.stat(key), null);
  assert.equal((await route.GET(new Request('http://x' + await store.downloadUrl(key, 'a.pdf')))).status, 404);
  await store.remove(key);   // deleting twice is fine
});
