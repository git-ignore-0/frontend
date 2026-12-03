import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import test from "node:test";

const pendingUrl=new URL("../src/screens/account-csa/csa-pending-storage.ts",import.meta.url).href;
const accountUrl=new URL("../src/screens/account-csa/csa-account-review.ts",import.meta.url).href;

function run(script){
  const result=spawnSync(process.execPath,["--experimental-strip-types","--input-type=module","--eval",script],{encoding:"utf8"});
  assert.equal(result.status,0,result.stderr||result.stdout);
}

function runPending(script){
  run(`
    import assert from "node:assert/strict";
    const pending=await import(${JSON.stringify(pendingUrl)});
    const member="11111111-1111-4111-8111-111111111111", other="22222222-2222-4222-8222-222222222222";
    const phone="+84901234567";
    const key=pending.CSA_PENDING_STORAGE_KEY;
    const makeStorage=()=>{
      const values=new Map();
      return {getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value),removeItem:key=>values.delete(key)};
    };
    const confirmation={id:"request-1",requestCode:"CSA-001",status:"payment_confirmed",packageName:"Gói Rau",durationMonths:6,amount:"3000000",initialPaymentAmount:"500000",expiresAt:"2026-11-01T00:00:00.000Z"};
    ${script}
  `);
}

test("pending storage contains only canonical owner and request code",()=>runPending(`
  const storage=makeStorage();
  assert.equal(pending.saveCsaPending(storage,member,confirmation),true);
  const raw=storage.getItem(pending.csaPendingStorageKey(member));
  assert.equal(storage.getItem(key),null);
  assert.deepEqual(JSON.parse(raw),{version:4,owner:{subject:member},reference:{requestCode:"CSA-001"}});
  assert.deepEqual(pending.resolveCsaPendingMemberReference(raw,{subject:member}),{requestCode:"CSA-001"});
  assert.doesNotMatch(raw,/phone|email|amount|token|expiresAt|packageName/);
`));

test("pending recovery cannot infer ownership from shared email or phone",()=>runPending(`
  const storage=makeStorage();pending.saveCsaPending(storage,member,confirmation);
  const raw=pending.readCsaPendingSnapshot(storage,member);
  assert.equal(pending.resolveCsaPendingMemberReference(raw,{subject:other,email:"member@example.test",phone}),null);
  assert.equal(pending.resolveCsaPendingMemberReference(raw,{subject:"",email:null,phone}),null);
`));

test("v3 migration only adopts exact subject and drops historical contact PII",()=>runPending(`
  for(const phone of ["+84 901-234-567",null,undefined]){
    const raw=JSON.stringify({version:3,owner:{subject:member,phone},reference:{requestCode:"CSA-001"}});
    assert.deepEqual(pending.resolveCsaPendingMemberReference(raw,{subject:member}),{requestCode:"CSA-001"});
    assert.equal(pending.resolveCsaPendingMemberReference(raw,{subject:other,phone}),null);
    const storage=makeStorage();storage.setItem(key,raw);
    assert.equal(pending.saveCsaPending(storage,member,{requestCode:"CSA-001"},raw),true);
    assert.equal(storage.getItem(key),null);
    assert.deepEqual(JSON.parse(storage.getItem(pending.csaPendingStorageKey(member))),{version:4,owner:{subject:member},reference:{requestCode:"CSA-001"}});
  }
`));

test("ownerless v1 and v2 records never migrate through email or phone matching",()=>runPending(`
  for(const version of [1,2]){
    const raw=JSON.stringify({version,owner:{email:"member@example.test",phone},confirmation,reference:{requestCode:"CSA-001"}});
    assert.equal(pending.resolveCsaPendingMemberReference(raw,{subject:member,email:"member@example.test",phone}),null);
    assert.equal(pending.resolveCsaPendingMemberReference(raw,{subject:other,email:"member@example.test",phone}),null);
  }
`));

