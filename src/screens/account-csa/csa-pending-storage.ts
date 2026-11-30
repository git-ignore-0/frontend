export const CSA_PENDING_STORAGE_KEY="nfv:csa-pending:v1";

type PendingMember={subject:string};
type StorageLike=Pick<Storage,"getItem"|"setItem"|"removeItem">;
type PendingStores={localStorage:StorageLike;sessionStorage:StorageLike};
type CsaPendingReference={requestCode:string};
export type CsaAttemptReference={requestCode:string;phase:"prepared"|"submitted"|"rejected";rejectionCode?:string};
const subjectPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const requestPattern=/^[a-z0-9-]{1,20}$/i;

export function csaPendingStorageKey(subject:string):string{
  return `${CSA_PENDING_STORAGE_KEY}:${subject}`;
}
export function readCsaPendingSnapshot(storage:StorageLike,subject:string):string|null{
  if(!subjectPattern.test(subject))return null;
  return storage.getItem(csaPendingStorageKey(subject))??storage.getItem(CSA_PENDING_STORAGE_KEY);
}
function readEnvelope(raw:string|null):{version:number;owner:{subject?:unknown;email?:unknown};reference?:{requestCode?:unknown};submitted?:{requestCode?:unknown;phase?:unknown;rejectionCode?:unknown}}|null{
  if(!raw)return null;
  try{
    const value=JSON.parse(raw);
    if(!value||typeof value!=="object"||!value.owner||typeof value.owner!=="object")return null;
    return value;
  }catch{return null;}
}
function reference(value:{requestCode?:unknown}|undefined):CsaPendingReference|null{
  return typeof value?.requestCode==="string"&&requestPattern.test(value.requestCode)?{requestCode:value.requestCode}:null;
}
function ownedEnvelope(raw:string|null,owner:PendingMember){
  const stored=readEnvelope(raw);
  return subjectPattern.test(owner.subject)&&stored&&[3,4,5,6].includes(stored.version)&&stored.owner.subject===owner.subject?stored:null;
}
export function resolveCsaPendingMemberReference(raw:string|null,owner:PendingMember):CsaPendingReference|null{
  return reference(ownedEnvelope(raw,owner)?.reference);
}
/** v5 dispatches migrate conservatively; v6 also records preparation and proven rejection. */
export function resolveCsaPaymentAttempt(raw:string|null,owner:PendingMember):CsaAttemptReference|null{
  const stored=ownedEnvelope(raw,owner);
  if(!stored||![5,6].includes(stored.version))return null;
  const value=reference(stored.submitted);
  const phase=stored.version===5?"submitted":stored.submitted?.phase;
  if(!value||!(["prepared","submitted","rejected"] as unknown[]).includes(phase))throw Error("invalid_submitted_reference");
  const code=stored.submitted?.rejectionCode;
  if(phase==="rejected"&&(typeof code!=="string"||!/^c(?:sa_|oupon_)[a-z_]{1,60}$/.test(code)))throw Error("invalid_rejected_reference");
  return {...value,phase:phase as CsaAttemptReference["phase"],...(phase==="rejected"?{rejectionCode:code as string}:{})};
}
export function resolveCsaSubmittedReference(raw:string|null,owner:PendingMember):CsaPendingReference|null{
  const value=resolveCsaPaymentAttempt(raw,owner);return value?{requestCode:value.requestCode}:null;
}

