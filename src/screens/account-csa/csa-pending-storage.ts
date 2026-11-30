export const CSA_PENDING_STORAGE_KEY="nfv:csa-pending:v1";

type PendingMember={subject:string};
type StorageLike=Pick<Storage,"getItem"|"setItem"|"removeItem">;
type PendingStores={localStorage:StorageLike;sessionStorage:StorageLike};
type CsaPendingReference={requestCode:string};
const subjectPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const requestPattern=/^[a-z0-9-]{1,20}$/i;

export function csaPendingStorageKey(subject:string):string{
  return `${CSA_PENDING_STORAGE_KEY}:${subject}`;
}
export function readCsaPendingSnapshot(storage:StorageLike,subject:string):string|null{
  if(!subjectPattern.test(subject))return null;
  return storage.getItem(csaPendingStorageKey(subject))??storage.getItem(CSA_PENDING_STORAGE_KEY);
}
function readEnvelope(raw:string|null):{version:number;owner:{subject?:unknown;email?:unknown};reference?:{requestCode?:unknown};submitted?:{requestCode?:unknown}}|null{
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
  return subjectPattern.test(owner.subject)&&stored&&[3,4,5].includes(stored.version)&&stored.owner.subject===owner.subject?stored:null;
}
export function resolveCsaPendingMemberReference(raw:string|null,owner:PendingMember):CsaPendingReference|null{
  return reference(ownedEnvelope(raw,owner)?.reference);
}
/** v5 records a dispatch, never proof of creation or an expiry-based release. */
export function resolveCsaSubmittedReference(raw:string|null,owner:PendingMember):CsaPendingReference|null{
  const stored=ownedEnvelope(raw,owner);
  if(stored?.version!==5)return null;
  const submitted=reference(stored.submitted);
  if(!submitted)throw Error("invalid_submitted_reference");
  return submitted;
}

/** Preserve the previous verified hint and never replace a different unresolved dispatch. */
export function saveCsaSubmitted(storage:StorageLike,subject:string,requestCode:string,expectedSnapshot:string|null):boolean{
  if(!subjectPattern.test(subject)||!requestPattern.test(requestCode)||readCsaPendingSnapshot(storage,subject)!==expectedSnapshot)return false;
  const scoped=storage.getItem(csaPendingStorageKey(subject)),stored=ownedEnvelope(expectedSnapshot,{subject});
  if(scoped!==null&&!ownedEnvelope(scoped,{subject})||stored?.version===5&&!reference(stored.submitted))return false;
  const submitted=resolveCsaSubmittedReference(expectedSnapshot,{subject});
  if(submitted&&submitted.requestCode!==requestCode)return false;
  const previous=resolveCsaPendingMemberReference(expectedSnapshot,{subject});
  if(readCsaPendingSnapshot(storage,subject)!==expectedSnapshot)return false;
  storage.setItem(csaPendingStorageKey(subject),JSON.stringify({version:5,owner:{subject},...(previous?{reference:previous}:{}),submitted:{requestCode}}));
  return true;
}

/** A hint is verified only by the owned endpoint; clearing submitted requires its exact result. */
export function saveCsaPending(storage:StorageLike,subject:string,value:CsaPendingReference,expectedSnapshot?:string|null,resolvedSubmittedCode?:string):boolean{
  if(!subjectPattern.test(subject)||!requestPattern.test(value.requestCode))return false;
  const snapshot=readCsaPendingSnapshot(storage,subject);
  if(expectedSnapshot!==undefined){if(snapshot!==expectedSnapshot)return false;}
  else if(snapshot!==null&&resolveCsaPendingMemberReference(snapshot,{subject})?.requestCode!==value.requestCode)return false;
  const submitted=resolveCsaSubmittedReference(snapshot,{subject});
  const retain=submitted&&submitted.requestCode!==resolvedSubmittedCode?submitted:null;
  if(readCsaPendingSnapshot(storage,subject)!==snapshot)return false;
  storage.setItem(csaPendingStorageKey(subject),JSON.stringify({version:retain?5:4,owner:{subject},reference:{requestCode:value.requestCode},...(retain?{submitted:retain}:{})}));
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