test("guest cleanup preserves other owners and exact-subject legacy hints",()=>runPending(`
  const localStorage=makeStorage(),sessionStorage=makeStorage(),stores={localStorage,sessionStorage};
  const guest=JSON.stringify({version:2,owner:{email:"",phone},reference:{requestCode:"CSA-GUEST"}});
  localStorage.setItem(key,guest);sessionStorage.setItem(key,guest);
  pending.clearGuestCsaPending(stores);
  assert.equal(localStorage.getItem(key),null);assert.equal(sessionStorage.getItem(key),null);
  const legacy=JSON.stringify({version:3,owner:{subject:other,phone},reference:{requestCode:"CSA-OTHER"}});
  localStorage.setItem(key,legacy);pending.saveCsaPending(localStorage,member,confirmation,legacy);
  pending.clearGuestCsaPending(stores);
  assert.equal(localStorage.getItem(key),legacy);
  assert.equal(pending.resolveCsaPendingMemberReference(localStorage.getItem(key),{subject:other}).requestCode,"CSA-OTHER");
`));

test("compare-before-save and discard preserve newer requests and other owners",()=>runPending(`
  const storage=makeStorage(),owner={subject:member};
  assert.equal(pending.saveCsaPending(storage,member,confirmation,null),true);
  const older=pending.readCsaPendingSnapshot(storage,member);
  assert.equal(pending.saveCsaPending(storage,other,{requestCode:"CSA-OTHER"},null),true);
  assert.equal(pending.saveCsaPending(storage,member,{requestCode:"CSA-NEW"},older),true);
  const newer=pending.readCsaPendingSnapshot(storage,member);
  assert.equal(pending.saveCsaPending(storage,member,confirmation,older),false);
  assert.equal(pending.saveCsaPending(storage,member,confirmation),false);
  assert.equal(pending.discardCsaPending(storage,owner,"CSA-NEW",older),false);
  assert.equal(pending.discardCsaPending(storage,owner,"CSA-001",newer),false);
  assert.equal(pending.readCsaPendingSnapshot(storage,member),newer);
  assert.equal(pending.discardCsaPending(storage,owner,"CSA-NEW",newer),true);
  assert.equal(pending.readCsaPendingSnapshot(storage,member),null);
  assert.equal(pending.resolveCsaPendingMemberReference(pending.readCsaPendingSnapshot(storage,other),{subject:other}).requestCode,"CSA-OTHER");
`));

test("malformed and mismatched references do not confer ownership",()=>runPending(`
  for(const raw of ["{", "null", "[]",JSON.stringify({version:4,owner:{subject:member},reference:{requestCode:"../admin"}}),JSON.stringify({version:4,owner:{subject:"invalid"},reference:{requestCode:"CSA-001"}})]){
    assert.equal(pending.resolveCsaPendingMemberReference(raw,{subject:member}),null);
  }
  assert.equal(pending.saveCsaPending(makeStorage(),"invalid",confirmation),false);
`));

test("C06 F01 structured owner read distinguishes absent, scoped corruption and inert legacy fallback",()=>runPending(`
  const storage=makeStorage(),scoped=pending.csaPendingStorageKey(member);
  let evidence=pending.readCsaPendingEvidence(storage,member);
  assert.equal(evidence.kind,"absent");assert.equal(evidence.source,null);
  const unrelated=JSON.stringify({version:9,owner:{subject:other},submitted:{requestCode:"CSA-OTHER",phase:"future"}});
  storage.setItem(key,unrelated);
  evidence=pending.readCsaPendingEvidence(storage,member);
  assert.equal(evidence.kind,"unrelated_legacy");assert.equal(evidence.snapshot,unrelated);
  assert.equal(evidence.source,"legacy");assert.equal(evidence.reference,null);assert.equal(evidence.attemptCode,null);
  storage.setItem(scoped,unrelated);
  evidence=pending.readCsaPendingEvidence(storage,member);
  assert.equal(evidence.kind,"malformed");assert.equal(evidence.source,"scoped");assert.equal(evidence.problem,"invalid_owner_envelope");
  assert.equal(evidence.attemptCode,null);
  storage.removeItem(scoped);
  const guest=JSON.stringify({version:2,owner:{email:""},reference:{requestCode:"CSA-GUEST"}});
  storage.setItem(key,guest);evidence=pending.readCsaPendingEvidence(storage,member);
  assert.equal(evidence.kind,"guest_legacy");assert.equal(evidence.reference,null);
  pending.clearGuestCsaPending({sessionStorage:makeStorage(),localStorage:storage});assert.equal(storage.getItem(key),null);
`));

