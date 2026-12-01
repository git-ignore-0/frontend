export const CSA_PENDING_STORAGE_KEY="nfv:csa-pending:v1";

type PendingMember={subject:string};
type StorageLike=Pick<Storage,"getItem"|"setItem"|"removeItem">;
type PendingStores={localStorage:StorageLike;sessionStorage:StorageLike};
type CsaPendingReference={requestCode:string};
export type CsaAttemptReference={requestCode:string;phase:"prepared"|"exposed"|"submitted"|"rejected"|"cancelled";rejectionCode?:string;operationId?:string;legacy?:boolean};
const subjectPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const requestPattern=/^[a-z0-9-]{1,20}$/i;
const rejectionPattern=/^c(?:sa_|oupon_)[a-z_]{1,60}$/;

/** No localStorage spinlock fallback: cancellation must serialize with dispatch in every C03 tab. */
export async function withCsaAttemptLock<T>(browser:Pick<Window,"navigator">,subject:string,work:()=>Promise<T>):Promise<T>{
  if(!subjectPattern.test(subject)||!browser.navigator?.locks)throw Error("payment_coordination_unavailable");
  return browser.navigator.locks.request(`nfv:csa-attempt:${subject}`,{mode:"exclusive",ifAvailable:true},async lock=>{
    if(!lock)throw Error("payment_attempt_busy");
    return work();
  });
}
export function csaPendingStorageKey(subject:string):string{return `${CSA_PENDING_STORAGE_KEY}:${subject}`;}
export function readCsaPendingSnapshot(storage:StorageLike,subject:string):string|null{
  if(!subjectPattern.test(subject))return null;
  return storage.getItem(csaPendingStorageKey(subject))??storage.getItem(CSA_PENDING_STORAGE_KEY);
}
function readEnvelope(raw:string|null):{version:number;owner:{subject?:unknown;email?:unknown};reference?:{requestCode?:unknown};submitted?:{requestCode?:unknown;phase?:unknown;rejectionCode?:unknown;operationId?:unknown}}|null{
  if(!raw)return null;
  try{const value=JSON.parse(raw);return value&&typeof value==="object"&&value.owner&&typeof value.owner==="object"?value:null;}catch{return null;}
}
function reference(value:{requestCode?:unknown}|undefined):CsaPendingReference|null{
  return typeof value?.requestCode==="string"&&requestPattern.test(value.requestCode)?{requestCode:value.requestCode}:null;
}
function ownedEnvelope(raw:string|null,owner:PendingMember){
  const stored=readEnvelope(raw);
  return subjectPattern.test(owner.subject)&&stored&&[3,4,5,6,7].includes(stored.version)&&stored.owner.subject===owner.subject?stored:null;
}
export function resolveCsaPendingMemberReference(raw:string|null,owner:PendingMember):CsaPendingReference|null{return reference(ownedEnvelope(raw,owner)?.reference);}
/** Legacy preparation may already have exposed bank details, and did not use the v7 lock protocol. */
export function resolveCsaPaymentAttempt(raw:string|null,owner:PendingMember):CsaAttemptReference|null{
  const stored=ownedEnvelope(raw,owner);
  if(!stored||![5,6,7].includes(stored.version)||stored.version===7&&!Object.hasOwn(stored,"submitted"))return null;
  const value=reference(stored.submitted),phase=stored.version===5?"submitted":stored.version===6&&stored.submitted?.phase==="prepared"?"exposed":stored.submitted?.phase;
  if(!value||typeof phase!=="string"||!["prepared","exposed","submitted","rejected","cancelled"].includes(phase))throw Error("invalid_submitted_reference");
  const code=stored.submitted?.rejectionCode,operationId=stored.submitted?.operationId;
  if(operationId!==undefined&&(stored.version!==7||typeof operationId!=="string"||!subjectPattern.test(operationId)))throw Error("invalid_submitted_operation");
  if(phase==="rejected"&&(typeof code!=="string"||!rejectionPattern.test(code)))throw Error("invalid_rejected_reference");
  return {...value,phase:phase as CsaAttemptReference["phase"],...(phase==="rejected"?{rejectionCode:code as string}:{}),...(operationId?{operationId:operationId as string}:{}),...(stored.version<7?{legacy:true}:{})};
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
  if(readCsaPendingSnapshot(storage,subject)!==expected)return false;
  const scoped=storage.getItem(csaPendingStorageKey(subject));
  if(scoped!==null&&!ownedEnvelope(scoped,{subject}))return false;
  storage.setItem(csaPendingStorageKey(subject),next);
  return storage.getItem(csaPendingStorageKey(subject))===next;
}
/** All financial callers hold the native owner lock; compare/readback also detect noncooperating writes. */
export function saveCsaSubmitted(storage:StorageLike,subject:string,requestCode:string,expectedSnapshot:string|null,phase:Exclude<CsaAttemptReference["phase"],"cancelled">="submitted",rejectionCode?:string,operationId?:string):boolean{
  if(!subjectPattern.test(subject)||!requestPattern.test(requestCode)||operationId!==undefined&&!subjectPattern.test(operationId))return false;
  let old:CsaAttemptReference|null;
  try{old=resolveCsaPaymentAttempt(expectedSnapshot,{subject});}catch{return false;}
  if(old){
    if(old.requestCode!==requestCode){if(old.phase!=="cancelled"||phase!=="prepared")return false;}
    else if(old.phase==="cancelled"||old.phase==="submitted"&&phase!=="submitted"&&phase!=="rejected"||old.phase==="rejected"&&phase!=="rejected"||old.phase==="exposed"&&phase==="prepared"||old.phase==="prepared"&&phase==="submitted")return false;
  }
  if(old?.phase==="submitted"&&operationId!==undefined&&operationId!==old.operationId)return false;
  if(phase==="rejected"&&(!old||old.phase!=="submitted"||!rejectionCode||!rejectionPattern.test(rejectionCode)))return false;
  const previous=resolveCsaPendingMemberReference(expectedSnapshot,{subject});
  return writeOwned(storage,subject,expectedSnapshot,JSON.stringify({version:7,owner:{subject},...(previous?{reference:previous}:{}),submitted:{requestCode,phase,...(phase==="rejected"?{rejectionCode}:{}),...((operationId??old?.operationId)?{operationId:operationId??old?.operationId}:{})}}));
}
/** A live document records this exact reservation before any write or HTTP invocation. */
export function csaSubmissionSnapshot(subject:string,requestCode:string,previousSnapshot:string|null,operationId:string):string{
  const old=resolveCsaPaymentAttempt(previousSnapshot,{subject});
  if(!subjectPattern.test(subject)||!subjectPattern.test(operationId)||!old||old.legacy||old.requestCode!==requestCode||old.phase!=="exposed")throw Error("payment_reference_conflict");
  const previous=resolveCsaPendingMemberReference(previousSnapshot,{subject});
  return JSON.stringify({version:7,owner:{subject},...(previous?{reference:previous}:{}),submitted:{requestCode,phase:"submitted",operationId}});
}
/** Caller must hold the owner lock and prove in memory that this operation never invoked HTTP.
 * Storage alone never authorizes this exception to the submitted phase fence. */
