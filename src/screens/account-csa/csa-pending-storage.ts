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

function readEnvelope(raw:string|null):{version:number;owner:{subject?:unknown;email?:unknown};reference?:{requestCode?:unknown}}|null{
  if(!raw)return null;
  try{
    const value=JSON.parse(raw);
    if(!value||typeof value!=="object"||!value.owner||typeof value.owner!=="object")return null;
    return value;
  }catch{return null;}
}

export function resolveCsaPendingMemberReference(raw:string|null,owner:PendingMember):CsaPendingReference|null{
  const stored=readEnvelope(raw);
  if(!subjectPattern.test(owner.subject)||!stored||(stored.version!==3&&stored.version!==4)||stored.owner.subject!==owner.subject)return null;
  const requestCode=stored.reference?.requestCode;
  return typeof requestCode==="string"&&requestPattern.test(requestCode)?{requestCode}:null;
}

/** A reference is a hint only; callers must verify it with the owned endpoint. */
export function saveCsaPending(storage:StorageLike,subject:string,reference:CsaPendingReference,expectedSnapshot?:string|null):boolean{
  if(!subjectPattern.test(subject)||!requestPattern.test(reference.requestCode))return false;
  const snapshot=readCsaPendingSnapshot(storage,subject);
  if(expectedSnapshot!==undefined){if(snapshot!==expectedSnapshot)return false;}
  else if(snapshot!==null&&resolveCsaPendingMemberReference(snapshot,{subject})?.requestCode!==reference.requestCode)return false;
  const key=csaPendingStorageKey(subject);
  // Storage exceptions intentionally propagate: recovery does not depend on storage.
  if(readCsaPendingSnapshot(storage,subject)!==snapshot)return false;
  storage.setItem(key,JSON.stringify({version:4,owner:{subject},reference:{requestCode:reference.requestCode}}));
  const legacy=storage.getItem(CSA_PENDING_STORAGE_KEY);
  if(legacy===snapshot&&resolveCsaPendingMemberReference(legacy,{subject})?.requestCode===reference.requestCode&&storage.getItem(CSA_PENDING_STORAGE_KEY)===legacy)storage.removeItem(CSA_PENDING_STORAGE_KEY);
  return true;
}

export function discardCsaPending(storage:StorageLike,owner:PendingMember,requestCode:string,expectedSnapshot?:string|null):boolean{
  if(!subjectPattern.test(owner.subject)||!requestPattern.test(requestCode))return false;
  let removed=false;
  for(const key of [csaPendingStorageKey(owner.subject),CSA_PENDING_STORAGE_KEY]){
    const raw=storage.getItem(key);
    if(expectedSnapshot!==undefined&&raw!==expectedSnapshot)continue;
    if(resolveCsaPendingMemberReference(raw,owner)?.requestCode===requestCode&&storage.getItem(key)===raw){storage.removeItem(key);removed=true;}
  }
  return removed;
}

export function clearGuestCsaPending(stores:PendingStores):void{
  for(const storage of [stores.sessionStorage,stores.localStorage]){
    const raw=storage.getItem(CSA_PENDING_STORAGE_KEY),stored=readEnvelope(raw);
    // Ownerless legacy guest records cannot be recovered by a canonical User.
    // Preserve other owners' references, including exact-subject v3 migration hints.
    if(stored&&(stored.version===1||stored.version===2)&&stored.owner.email===""&&storage.getItem(CSA_PENDING_STORAGE_KEY)===raw)storage.removeItem(CSA_PENDING_STORAGE_KEY);
  }
}
