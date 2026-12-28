import type {AccountSubView,AccountTab,CatalogData,FetchStatus,Locale,Recipient,Resource,Screen} from "@/types";
import type {RedemptionIntent} from "@/account/redemption-intent";

import type {CartProductNotice,StoreCart,StoreCartWeightDrafts} from "@/store/cart-checkout";

export type Benefit=Exclude<Resource,"address">;
const TAB_BENEFIT:Partial<Record<AccountTab,Benefit>>={csa:"csa",rewards:"rewards",redeem:"rewards",referrals:"referrals"};
/** The account data on screen. The rest is read when its tab opens; an open order covers its tab. */
export function shownBenefit({page,accountTab,accountSubView}:Pick<UIState,"page"|"accountTab"|"accountSubView">):Benefit|null {
  if(page==="csa-round-selection")return "csa";
  if(page!=="account"||accountSubView?.kind==="order")return null;
  return TAB_BENEFIT[accountTab]??null;
}

export interface UIState {
  page: Screen; productId: string; accountTab: AccountTab; accountHubOpen: boolean; accountSubView: AccountSubView | null; locale: Locale;
  cart: StoreCart; cartWeightDrafts: StoreCartWeightDrafts; cartOpen: boolean; checkoutLocked:boolean;
  checkoutStep: 0|1; checkoutEditRecipient: boolean; checkoutEditFromReview: boolean;
  recipient: Recipient; couponDraft: string; couponCode: string; couponAmount: number; couponError: string; applyCSA: Record<string,boolean>;
  orderSearch: string; orderStatus: string; orderStart: string; orderEnd: string; orderDateOpen: boolean;
  visible: Record<string,number>; addressEditing: boolean;
  referrerDraft: string; referrerError: string; giftIntent: RedemptionIntent | null;
  toast: string; toastTone:"success"|"error"; toastSequence:number; busyKeys: string[]; error: string; accountFetchState: Partial<Record<Resource,FetchStatus>>;
  wardFetchState: Record<string,FetchStatus>; cartProductState:Record<string,FetchStatus|"unavailable"|"sale_mode_changed">;
  cartProductNotice:Record<string,CartProductNotice>;
}
export const recipientEmpty: Recipient = {name:"",phone:"",city:"",ward:"",detail:"",address:"",note:""};
export const initialData: CatalogData = {
  storeProducts:{},provinces:[],wards:{},addresses:[],shippingAddress:null,
  profile:{name:"",phone:"",email:"",dateOfBirth:null},authenticated:false,hasCSA:false,csa:null,rewards:null,referrals:null
};
function defaultDate(days:number) {
  const d=new Date(); d.setDate(d.getDate()-days);
  return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");
}
export const initialUI: UIState = {
  page:"home",productId:"",accountTab:"orders",accountHubOpen:false,accountSubView:null,locale:"vi",
  cart:{},cartWeightDrafts:{},cartOpen:false,checkoutLocked:false,checkoutStep:0,
  checkoutEditRecipient:false,checkoutEditFromReview:false,recipient:recipientEmpty,
  couponDraft:"",couponCode:"",couponAmount:0,couponError:"",applyCSA:{},
  orderSearch:"",orderStatus:"all",orderStart:defaultDate(29),orderEnd:defaultDate(0),orderDateOpen:false,
  visible:{},addressEditing:false,referrerDraft:"",referrerError:"",giftIntent:null,
  toast:"",toastTone:"success",toastSequence:0,busyKeys:[],error:"",accountFetchState:{},wardFetchState:{},cartProductState:{},cartProductNotice:{}
};
