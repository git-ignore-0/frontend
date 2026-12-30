import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join,resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const read=p=>readFileSync(join(root,p),'utf8');
test('Overlays have a single scroll-lock owner',()=>{
 assert.doesNotMatch(read('src/state/NFVContext.tsx'),/classList\.toggle\("noscroll"/);
 assert.doesNotMatch(read('src/components/overlays/useOverlayDialog.ts'),/style\.overflow/);
 assert.match(read('src/components/overlays/OverlayPrimitives.tsx'),/<RemoveScroll forwardProps allowPinchZoom>/);
});
test('Business pagination is not duplicated inside UI primitives',()=>{
 assert.doesNotMatch(read('src/components/UI.tsx'),/export function PagedList/);
 assert.match(read('src/components/account/PagedList.tsx'),/export function PagedList/);
 assert.doesNotMatch(read('app/styles/00-foundation-and-store.css'),/\.drawer-head h2\{/);
});
test('Paged lists do not repeat an end message after the visible total',()=>{
 const pagedList=read('src/components/account/PagedList.tsx');
 assert.doesNotMatch(pagedList,/Đã hiển thị hết|All items shown|hist-end/);
});
