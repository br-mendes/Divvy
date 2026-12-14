// Stream a dump through authenticated encryption. Never pass the key on argv.
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { createReadStream, createWriteStream, readFileSync, openSync, readSync, closeSync, statSync, rmSync } from 'node:fs';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
const [, , mode, src, dest] = process.argv;
if (!['seal','open'].includes(mode) || !dest || !process.env.DIVVY_KEY_FILE)
  throw Error('Use seal|open INPUT OUTPUT and DIVVY_KEY_FILE');
const keyFile = process.env.DIVVY_KEY_FILE;
if (statSync(keyFile).mode & 0o077) throw Error('Use private key permissions (0600)');
const key = readFileSync(keyFile);
if (key.length !== 32) throw Error('Expected a random 32-byte key');
const seal = mode === 'seal';
const size = statSync(src).size;
if (!seal && size < 28) throw Error('Empty or incomplete file');
const iv = randomBytes(12);
const tag = Buffer.alloc(16);
if (!seal) {
  const fd = openSync(src,'r');
  try {
    if (readSync(fd,iv,0,12,0)!==12 || readSync(fd,tag,0,16,size-16)!==16) throw Error('Truncated');
  } finally { closeSync(fd); }
}
const cipher = seal ? createCipheriv('aes-256-gcm',key,iv) : createDecipheriv('aes-256-gcm',key,iv);
if (!seal) cipher.setAuthTag(tag);
const fd = openSync(dest,'wx',0o600);
try {
  const out = createWriteStream(dest,{fd});
  if (seal) out.write(iv);
  const input = !seal && size === 28 ? Readable.from([]) : createReadStream(src,seal?{}:{start:12,end:size-17});
  await pipeline(input,cipher,out,{end:!seal});
  if (seal) {
    const { finished } = await import('node:stream/promises');
    out.end(cipher.getAuthTag());
    await finished(out);
  }
} catch (e) { rmSync(dest,{force:true}); throw e; }