test("C06 F01 corrupt scoped and fallback evidence survives every storage mutation boundary",()=>runPending(`
  const scoped=pending.csaPendingStorageKey(member),owner={subject:member},requestCode="CSA-001";
  const v7=fields=>JSON.stringify({version:7,owner,...fields});
  for(const [raw,problem] of [
    ["","invalid_json"],["{","invalid_json"],["null","invalid_owner_envelope"],
    [JSON.stringify({version:8,owner,reference:{requestCode}}),"unsupported_version"],
    [v7({reference:{requestCode:"../invalid"},submitted:{requestCode,phase:"prepared"}}),"invalid_reference"],
    [v7({reference:{requestCode},submitted:{requestCode:"../invalid",phase:"prepared"}}),"invalid_submitted_reference"],
    [v7({reference:{requestCode},submitted:{requestCode,phase:["prepared"]}}),"invalid_submitted_reference"],
    [v7({reference:{requestCode},submitted:{requestCode,phase:"rejected",rejectionCode:"invalid"}}),"invalid_rejected_reference"],
    [v7({reference:{requestCode},submitted:{requestCode,phase:"exposed",rejectionCode:"coupon_invalid"}}),"invalid_rejected_reference"],
    [v7({reference:{requestCode},submitted:{requestCode,phase:"exposed",operationId:other}}),"invalid_submitted_operation"],
    [v7({reference:{requestCode},submitted:{requestCode,phase:"submitted",operationId:null}}),"invalid_submitted_operation"],
    [JSON.stringify({version:6,owner,submitted:{requestCode,phase:"cancelled"}}),"invalid_submitted_reference"],
  ]){
    for(const storedKey of [scoped,key]){
      const storage=makeStorage();storage.setItem(storedKey,raw);
      let mutations=0;
      const watched={...storage,setItem(){mutations++},removeItem(){mutations++}};
      const evidence=pending.readCsaPendingEvidence(watched,member);
      assert.equal(evidence.problem,problem);assert.equal(evidence.snapshot,raw);
      assert.equal(pending.saveCsaPending(watched,member,{requestCode},raw,requestCode),false);
      assert.equal(pending.saveCsaSubmitted(watched,member,requestCode,raw,"prepared"),false);
      assert.equal(pending.cancelCsaPrepared(watched,member,requestCode,raw,true),false);
      assert.equal(pending.discardCsaPending(watched,owner,requestCode,raw),false);
      assert.throws(()=>pending.csaPreparedSnapshot(member,requestCode,raw,"prepared"),/payment_reference_conflict/);
      const exposed=v7({submitted:{requestCode,phase:"exposed"}}),reserved=pending.csaSubmissionSnapshot(member,requestCode,exposed,other);
      assert.equal(pending.restoreCsaUndispatched(watched,member,requestCode,other,exposed,reserved),false);
      pending.clearGuestCsaPending({sessionStorage:makeStorage(),localStorage:watched});
      assert.equal(mutations,0);assert.equal(storage.getItem(storedKey),raw);
    }
  }
`));

test("C06 F01 exact v7 preparation snapshots use the same serialization as durable writes",()=>runPending(`
  const storage=makeStorage(),scoped=pending.csaPendingStorageKey(member),owner={subject:member};
  const historical=JSON.stringify({version:3,owner:{subject:member,phone},reference:{requestCode:"csa-old"}});
  storage.setItem(key,historical);
  const prepared=pending.csaPreparedSnapshot(member,"CSA-001",historical,"prepared");
  assert.equal(pending.saveCsaSubmitted(storage,member,"CSA-001",historical,"prepared"),true);
  assert.equal(storage.getItem(scoped),prepared);
  const exposed=pending.csaPreparedSnapshot(member,"CSA-001",prepared,"exposed");
  assert.equal(pending.saveCsaSubmitted(storage,member,"CSA-001",prepared,"exposed"),true);
  assert.equal(storage.getItem(scoped),exposed);
  assert.deepEqual(JSON.parse(exposed),{version:7,owner,reference:{requestCode:"CSA-OLD"},submitted:{requestCode:"CSA-001",phase:"exposed"}});
  assert.equal(storage.getItem(key),historical);
`));

test("storage failures propagate for caller-owned official recovery fallback",()=>runPending(`
  const unavailable={getItem(){throw Error("denied")},setItem(){throw Error("denied")},removeItem(){throw Error("denied")}};
  assert.throws(()=>pending.readCsaPendingSnapshot(unavailable,member),/denied/);
  assert.throws(()=>pending.saveCsaPending(unavailable,member,confirmation),/denied/);
  assert.throws(()=>pending.discardCsaPending(unavailable,{subject:member},"CSA-001"),/denied/);
`));

