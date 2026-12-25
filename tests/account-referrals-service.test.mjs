import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import test from "node:test";

const serviceUrl = new URL("../src/account/referrals-service.ts", import.meta.url).href;
const presentationUrl = new URL("../src/account/referral-presentation.ts", import.meta.url).href;
const stateUrl = new URL("../src/account/referral-state.ts", import.meta.url).href;
const copyUrl = new URL("../src/data/account-copy.ts", import.meta.url).href;

function run(script) {
  const result = spawnSync(
    process.execPath,
    ["--experimental-strip-types", "--input-type=module", "--eval", script],
    { encoding: "utf8" },
  );
  assert.equal(result.status, 0, result.stderr || result.stdout);
}

test("referral service maps account summary and invited users into the v1 model", () => {
  run(`
    import assert from 'node:assert/strict';
    const service=await import(${JSON.stringify(serviceUrl)});
    const payloads={
      '/api/account/account':{data:{referral_code:'NFV2345678',referrer:{id:'user-1',name:'Nguyen Van A'},can_submit_referral_code:false,points_balance:100,invited_count:31}},
      '/api/account/invited-users?page=1':{data:[{id:'user-2',name:'Safe Name',status:'joined',referred_at:'2026-10-20T00:00:00Z'}],meta:{page:1,page_size:30,total:31}},
    };
    globalThis.fetch=async (path,options)=>new Response(JSON.stringify(payloads[path]),{status:200,headers:{'Content-Type':'application/json'}});
    const result=await service.getReferrals();
    assert.equal(result.code,'NFV2345678');
    assert.deepEqual(result.referrer,{id:'user-1',name:'Nguyen Van A'});
    assert.equal(result.canEnterReferrer,false);
    assert.equal(result.invitedCount,31);
    assert.deepEqual(result.invitees,[{id:'user-2',name:'Safe Name',date:'2026-10-20T00:00:00Z'}]);
    assert.deepEqual(result.pagination.invitees,{nextCursor:'2'});
  `);
});

test("referral service submits a normalized code and preserves backend error codes", () => {
  run(`
    import assert from 'node:assert/strict';
    const service=await import(${JSON.stringify(serviceUrl)});
    let submitted;
    globalThis.fetch=async (_path,options)=>{submitted=JSON.parse(options.body);return new Response(JSON.stringify({data:{referral_code:'NFV2345679',referrer:{id:'user-1',name:'Referrer'},can_submit_referral_code:false,points_balance:0,invited_count:0}}),{status:200,headers:{'Content-Type':'application/json'}})};
    const result=await service.applyReferralCode({code:'  nfv2345678  '});
    assert.deepEqual(submitted,{code:'NFV2345678'});
    assert.deepEqual(result.referrer,{id:'user-1',name:'Referrer'});
    assert.equal(result.canEnterReferrer,false);
    globalThis.fetch=async()=>new Response(JSON.stringify({errors:[{code:'self_referral'}]}),{status:400,headers:{'Content-Type':'application/json'}});
    await assert.rejects(()=>service.applyReferralCode({code:'NFV2345678'}),error=>error.code==='self_referral'&&error.status===400);
  `);
});

test("referral input and API failures use the real Core format and localized messages", () => {
  run(`
    import assert from 'node:assert/strict';
    const presentation=await import(${JSON.stringify(presentationUrl)});
    const copy=await import(${JSON.stringify(copyUrl)});
    assert.equal(presentation.normalizeReferralCode('  nfv2345678 '),'NFV2345678');
    assert.equal(presentation.isReferralCode('NFV2345678'),true);
    assert.equal(presentation.isReferralCode('INVALID'),false);
    assert.equal(presentation.isReferralCode('NFV01IOABC'),false);
    assert.equal(presentation.referralErrorCopyKey('invalid_referral_code'),'ref.invalidCode');
    assert.equal(presentation.referralErrorCopyKey('self_referral'),'ref.selfReferral');
    assert.equal(presentation.referralErrorCopyKey('referrer_already_assigned'),'ref.alreadyReferred');
    assert.equal(copy.copyText('vi','ref.selfReferral'),'Bạn không thể dùng mã giới thiệu của chính mình.');
    assert.equal(copy.copyText('en','ref.invalidCode'),'This referral code is invalid.');
  `);
});

test("applying a referrer preserves the invited-user page already loaded", () => {
  run(`
    import assert from 'node:assert/strict';
    const state=await import(${JSON.stringify(stateUrl)});
    const current={code:'NFV2345678',canEnterReferrer:true,referrer:null,invitedCount:1,invitees:[{id:'u2',name:'Friend',date:'2026-10-20'}],pagination:{invitees:{nextCursor:null}}};
    const summary={code:'NFV2345678',canEnterReferrer:false,referrer:{id:'u1',name:'Referrer'},invitedCount:1};
    assert.deepEqual(state.mergeReferralSummary(current,summary),{...current,...summary});
  `);
});
