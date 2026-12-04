import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import vm from 'node:vm';
const ts=createRequire(import.meta.url)('typescript');
function load(path,require=()=>({})){const exports={};vm.runInNewContext(ts.transpileModule(readFileSync(new URL('../'+path,import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,{exports,require});return exports;}
const storage=()=>{const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)};};
test('buy again source is owner scoped and only clears its matching session',()=>{
 const s=storage(),api=load('src/store/buy-again-session.ts');
 api.saveBuyAgain(s,{owner:'a',orderId:'order-a',sessionId:'session-a'});
 assert.equal(api.readBuyAgain(s,'b'),null);
 assert.equal(api.readBuyAgain(s,'a').orderId,'order-a');
 api.clearBuyAgain(s,'a','different');assert.ok(api.readBuyAgain(s,'a'));
 api.clearBuyAgain(s,'a','session-a');assert.equal(api.readBuyAgain(s,'a'),null);
});
test('prepare endpoint BFF is self scoped with locale only',()=>{
 const api=load('src/store/order-bff.ts'),id='11111111-1111-4111-8111-111111111111';
 assert.equal(api.storeOrderTarget(['user-orders',id,'buy-again'],'GET')?.session,'required');
 assert.equal(api.storeOrderTarget(['user-orders',id,'buy-again'],'POST'),null);
});
test('switching accounts discards the previous prepared source while anonymous recovery stays scoped',()=>{
 const s=storage(),api=load('src/store/buy-again-session.ts');
 api.saveBuyAgain(s,{owner:'a',orderId:'order-a',sessionId:'session-a'});
 api.retainBuyAgainOwner(s,'a');assert.ok(api.readBuyAgain(s,'a'));
 api.retainBuyAgainOwner(s,'b');assert.equal(api.readBuyAgain(s,'a'),null);
 api.saveBuyAgain(s,{owner:'a',orderId:'order-a',sessionId:'session-a'});
 api.retainBuyAgainOwner(s,null);assert.ok(api.readBuyAgain(s,'a'));assert.equal(api.readBuyAgain(s,'guest'),null);
});

test('buy again persists review per product and refuses writes from a previous order/session',()=>{
 const s=storage(),api=loadStoreModule(new URL('../src/store/buy-again-session.ts',import.meta.url));
 const session={owner:'a',orderId:'order-a',sessionId:'session-a',products:{p:{saleMode:'unit',quantity:2,saleConfigurationFingerprint:'a'.repeat(64),saleConfigurationReview:{kind:'sale_configuration_changed'}}}};
 api.saveBuyAgain(s,session);
 assert.equal(api.readBuyAgain(s,'a').products.p.saleConfigurationReview.kind,'sale_configuration_changed');
 const changed=api.updateBuyAgain(s,session,current=>({...current,products:{...current.products,p:{...current.products.p,saleConfigurationReview:{kind:'sale_mode_changed'}}}}));
 assert.equal(changed.products.p.saleConfigurationReview.kind,'sale_mode_changed');
 api.saveBuyAgain(s,{owner:'a',orderId:'order-b',sessionId:'session-b'});
 assert.equal(api.updateBuyAgain(s,session,()=>session),null);
 assert.equal(api.readBuyAgain(s,'a').orderId,'order-b');
 api.saveBuyAgain(s,{owner:'a',orderId:'order-b',sessionId:'session-a'});
 assert.equal(api.updateBuyAgain(s,session,()=>session),null);
});
import {loadStoreModule} from './helpers/load-store-module.mjs';

test('an anonymous interval during reauthentication retains dormant owner-scoped configuration evidence',()=>{
 const s=storage(),api=loadStoreModule(new URL('../src/store/buy-again-session.ts',import.meta.url));
 api.saveBuyAgain(s,{owner:'a',orderId:'order-a',sessionId:'session-a',products:{p:{saleMode:'unit',quantity:2,saleConfigurationFingerprint:'a'.repeat(64),saleConfigurationReview:{kind:'sale_mode_changed'}}}});
 api.retainBuyAgainOwner(s,null);
 assert.equal(api.readBuyAgain(s,'guest'),null);
 api.retainBuyAgainOwner(s,'a');
 assert.equal(api.readBuyAgain(s,'a').products.p.saleConfigurationReview.kind,'sale_mode_changed');
 api.retainBuyAgainOwner(s,'b');assert.equal(api.readBuyAgain(s,'a'),null);
});