test("member Account review follows the Backend Shipping Address requirements",()=>run(`
  import assert from "node:assert/strict";
  const account=await import(${JSON.stringify(accountUrl)});
  assert.deepEqual(account.csaAccountReview(),{complete:false,addressLabel:""});
  const address={name:"Người nhận",phone:"+84912345678",city:"Hà Nội",ward:"Phường Láng",detail:"25 Đường Láng",provinceCode:"01",wardCode:"00001",isSupported:true};
  assert.deepEqual(account.csaAccountReview(address),{complete:true,addressLabel:"25 Đường Láng, Phường Láng, Hà Nội"});
  for (const invalid of [
    {...address,isSupported:false}, {...address,isSupported:undefined}, {...address,phone:"123"}, {...address,name:" "},
    {...address,provinceCode:""}, {...address,wardCode:""}, {...address,detail:""},
  ]) {
    assert.equal(account.csaAccountReview(invalid).complete,false);
  }
`));

test("C03 dispatch preserves a previous reference and only exact verified reconciliation clears submitted",()=>runPending(`
 const storage=makeStorage();pending.saveCsaPending(storage,member,{requestCode:'CSA-PREVIOUS'});
 const previous=pending.readCsaPendingSnapshot(storage,member);
 assert.equal(pending.saveCsaSubmitted(storage,member,'CSA-EXACT',previous),true);
 const dispatched=pending.readCsaPendingSnapshot(storage,member);
 assert.deepEqual(JSON.parse(dispatched),{version:7,owner:{subject:member},reference:{requestCode:'CSA-PREVIOUS'},submitted:{requestCode:'CSA-EXACT',phase:'submitted'}});
 assert.deepEqual(pending.resolveCsaSubmittedReference(dispatched,{subject:member}),{requestCode:'CSA-EXACT'});
 assert.equal(pending.resolveCsaSubmittedReference(dispatched,{subject:other}),null);
 assert.equal(pending.saveCsaSubmitted(storage,member,'CSA-OTHER',dispatched),false);
 assert.equal(pending.discardCsaPending(storage,{subject:member},'CSA-PREVIOUS',dispatched),false);
 assert.equal(pending.saveCsaPending(storage,member,{requestCode:'CSA-OPEN'},dispatched),true);
 const stillSubmitted=pending.readCsaPendingSnapshot(storage,member);
 assert.equal(JSON.parse(stillSubmitted).submitted.requestCode,'CSA-EXACT');
 assert.equal(pending.saveCsaPending(storage,member,{requestCode:'CSA-OPEN'},stillSubmitted,'CSA-EXACT'),true);
 assert.deepEqual(JSON.parse(pending.readCsaPendingSnapshot(storage,member)),{version:7,owner:{subject:member},reference:{requestCode:'CSA-OPEN'}});
 assert.doesNotMatch(dispatched,/token|phone|email|address|amount|expires/);
`));
test("dispatch compare guards never overwrite a newer request or malformed same-owner receipt",()=>runPending(`
 const storage=makeStorage();pending.saveCsaSubmitted(storage,member,'CSA-OLD',null);
 const old=pending.readCsaPendingSnapshot(storage,member);
 pending.saveCsaPending(storage,member,{requestCode:'CSA-OLD'},old,'CSA-OLD');
 const verified=pending.readCsaPendingSnapshot(storage,member);
 assert.equal(pending.saveCsaSubmitted(storage,member,'CSA-NEW',verified),true);
 const newer=pending.readCsaPendingSnapshot(storage,member);
 assert.equal(pending.saveCsaSubmitted(storage,member,'CSA-OLD',old),false);
 assert.equal(pending.saveCsaPending(storage,member,{requestCode:'CSA-OLD'},old,'CSA-OLD'),false);
 assert.equal(pending.discardCsaPending(storage,{subject:member},'CSA-NEW',old),false);
 assert.equal(pending.readCsaPendingSnapshot(storage,member),newer);
 storage.setItem(pending.csaPendingStorageKey(member),JSON.stringify({version:5,owner:{subject:member},submitted:{requestCode:'../bad'}}));
 const malformed=pending.readCsaPendingSnapshot(storage,member);
 assert.equal(pending.saveCsaSubmitted(storage,member,'CSA-NEW',malformed),false);
 assert.throws(()=>pending.resolveCsaSubmittedReference(malformed,{subject:member}),/invalid_submitted_reference/);
`));

