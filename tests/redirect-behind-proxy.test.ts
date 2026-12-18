// 18 Dec 2026: behind Azure's front door the server sees itself as localhost:8080. Redirects must not be built
// from req.url, or people land on https://localhost:8080 (seen after connecting Outlook on Azure).
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';

test('redirects stay on the address the browser is on (relative Location)', async () => {
  const { redirect } = await import('../src/server/http');
  const r = redirect('/outlook?connected=a%40b.com', 302, { 'Cache-Control': 'no-store' });
  assert.equal(r.status, 302);
  assert.equal(r.headers.get('location'), '/outlook?connected=a%40b.com');
  assert.equal(r.headers.get('cache-control'), 'no-store');

  const cb = await import('../src/app/api/outlook/callback/route');
  const res = await cb.GET(new NextRequest('http://localhost:8080/api/outlook/callback?code=x&state=y'));
  assert.equal(res.headers.get('location'), '/login');   // not signed in → login, on the same site
});
