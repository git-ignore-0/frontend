import type {Metadata} from "next";
import {notFound,redirect} from "next/navigation";
import {NFVApp} from "../../NFVApp";
import {ACCOUNT_NAV} from "@/data/account-navigation";
import {isReferralCode,normalizeReferralCode} from "@/account/referral-presentation";
import {csaTrackerHref} from "@/lib/csa-navigation";
import {accountHistoryView} from "@/lib/account-navigation";

export const metadata:Metadata={robots:{index:false,follow:false}};

export default async function Page({params,searchParams}:{params:Promise<{locale:string}>;searchParams?:Promise<{tab?:string|string[];view?:string|string[];ref?:string|string[]}>}){
  const {locale}=await params;
  if(locale!=="vi"&&locale!=="en")notFound();
  const query=await searchParams;
  const requested=query?.tab;
  if(requested==="csa-tracker")redirect(csaTrackerHref(locale));
  const requestedTab=ACCOUNT_NAV.find(item=>item.id===requested)?.id;
  const referralCode=typeof query?.ref==="string"?normalizeReferralCode(query.ref):"";
  return <NFVApp initialPage="account" initialLocale={locale} initialAccountTab={requestedTab??"orders"} initialAccountHubOpen={!requestedTab} initialAccountSubView={accountHistoryView(requestedTab,query?.view)} initialReferrerCode={isReferralCode(referralCode)?referralCode:""}/>;
}