test("C02 preparation read/write/readback failures are independent and never imply durable dispatch",()=>runPending(`
 const denied={getItem(){throw Error('read denied')},setItem(){throw Error('unexpected write')},removeItem(){}};
 assert.throws(()=>pending.saveCsaSubmitted(denied,member,'CSA-001',null,'prepared'),/read denied/);
 for(const reason of ['write denied','QuotaExceededError']){
  const readable=makeStorage(),writeDenied={...readable,setItem(){throw Error(reason)}};
  assert.equal(pending.readCsaPendingSnapshot(writeDenied,member),null);
  assert.throws(()=>pending.saveCsaSubmitted(writeDenied,member,'CSA-001',null,'prepared'),new RegExp(reason));
  assert.equal(pending.readCsaPendingSnapshot(writeDenied,member),null);
 }
 const silent={...makeStorage(),setItem(){}};
 assert.equal(pending.saveCsaSubmitted(silent,member,'CSA-001',null,'prepared'),false);
 const storage=makeStorage(),scoped=pending.csaPendingStorageKey(member);
 const newer=JSON.stringify({version:5,owner:{subject:member},submitted:{requestCode:'CSA-NEWER'}});
 const conflict={...storage,setItem(k){storage.setItem(k,newer)}};
 assert.equal(pending.saveCsaSubmitted(conflict,member,'CSA-001',null,'prepared'),false);
 assert.equal(storage.getItem(scoped),newer);
`));
test("C03 exact preparation exposure dispatch rejection and verified cleanup preserve phase and newer owners",()=>runPending(`
 const storage=makeStorage(),scoped=pending.csaPendingStorageKey(member);
 assert.equal(pending.saveCsaSubmitted(storage,member,'CSA-001',null,'prepared'),true);
 const prepared=storage.getItem(scoped);
 assert.deepEqual(pending.resolveCsaPaymentAttempt(prepared,{subject:member}),{requestCode:'CSA-001',phase:'prepared'});
 assert.equal(pending.resolveCsaPaymentAttempt(prepared,{subject:other}),null);
 assert.equal(pending.saveCsaSubmitted(storage,member,'CSA-001',prepared,'exposed'),true);
 const exposed=storage.getItem(scoped);
 assert.equal(pending.saveCsaSubmitted(storage,member,'CSA-001',exposed,'submitted'),true);
 const sent=storage.getItem(scoped);
 assert.equal(pending.saveCsaSubmitted(storage,member,'CSA-001',sent,'prepared'),false);
 assert.equal(pending.saveCsaSubmitted(storage,member,'CSA-001',sent,'rejected','csa_payment_quote_identity_mismatch'),true);
 const rejected=storage.getItem(scoped);
 assert.equal(pending.saveCsaSubmitted(storage,member,'CSA-001',rejected,'submitted'),false);
 assert.equal(pending.discardCsaPending(storage,{subject:member},'CSA-001',rejected),false);
 assert.equal(pending.saveCsaPending(storage,member,{requestCode:'CSA-HISTORY'},rejected),true);
 const retained=storage.getItem(scoped);assert.equal(pending.resolveCsaPaymentAttempt(retained,{subject:member}).rejectionCode,'csa_payment_quote_identity_mismatch');
 assert.equal(pending.saveCsaPending(storage,member,{requestCode:'CSA-001'},retained,'CSA-001'),true);
 const verified=storage.getItem(scoped);assert.deepEqual(JSON.parse(verified),{version:7,owner:{subject:member},reference:{requestCode:'CSA-001'}});
 assert.equal(pending.saveCsaSubmitted(storage,member,'CSA-NEWER',verified,'submitted'),true);
 const newer=storage.getItem(scoped);
 assert.equal(pending.saveCsaSubmitted(storage,member,'CSA-001',sent,'rejected','coupon_invalid'),false);
 assert.equal(pending.saveCsaPending(storage,member,{requestCode:'CSA-001'},retained,'CSA-001'),false);
 assert.equal(storage.getItem(scoped),newer);assert.doesNotMatch(newer,/token|phone|email|amount|address|expires/);
`));
test("C02 v3 v4 and v5 remain readable and v5 is always treated as possibly submitted",()=>runPending(`
 for(const version of [3,4,5]){
  const raw=JSON.stringify({version,owner:{subject:member},reference:{requestCode:'CSA-OLD'},...(version===5?{submitted:{requestCode:'CSA-001'}}:{})});
  assert.equal(pending.resolveCsaPendingMemberReference(raw,{subject:member}).requestCode,'CSA-OLD');
  assert.equal(pending.resolveCsaPaymentAttempt(raw,{subject:member})?.phase??null,version===5?'submitted':null);
  assert.equal(pending.resolveCsaPaymentAttempt(raw,{subject:other}),null);
 }
`));

