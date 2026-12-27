import type {ReactNode} from "react";
import type {AccountSubView,AccountTab,Locale,Screen} from "@/types";
import {getPublicSiteSettings} from "@/lib/site-settings-server";
import {NFVClientApp} from "./NFVClientApp";

type NFVAppProps={
  initialPage?:Screen;
  initialLocale?:Locale;
  initialAccountTab?:AccountTab;
  initialAccountHubOpen?:boolean;
  initialAccountSubView?:AccountSubView|null;
  initialReferrerCode?:string;
  children?:ReactNode;
  childScreen?:Screen;
};

/** Server boundary seeds the shared client cache and keeps Organization JSON-LD complete in initial HTML. */
export async function NFVApp({initialPage="home",initialLocale="vi",initialAccountTab="orders",initialAccountHubOpen=true,initialAccountSubView=null,initialReferrerCode="",children,childScreen}:NFVAppProps){
  const settings=await getPublicSiteSettings(initialLocale);
  return <NFVClientApp initialPage={initialPage} initialLocale={initialLocale} initialAccountTab={initialAccountTab} initialAccountHubOpen={initialAccountHubOpen} initialAccountSubView={initialAccountSubView} initialReferrerCode={initialReferrerCode} initialSiteSettings={settings} childScreen={childScreen}>{children}</NFVClientApp>;
}
