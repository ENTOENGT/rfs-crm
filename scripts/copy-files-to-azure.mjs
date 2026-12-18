// Copy every file from Supabase Storage to Azure Blob storage, keeping the same paths (18 Dec 2026, move to Azure).
// Run in the Azure website console:   cd /home/site/wwwroot && node scripts/copy-files-to-azure.mjs
// Needs SUPABASE_SERVICE_ROLE_KEY (typed in the console), the Supabase project (SUPABASE_URL, or SUPA = the Supabase
// database address, which names the project) and AZURE_STORAGE_CONNECTION_STRING (already an app setting).
// Safe to run again: a file already in Azure with the same size is skipped, so go-live evening copies only what is new.
import { StorageClient } from '@supabase/storage-js';
import { BlobServiceClient } from '@azure/storage-blob';

const BUCKET = process.env.SUPABASE_STORAGE_BUCKET || 'tms-documents';
const key = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim().replace(/^['"]+|['"]+$/g, '');
const conn = process.env.AZURE_STORAGE_CONNECTION_STRING;
const ref = (process.env.SUPA || '').match(/postgres\.([a-z0-9]+)[:@]/i)?.[1];
const raw = (process.env.SUPABASE_URL || (ref ? `https://${ref}.supabase.co` : '')).trim().replace(/^['"]+|['"]+$/g, '');
const url = raw && new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`).origin;   // drops /rest/v1 and the like
const missing = [!key && 'SUPABASE_SERVICE_ROLE_KEY', !conn && 'AZURE_STORAGE_CONNECTION_STRING', !url && 'SUPA or SUPABASE_URL'].filter(Boolean);
if (missing.length) { console.error('Missing: ' + missing.join(', ')); process.exit(1); }

// legacy service_role keys (eyJ…) go in both headers; newer sb_secret_… keys in apikey only (same as src/server/storage.ts)
const headers = key.startsWith('eyJ') ? { apikey: key, Authorization: `Bearer ${key}` } : { apikey: key };
const from = new StorageClient(`${url}/storage/v1`, headers).from(BUCKET);
const to = BlobServiceClient.fromConnectionString(conn).getContainerClient(BUCKET);
await to.createIfNotExists();

// every file in the bucket; folders (id null) are walked, Supabase lists 1000 at a time
async function* walk(prefix = '') {
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await from.list(prefix, { limit: 1000, offset, sortBy: { column: 'name', order: 'asc' } });
    if (error) throw new Error(`Listing "${prefix || '/'}": ${error.message}`);
    for (const e of data) {
      const path = prefix ? `${prefix}/${e.name}` : e.name;
      if (e.id === null) yield* walk(path);
      else yield { path, size: e.metadata?.size ?? null, type: e.metadata?.mimetype };
    }
    if (data.length < 1000) return;
  }
}

let copied = 0, skipped = 0, failed = 0;
for await (const f of walk()) {
  const blob = to.getBlockBlobClient(f.path);
  try {
    const have = await blob.getProperties().catch((e) => (e?.statusCode === 404 ? null : Promise.reject(e)));
    if (have && (f.size == null || Number(have.contentLength) === f.size)) { skipped++; continue; }
    const { data, error } = await from.download(f.path);
    if (error) throw error;
    const buf = Buffer.from(await data.arrayBuffer());
    await blob.uploadData(buf, { blobHTTPHeaders: { blobContentType: f.type || data.type || 'application/octet-stream' } });
    if (++copied % 50 === 0) console.log(`... ${copied} copied`);
  } catch (e) { failed++; console.log(`FAILED ${f.path}: ${e?.message ?? e}`); }
}
console.log(`Done. Copied ${copied}, already there ${skipped}, failed ${failed}.`);
process.exit(failed ? 1 : 0);
