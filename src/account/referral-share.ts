import type {Locale} from "@/types";

export function buildReferralUrl(origin:string,code:string,locale:Locale):string{
  const url=new URL(`/share/ref/${encodeURIComponent(code)}`,origin);
  url.searchParams.set("locale",locale);
  return url.toString();
}

export function messageWithReferralUrl(message:string,referralUrl:string):string{
  const parts=message.split(referralUrl);
  if(parts.length>1)return `${parts[0]}${referralUrl}${parts.slice(1).join("")}`.trimEnd();
  const trimmed=message.trimEnd();
  return trimmed?`${trimmed}\n${referralUrl}`:referralUrl;
}

export function buildReferralShareTargets({origin,code,locale,message,emailSubject}:{
  origin:string;
  code:string;
  locale:Locale;
  message:string;
  emailSubject:string;
}):{facebook:string;whatsapp:string;email:string}{
  const referralUrl=buildReferralUrl(origin,code,locale);
  const shareMessage=messageWithReferralUrl(message,referralUrl);
  const facebook=new URL("https://www.facebook.com/sharer/sharer.php");
  facebook.searchParams.set("u",referralUrl);
  const whatsapp=new URL("https://wa.me/");
  whatsapp.searchParams.set("text",shareMessage);
  // A mail app shows the `+` that URLSearchParams writes for a space.
  const email=`mailto:?${new URLSearchParams({subject:emailSubject,body:shareMessage}).toString().replaceAll("+","%20")}`;
  return {facebook:facebook.toString(),whatsapp:whatsapp.toString(),email};
}
