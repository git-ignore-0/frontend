export const CSA_PENDING_STORAGE_KEY="nfv:csa-pending:v1";

type PendingMember={subject:string};
type StorageLike=Pick<Storage,"getItem"|"setItem"|"removeItem">;
type PendingStores={localStorage:StorageLike;sessionStorage:StorageLike};
type CsaPendingReference={requestCode:string};
export type CsaAttemptReference={requestCode:string;phase:"prepared"|"exposed"|"submitted"|"rejected"|"cancelled";rejectionCode?:string;operationId?:string;legacy?:boolean};
type PendingSource="scoped"|"legacy";
type PendingProblem="invalid_json"|"invalid_owner_envelope"|"unsupported_version"|"invalid_reference"|"invalid_submitted_reference"|"invalid_submitted_operation"|"invalid_rejected_reference";
type PendingInspection={
  kind:"absent"|"owned"|"unrelated_legacy"|"guest_legacy"|"malformed";
  problem:PendingProblem|null;
  version:number|null;
  reference:CsaPendingReference|null;
  attempt:CsaAttemptReference|null;
  attemptCode:string|null;
};
type PendingEvidence=PendingInspection&{snapshot:string|null;source:PendingSource|null};
const subjectPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const requestPattern=/^[a-z0-9-]{1,20}$/i;
const rejectionPattern=/^c(?:sa_|oupon_)[a-z_]{1,60}$/;
const phases=["prepared","exposed","submitted","rejected","cancelled"] as const;

const record=(value:unknown):value is Record<string,unknown>=>!!value&&typeof value==="object"&&!Array.isArray(value);
const isSubject=(value:unknown):value is string=>typeof value==="string"&&subjectPattern.test(value);
export function canonicalCsaRequestCode(value:unknown):string|null{
  return typeof value==="string"&&requestPattern.test(value)?value.toUpperCase():null;
}

/** No localStorage spinlock fallback: cancellation must serialize with dispatch in every C03 tab. */
export async function withCsaAttemptLock<T>(browser:Pick<Window,"navigator">,subject:string,work:()=>Promise<T>):Promise<T>{
  if(!subjectPattern.test(subject)||!browser.navigator?.locks)throw Error("payment_coordination_unavailable");
  return browser.navigator.locks.request(`nfv:csa-attempt:${subject}`,{mode:"exclusive",ifAvailable:true},async lock=>{
    if(!lock)throw Error("payment_attempt_busy");
    return work();
  });
}
export function csaPendingStorageKey(subject:string):string{return `${CSA_PENDING_STORAGE_KEY}:${subject}`;}
function readSnapshot(storage:StorageLike,subject:string):Pick<PendingEvidence,"snapshot"|"source">{
  if(!isSubject(subject))return {snapshot:null,source:null};
  const scoped=storage.getItem(csaPendingStorageKey(subject));
  if(scoped!==null)return {snapshot:scoped,source:"scoped"};
  const legacy=storage.getItem(CSA_PENDING_STORAGE_KEY);
  return {snapshot:legacy,source:legacy===null?null:"legacy"};
}
export function readCsaPendingSnapshot(storage:StorageLike,subject:string):string|null{return readSnapshot(storage,subject).snapshot;}