export function restoreCsaUndispatched(storage:StorageLike,subject:string,requestCode:string,operationId:string,previousSnapshot:string,expectedSnapshot:string):boolean{
  if(csaSubmissionSnapshot(subject,requestCode,previousSnapshot,operationId)!==expectedSnapshot)return false;
  return writeOwned(storage,subject,expectedSnapshot,previousSnapshot);
}
/** Customer acknowledgement only authorizes abandoning an undispatched v7 quote; it is not bank proof. */
export function cancelCsaPrepared(storage:StorageLike,subject:string,requestCode:string,expectedSnapshot:string|null,noTransfer:boolean):boolean{
  const value=resolveCsaPaymentAttempt(expectedSnapshot,{subject});
  if(!subjectPattern.test(subject)||!value||value.legacy||value.requestCode!==requestCode||value.phase!=="prepared"&&!(value.phase==="exposed"&&noTransfer))return false;
  const previous=resolveCsaPendingMemberReference(expectedSnapshot,{subject});
  return writeOwned(storage,subject,expectedSnapshot,JSON.stringify({version:7,owner:{subject},...(previous?{reference:previous}:{}),submitted:{requestCode,phase:"cancelled"}}));
}
/** Keep the v7 protocol fence after cleanup; this is not a server revoke or a lock for older clients. */
export function saveCsaPending(storage:StorageLike,subject:string,value:CsaPendingReference,expectedSnapshot?:string|null,resolvedSubmittedCode?:string,retainedMemory?:CsaAttemptReference):boolean{
  if(!subjectPattern.test(subject)||!requestPattern.test(value.requestCode))return false;
  const raw=readCsaPendingSnapshot(storage,subject);
  if(expectedSnapshot!==undefined?raw!==expectedSnapshot:raw!==null&&resolveCsaPendingMemberReference(raw,{subject})?.requestCode!==value.requestCode)return false;
  const submitted=resolveCsaPaymentAttempt(raw,{subject}),retain=submitted&&submitted.requestCode!==resolvedSubmittedCode?submitted:retainedMemory??null;
  const version=retain?.legacy?6:ownedEnvelope(raw,{subject})?.version===7||retain?7:4;
  const saved=writeOwned(storage,subject,raw,JSON.stringify({version,owner:{subject},reference:{requestCode:value.requestCode},...(retain?{submitted:{requestCode:retain.requestCode,phase:retain.legacy&&retain.phase==="exposed"?"prepared":retain.phase,...(retain.rejectionCode?{rejectionCode:retain.rejectionCode}:{}),...(retain.operationId?{operationId:retain.operationId}:{})}}:{})}));
  if(!saved)return false;
  const legacy=storage.getItem(CSA_PENDING_STORAGE_KEY);
  if(legacy===raw&&resolveCsaPendingMemberReference(legacy,{subject})?.requestCode===value.requestCode&&storage.getItem(CSA_PENDING_STORAGE_KEY)===legacy)storage.removeItem(CSA_PENDING_STORAGE_KEY);
  return true;
}
export function discardCsaPending(storage:StorageLike,owner:PendingMember,requestCode:string,expectedSnapshot?:string|null):boolean{
  if(!subjectPattern.test(owner.subject)||!requestPattern.test(requestCode))return false;
  const raw=readCsaPendingSnapshot(storage,owner.subject);
  if(expectedSnapshot!==undefined&&raw!==expectedSnapshot||resolveCsaSubmittedReference(raw,owner))return false;
  const stored=ownedEnvelope(raw,owner),ref=resolveCsaPendingMemberReference(raw,owner);
  if(raw===null||stored?.version===7&&!ref)return true;
  if(ref?.requestCode!==requestCode)return false;
  if(stored?.version===7)return writeOwned(storage,owner.subject,raw,JSON.stringify({version:7,owner}));
  for(const key of [csaPendingStorageKey(owner.subject),CSA_PENDING_STORAGE_KEY]){
    if(storage.getItem(key)!==raw)continue;
    storage.removeItem(key);if(storage.getItem(key)!==null)return false;
  }
  return readCsaPendingSnapshot(storage,owner.subject)===null;
}
export function clearGuestCsaPending(stores:PendingStores):void{
  for(const key of ["sessionStorage","localStorage"] as const)try{
    const storage=stores[key];
    const raw=storage.getItem(CSA_PENDING_STORAGE_KEY),stored=readEnvelope(raw);
    if(stored&&(stored.version===1||stored.version===2)&&stored.owner.email===""&&storage.getItem(CSA_PENDING_STORAGE_KEY)===raw)storage.removeItem(CSA_PENDING_STORAGE_KEY);
  }catch{/* Legacy guest cleanup is best effort, independently of owner recovery and the other store. */}
}
