import {notFound} from "next/navigation";
import type {Metadata} from "next";
import {NFVApp} from "../../../NFVApp";
import {CsaPurchasePage} from "@/screens/csa/CsaPurchasePage";
import {csaFlowMetadata} from "@/lib/public-metadata";
import type {Locale} from "@/types";
import {parseCsaPurchaseQuery} from "@/lib/csa-navigation";

export async function generateMetadata({params}:{params:Promise<{locale:string}>}):Promise<Metadata>{const {locale}=await params;return locale==="vi"||locale==="en"?csaFlowMetadata("purchase",locale):{};}
export default async function Page({params,searchParams}:{params:Promise<{locale:string}>;searchParams:Promise<Record<string,string|string[]|undefined>>}){
 const {locale}=await params;if(locale!=="vi"&&locale!=="en")notFound();
 const context=parseCsaPurchaseQuery(await searchParams);
 return <NFVApp initialPage="csa" initialLocale={locale as Locale}><CsaPurchasePage locale={locale as Locale} initialPackageId={context.packageId??undefined} initialPackagePage={context.page} initialSelection={context.selection} initialSelectionInvalid={context.invalid} initialSelectionResume={context.proceed}/></NFVApp>;
}