// C03 protocol: these helpers are exercised inside real orchestration with native lock boundaries too.
test("C03 cancellation requires exact undispatched v7 evidence and explicit no-transfer acknowledgement",()=>runPending(`
 const storage=makeStorage(),scoped=pending.csaPendingStorageKey(member);
 assert.equal(pending.saveCsaSubmitted(storage,member,'CSA-001',null,'prepared'),true);
 let raw=storage.getItem(scoped);assert.equal(pending.saveCsaSubmitted(storage,member,'CSA-001',raw,'exposed'),true);
 raw=storage.getItem(scoped);assert.equal(pending.cancelCsaPrepared(storage,member,'CSA-001',raw,false),false);
 assert.equal(pending.cancelCsaPrepared(storage,other,'CSA-001',raw,true),false);
 assert.equal(pending.cancelCsaPrepared(storage,member,'CSA-OTHER',raw,true),false);
 assert.equal(pending.cancelCsaPrepared(storage,member,'CSA-001',raw,true),true);
 const cancelled=storage.getItem(scoped);assert.equal(JSON.parse(cancelled).submitted.phase,'cancelled');
 assert.equal(pending.resolveCsaSubmittedReference(cancelled,{subject:member}),null);
 assert.equal(pending.saveCsaSubmitted(storage,member,'CSA-001',cancelled,'exposed'),false);
 assert.equal(pending.saveCsaSubmitted(storage,member,'CSA-001',cancelled,'prepared'),false);
 assert.equal(pending.saveCsaSubmitted(storage,member,'CSA-001',raw,'submitted'),false);
 assert.equal(pending.saveCsaSubmitted(storage,member,'CSA-NEW',cancelled,'prepared'),true);
 const newer=storage.getItem(scoped);assert.equal(pending.cancelCsaPrepared(storage,member,'CSA-001',raw,true),false);assert.equal(storage.getItem(scoped),newer);
`));
test("C03 unexposed preparation may be retired, but submitted rejected and legacy exposed records cannot",()=>runPending(`
 const storage=makeStorage(),scoped=pending.csaPendingStorageKey(member);
 pending.saveCsaSubmitted(storage,member,'CSA-001',null,'prepared');
 let raw=storage.getItem(scoped);assert.equal(pending.cancelCsaPrepared(storage,member,'CSA-001',raw,false),true);
 for(const [version,phase] of [[7,'submitted'],[7,'rejected'],[6,'prepared'],[5,undefined]]){
  const record=JSON.stringify({version,owner:{subject:member},submitted:{requestCode:'CSA-001',...(phase?{phase}:{}),...(phase==='rejected'?{rejectionCode:'coupon_invalid'}:{})}});storage.setItem(scoped,record);
  assert.equal(pending.cancelCsaPrepared(storage,member,'CSA-001',record,true),false);assert.equal(storage.getItem(scoped),record);
 }
`));
test("C03 terminal cleanup keeps the v7 protocol fence and exposes write/remove failures",()=>runPending(`
 const storage=makeStorage(),scoped=pending.csaPendingStorageKey(member);
 const verified=JSON.stringify({version:7,owner:{subject:member},reference:{requestCode:'CSA-001'}});storage.setItem(scoped,verified);
 assert.throws(()=>pending.discardCsaPending({...storage,setItem(){throw Error('write denied')}},{subject:member},'CSA-001',verified),/write denied/);
 assert.equal(storage.getItem(scoped),verified);
 assert.equal(pending.discardCsaPending(storage,{subject:member},'CSA-001',verified),true);
 assert.deepEqual(JSON.parse(storage.getItem(scoped)),{version:7,owner:{subject:member}});
 const legacy=JSON.stringify({version:4,owner:{subject:member},reference:{requestCode:'CSA-001'}});storage.setItem(scoped,legacy);
 assert.throws(()=>pending.discardCsaPending({...storage,removeItem(){throw Error('remove denied')}},{subject:member},'CSA-001',legacy),/remove denied/);
 assert.equal(pending.discardCsaPending({...storage,removeItem(){}},{subject:member},'CSA-001',legacy),false);assert.equal(storage.getItem(scoped),legacy);
`));

