import {notFound} from "next/navigation";
import {NFVApp} from "../../../../NFVApp";
import {accountOrderRoute} from "@/lib/account-navigation";

const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const metadata={robots:{index:false,follow:false}};

/** One order: a view of the account page, below the list of orders. */
export default async function Page({params,searchParams}:{params:Promise<{id:string;locale:string}>;searchParams?:Promise<{from?:string|string[]}>}){
  const [{id,locale},query]=await Promise.all([params,searchParams]);
  if(!UUID.test(id)||(locale!=="vi"&&locale!=="en"))notFound();
  const {accountTab,accountHubOpen,accountSubView}=accountOrderRoute(id,query?.from);
  return <NFVApp initialPage="account" initialLocale={locale} initialAccountTab={accountTab} initialAccountHubOpen={accountHubOpen} initialAccountSubView={accountSubView}/>;
}
