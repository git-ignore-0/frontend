import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const file=path=>readFileSync(new URL(`../${path}`,import.meta.url),'utf8');

test('v2 logo is canonical asset reused by one BrandLogo in Header and Footer',()=>{
  const logo=file('src/components/brand/BrandLogo.tsx');
  const site=file('src/shell/SiteHeader.tsx');
  const footer=file('src/shell/SiteFooter.tsx');
  assert.match(logo,/BRAND_IMAGES\[variant\]/);
  assert.match(logo,/aria-label/);
  assert.match(logo,/alt=""/);
  assert.match(site,/<BrandLogo locale=\{ui\.locale\}/);
  assert.match(footer,/<BrandLogo locale=\{ui\.locale\} variant="footer"/);
  assert.doesNotMatch(site,/brand-symbol|NATURAL FARMING VIETNAM|<strong>NFV/);
});

test('Footer reproduces v2 brand/contact/links/copyright grouping',()=>{
  const footer=file('src/shell/SiteFooter.tsx');
  const data=file('src/data/footer-navigation.ts');
  for(const required of ['<CommerceFooter','contact={{','links={links}','legal={','mailto:']){
    assert.ok(footer.includes(required),required);
  }
  assert.match(data,/FOOTER_LINKS:[^=]+=/);
  const block=data.split('export const FOOTER_LINKS:')[1].split('];')[0];
  assert.equal((block.match(/\{id:/g)||[]).length,10);
  assert.match(data,/mainNavigationItems\(settings\)\.find/);
  assert.match(data,/SITE_ORIGIN/);
  assert.match(data,/href:resolveMainNavHref\(shared,locale\)/);
});

// Footer and header rules left the legacy CSS with the move to CommerceFooter/CommerceHeader.
test('Brand CSS is isolated and the replaced header/footer CSS is removed',()=>{
  const newStyles=file('app/styles/07-brand-and-footer.css');
  const styles=file('app/styles/legacy.css');
  assert.match(styles,/07-brand-and-footer\.css/);
  assert.match(newStyles,/\.nfv-brand-logo/);
  assert.doesNotMatch(newStyles,/nfv-site-footer|nfv-app--full-height|site-header/);
  const original=file('app/styles/00-foundation-and-store.css')+'\n'+file('app/styles/10-account-and-responsive.css');
  assert.doesNotMatch(original,/\.brand\b|\.brand-symbol|\.footer\b|\.footer-links/);
  assert.doesNotMatch(original,/\.site-header|\.header-inner|\.header-actions|\.header-text-btn|\.locale-button|\.account-button/);
  assert.doesNotMatch(file('app/styles/05-main-navigation.css'),/\.site-header|\.main-nav|\.nfv-nav-link|\.header-cart/);
  assert.match(file('app/NFVClientApp.tsx'),/from "@\/shell\/SiteFooter"/);
});