function requestCode(value:unknown):string|null{return record(value)?canonicalCsaRequestCode(value.requestCode):null;}
function legacyWithoutSubject(value:unknown):boolean{return value===undefined||value===null||value==="";}
function legacyGuest(value:unknown):boolean{
  return record(value)&&(value.version===1||value.version===2)&&record(value.owner)&&legacyWithoutSubject(value.owner.subject)&&value.owner.email==="";
}
function inspectPending(raw:string|null,subject:string,source:PendingSource|null):PendingInspection{
  const empty={version:null,reference:null,attempt:null,attemptCode:null};
  const malformed=(problem:PendingProblem):PendingInspection=>({kind:"malformed",problem,...empty});
  if(raw===null)return {kind:"absent",problem:null,...empty};
  let stored:unknown;
  try{stored=JSON.parse(raw);}catch{return malformed("invalid_json");}
  if(!record(stored)||!record(stored.owner))return malformed("invalid_owner_envelope");
  const owner=stored.owner;
  if(source==="legacy"){
    if(legacyGuest(stored))return {kind:"guest_legacy",problem:null,...empty};
    if(isSubject(owner.subject)&&owner.subject!==subject||
      (stored.version===1||stored.version===2)&&legacyWithoutSubject(owner.subject)&&typeof owner.email==="string"&&!!owner.email.trim()){
      return {kind:"unrelated_legacy",problem:null,...empty};
    }
  }
  if(!isSubject(subject)||owner.subject!==subject)return malformed("invalid_owner_envelope");
  const version=typeof stored.version==="number"?stored.version:null;
  // Versions 1/2 never established canonical subject ownership.
  if(version===1||version===2)return malformed("unsupported_version");
  const code=requestCode(stored.reference),attemptCode=requestCode(stored.submitted);
  const evidence={...empty,version,reference:code?{requestCode:code}:null,attemptCode};
  const problem=(reason:PendingProblem):PendingInspection=>({kind:"malformed",problem:reason,...evidence});
  if(version===null||![3,4,5,6,7].includes(version))return problem("unsupported_version");

  const invalidReference=(version<=4||Object.hasOwn(stored,"reference"))&&!code;
  if(version<=4||version===7&&!Object.hasOwn(stored,"submitted")){
    if(Object.hasOwn(stored,"submitted"))return problem("invalid_submitted_reference");
    return invalidReference?problem("invalid_reference"):{kind:"owned",problem:null,...evidence};
  }
  const submitted=stored.submitted;
  if(!record(submitted)||!attemptCode)return problem("invalid_submitted_reference");
  // Legacy preparation could already have exposed bank details. Version 5 recorded dispatch only.
  if(version===5&&Object.hasOwn(submitted,"phase")&&submitted.phase!=="submitted")return problem("invalid_submitted_reference");
  const phase=version===5?"submitted":version===6&&submitted.phase==="prepared"?"exposed":submitted.phase;
  if(typeof phase!=="string"||!phases.some(value=>value===phase)||version===6&&phase==="cancelled")return problem("invalid_submitted_reference");
  const {rejectionCode,operationId}=submitted;
  if(Object.hasOwn(submitted,"operationId")&&(version!==7||!isSubject(operationId)||phase!=="submitted"&&phase!=="rejected"))return problem("invalid_submitted_operation");
  if(phase==="rejected"?typeof rejectionCode!=="string"||!rejectionPattern.test(rejectionCode):Object.hasOwn(submitted,"rejectionCode"))return problem("invalid_rejected_reference");
  const attempt:CsaAttemptReference={requestCode:attemptCode,phase:phase as CsaAttemptReference["phase"],
    ...(typeof rejectionCode==="string"?{rejectionCode}:{}),...(isSubject(operationId)?{operationId}:{}),...(version<7?{legacy:true}:{})};
  return {kind:invalidReference?"malformed":"owned",problem:invalidReference?"invalid_reference":null,...evidence,attempt};
}
export function readCsaPendingEvidence(storage:StorageLike,subject:string):PendingEvidence{
  const source=readSnapshot(storage,subject);
  return {...source,...inspectPending(source.snapshot,subject,source.source)};
}
export function resolveCsaPendingMemberReference(raw:string|null,owner:PendingMember):CsaPendingReference|null{
  const value=inspectPending(raw,owner.subject,"legacy");
  return value.problem==="unsupported_version"?null:value.reference;
}
export function resolveCsaPaymentAttempt(raw:string|null,owner:PendingMember):CsaAttemptReference|null{
  const value=inspectPending(raw,owner.subject,"legacy");
  if(value.problem==="invalid_submitted_reference"||value.problem==="invalid_submitted_operation"||value.problem==="invalid_rejected_reference")throw Error(value.problem);
  return value.attempt;
}
export function resolveCsaSubmittedReference(raw:string|null,owner:PendingMember):CsaPendingReference|null{
  const value=resolveCsaPaymentAttempt(raw,owner);return value&&value.phase!=="cancelled"?{requestCode:value.requestCode}:null;
}
/** Same-code disagreement must retain the possibility of dispatch, irrespective of which source came first. */
export function conservativeCsaAttempt(memory:CsaAttemptReference,durable:CsaAttemptReference):CsaAttemptReference{
  const rank={cancelled:0,prepared:1,exposed:2,rejected:3,submitted:4};
  const value=durable.phase==="cancelled"&&(memory.phase==="prepared"||memory.phase==="exposed")?durable:rank[durable.phase]>=rank[memory.phase]?durable:memory;
  return {...value,...(memory.legacy||durable.legacy?{legacy:true}:{})};
}
function writeOwned(storage:StorageLike,subject:string,expected:string|null,next:string):boolean{
  const current=readCsaPendingEvidence(storage,subject);
  if(current.snapshot!==expected||current.problem||inspectPending(next,subject,"scoped").kind!=="owned")return false;
  const key=csaPendingStorageKey(subject);
  storage.setItem(key,next);
  return storage.getItem(key)===next;
}
function attemptSnapshot(subject:string,previous:CsaPendingReference|null,submitted:CsaAttemptReference):string{
  return JSON.stringify({version:7,owner:{subject},...(previous?{reference:previous}:{}),submitted});
}
export function csaPreparedSnapshot(subject:string,requestCode:string,previousSnapshot:string|null,phase:"prepared"|"exposed"):string{
  const code=canonicalCsaRequestCode(requestCode),previous=inspectPending(previousSnapshot,subject,"legacy");
  if(!isSubject(subject)||!code||previous.problem)throw Error("payment_reference_conflict");
  return attemptSnapshot(subject,previous.reference,{requestCode:code,phase});
}
/** All financial callers hold the native owner lock; compare/readback also detect noncooperating writes. */
export function saveCsaSubmitted(storage:StorageLike,subject:string,requestCode:string,expectedSnapshot:string|null,phase:Exclude<CsaAttemptReference["phase"],"cancelled">="submitted",rejectionCode?:string,operationId?:string):boolean{
  const code=canonicalCsaRequestCode(requestCode);
  if(!isSubject(subject)||!code||operationId!==undefined&&(!isSubject(operationId)||phase!=="submitted"&&phase!=="rejected"))return false;
  const previous=inspectPending(expectedSnapshot,subject,"legacy"),old=previous.attempt;
  if(previous.problem)return false;
  if(old){
    if(old.requestCode!==code){if(old.phase!=="cancelled"||phase!=="prepared")return false;}
    else if(old.phase==="cancelled"||old.phase==="submitted"&&phase!=="submitted"&&phase!=="rejected"||old.phase==="rejected"&&phase!=="rejected"||old.phase==="exposed"&&phase==="prepared"||old.phase==="prepared"&&phase==="submitted")return false;
  }
  if(old?.phase==="submitted"&&operationId!==undefined&&operationId!==old.operationId)return false;
  if(phase==="rejected"&&(!old||old.phase!=="submitted"||!rejectionCode||!rejectionPattern.test(rejectionCode)))return false;
  const operation=operationId??old?.operationId;
  const next=attemptSnapshot(subject,previous.reference,{requestCode:code,phase,...(phase==="rejected"?{rejectionCode}:{}),...(operation?{operationId:operation}:{})});
  return writeOwned(storage,subject,expectedSnapshot,next);
}
/** A live document records this exact reservation before any write or HTTP invocation. */
export function csaSubmissionSnapshot(subject:string,requestCode:string,previousSnapshot:string|null,operationId:string):string{
  const code=canonicalCsaRequestCode(requestCode),previous=inspectPending(previousSnapshot,subject,"scoped"),old=previous.attempt;
  if(!code||previous.problem||!isSubject(operationId)||!old||old.legacy||old.requestCode!==code||old.phase!=="exposed")throw Error("payment_reference_conflict");
  return attemptSnapshot(subject,previous.reference,{requestCode:code,phase:"submitted",operationId});
}
/** Caller must hold the owner lock and prove in memory that this operation never invoked HTTP.
 * Storage alone never authorizes this exception to the submitted phase fence. */
