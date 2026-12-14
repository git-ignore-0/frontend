import type {Metadata} from "next";
import {notFound} from "next/navigation";
import {isReferralCode,normalizeReferralCode} from "@/account/referral-presentation";
import {referralShareContent} from "@/account/referral-share-content";
import {publicSiteOrigin} from "@/auth/server/config";
import {BrandLogo} from "@/components/brand/BrandLogo";
import {ReferralRedirect} from "./ReferralRedirect";
import type {Locale} from "@/types";

type RouteProps={
  params:Promise<{code:string}>;
  searchParams:Promise<{locale?:string|string[]}>;
};

function resolveLocale(value:string|string[]|undefined):Locale{
  const candidate=Array.isArray(value)?value[0]:value;
  return candidate==="en"?"en":"vi";
}

async function referralLandingContext({params,searchParams}:RouteProps){
  const code=normalizeReferralCode((await params).code);
  if(!isReferralCode(code))notFound();
  const locale=resolveLocale((await searchParams).locale);
  return {code,locale,copy:referralShareContent(locale)};
}

export async function generateMetadata(props:RouteProps):Promise<Metadata>{
  const {code,copy,locale}=await referralLandingContext(props);
  const origin=publicSiteOrigin();
  const url=`${origin}/share/ref/${encodeURIComponent(code)}?locale=${locale}`;
  const image=`${origin}/share/ref/${encodeURIComponent(code)}/opengraph-image?locale=${locale}`;
  return {
    title:copy.title,
    description:copy.description,
    robots:{index:false,follow:false},
    openGraph:{title:copy.title,description:copy.description,url,type:"website",images:[{url:image,width:1200,height:630,alt:copy.imageAlt}]},
    twitter:{card:"summary_large_image",title:copy.title,description:copy.description,images:[image]},
  };
}

export default async function ReferralShareLanding(props:RouteProps){
  const {code,copy,locale}=await referralLandingContext(props);
  const directReferralUrl=`/ref/${encodeURIComponent(code)}?locale=${locale}`;
  return <main className="referral-redirect" lang={locale}>
    <BrandLogo locale={locale}/>
    <p role="status">{copy.redirecting}</p>
    <a className="btn nfv-button" href={directReferralUrl}>{copy.cta}</a>
    <ReferralRedirect href={directReferralUrl}/>
  </main>;
}
