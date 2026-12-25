import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {createRequire} from "node:module";
import { dirname, join, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const require=createRequire(import.meta.url);
const ts=require("typescript");

const {renderToStaticMarkup}=require("react-dom/server");

function load(file,imports={},globals={}){
  const code=ts.transpileModule(readFileSync(join(root,file),"utf8"),{
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX},
  }).outputText;
  const exports={};
  vm.runInNewContext(code,{exports,URL,URLSearchParams,...globals,require:id=>{
    if(id in imports)return imports[id];
    if(id==="react/jsx-runtime")return require(id);
    if(id==="@/components/UI")return load("src/components/UI.tsx",imports,globals);
    if(id.startsWith("@/"))return load(id.replace("@/","src/")+".ts",imports,globals);
    throw new Error(`Unexpected import ${id}`);
  }});
  return exports;
}

const share=load("src/account/referral-share.ts");

test("referral sharing builds a localized same-site invitation URL", () => {
  assert.equal(
    share.buildReferralUrl('https://naturalfarmingvietnam.com/', 'NFV 123/456', 'vi'),
    'https://naturalfarmingvietnam.com/share/ref/NFV%20123%2F456?locale=vi',
  );
});

test("referral sharing keeps exactly one invitation URL in edited messages", () => {
  const url='https://naturalfarmingvietnam.com/ref/NFV2345678?locale=en';
  assert.equal(share.messageWithReferralUrl('Join me',url),'Join me\n'+url);
  assert.equal(share.messageWithReferralUrl('Join me '+url,url),'Join me '+url);
  assert.equal(share.messageWithReferralUrl('First '+url+' duplicate '+url,url),'First '+url+' duplicate');
  assert.equal(share.messageWithReferralUrl('',url),url);
});

test("referral sharing builds encoded desktop platform targets", () => {
  const referralUrl='https://naturalfarmingvietnam.com/share/ref/NFV2345678?locale=en';
  const targets=share.buildReferralShareTargets({
    origin:'https://naturalfarmingvietnam.com',
    code:'NFV2345678',
    locale:'en',
    message:'Join Natural Farming Vietnam',
    emailSubject:'Discover Natural Farming Vietnam',
  });
  const facebook=new URL(targets.facebook);
  assert.equal(facebook.origin+facebook.pathname,'https://www.facebook.com/sharer/sharer.php');
  assert.equal(facebook.searchParams.get('u'),referralUrl);
  assert.equal(facebook.searchParams.has('text'),false);
  const whatsapp=new URL(targets.whatsapp);
  assert.equal(whatsapp.origin+whatsapp.pathname,'https://wa.me/');
  assert.equal(whatsapp.searchParams.get('text'),'Join Natural Farming Vietnam\n'+referralUrl);
  const email=new URL(targets.email);
  assert.equal(email.protocol,'mailto:');
  assert.ok(!targets.email.includes('+'),'mail apps show a plus as it is');
  assert.equal(email.searchParams.get('subject'),'Discover Natural Farming Vietnam');
  assert.equal(email.searchParams.get('body'),'Join Natural Farming Vietnam\n'+referralUrl);
});

test("invitation previews use a 1200 by 630 Open Graph image",()=>{
  const image=readFileSync(join(root,"app/share/ref/[code]/opengraph-image/route.tsx"),"utf8");
  assert.match(image,/new ImageResponse/);
  assert.match(image,/width:\s*1200/);
  assert.match(image,/height:\s*630/);
});

test("share HTML forwards immediately without a landing screen or hydration",async()=>{
  const page=load("app/share/ref/[code]/page.tsx",{
    "next/navigation":{notFound:()=>{throw new Error("NEXT_NOT_FOUND")}},
    "@/auth/server/config":{publicSiteOrigin:()=>"https://site.test"},
  });
  await assert.rejects(page.default({params:{code:"bad"},searchParams:{}}),/NEXT_NOT_FOUND/);
  for(const locale of ["vi","en"]){
    const props={params:{code:"nfv2345678"},searchParams:{locale}};
    const metadata=await page.generateMetadata(props);
    assert.equal(metadata.robots.index,false);
    assert.equal(metadata.robots.follow,false);
    assert.equal(metadata.openGraph.images[0].url,`https://site.test/share/ref/NFV2345678/opengraph-image?locale=${locale}`);
    const html=renderToStaticMarkup(await page.default(props));
    const target=`/ref/NFV2345678?locale=${locale}`;
    assert.ok(html.includes(`content="0;url=${target}"`));
    assert.doesNotMatch(html,/<main|<button|<a /);
  }
});

test("both default messages separate the public website from the personal link",()=>{
  const {copyText}=load("src/data/account-copy.ts");
  for(const locale of ["vi","en"]){
    const link="https://site.test/share/ref/NFV2345678?locale="+locale;
    const message=copyText(locale,"ref.defaultShareMessage",{link});
    assert.ok(message.includes("🌱\nhttps://www.naturalfarmingvietnam.com/\n\n"));
    assert.ok(message.endsWith("\n"+link));
    assert.equal(message.split(link).length,2);
    assert.ok(message.includes(locale==="vi"?"Cả bạn và tôi":"I get a bonus and so do you!"));
  }
});

test("referral preview copy is complete in both locales",()=>{
  const {referralShareContent}=load("src/account/referral-share-content.ts");
  for(const locale of ["vi","en"]){
    const copy=referralShareContent(locale);
    for(const key of ["eyebrow","title","description","visualNote","imageAlt"])assert.ok(copy[key]);
  }
  assert.match(referralShareContent("vi").title,/Nông sản/);
  assert.match(referralShareContent("en").title,/Naturally grown/);
});

test("home invitation offers signup or account review and dismissal only clears the banner",()=>{
  const document={cookie:"nfv_invite_banner=guest"};
  let status="checking";
  const {ReferralBanner}=load("src/screens/home/ReferralBanner.tsx",{
    react:{useSyncExternalStore:(_,read)=>read()},
    "@/auth/AuthProvider":{useAuth:()=>({status})},
  },{document,window:new EventTarget(),Event});
  assert.equal(ReferralBanner({locale:"vi"}),null);
  status="guest";
  const banner=ReferralBanner({locale:"vi"});
  assert.equal(banner.props["aria-label"],"Lời mời từ bạn bè");
  const actions=banner.props.children[1];
  assert.equal(actions.props.className,"home-invite-actions");
  const [signup,dismiss]=actions.props.children;
  const html=renderToStaticMarkup(actions);
  assert.match(html,/<a [^>]*class="btn nfv-button"/);
  assert.match(html,/<button [^>]*class="btn nfv-button btn-outline"/);
  assert.equal(signup.props.children,"Đăng ký ngay");
  assert.equal(dismiss.props.children,"Khám phá trước");
  assert.match(signup.props.href,/^\/api\/auth\/register\?locale=vi/);
  dismiss.props.onClick();
  assert.match(document.cookie,/^nfv_invite_banner=; Path=\/; Max-Age=0/);
  assert.equal(ReferralBanner({locale:"vi"}),null);
  status="authenticated";
  document.cookie="nfv_invite_banner=NFV2345678";
  assert.equal(ReferralBanner({locale:"en"}).props.children[1].props.children[0].props.href,"/account/en?tab=referrals&ref=NFV2345678");
});
