import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync,readdirSync} from 'node:fs';
const root=new URL('../',import.meta.url),read=path=>readFileSync(new URL(path,root),'utf8');
const font='node_modules/@fontsource-variable/noto-serif/';

test('display serif is imported once, local and consistent across its consumers',()=>{
 const layout=read('app/layout.tsx'),home=read('app/styles/08-home.css');
 assert.equal(layout.split('@fontsource-variable/noto-serif/wght.css').length-1,1);
 assert.match(home,/--home-display-font:\s*"Noto Serif Variable", Georgia, serif;/);
 assert.equal((home.match(/--home-display-font:/g)??[]).length,1);
 const css=readdirSync(new URL('app/styles/',root)).filter(name=>name.endsWith('.css')).map(name=>read('app/styles/'+name)).join('\n');
 assert.doesNotMatch(css,/raw\.githubusercontent\.com|NFV Display Serif|["']Noto Serif["']/);
 assert.doesNotMatch(layout,/04-editorial-fonts/);
 assert.equal(existsSync(new URL('app/styles/04-editorial-fonts.css',root)),false);
});

test('local serif covers Vietnamese and weights 400, 600 and 700 with redistributable WOFF2 assets',()=>{
 const css=read(font+'wght.css'),metadata=JSON.parse(read(font+'metadata.json'));
 assert.ok(metadata.subsets.includes('vietnamese'));
 for(const weight of [400,600,700])assert.ok(metadata.weights.includes(weight));
 const vietnamese=css.split(/\n\n/).find(block=>block.includes('noto-serif-vietnamese-wght-normal'));
 assert.match(vietnamese,/font-weight:\s*100 900/);
 for(const range of ['U+0102-0103','U+0110-0111','U+01A0-01A1','U+01AF-01B0','U+1EA0-1EF9','U+0300-0301','U+0303-0304','U+0323'])assert.ok(vietnamese.includes(range),range);
 for(const [,path]of css.matchAll(/url\(\.\/([^)]*\.woff2)\)/g)){
  const file=readFileSync(new URL(font+path,root));assert.equal(file.subarray(0,4).toString(),'wOF2');assert.ok(file.length>1000);
 }
 assert.equal(JSON.parse(read(font+'package.json')).license,'OFL-1.1');
 assert.equal(read('public/licenses/noto-serif-OFL.txt'),read(font+'LICENSE'));
});
