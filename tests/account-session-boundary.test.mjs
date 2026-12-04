import {loadStoreModule} from "./helpers/load-store-module.mjs";
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import vm from 'node:vm';
const require=createRequire(import.meta.url),React=require('react'),jsx=require('react/jsx-runtime'),{renderToStaticMarkup}=require('react-dom/server'),ts=require('typescript');
const root=new URL('../',import.meta.url);
function loadModule(path, resolve, globals={}){
 const exports={};
 vm.runInNewContext(ts.transpileModule(readFileSync(new URL(path,root),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText,{exports,URL,URLSearchParams,...globals,require:name=>
  name==='@/lib/phone-number'||name.endsWith('/phone-number.ts')?loadModule('src/lib/phone-number.ts',()=>({})):resolve(name)
 });
 return exports;
}
function renderAccount(auth,owner,{locale='vi',tab='profile',email=`${owner}@example.com`,shippingAddress,data,onRetry,accountHooks,accountUI,onAddressEdit,onAddressFields}={}){
const ui=accountUI??{locale,accountTab:tab,accountHubOpen:false,accountFetchState:{}};
const context={accountSessionKey:owner,data:data??{profile:{name:`Name ${owner}`,phone:'+84901234567',email,dateOfBirth:null},shippingAddress},ui,patch(update){Object.assign(ui,update)},refreshResource:async()=>{}};
const cache=new Map();
function load(path){
 if(cache.has(path))return cache.get(path);
 const exports=loadModule(path,name=>{
  if(name==='react')return path==='src/screens/Account.tsx'&&accountHooks?accountHooks.react:React;if(name==='react/jsx-runtime')return jsx;
  if(name==='@/state/NFVContext')return {useNFV:()=>context};
  if(name==='@/auth/AuthProvider')return {useAuth:()=>auth};
  if(name==='@/data/account-navigation')return load('src/data/account-navigation.ts');
  if(name==='@/data/checkout-continuation-copy')return load('src/data/checkout-continuation-copy.ts');
  if(name==='@/screens/AccountProfile')return load('src/screens/AccountProfile.tsx');
  if(name==='@/data/account-copy')return load('src/data/account-copy.ts');
  if(name==='@/auth/site-auth')return load('src/auth/site-auth.ts');
  if(name==='@/screens/profile-presentation')return {profileBirthDate:()=>''};
  if(name==='@/account/shipping-address-model')return {reviewShippingAddress:()=>({complete:false,missing:[]})};
  if(name==='@/hooks/useSupportedShippingAreas')return {useSupportedShippingAreas:()=>({areas:[],loading:false,error:false})};
  if(name==='@/components/account/ShippingAddressFields')return {ShippingAddressFields:props=>{
   onAddressFields?.(props);
   return React.createElement('input',{name:'address',defaultValue:props.value.address});
  }};
  if(name==='@/components/UI')return {Icon:()=>null,Button:({children,onClick,disabled})=>{
   if((Array.isArray(children)?children:[]).includes('Chỉnh sửa'))onAddressEdit?.(onClick);
   return React.createElement('button',{disabled},children);
  },ActionLink:({children,href})=>React.createElement('a',{href},children),DataState:({title,kind,action})=>{
   if(action)onRetry?.(action.onClick);
   return React.createElement('p',{'data-state':kind},title,action&&React.createElement('button',{onClick:action.onClick},action.label));
  },Section:({title,actions,children})=>React.createElement('section',null,React.createElement('h2',null,title),actions,children)};
  if(name==='@/components/store/StorePrimitives')return load('src/components/store/StorePrimitives.tsx');
  if(name==='@/lib/format')return {formatAddress:address=>address.detail};
  if(name==='@/screens/AccountOrders')return {GuestOrderLookup:()=>null};
  if(name==='@/components/auth/GuestAuthActions')return {GuestAuthActions:()=>null};
  if(name==='@/components/auth/LogoutButton')return {LogoutButton:()=>null};
  return {};
 });cache.set(path,exports);return exports;
}
const {Account}=load('src/screens/Account.tsx');
return renderToStaticMarkup(accountHooks?accountHooks.element(Account):React.createElement(Account));
}

const tick=()=>new Promise(resolve=>setImmediate(resolve));
const user=(sub,name,email)=>({sub,name,email,email_verified:true,login_phone_number:'+84901234567',phone_number:'+84901234567',date_of_birth:null,status:'active',locale:'vi',roles:['member']});
const userA=user('11111111-1111-4111-8111-111111111111','Account A','a@example.com');
const userB=user('22222222-2222-4222-8222-222222222222','Account B','b@example.com');
const sessionResponse=user=>Response.json({data:{user,binding:user?.sub??"guest"}});

function providerHooks(){
 const slots=[],effects=[];
 let cursor=0;
 const changed=(old,deps)=>!old||deps.some((value,index)=>!Object.is(value,old[index]));
 const react={
  createContext:()=>({Provider:'provider'}),
  useState(initial){
   const index=cursor++;
   if(!(index in slots))slots[index]=typeof initial==='function'?initial():initial;
   return [slots[index],value=>{slots[index]=typeof value==='function'?value(slots[index]):value}];
  },
  useRef(current){return slots[cursor++]??={current}},
  useEffect(effect,deps){
   const index=cursor++;
   const old=slots[index];
   if(changed(old?.deps,deps))effects.push(()=>{old?.cleanup?.();slots[index]={deps,cleanup:effect()}});
  },
  useMemo(compute,deps){
   const index=cursor++;
   if(changed(slots[index]?.deps,deps))slots[index]={deps,value:compute()};
   return slots[index].value;
  },
  useCallback(callback,deps){return react.useMemo(()=>callback,deps)},
 };
 react.useLayoutEffect=react.useEffect;
 return {react,element(component){cursor=0;return component({children:null})},render(component){return this.element(component).props.value},commit(){for(const effect of effects.splice(0))effect()}};
}

function tabHarness({getShippingAddress=async()=>null,saveShippingAddress=async value=>value}={}){
 const sessionRequests=[];
 const window=new EventTarget(),document=new EventTarget();
 const stored=new Map();
 window.sessionStorage={getItem:key=>stored.get(key)??null,setItem:(key,value)=>stored.set(key,value),removeItem:key=>stored.delete(key)};
 document.visibilityState='visible';document.cookie='';
 const load=(path,resolve=()=>({}))=>loadModule(path,resolve,{window,document,queueMicrotask,Error});
 const sessionContext={GUEST_SESSION_BINDING:'guest',browserSessionEpoch:()=>null,verifyPageSession:()=>true,onPageSessionRetired:()=>()=>{},retirePageSession(){}};
 const service=loadModule('src/auth/auth-service.ts',name=>name.includes('core-user')?load('src/auth/core-user.ts'):sessionContext,{
  fetch:path=>{assert.equal(path,'/api/auth/session');return new Promise(resolve=>sessionRequests.push(resolve))},
 });
 const authHooks=providerHooks(),nfvHooks=providerHooks();
 const providerImports=(hooks,name)=>name==='react'?hooks.react:name==='react/jsx-runtime'?jsx:undefined;
 const {AuthProvider}=load('src/auth/AuthProvider.tsx',name=>providerImports(authHooks,name)??({
  './auth-service':service,
  './session-equality':load('src/auth/session-equality.ts'),
  './public-session-context':sessionContext,
  '@/store/buy-again-session':loadStoreModule(new URL('src/store/buy-again-session.ts',root)),
 })[name]);
 let auth;
 const initial=load('src/state/initial-state.ts');
 const {NFVProvider}=load('src/state/NFVContext.tsx',name=>providerImports(nfvHooks,name)??({
  '@/auth/AuthProvider':{useAuth:()=>auth},
  '@/auth/auth-service':service,
  '@/account/account-api':{isPublicAccessDenied:()=>false},
  './initial-state':initial,
  '@/store/cart-product-refresh':{createCartProductRefreshCoordinator:()=>({})},
  './cart-persistence':{loadCart:()=>({cart:{},cartWeightDrafts:{}}),loadCartProducts:()=>({}),loadBlockedStoreProducts:()=>({}),saveCart(){},saveCartProducts(){},saveBlockedStoreProducts(){}},
  '@/account/shipping-service':{getShippingAddress,saveShippingAddress},
  '@/account/csa-service':{getCSA:async()=>null},
  '@/account/rewards-service':{getRewards:async()=>null},
  '@/account/referrals-service':{getReferrals:async()=>null},
 })[name]??{});
 const commit=()=>{authHooks.commit();nfvHooks.commit()};
 const render=()=>{
  auth=authHooks.render(AuthProvider);
  const nfv=nfvHooks.render(NFVProvider);
  const {accountSessionKey,data,ui}=nfv;
  let retry;
  const html=renderAccount(auth,accountSessionKey,{data,onRetry:action=>{retry=action}});
  return {auth,nfv,html,retry,addressState:ui.accountFetchState.address,shippingAddress:data.shippingAddress};
 };
 const event=(target,type,details)=>target.dispatchEvent(Object.assign(new Event(type),details));
 render();commit();
 return {render,commit,storage:window.sessionStorage,restore:()=>event(window,'pageshow',{persisted:true}),
  returnToTab:()=>event(document,'visibilitychange'),
  async respond(response){assert.ok(sessionRequests.length,'expected a pending session check');sessionRequests.shift()(response);await tick()},
  takeRequest(){assert.ok(sessionRequests.length,'expected a pending session check');return sessionRequests.shift()},
 };
}

test('same-owner session restoration marks the address loading before account effects run',async()=>{
 const reads=[];
 const tab=tabHarness({getShippingAddress:()=>new Promise(resolve=>reads.push(resolve))});
 await tick();await tab.respond(sessionResponse(userA));
 tab.render();tab.commit();
 reads.shift()({name:'Previous recipient'});await tick();
 assert.equal(tab.render().addressState,'ready');
 tab.restore();tab.render();tab.commit();
 await tab.respond(sessionResponse(userA));
 assert.equal(tab.render().addressState,'loading');
 tab.commit();
 assert.equal(tab.render().addressState,'loading');
 reads.shift()({name:'Current recipient'});await tick();
 const confirmed=tab.render();
 assert.equal(confirmed.addressState,'ready');
 assert.equal(confirmed.shippingAddress.name,'Current recipient');
});

test('restoring an authenticated tab hides the profile and its edit action through a failed check and retry',async()=>{
 const tab=tabHarness();
 await tick();await tab.respond(sessionResponse(userA));
 tab.render();tab.commit();
 const accountA=tab.render();
 assert.match(accountA.html,/a@example.com/);
 assert.match(accountA.html,/href="\/api\/auth\/account/);

 tab.restore();
 const checking=tab.render();tab.commit();
 assert.equal(checking.auth.session,null);
 assert.equal(checking.auth.lastConfirmedSubject,userA.sub);
 assert.doesNotMatch(checking.html,/a@example.com|href="\/api\/auth\/account/);
 assert.match(checking.html,/data-state="loading"/);
 await tab.respond(new Response(null,{status:502}));
 const failed=tab.render();tab.commit();
 assert.equal(failed.auth.session,null);
 assert.equal(failed.auth.lastConfirmedSubject,userA.sub);
 assert.doesNotMatch(failed.html,/a@example.com|href="\/api\/auth\/account/);
 assert.match(failed.html,/data-state="error"/);
 assert.equal(typeof failed.retry,'function');

 failed.retry();
 assert.match(tab.render().html,/data-state="loading"/);tab.commit();
 await tab.respond(sessionResponse(userB));
 const beforeResources=tab.render();
 assert.equal(beforeResources.auth.lastConfirmedSubject,userB.sub);
 assert.doesNotMatch(beforeResources.html,/[ab]@example.com/);
 assert.match(beforeResources.html,/data-state="loading"/);
 tab.commit();
 const recovered=tab.render().html;
 assert.match(recovered,/b@example.com/);
 assert.doesNotMatch(recovered,/a@example.com/);
});

test('a newer visible-tab check wins when an older Back restore returns account A later',async()=>{
 const tab=tabHarness();
 await tick();await tab.respond(sessionResponse(userA));
 tab.render();tab.commit();
 assert.match(tab.render().html,/a@example.com/);

 tab.restore();
 const stale=tab.takeRequest();
 tab.returnToTab();
 const checking=tab.render();tab.commit();
 await tab.respond(sessionResponse(userB));
 tab.render();tab.commit();
 assert.match(tab.render().html,/b@example.com/);
 stale(sessionResponse(userA));await tick();
 const afterStale=tab.render().html;
 assert.match(afterStale,/b@example.com/);
 assert.doesNotMatch(afterStale,/a@example.com/);
 assert.match(checking.html,/data-state="loading"/);
});

test('an old account request cannot expire the session check that replaces its owner',async()=>{
 const tab=tabHarness();
 await tick();await tab.respond(sessionResponse(userA));
 tab.render();tab.commit();
 const accountA=tab.render();

 tab.restore();
 accountA.auth.expire();
 await tab.respond(sessionResponse(userB));
 tab.render();tab.commit();
 assert.match(tab.render().html,/b@example.com/);
});

test('a background check preserves the guest flow on 502 and handles an expired session on 401',async()=>{
 const tab=tabHarness();
 await tick();await tab.respond(sessionResponse(null));
 assert.equal(tab.render().auth.status,'guest');tab.commit();

 tab.returnToTab();
 assert.equal(tab.render().auth.status,'guest');tab.commit();
 await tab.respond(new Response(null,{status:502}));
 assert.equal(tab.render().auth.status,'guest');tab.commit();

 tab.restore();await tab.respond(new Response(null,{status:401}));
 const expired=tab.render();
 assert.equal(expired.auth.status,'expired');
 assert.equal(expired.auth.session,null);
 assert.equal(expired.auth.lastConfirmedSubject,null);
});

test('Account hides old private data until its context owner matches the authenticated subject',()=>{
 const html=renderAccount({status:'authenticated',session:{subject:'user-B'}},'user-A');
 assert.doesNotMatch(html,/user-A@example.com|0901234567|\+84901234567/);assert.match(html,/data-state="loading"/);
});

test('Account displays private data for the matching subject',()=>{
 const html=renderAccount({status:'authenticated',session:{subject:'user-B'}},'user-B');
 assert.match(html,/user-B@example.com/);assert.doesNotMatch(html,/data-state="loading"/);
});

test('checking and guest states do not render the previous profile',()=>{
 for(const status of ['checking','guest','expired'])assert.doesNotMatch(renderAccount({status,session:null},'user-A'),/user-A@example.com|0901234567|\+84901234567/);
});

test('a phone-only profile localizes missing email and opens Core edit with the profile tab return path',()=>{
 const auth={status:'authenticated',session:{subject:'user-B'}};
 for(const [locale,missing,edit] of [['vi','Chưa có email','Chỉnh sửa'],['en','No email address','Edit']]){
  const html=renderAccount(auth,'user-B',{locale,email:null});
  assert.ok(html.includes(missing));
  assert.ok(html.includes('0901234567'));
  assert.doesNotMatch(html,/\+84901234567/);
  const returnTo=`/account/${locale}?tab=profile`;
  assert.ok(html.includes(`href="/api/auth/account?returnTo=${encodeURIComponent(returnTo)}"`));
  assert.ok(html.includes(` ${edit}</a>`));
 }
});

test('saved delivery details use the recipient in ShippingAddress independently of the profile phone',()=>{
 const auth={status:'authenticated',session:{subject:'user-B'}};
 const shippingAddress={name:'Delivery Recipient',phone:'+84987654321',detail:'Delivery address details'};
 const html=renderAccount(auth,'user-B',{tab:'address',email:null,shippingAddress});
 const addressCard=html.match(/<section><h2>Địa chỉ<\/h2>[\s\S]*?<\/section>/)?.[0];
 assert.ok(addressCard);
 assert.match(addressCard,/Delivery Recipient.*0987654321.*Delivery address details/);
 assert.doesNotMatch(addressCard,/0901234567|\+84901234567|\+84987654321/);
});

test('same-owner confirmation restores an address draft but never shows it while checking or to another owner',()=>{
 const accountHooks=providerHooks();
 const accountUI={locale:'vi',accountTab:'address',accountHubOpen:false,accountFetchState:{address:'ready'},busyKeys:[]};
 const auth={status:'authenticated',session:{subject:'A'},lastConfirmedSubject:'A'};
 let edit,fields;
 const render=(owner,recipient)=>renderAccount(auth,owner,{
  accountHooks,accountUI,shippingAddress:{name:recipient,phone:'+84987654321',detail:'Saved address'},
  onAddressEdit:action=>{edit=action},onAddressFields:props=>{fields=props},
 });
 render('A','Saved A');
 edit();
 render('A','Saved A');
 assert.equal(fields.value.phone,'0901234567');
 fields.onChange({...fields.value,address:'Unsaved A'});
 Object.assign(auth,{status:'checking',session:null});
 assert.doesNotMatch(render('A','Saved A'),/Unsaved A|Saved A|name="address"|0987654321|\+84987654321/);
 auth.status='error';
 assert.doesNotMatch(render('error','Saved A'),/Unsaved A|Saved A|name="address"|0987654321|\+84987654321/);
 Object.assign(auth,{status:'authenticated',session:{subject:'A'}});
 accountUI.accountFetchState.address='loading';
 const revalidating=render('A','Saved A');
 assert.match(revalidating,/data-state="loading"/);assert.match(revalidating,/name="address" value="Unsaved A"/);
 assert.match(revalidating,/<button disabled="">Lưu địa chỉ<\/button>/);
 accountUI.accountFetchState.address='ready';
 assert.match(render('A','Saved A'),/value="Unsaved A"/);
 Object.assign(auth,{session:{subject:'B'},lastConfirmedSubject:'B'});
 assert.doesNotMatch(render('A','Saved A'),/Unsaved A|Saved A|name="address"|0987654321|\+84987654321/);
 assert.match(render('B','Saved B'),/Saved B/);
 Object.assign(auth,{session:{subject:'A'},lastConfirmedSubject:'A'});
 assert.doesNotMatch(render('A','Saved A'),/Unsaved A|name="address"/);
});

test('address PUT retires an older GET and synchronizes the authoritative response and ready state',async()=>{
 let resolveRead,resolveSave,reads=0,writes=0;
 const saved={id:'saved',name:'Core name',phone:'+84901234567',detail:'Authoritative',provinceCode:'66',wardCode:'22015',isSupported:true};
 const tab=tabHarness({
  getShippingAddress:async()=>++reads===1?{detail:'Initial'}:new Promise(resolve=>{resolveRead=resolve}),
  saveShippingAddress:()=>{writes++;return new Promise(resolve=>{resolveSave=resolve})},
 });
 await tick();await tab.respond(sessionResponse(userA));tab.render();tab.commit();await tick();
 let ctx=tab.render().nfv;
 const older=ctx.refreshResource('address');
 const apply=result=>ctx.setData(data=>({...data,shippingAddress:result}));
 const write=ctx.act('save:address',()=>ctx.call('saveShippingAddress',{name:'Draft name',phone:'',city:'City',ward:'Ward',detail:'Draft'}),undefined,apply);
 const duplicate=ctx.act('save:address',()=>ctx.call('saveShippingAddress',{}),undefined,()=>assert.fail('duplicate completion'));
 await duplicate;
 await ctx.refreshResource('address');
 assert.equal(reads,2,'refresh during PUT must not start a third GET');assert.equal(writes,1);
 resolveSave(saved);await write;tab.render();
 resolveRead({detail:'Old GET'});await older;
 const result=tab.render();
 assert.equal(result.addressState,'ready');assert.equal(result.shippingAddress,saved);
 assert.equal(result.shippingAddress.name,'Core name');assert.equal(result.shippingAddress.detail,'Authoritative');
});

test('late address PUT from account A cannot update account B or run its completion callback',async()=>{
 let resolveSave;
 const tab=tabHarness({getShippingAddress:async()=>({detail:'Saved current owner'}),saveShippingAddress:()=>new Promise(resolve=>{resolveSave=resolve})});
 await tick();await tab.respond(sessionResponse(userA));tab.render();tab.commit();await tick();
 const ctx=tab.render().nfv;
 const saving=ctx.act('save:address',()=>ctx.call('saveShippingAddress',{}),undefined,()=>assert.fail('retired owner completion'));
 tab.restore();tab.render();tab.commit();await tab.respond(sessionResponse(userB));tab.render();tab.commit();await tick();
 resolveSave({detail:'PRIVATE A'});await saving;
 const result=tab.render();assert.equal(result.auth.session.subject,userB.sub);
 assert.equal(result.shippingAddress.detail,'Saved current owner');assert.doesNotMatch(result.html,/PRIVATE A/);
});

test('address save errors preserve the current editor state and release the submit lock',async()=>{
 const tab=tabHarness({getShippingAddress:async()=>({detail:'Existing'}),saveShippingAddress:async()=>{throw Error('shipping_address_busy')}});
 await tick();await tab.respond(sessionResponse(userA));tab.render();tab.commit();await tick();
 const ctx=tab.render().nfv;
 let failure;
 await ctx.act('save:address',()=>ctx.call('saveShippingAddress',{}),undefined,result=>{failure=result});
 const current=tab.render().nfv;
 assert.equal(failure,undefined);assert.equal(current.data.shippingAddress.detail,'Existing');
 assert.equal(current.ui.accountFetchState.address,'ready');assert.equal(current.ui.busyKeys.includes('save:address'),false);
 assert.equal(current.ui.error,'shipping_address_busy');
});

for(const readError of ['Error','AbortError'])test(`${readError} on initial address read and failed PUT never manufacture a ready address`,async()=>{
 const tab=tabHarness({getShippingAddress:async()=>{throw Object.assign(Error('address unavailable'),{name:readError})},saveShippingAddress:async()=>{throw Error('validation_failed')}});
 await tick();await tab.respond(sessionResponse(userA));tab.render();tab.commit();await tick();
 assert.equal(tab.render().addressState,'error');
 let completed=false;
 const ctx=tab.render().nfv;
 await ctx.act('save:address',()=>ctx.call('saveShippingAddress',{}),undefined,result=>{if(result)completed=true});
 assert.equal(tab.render().addressState,'error');assert.equal(tab.render().shippingAddress,null);
 assert.equal(completed,false);
});

test('failed PUT revalidates after retiring an overlapping GET and keeps the last verified value on read failure',async()=>{
 let reads=0,resolveOld,rejectWrite,resolveRecheck;
 const tab=tabHarness({
  getShippingAddress:()=>{reads++;if(reads===1)return Promise.resolve({detail:'Verified'});return new Promise((resolve,reject)=>{if(reads===2)resolveOld=resolve;else resolveRecheck={resolve,reject}})},
  saveShippingAddress:()=>new Promise((_,reject)=>{rejectWrite=reject}),
 });
 await tick();await tab.respond(sessionResponse(userA));tab.render();tab.commit();await tick();
 const ctx=tab.render().nfv,older=ctx.refreshResource('address');
 const saving=ctx.act('save:address',()=>ctx.call('saveShippingAddress',{}),undefined,result=>assert.equal(result,undefined));
 rejectWrite(Error('network_error'));await tick();
 assert.equal(reads,3);assert.equal(tab.render().addressState,'loading');
 resolveOld({detail:'Unverified old read'});await older;
 assert.equal(tab.render().shippingAddress.detail,'Verified');
 resolveRecheck.reject(Error('still offline'));await saving;
 const failed=tab.render();assert.equal(failed.addressState,'error');assert.equal(failed.shippingAddress.detail,'Verified');
 assert.equal(failed.nfv.ui.error,'network_error');assert.equal(failed.nfv.ui.busyKeys.includes('save:address'),false);
 const retry=failed.nfv.refreshResource('address');resolveRecheck.resolve({detail:'Write actually committed'});await retry;
 assert.equal(tab.render().shippingAddress.detail,'Write actually committed');assert.equal(tab.render().addressState,'ready');
});

for(const outcome of ['success','network failure'])test(`same-owner session recheck during PUT preserves its lock and revalidates after ${outcome}`,async()=>{
 let reads=0,writes=0,resolveWrite,rejectWrite,resolveRead,completions=0;
 const tab=tabHarness({
  getShippingAddress:()=>++reads===1?Promise.resolve({detail:'Before write'}):new Promise(resolve=>{resolveRead=resolve}),
  saveShippingAddress:()=>{writes++;return new Promise((resolve,reject)=>{resolveWrite=resolve;rejectWrite=reject})},
 });
 await tick();await tab.respond(sessionResponse(userA));tab.render();tab.commit();await tick();
 const ctx=tab.render().nfv,saving=ctx.act('save:address',()=>ctx.call('saveShippingAddress',{}),undefined,()=>{completions++});
 tab.restore();tab.render();tab.commit();await tab.respond(sessionResponse(userA));tab.render();tab.commit();await tick();
 let current=tab.render().nfv;
 assert.equal(current.ui.busyKeys.includes('save:address'),true);
 assert.equal(reads,1,'session restoration cannot read a pre-commit address during PUT');
 assert.equal(await current.act('save:address',()=>current.call('saveShippingAddress',{})),undefined);assert.equal(writes,1);
 if(outcome==='success')resolveWrite({detail:'Committed response'});else rejectWrite(Error('network_error'));
 await tick();assert.equal(reads,2);assert.equal(tab.render().addressState,'loading');assert.equal(completions,0);
 resolveRead({detail:'Fresh authority'});await saving;
 current=tab.render().nfv;assert.equal(current.data.shippingAddress.detail,'Fresh authority');assert.equal(current.ui.accountFetchState.address,'ready');
 assert.equal(current.ui.busyKeys.includes('save:address'),false);assert.equal(completions,0,'an obsolete editor must not navigate or clear the draft');
});

test('PUT completion while session is checking waits for verified same-owner address reload',async()=>{
 let resolveWrite,reads=0;
 const tab=tabHarness({getShippingAddress:async()=>({detail:++reads===1?'Before':'After'}),saveShippingAddress:()=>new Promise(resolve=>{resolveWrite=resolve})});
 await tick();await tab.respond(sessionResponse(userA));tab.render();tab.commit();await tick();
 const ctx=tab.render().nfv,saving=ctx.act('save:address',()=>ctx.call('saveShippingAddress',{}),undefined,()=>assert.fail('unverified completion'));
 tab.restore();tab.render();tab.commit();resolveWrite({detail:'PUT result'});await saving;
 assert.equal(reads,1);
 await tab.respond(sessionResponse(userA));tab.render();tab.commit();await tick();
 assert.equal(reads,2);assert.equal(tab.render().shippingAddress.detail,'After');assert.equal(tab.render().addressState,'ready');
});


test('actual guest verification keeps Buy Again review dormant for same-owner recovery and different-owner cleanup still isolates it',async()=>{
 const buyAgain=loadStoreModule(new URL('src/store/buy-again-session.ts',root));
 const continuation=loadModule('src/account/checkout-continuation.ts',name=>{
  if(name==='../lib/csa-navigation.ts')return loadModule('src/lib/csa-navigation.ts',()=>({}));
  if(name==='../store/store-delivery.ts')return loadModule('src/store/store-delivery.ts',()=>({}));
  if(name==='../store/store-limits.ts')return loadModule('src/store/store-limits.ts',()=>({}));
  throw Error(`Unexpected continuation dependency: ${name}`);
 });
 const tab=tabHarness();
 const source={owner:userA.sub,orderId:'33333333-3333-4333-8333-333333333333',sessionId:'44444444-4444-4444-8444-444444444444',products:{p:{saleMode:'unit',quantity:2,saleConfigurationFingerprint:'a'.repeat(64),saleConfigurationReview:{kind:'sale_mode_changed'}}}};
 const nonce='55555555-5555-4555-8555-555555555555';
 buyAgain.saveBuyAgain(tab.storage,source);
 const saved=continuation.saveCheckoutContinuation(tab.storage,{
  owner:userA.sub,returnTo:'/store/checkout/vi?source=buy-again',
  draft:{kind:'store',mode:'buy-again',buyAgainSessionId:source.sessionId,buyAgainOrderId:source.orderId,deliveryDate:'',quota:{},voucher:''},
 },nonce);
 const href=continuation.checkoutResumeHref(saved);
 const rawContinuation=tab.storage.getItem(continuation.CHECKOUT_CONTINUATION_KEY);
 assert.equal(buyAgain.readBuyAgain(tab.storage,userA.sub).orderId,source.orderId);
 assert.equal(buyAgain.readBuyAgain(tab.storage,userB.sub),null);

 // The actual AuthProvider effect invokes the actual retainBuyAgainOwner helper.
 await tick();await tab.respond(sessionResponse(null));
 assert.equal(tab.render().auth.status,'guest');tab.commit();
 assert.equal(JSON.parse(tab.storage.getItem('nfv_store_buy_again_v1')).products.p.saleConfigurationReview.kind,'sale_mode_changed','guest verification must preserve authoritative evidence for reauthentication');
 assert.equal(buyAgain.readBuyAgain(tab.storage,'guest'),null,'an anonymous viewer cannot read another owner’s prepared source');
 assert.equal(buyAgain.readBuyAgain(tab.storage,userB.sub),null);
 assert.equal(tab.render().auth.session,null,'guest has no verified owner for private recovery');
 assert.equal(tab.storage.getItem(continuation.CHECKOUT_CONTINUATION_KEY),rawContinuation);

 tab.restore();tab.render();tab.commit();await tab.respond(sessionResponse(userA));
 const sameOwner=tab.render().auth;tab.commit();
 assert.equal(sameOwner.status,'authenticated');assert.equal(sameOwner.session.subject,userA.sub);
 assert.equal(continuation.checkoutContinuationForRoute(tab.storage,sameOwner.session.subject,'/store/checkout/vi?source=buy-again'),null);
 assert.equal(continuation.checkoutContinuationForRoute(tab.storage,sameOwner.session.subject,href.replace(nonce,'66666666-6666-4666-8666-666666666666')),null);
 const verified=continuation.checkoutContinuationForRoute(tab.storage,sameOwner.session.subject,href);
 assert.ok(verified);assert.equal(verified.id,nonce);
 assert.equal(continuation.continuationBuyAgain(verified,{...source,owner:userB.sub}),null,'an existing source owned by another account cannot be adopted');
 const restored=continuation.continuationBuyAgain(verified,buyAgain.readBuyAgain(tab.storage,sameOwner.session.subject));
 assert.deepEqual(JSON.parse(JSON.stringify(restored)),source);
 buyAgain.saveBuyAgain(tab.storage,restored);
 assert.deepEqual(JSON.parse(JSON.stringify(buyAgain.readBuyAgain(tab.storage,sameOwner.session.subject))),source);

 tab.restore();tab.render();tab.commit();await tab.respond(sessionResponse(userB));
 const otherOwner=tab.render().auth;tab.commit();
 assert.equal(otherOwner.status,'authenticated');assert.equal(otherOwner.session.subject,userB.sub);
 assert.equal(tab.storage.getItem('nfv_store_buy_again_v1'),null,'different-owner cleanup still deletes the reconstructed previous source');
 assert.equal(buyAgain.readBuyAgain(tab.storage,otherOwner.session.subject),null);
 assert.equal(continuation.checkoutContinuationForRoute(tab.storage,otherOwner.session.subject,href),null,'another owner cannot obtain a verified record for reconstruction');
 assert.equal(tab.storage.getItem(continuation.CHECKOUT_CONTINUATION_KEY),rawContinuation,'a wrong-owner read must not expose or rewrite the existing private draft');
});
