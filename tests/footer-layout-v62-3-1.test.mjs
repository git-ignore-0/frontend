import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=path=>readFileSync(new URL(`../${path}`,import.meta.url),'utf8');

// The footer markup and layout are tested on CommerceFooter (ui-2e).
test('Footer links remain data-driven',()=>{
  const jsx=read('src/shell/SiteFooter.tsx');
  assert.match(jsx,/footerNavigationLinks\(settings\)\.map/);
  assert.equal((jsx.match(/<BrandLogo/g)||[]).length,1);
});
