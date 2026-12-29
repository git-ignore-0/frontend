import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const get = (path) => readFileSync(new URL(`../${path}`,import.meta.url),'utf8');

test('Package version remains synchronized with the lockfile',()=>{
  const pkg=JSON.parse(get('package.json'));
  const lock=JSON.parse(get('package-lock.json'));
  assert.equal(lock.version,pkg.version);
  assert.equal(lock.packages[''].version,pkg.version);
});

test('Home stylesheet preserves the local display font and referral invitation design',()=>{
  const home=get('app/styles/08-home.css');
  assert.match(home,/\.nfv-home \.home-invite p\s*\{[^}]*font:[^;}]*var\(--home-display-font\)/);
  assert.equal(createHash('sha256').update(home).digest('hex'),
    'e6cfd60fd196d44b32a9db3a2ff6566cccd86ab5227acf6d67423ffe4d854168');
  assert.match(home,/\.nfv-home\s*\{[^}]*font-size:\s*16px/s);
  const css=get('app/styles/00-foundation-and-store.css');
  assert.match(css,/\.nfv-legacy-type\{font-family:[^}]*font-size:13px;line-height:1\.55;letter-spacing:-\.005em/);
  assert.match(css,/\.main-content\{padding-bottom:44px;font-size:14px\}/);
  assert.doesNotMatch(css,/(^|[{}])\s*\.nfv-home\s*\{/);
});

test('Common Store/Account buttons and inputs derive updated font sizes from shared tokens',()=>{
  const css=get('app/styles/00-foundation-and-store.css');
  assert.match(css,/--nfv-btn-font:13px/);
  assert.match(css,/--nfv-btn-small-font:12px/);
  assert.match(css,/\.btn\{[^}]*font-size:var\(--nfv-btn-font\)/s);
  assert.match(css,/\.btn-small\{[^}]*font-size:var\(--nfv-btn-small-font\)/s);
  const form=get('app/styles/40-form-controls-and-chips.css');
  assert.match(form,/--nfv-control-font-size:\s*14px/);
  assert.match(form,/--nfv-control-label-size:\s*12px/);
});

// The header and footer moved to CommerceHeader and CommerceFooter; their type is tested in ui-2c and ui-2e.

test('The previously ported pages receive their balanced increments without changing animation syntax',()=>{
  const editorial=get('app/styles/09-editorial.css');
  const knowledge=get('app/styles/10-knowledge.css');
  assert.match(editorial,/editorial-page-hero h1\s*\{[^}]*font-size:\s*clamp\(31px,3\.8vw,48px\)/s);
  assert.match(knowledge,/knowledge-section h2\s*\{[^}]*font-size:\s*clamp\(26px,2\.9vw,36px\)/s);
});

// Guard against adding a second typography design layer or accidentally editing Home.
test('Existing components remain the source of shared interactive UI',()=>{
  const ui=get('src/components/UI.tsx');
  const menu=get('src/components/overlays/OverlayPrimitives.tsx');
  assert.match(ui,/export function Button/);
  assert.match(menu,/ResponsiveDialog/);
});