export function restoreCsaUndispatched(storage:StorageLike,subject:string,requestCode:string,operationId:string,previousSnapshot:string,expectedSnapshot:string):boolean{
  if(csaSubmissionSnapshot(subject,requestCode,previousSnapshot,operationId)!==expectedSnapshot)return false;
  return writeOwned(storage,subject,expectedSnapshot,previousSnapshot);
}
/** Customer acknowledgement only authorizes abandoning an undispatched v7 quote; it is not bank proof. */
export function cancelCsaPrepared(storage:StorageLike,subject:string,requestCode:string,expectedSnapshot:string|null,noTransfer:boolean):boolean{
  const previous=inspectPending(expectedSnapshot,subject,"scoped"),value=previous.attempt;
  if(previous.problem||!value||value.legacy||value.requestCode!==canonicalCsaRequestCode(requestCode)||value.phase!=="prepared"&&!(value.phase==="exposed"&&noTransfer))return false;
  return writeOwned(storage,subject,expectedSnapshot,attemptSnapshot(subject,previous.reference,{requestCode:value.requestCode,phase:"cancelled"}));
}
/** Keep the v7 protocol fence after cleanup; this is not a server revoke or a lock for older clients. */
export function saveCsaPending(storage:StorageLike,subject:string,value:CsaPendingReference,expectedSnapshot?:string|null,resolvedSubmittedCode?:string,retainedMemory?:CsaAttemptReference):boolean{
  const code=canonicalCsaRequestCode(value.requestCode);
  if(!isSubject(subject)||!code)return false;
  const current=readCsaPendingEvidence(storage,subject),raw=current.snapshot;
  if(current.problem||(expectedSnapshot!==undefined?raw!==expectedSnapshot:raw!==null&&current.reference?.requestCode!==code))return false;
  const submitted=current.attempt,retain=submitted&&submitted.requestCode!==canonicalCsaRequestCode(resolvedSubmittedCode)?submitted:retainedMemory??null;
  const version=retain?.legacy?6:current.version===7||retain?7:4;
  const saved=writeOwned(storage,subject,raw,JSON.stringify({version,owner:{subject},reference:{requestCode:code},...(retain?{submitted:{requestCode:retain.requestCode,phase:retain.legacy&&retain.phase==="exposed"?"prepared":retain.phase,...(retain.rejectionCode?{rejectionCode:retain.rejectionCode}:{}),...(retain.operationId?{operationId:retain.operationId}:{})}}:{})}));
  if(!saved)return false;
  const legacy=storage.getItem(CSA_PENDING_STORAGE_KEY);
  if(legacy!==null&&legacy===raw&&current.reference?.requestCode===code&&storage.getItem(CSA_PENDING_STORAGE_KEY)===legacy){
    storage.removeItem(CSA_PENDING_STORAGE_KEY);
    if(storage.getItem(CSA_PENDING_STORAGE_KEY)===legacy)return false;
  }
  return true;
}
export function discardCsaPending(storage:StorageLike,owner:PendingMember,requestCode:string,expectedSnapshot?:string|null):boolean{
  const code=canonicalCsaRequestCode(requestCode);
  if(!isSubject(owner.subject)||!code)return false;
  const current=readCsaPendingEvidence(storage,owner.subject),raw=current.snapshot;
  if(current.problem||expectedSnapshot!==undefined&&raw!==expectedSnapshot||current.attempt&&current.attempt.phase!=="cancelled")return false;
  if(current.kind!=="owned"||current.version===7&&!current.reference)return true;
  if(current.reference?.requestCode!==code)return false;
  if(current.version===7)return writeOwned(storage,owner.subject,raw,JSON.stringify({version:7,owner:{subject:owner.subject}}));
  for(const key of [csaPendingStorageKey(owner.subject),CSA_PENDING_STORAGE_KEY]){
    if(storage.getItem(key)!==raw)continue;
    storage.removeItem(key);if(storage.getItem(key)!==null)return false;
  }
  const remaining=readCsaPendingEvidence(storage,owner.subject);
  return !remaining.problem&&remaining.kind!=="owned";
}
export function clearGuestCsaPending(stores:PendingStores):void{
  for(const key of ["sessionStorage","localStorage"] as const)try{
    const storage=stores[key];
    const raw=storage.getItem(CSA_PENDING_STORAGE_KEY);
    if(raw!==null&&legacyGuest(JSON.parse(raw))&&storage.getItem(CSA_PENDING_STORAGE_KEY)===raw)storage.removeItem(CSA_PENDING_STORAGE_KEY);
  }catch{/* Legacy guest cleanup is best effort, independently of owner recovery and the other store. */}
}
