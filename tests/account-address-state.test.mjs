import assert from 'node:assert/strict';
import test from 'node:test';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),fs=require('fs'),vm=require('vm'),root=new URL('..',import.meta.url).pathname,ts=require(root+'/node_modules/typescript');
const jsx={jsx:(type,props)=>({type,props}),jsxs:(type,props)=>({type,props})};
let cursor=0;const state=[];const react={useState(v){const i=cursor++;if(!(i in state))state[i]=v;return [state[i],x=>state[i]=typeof x==='function'?x(state[i]):x]}};
const areas=[{code:'P',name:'Province',wards:[{code:'W',name:'Ward',shippingFeeVnd:'0'}]}];
const phoneNumber={};vm.runInNewContext(ts.transpileModule(fs.readFileSync(root+'/src/lib/phone-number.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports:phoneNumber});
const model={};vm.runInNewContext(ts.transpileModule(fs.readFileSync(root+'/src/account/shipping-address-model.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports:model,require:()=>phoneNumber});
const ui={Button:'Button',FormField:'FormField',FormInput:'FormInput',FormSelect:'FormSelect'};
const fieldModule={};
const fieldsSource=fs.readFileSync(root+'/src/components/account/ShippingAddressFields.tsx','utf8');
vm.runInNewContext(ts.transpileModule(fieldsSource,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText,{exports:fieldModule,require(n){if(n==='react')return react;if(n==='react/jsx-runtime')return jsx;if(n==='@/components/UI')return ui;if(n==='@/lib/phone-number')return phoneNumber;return model;}});
const out={};const source=fs.readFileSync(root+'/src/screens/AccountProfile.tsx','utf8')+'\nexport {AddressEditor};';
vm.runInNewContext(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText,{exports:out,require(n){if(n==='react')return react;if(n==='react/jsx-runtime')return jsx;if(n==='@/state/NFVContext')return {useNFV:()=>({ui:{locale:'vi'}})};if(n==='@/components/UI')return {Button:'Button'};if(n==='@/account/shipping-address-model')return model;if(n==='@/hooks/useSupportedShippingAreas')return {useSupportedShippingAreas:()=>({areas,loading:false,error:false})};if(n==='@/components/account/ShippingAddressFields')return {ShippingAddressFields:'Fields'};return {}}});
const nodes=t=>!t||typeof t!=='object'?[]:[t,...[t.props?.children].flat(Infinity).flatMap(nodes)];
const initial={name:'Name',phone:'0901234567',provinceCode:'P',wardCode:'W',address:'House'};
let draft={...initial};
function render(busy=false){cursor=0;return out.AddressEditor({initial,value:draft,onChange(value){draft=value},isNew:false,busy,cancel(){},save(){},saveError:''})}
test('the account address form renders only location fields',()=>{
 const fields=nodes(render()).find(node=>node.type==='Fields');
 const rendered=nodes(fieldModule.ShippingAddressFields(fields.props));
 const inputNames=rendered.filter(node=>node.type==='FormInput'||node.type==='FormSelect').map(node=>node.props.name);
 assert.deepEqual(inputNames,['province_code','ward_code','address']);
});
test('the address editor does not treat phone representation as a location change',()=>{
 cursor=0;
 const value={...initial,phone:'+84901234567'};
 const tree=out.AddressEditor({initial,value,onChange(){},isNew:false,busy:false,cancel(){},save(){assert.fail('unchanged address')},saveError:''});
 const submit=nodes(tree).find(n=>n.type==='Button'&&n.props.type==='submit');
 assert.equal(submit.props.disabled,true);
 nodes(tree).find(n=>n.type==='form').props.onSubmit({preventDefault(){}});
});
test('address save stays disabled until all changed fields are valid',()=>{
 let t=render();assert.equal(nodes(t).find(n=>n.type==='Button'&&n.props.type==='submit').props.disabled,true);
 const fields=nodes(t).find(n=>n.type==='Fields');
 fields.props.onChange({...draft,address:''});t=render();assert.equal(nodes(t).find(n=>n.type==='Button'&&n.props.type==='submit').props.disabled,true);
 nodes(t).find(n=>n.type==='Fields').props.onChange({...draft,address:'New house'});t=render();assert.equal(nodes(t).find(n=>n.type==='Button'&&n.props.type==='submit').props.disabled,false);
});
test('address fields are locked while saving',()=>{
 const t=render(true);assert.ok(nodes(t).some(n=>n.type==='fieldset'&&n.props.disabled));
 assert.equal(nodes(t).find(n=>n.type==='Button'&&n.props.type==='submit').props.disabled,true);
});

function addressViewHarness({continuation=true,fail=false,supported=true,locale="vi",search}={}){
 const owner='11111111-1111-4111-8111-111111111111',id='22222222-2222-4222-8222-222222222222';
 const slots=[],effects=[],deps=[],cleanups=[],values=new Map(),navigations=[],toasts=[];let at=0,writes=0;
 const saved={version:1,id,owner,createdAt:Date.now(),returnTo:'/store/checkout/vi',draft:{kind:'store',mode:'cart',buyAgainSessionId:null,deliveryDate:'',quota:{},voucher:''}};
 values.set('nfv_checkout_continuation_v1',JSON.stringify(saved));
 const browser={location:{pathname:'/account/'+locale,search:search??(continuation?'?tab=address&checkout='+id:'?tab=address'),assign:href=>navigations.push(href)},sessionStorage:{getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value),removeItem:key=>values.delete(key)}};
 browser.addEventListener=()=>{};browser.removeEventListener=()=>{};
 browser.history={state:null,replaceState(_state,_unused,href){const url=new URL(href,'https://site.test');browser.location.pathname=url.pathname;browser.location.search=url.search;}};
 let currentDraft={name:'Draft',phone:'0901234567',provinceCode:'66',wardCode:'22015',address:'Draft house'};
 const result={id:'address',name:'Authoritative Core name',phone:'+84987654321',provinceCode:'66',wardCode:'22015',detail:'Authoritative house',isSupported:supported,isDefault:true};
 const ctx={accountSessionKey:owner,data:{authenticated:true,profile:{name:'Core name',phone:'+84901234567'},shippingAddress:null},ui:{locale,accountFetchState:{address:'ready'},busyKeys:[],error:''},
  patch:update=>Object.assign(ctx.ui,update),setData:update=>{ctx.data=update(ctx.data)},call:async()=>{writes++;if(fail)throw Error('shipping_address_busy');return result},
  act:async(_key,task,success,onResult)=>{try{const value=await task();if(success)toasts.push(success);onResult(value);return value}catch(error){ctx.ui.error=error.message;onResult(undefined)}},refreshResource:async()=>{},
 };
 const hooks={useState(initial){const index=at++;if(!(index in slots))slots[index]=initial;return [slots[index],next=>{slots[index]=typeof next==='function'?next(slots[index]):next}]},useEffect(effect,next){const index=at++;if(!deps[index]||next.some((value,i)=>!Object.is(value,deps[index][i]))){deps[index]=next;effects.push(()=>{cleanups[index]?.();cleanups[index]=effect()})}}};
 function load(file){
  const exports={};vm.runInNewContext(ts.transpileModule(fs.readFileSync(root+'/'+file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText,{exports,URL,URLSearchParams,queueMicrotask,window:browser,require(name){
   if(name==='react')return hooks;if(name==='react/jsx-runtime')return jsx;
   if(name==='@/state/NFVContext')return {useNFV:()=>ctx};
   if(name==='@/components/UI')return {Section:'Section',Button:'Button',DataState:'DataState',Icon:'Icon'};
   if(name==='@/data/checkout-continuation-copy')return load('src/data/checkout-continuation-copy.ts');
   if(name==='@/account/checkout-continuation')return load('src/account/checkout-continuation.ts');
   if(name==='../lib/csa-navigation.ts')return load('src/lib/csa-navigation.ts');
   if(name==='../store/store-delivery.ts')return load('src/store/store-delivery.ts');
   if(name==='../store/store-limits.ts')return load('src/store/store-limits.ts');
   if(name==='@/lib/phone-number')return phoneNumber;
   if(name==='@/lib/format')return {formatAddress:value=>value.detail};
   return {};
  }});return exports;
 }
 const view=load('src/screens/AccountProfile.tsx');
 const render=()=>{at=0;return view.AddressView({draft:currentDraft,onDraftChange:value=>{currentDraft=value}})};
 return {ctx,browser,values,navigations,toasts,result,id,render,get draft(){return currentDraft},get writes(){return writes},async ready(){render();effects.splice(0).forEach(effect=>effect());await new Promise(resolve=>setImmediate(resolve));return render()},editor(tree){return nodes(tree).find(node=>node.props?.save&&node.props?.cancel)}};
}

test('address success adopts the authoritative response and returns only after explicit save',async()=>{
 const h=addressViewHarness(),editor=h.editor(await h.ready());
 assert.equal(h.navigations.length,0);
 await editor.props.save({name:'Stale name',detail:'Stale detail',draftOnly:'never authoritative'});
 assert.equal(h.ctx.data.shippingAddress,h.result);assert.equal('draftOnly' in h.ctx.data.shippingAddress,false);
 assert.equal(h.draft,null);assert.equal(h.toasts.length,1);assert.equal(h.navigations[0],'/store/checkout/vi?resume='+h.id);
});

test('cancel returns without claiming address save; normal Account save stays in Account',async()=>{
 const h=addressViewHarness();h.editor(await h.ready()).props.cancel();
 assert.equal(h.writes,0);assert.equal(h.toasts.length,0);assert.equal(h.navigations.length,1);
 assert.ok(h.values.has('nfv_checkout_continuation_v1'));
 const normal=addressViewHarness({continuation:false});await normal.editor(await normal.ready()).props.save({});
 assert.equal(normal.navigations.length,0);assert.equal(normal.ctx.data.shippingAddress,normal.result);
});

test('save failure or unsupported response retains the address draft and checkout choices',async()=>{
 for(const options of [{fail:true},{supported:false}]){
  const h=addressViewHarness(options),before=h.draft;await h.editor(await h.ready()).props.save({});
  assert.equal(h.draft,before);assert.equal(h.navigations.length,0);assert.equal(h.toasts.length,0);
  assert.equal(h.ctx.data.shippingAddress,null);assert.ok(h.values.has('nfv_checkout_continuation_v1'));
 }
});

test('an old editor completion cannot navigate through a newer checkout intent',async()=>{
 const h=addressViewHarness(),editor=h.editor(await h.ready());
 const key='nfv_checkout_continuation_v1',newer={...JSON.parse(h.values.get(key)),id:'33333333-3333-4333-8333-333333333333'};
 h.values.set(key,JSON.stringify(newer));await editor.props.save({});
 assert.equal(h.navigations.length,0);assert.equal(JSON.parse(h.values.get(key)).id,newer.id);
});


test('address revalidation preserves the editor and separates verification from write busy state',async()=>{
 const h=addressViewHarness(),before=h.draft;await h.ready();
 for(const status of ['loading','error']){
  h.ctx.ui.accountFetchState.address=status;
  const tree=h.render(),editor=h.editor(tree);
  assert.equal(editor.props.value,before);assert.equal(editor.props.busy,false);assert.equal(editor.props.saveBlocked,true);
  assert.ok(nodes(tree).some(node=>node.type==='DataState'&&node.props.kind===status));
  assert.equal(h.navigations.length,0);
 }
 h.ctx.ui.accountFetchState.address='ready';assert.equal(h.editor(h.render()).props.saveBlocked,false);
});

test('the editor rejects submit while authoritative address verification is outstanding',()=>{
 cursor=0;let writes=0;
 const tree=out.AddressEditor({initial,value:{...initial,address:'New house'},onChange(){},isNew:false,busy:false,saveBlocked:true,cancel(){},save(){writes++},saveError:''});
 assert.equal(nodes(tree).find(node=>node.type==='Button'&&node.props.type==='submit').props.disabled,true);
 nodes(tree).find(node=>node.type==='form').props.onSubmit({preventDefault(){}});assert.equal(writes,0);
});

test('Account address cancel returns in the active locale in both directions',async()=>{
 for(const locale of ['vi','en']){
  const h=addressViewHarness({locale}),key='nfv_checkout_continuation_v1',saved=JSON.parse(h.values.get(key));
  saved.returnTo='/store/checkout/'+(locale==='vi'?'en':'vi');h.values.set(key,JSON.stringify(saved));
  h.editor(await h.ready()).props.cancel();assert.equal(h.navigations[0],'/store/checkout/'+locale+'?resume='+h.id);
  assert.equal(h.writes,0);
 }
});

test('invalid Account return context is generic, removed from URL and never adopts a newer intent',async()=>{
 for(const search of ['?tab=address&checkout=malformed','?tab=address&checkout=33333333-3333-4333-8333-333333333333']){
  const h=addressViewHarness({search}),before=h.values.get('nfv_checkout_continuation_v1'),tree=await h.ready();
  assert.equal(h.browser.location.search,'?tab=address');assert.equal(h.navigations.length,0);
  assert.ok(nodes(tree).some(node=>node.props?.role==='alert'));assert.equal(h.values.get('nfv_checkout_continuation_v1'),before);
  h.editor(tree).props.cancel();assert.equal(h.navigations.length,0);
 }
 const bare=addressViewHarness({continuation:false});await bare.ready();
 assert.equal(nodes(bare.render()).filter(node=>node.props?.role==='status').length,0);
});
