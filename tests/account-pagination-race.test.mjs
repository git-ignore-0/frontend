import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import vm from 'node:vm';
import test from 'node:test';
const root=new URL('..',import.meta.url).pathname.replace(/\/$/,'');
const ts=createRequire(root+'/package.json')('typescript');
const metaNames={rewards:'points',redemptions:'redemptions',gifts:'gifts',referrals:'invitees'};
// The merge rules of `useBenefitPages`, with a stand-in app context and a page answered by the test.
function harness(kind,prepare=()=>{}){let resolve;const cursor=()=>({nextCursor:'cursor'});
 const ctx={data:{referrals:{referrer:null,invitees:[{id:'old'}],pagination:{invitees:cursor()}},rewards:{balance:100,history:[{id:'old'}],redemptions:[{id:'old'}],pagination:{points:cursor(),redemptions:cursor(),gifts:cursor()}}},ui:{busyKeys:[]},setData(fn){ctx.data=fn(ctx.data)},act:async(_,fn,__,done)=>done(await fn()),call:()=>new Promise(r=>resolve=r)};
 prepare(ctx);
 const exports={};const source=readFileSync(root+'/src/hooks/useBenefitPages.ts','utf8');
 vm.runInNewContext(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports,require(name){if(name==='react')return {useState:value=>[value,()=>{}],useCallback:fn=>fn};if(name==='@/state/NFVContext')return {useNFV:()=>ctx};return {}}});
 const pending=exports.useBenefitPages(kind).loadMore();return {ctx,pending,resolve:value=>resolve(value)};
}
test('ACC-02 referral pagination overwrites referrer attached while page is pending',async()=>{
 const h=harness('referrals');h.ctx.data={...h.ctx.data,referrals:{...h.ctx.data.referrals,referrer:{id:'new-referrer'}}};
 h.resolve({items:[{id:'page-2'}],nextCursor:null});await h.pending;
 assert.equal(h.ctx.data.referrals.referrer.id,'new-referrer');
});
test('ACC-02 redemption pagination drops concurrently created redemption but preserves balance',async()=>{
 const h=harness('redemptions');h.ctx.data={...h.ctx.data,rewards:{...h.ctx.data.rewards,balance:80,redemptions:[{id:'just-added'},{id:'old'}],pagination:{redemptions:{nextCursor:'cursor'}}}};
 h.resolve({items:[{id:'page-2'}],nextCursor:null});await h.pending;
 assert.equal(h.ctx.data.rewards.balance,80);assert.deepEqual(Array.from(h.ctx.data.rewards.redemptions,x=>x.id),['just-added','old','page-2']);
});

for(const kind of ['gifts','rewards','redemptions','referrals'])test(`${kind} appends a page and moves its cursor`,async()=>{
 const h=harness(kind);h.resolve({items:[{id:'old'},{id:'new'}],nextCursor:'3'});await h.pending;
 const {referrals,rewards}=h.ctx.data;
 const [rows,meta]=kind==='referrals'?[referrals.invitees,referrals.pagination.invitees]:[rewards[kind==='rewards'?'history':kind],rewards.pagination[metaNames[kind]]];
 assert.deepEqual(Array.from(rows,row=>row.id),['old','new']);assert.equal(meta.nextCursor,'3');
});
test('a page with a superseded cursor cannot replace refreshed pagination or append old rows',async()=>{
 const h=harness('redemptions');h.ctx.data={...h.ctx.data,rewards:{...h.ctx.data.rewards,pagination:{redemptions:{nextCursor:'fresh'}}}};
 h.resolve({items:[{id:'obsolete'}],nextCursor:null});await h.pending;
 assert.equal(h.ctx.data.rewards.pagination.redemptions.nextCursor,'fresh');
 assert.equal(h.ctx.data.rewards.redemptions.some(x=>x.id==='obsolete'),false);
});
