const countryPrefix="+84";
const localPrefix="0";
const storedPrefixes=[countryPrefix,countryPrefix.slice(1),localPrefix];
const nonDigits=/[^0-9]/;
const nationalPatterns={
  contact:/^[1-9][0-9]{8,9}$/,
  identity:/^(?:[35789][0-9]{8}|2[0-9]{9})$/,
};

export type PhoneInputMode="mobile"|"historical-lookup";
export type EditablePhone={value:string;entry:"ready"|"rejected"|"composing"};
export const MAX_EDITABLE_PHONE_DIGITS=10;

export function sanitizeEditablePhoneDigits(value:string):string{
  return value.replace(/[^0-9]/g,"");
}

/** New entries use Admin's domestic mobile rule; lookup retains the contact domain. */
export function normalizeEditablePhone({value,entry}:EditablePhone,mode:PhoneInputMode="mobile"):string|null{
  if(entry!=="ready")return null;
  if(mode==="historical-lookup")return normalizeLocalVietnamPhone(value)||null;
  return value.length===MAX_EDITABLE_PHONE_DIGITS&&value.startsWith(localPrefix)&&!nonDigits.test(value)&&nationalPatterns.identity.test(value.slice(1))?countryPrefix+value.slice(1):null;
}

export function isEditablePhoneValid(phone:EditablePhone,required=false,mode:PhoneInputMode="mobile"):boolean{
  return phone.entry==="ready"&&((!required&&phone.value==="")||normalizeEditablePhone(phone,mode)!==null);
}

export function isCanonicalVietnamPhone(value:unknown,domain:keyof typeof nationalPatterns):value is string{
  return typeof value==="string"&&value.startsWith(countryPrefix)&&nationalPatterns[domain].test(value.slice(countryPrefix.length));
}

function nationalDigits(value:string):string{
  const prefix=storedPrefixes.find(prefix=>value.startsWith(prefix));
  return prefix?value.slice(prefix.length):"";
}

function canonicalContact(national:string):string{
  return nationalPatterns.contact.test(national)?countryPrefix+national:"";
}

/** Validate a historical domestic contact without imposing new mobile-entry rules. */
export function normalizeLocalVietnamPhone(value:string):string{
  if(!value.startsWith(localPrefix)||nonDigits.test(value))return "";
  return canonicalContact(value.slice(localPrefix.length));
}

/** Accept previously saved contact values without changing their ownership or meaning. */
export function normalizeVietnamPhone(value:string):string{
  return canonicalContact(nationalDigits(value.replace(/[\s().-]/g,"")));
}

/** Format stored Vietnamese numbers using the presentation separators shared with Backend and Admin. */
export function formatVietnamPhone(value:string):string;
export function formatVietnamPhone(value:string|null|undefined):string|null;
export function formatVietnamPhone(value:string|null|undefined):string|null{
  if(value==null)return null;
  const national=nationalDigits(value.replace(/[ ().-]/g,""));
  return nationalPatterns.contact.test(national)?localPrefix+national:value;
}

/** Normalize Vietnamese calling destinations and preserve the international fallback. */
export function normalizeTelephoneNumber(value:string):string{
  const vietnamese=normalizeVietnamPhone(value);
  if(vietnamese)return vietnamese;
  const trimmed=value.trim();
  const digits=trimmed.replace(/\D/g,"");
  if(digits.length<7||digits.length>15)return "";
  return trimmed.startsWith("+")?"+"+digits:digits;
}
