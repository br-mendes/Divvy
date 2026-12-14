import { createClient } from '@supabase/supabase-js';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { join } from 'node:path';
import { mkdir, mkdtemp, writeFile, rm, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';

const archive = fileURLToPath(new URL('./archive.mjs', import.meta.url));
const digest = bytes => createHash('sha256').update(bytes).digest('hex');

export async function snapshot(storage, destination, expectedCount) {
  if (!Number.isSafeInteger(expectedCount) || expectedCount < 0) throw Error('Expected object count required');
  const {data: buckets, error} = await storage.listBuckets();
  if (error || !buckets) throw Error('Bucket inventory unavailable');
  const scratch = await mkdtemp(join(tmpdir(), 'divvy-storage-'));
  const objects = [];
  const seen = new Set();
  const transfer = (mode,source,target) => execFileSync(process.execPath,[archive,mode,source,target],
    {env:{DIVVY_KEY_FILE:process.env.DIVVY_KEY_FILE}});
  async function seal(bytes, name) {
    const plain = join(scratch, 'object');
    const copy = join(scratch, 'check');
    const encrypted = join(destination, name);
    await writeFile(plain,bytes,{mode:0o600});
    transfer('seal',plain,encrypted);
    transfer('open',encrypted,copy);
    if (digest(bytes)!==digest(await readFile(copy))) throw Error('Snapshot verification failed');
    await rm(plain);
    await rm(copy);
  }
  async function visit(bucket, prefix) {
    const api = storage.from(bucket.name);
    for (let offset=0;;) {
      const {data,error} = await api.list(prefix,{offset,limit:100,sortBy:{column:'name',order:'asc'}});
      if (error || !data) throw Error('Object listing failed');
      if (!data.length) break;
      for (const row of data) {
        if (!row.name || ['.','..'].includes(row.name) || row.name.includes('/')) throw Error('Unexpected object name');
        const path = prefix ? prefix+'/'+row.name : row.name;
        const key = JSON.stringify([bucket.name,path]);
        if (seen.has(key)) throw Error('Inventory changed during snapshot');
        seen.add(key);
        if (row.id === null) { await visit(bucket,path); continue; }
        if (!row.id || objects.length >= expectedCount) throw Error('Unexpected inventory');
        const download = await api.download(path);
        if (download.error || !download.data) throw Error('Object download failed');
        const bytes = Buffer.from(await download.data.arrayBuffer());
        if (row.metadata?.size != null && Number(row.metadata.size)!==bytes.length) throw Error('Size changed');
        const file = objects.length+'.dvy';
        await seal(bytes,file);
        objects.push({bucket:bucket.name,path,file,sha256:digest(bytes),bytes:bytes.length,type:download.data.type});
      }
      offset += data.length;
    }
  }
  try {
    await mkdir(destination,{mode:0o700});
    for (const bucket of buckets) await visit(bucket,'');
    if (objects.length!==expectedCount) throw Error('Incomplete inventory');
    await seal(Buffer.from(JSON.stringify({buckets,objects})), 'manifest.dvy');
  } finally {
    await rm(scratch,{recursive:true,force:true});
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const {DIVVY_STORAGE_URL:url, DIVVY_STORAGE_KEY:key} = process.env;
  if (!key || !url || !/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(url)) throw Error('Configure the Supabase project');
  const db = createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
  await snapshot(db.storage,process.argv[2],Number(process.argv[3]));
  console.log('Verified encrypted Storage snapshot');
}
