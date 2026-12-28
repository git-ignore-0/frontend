import {formatVietnamPhone,normalizeEditablePhone,normalizeVietnamPhone,type EditablePhone} from "../lib/phone-number.ts";
import type {Address} from "../types";

export type SupportedShippingWard={code:string;name:string;shippingFeeVnd:string};
export type SupportedShippingProvince={code:string;name:string;wards:SupportedShippingWard[]};

export type ShippingAddressDraft={
  name:string;
  phone:string;
  /** Retains unsafe replacement/composition state even when displayed digits did not change. */
  phoneEntry?:EditablePhone["entry"];
  provinceCode:string;
  wardCode:string;
  address:string;
};

export type ShippingAddressField=Exclude<keyof ShippingAddressDraft,"phoneEntry">;
export const SHIPPING_NAME_MAX_LENGTH=200;
export const GUEST_BUYER_NAME_MAX_LENGTH=150;
export const EMPTY_SHIPPING_ADDRESS:ShippingAddressDraft={name:"",phone:"",provinceCode:"",wardCode:"",address:""};

/** The saved address as its form starts. An area no longer supported must be chosen again. */
export function savedAddressDraft(address:Address|null|undefined,profile:{name:string;phone:string}):ShippingAddressDraft{
  const usable=address?.isSupported!==false;
  return {
    name:profile.name||address?.name||"",
    phone:formatVietnamPhone(profile.phone||address?.phone||""),
    provinceCode:(usable&&address?.provinceCode)||"",
    wardCode:(usable&&address?.wardCode)||"",
    address:address?.detail??"",
  };
}

export function shippingWardSortName(name:string):string{
  return name.trim()
    .replace(/^(?:phường|xã|thị trấn|đặc khu|ward|commune|township|special administrative zone|special zone)\s+/iu,"")
    .replace(/\s+(?:ward|commune|township|special administrative zone|special zone)$/iu,"");
}

export function shippingWardTypeRank(name:string):number{
  const value=name.trim();
  if(/^(?:phường|ward)(?:\s|$)|\sward$/iu.test(value))return 0;
  if(/^(?:xã|commune)(?:\s|$)|\scommune$/iu.test(value))return 1;
  if(/^(?:thị trấn|township)(?:\s|$)|\stownship$/iu.test(value))return 2;
  if(/^(?:đặc khu|special administrative zone|special zone)(?:\s|$)|\s(?:special administrative zone|special zone)$/iu.test(value))return 3;
  return 4;
}

export function sortShippingAreas(areas:ReadonlyArray<SupportedShippingProvince>,locale:"vi"|"en"):SupportedShippingProvince[]{
  const collator=new Intl.Collator(locale,{sensitivity:"base",numeric:true});
  return areas.map(area=>({...area,wards:[...area.wards].sort((left,right)=>shippingWardTypeRank(left.name)-shippingWardTypeRank(right.name)||collator.compare(shippingWardSortName(left.name),shippingWardSortName(right.name))||collator.compare(left.name,right.name))}))
    .sort((left,right)=>collator.compare(left.name,right.name));
}

export function reviewShippingAddress(draft:ShippingAddressDraft,areas:ReadonlyArray<SupportedShippingProvince>,{nameMaxLength=SHIPPING_NAME_MAX_LENGTH,requireContact=true}:{nameMaxLength?:number;requireContact?:boolean}={}):{
  complete:boolean;
  missing:ShippingAddressField[];
  value:ShippingAddressDraft|null;
}{
  const missing:ShippingAddressField[]=[];
  const value={
    name:draft.name.trim(),
    phone:requireContact?normalizeEditablePhone({value:draft.phone,entry:draft.phoneEntry??"ready"})??"":normalizeVietnamPhone(draft.phone),
    provinceCode:draft.provinceCode.trim(),
    wardCode:draft.wardCode.trim(),
    address:draft.address.trim(),
  };
  const province=areas.find(item=>item.code===value.provinceCode);
  if(requireContact&&(!value.name||value.name.length>nameMaxLength))missing.push("name");
  if(requireContact&&!value.phone)missing.push("phone");
  if(!province)missing.push("provinceCode");
  if(!value.wardCode||!province?.wards.some(item=>item.code===value.wardCode))missing.push("wardCode");
  if(!value.address)missing.push("address");
  return {complete:missing.length===0,missing,value:missing.length?null:value};
}

export function reviewGuestBuyer(draft:ShippingAddressDraft,areas:ReadonlyArray<SupportedShippingProvince>){
 return reviewShippingAddress(draft,areas,{nameMaxLength:GUEST_BUYER_NAME_MAX_LENGTH});
}