test("C03 reconciling other authority never upgrades legacy exposed preparation into cancellable v7 evidence",()=>runPending(`
 const storage=makeStorage(),scoped=pending.csaPendingStorageKey(member);
 const legacy=JSON.stringify({version:6,owner:{subject:member},submitted:{requestCode:'CSA-LEGACY',phase:'prepared'}});storage.setItem(scoped,legacy);
 assert.equal(pending.saveCsaPending(storage,member,{requestCode:'CSA-OTHER'},legacy),true);
 const raw=storage.getItem(scoped),attempt=pending.resolveCsaPaymentAttempt(raw,{subject:member});
 assert.equal(attempt.phase,'exposed');assert.equal(attempt.legacy,true);assert.equal(JSON.parse(raw).version,6);
 assert.equal(pending.cancelCsaPrepared(storage,member,'CSA-LEGACY',raw,true),false);
`));


test("C04 operation identity is minimal v7 metadata and survives independent reference reconciliation",()=>runPending(`
 const storage=makeStorage(),scoped=pending.csaPendingStorageKey(member),operationId='33333333-3333-4333-8333-333333333333';
 pending.saveCsaSubmitted(storage,member,'CSA-001',null,'prepared');
 pending.saveCsaSubmitted(storage,member,'CSA-001',storage.getItem(scoped),'exposed');
 const exposed=storage.getItem(scoped),expected=pending.csaSubmissionSnapshot(member,'CSA-001',exposed,operationId);
 assert.equal(pending.saveCsaSubmitted(storage,member,'CSA-001',exposed,'submitted',undefined,operationId),true);
 assert.equal(storage.getItem(scoped),expected);
 assert.deepEqual(JSON.parse(expected),{version:7,owner:{subject:member},submitted:{requestCode:'CSA-001',phase:'submitted',operationId}});
 assert.equal(pending.saveCsaSubmitted(storage,member,'CSA-001',expected,'exposed'),false);
 assert.equal(pending.saveCsaSubmitted(storage,member,'CSA-001',expected,'submitted',undefined,other),false);
 assert.equal(pending.cancelCsaPrepared(storage,member,'CSA-001',expected,true),false);
 assert.equal(pending.saveCsaPending(storage,member,{requestCode:'CSA-OTHER'},expected),true);
 const newer=storage.getItem(scoped);assert.equal(pending.resolveCsaPaymentAttempt(newer,{subject:member}).operationId,operationId);
 assert.equal(pending.restoreCsaUndispatched(storage,member,'CSA-001',operationId,exposed,expected),false);assert.equal(storage.getItem(scoped),newer);
 assert.doesNotMatch(newer,/phone|email|amount|token|quoteToken|accountNumber/);
`));
test("C04 exact restore helper requires matching owner, operation, exposure and unchanged actual snapshot",()=>runPending(`
 const storage=makeStorage(),scoped=pending.csaPendingStorageKey(member),operationId='33333333-3333-4333-8333-333333333333';
 pending.saveCsaSubmitted(storage,member,'CSA-001',null,'prepared');
 pending.saveCsaSubmitted(storage,member,'CSA-001',storage.getItem(scoped),'exposed');
 const exposed=storage.getItem(scoped),expected=pending.csaSubmissionSnapshot(member,'CSA-001',exposed,operationId);
 storage.setItem(scoped,expected);
 assert.equal(pending.restoreCsaUndispatched(storage,member,'CSA-001',other,exposed,expected),false);assert.equal(storage.getItem(scoped),expected);
 assert.throws(()=>pending.restoreCsaUndispatched(storage,other,'CSA-001',operationId,exposed,expected),/payment_reference_conflict/);
 assert.throws(()=>pending.restoreCsaUndispatched(storage,member,'CSA-OTHER',operationId,exposed,expected),/payment_reference_conflict/);
 assert.equal(pending.restoreCsaUndispatched(storage,member,'CSA-001',operationId,exposed,expected),true);assert.equal(storage.getItem(scoped),exposed);
 assert.equal(pending.cancelCsaPrepared(storage,member,'CSA-001',exposed,false),false);
 assert.equal(pending.cancelCsaPrepared(storage,member,'CSA-001',exposed,true),true);
`));
