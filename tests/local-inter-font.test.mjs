import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';

const read = (file) => readFileSync(new URL('../'+file, import.meta.url));
const digest = (data) => createHash('sha256').update(data).digest('hex');

test('Inter Latin self-hosted: exact official WOFF2 and license preserved',()=>{
  const font=read('app/fonts/Inter-latin.woff2'),license=read('app/fonts/Inter-OFL.txt');
  assert.equal(font.subarray(0,4).toString(),'wOF2');
  assert.equal(font.length,48260);
  assert.equal(digest(font),'b7d69bafd0704aab5f420a560e89d7d1d9794670d298c0f9c643313cc15fbe38');
  assert.equal(digest(license),'5b9321a4298cfeb6b34354164a1c3afc3db114569984c502b9b35d988fd58c57');
  assert.match(license.toString(),/SIL Open Font License, Version 1\.1/);
});

test('layout uses local Inter and preserves existing body class without Google fetch',()=>{
  const layout=read('app/layout.tsx').toString();
  assert.match(layout,/import localFont from 'next\/font\/local'/);
  assert.match(layout,/localFont\(\{[\s\S]*src: '\.\/fonts\/Inter-latin\.woff2'[\s\S]*weight: '100 900'[\s\S]*style: 'normal'[\s\S]*display: 'swap'[\s\S]*adjustFontFallback: 'Arial'/);
  assert.match(layout,/<body className=\{inter\.className\}>/);
  assert.doesNotMatch(layout,/next\/font\/google|fonts\.googleapis/);
});