/** Compare checks are best effort across tabs; Backend User lock/nonce remains authoritative. */
export function saveCsaSubmitted(storage:StorageLike,subject:string,requestCode:string,expectedSnapshot:string|null,phase:CsaAttemptReference["phase"]="submitted",rejectionCode?:string):boolean{
  if(!subjectPattern.test(subject)||!requestPattern.test(requestCode)||readCsaPendingSnapshot(storage,subject)!==expectedSnapshot)return false;
  const scoped=storage.getItem(csaPendingStorageKey(subject));
  if(scoped!==null&&!ownedEnvelope(scoped,{subject}))return false;
  let submitted:CsaAttemptReference|null;
  try{submitted=resolveCsaPaymentAttempt(expectedSnapshot,{subject});}catch{return false;}
  if(submitted&&(submitted.requestCode!==requestCode||submitted.phase==="rejected"&&phase!=="rejected"||submitted.phase==="submitted"&&phase==="prepared"))return false;
  if(phase==="rejected"&&(!submitted||submitted.phase!=="submitted"||!rejectionCode||!/^c(?:sa_|oupon_)[a-z_]{1,60}$/.test(rejectionCode)))return false;
  const previous=resolveCsaPendingMemberReference(expectedSnapshot,{subject});
  if(readCsaPendingSnapshot(storage,subject)!==expectedSnapshot)return false;
  const next=JSON.stringify({version:6,owner:{subject},...(previous?{reference:previous}:{}),submitted:{requestCode,phase,...(phase==="rejected"?{rejectionCode}:{})}});
  storage.setItem(csaPendingStorageKey(subject),next);
  // A successful setItem alone does not establish recoverability (quota, custom storage, races).
  return storage.getItem(csaPendingStorageKey(subject))===next;
}

/** A hint is verified only by the owned endpoint; clearing submitted requires its exact result. */
export function saveCsaPending(storage:StorageLike,subject:string,value:CsaPendingReference,expectedSnapshot?:string|null,resolvedSubmittedCode?:string):boolean{
  if(!subjectPattern.test(subject)||!requestPattern.test(value.requestCode))return false;
  const snapshot=readCsaPendingSnapshot(storage,subject);
  if(expectedSnapshot!==undefined){if(snapshot!==expectedSnapshot)return false;}
  else if(snapshot!==null&&resolveCsaPendingMemberReference(snapshot,{subject})?.requestCode!==value.requestCode)return false;
  const submitted=resolveCsaPaymentAttempt(snapshot,{subject});
  const retain=submitted&&submitted.requestCode!==resolvedSubmittedCode?submitted:null;
  if(readCsaPendingSnapshot(storage,subject)!==snapshot)return false;
  storage.setItem(csaPendingStorageKey(subject),JSON.stringify({version:retain?6:4,owner:{subject},reference:{requestCode:value.requestCode},...(retain?{submitted:retain}:{})}));
  const legacy=storage.getItem(CSA_PENDING_STORAGE_KEY);
  if(legacy===snapshot&&resolveCsaPendingMemberReference(legacy,{subject})?.requestCode===value.requestCode&&storage.getItem(CSA_PENDING_STORAGE_KEY)===legacy)storage.removeItem(CSA_PENDING_STORAGE_KEY);
  return true;
}
export function discardCsaPending(storage:StorageLike,owner:PendingMember,requestCode:string,expectedSnapshot?:string|null):boolean{
  if(!subjectPattern.test(owner.subject)||!requestPattern.test(requestCode))return false;
  let removed=false;
  for(const key of [csaPendingStorageKey(owner.subject),CSA_PENDING_STORAGE_KEY]){
    const raw=storage.getItem(key);
    if(expectedSnapshot!==undefined&&raw!==expectedSnapshot||resolveCsaSubmittedReference(raw,owner))continue;
    if(resolveCsaPendingMemberReference(raw,owner)?.requestCode===requestCode&&storage.getItem(key)===raw){storage.removeItem(key);removed=true;}
  }
  return removed;
}
export function clearGuestCsaPending(stores:PendingStores):void{
  for(const storage of [stores.sessionStorage,stores.localStorage]){
    const raw=storage.getItem(CSA_PENDING_STORAGE_KEY),stored=readEnvelope(raw);
    // Preserve other owners and exact-subject migration hints.
    if(stored&&(stored.version===1||stored.version===2)&&stored.owner.email===""&&storage.getItem(CSA_PENDING_STORAGE_KEY)===raw)storage.removeItem(CSA_PENDING_STORAGE_KEY);
  }
}
