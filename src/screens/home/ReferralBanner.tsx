import {useSyncExternalStore} from "react";
import {INVITE_BANNER_COOKIE,isReferralCode} from "@/account/referral-presentation";
import {useAuth} from "@/auth/AuthProvider";
import {siteAuthHref} from "@/auth/site-auth";
import type {Locale} from "@/types";
import {ActionLink,Button,Icon} from "@/components/UI";

function readInvite(){
  const prefix=INVITE_BANNER_COOKIE+"=";
  return document.cookie.split(/;\s*/).find(entry=>entry.startsWith(prefix))?.slice(prefix.length)??"";
}

function subscribe(update:()=>void){
  const events=["pageshow","focus","nfv-invite-dismiss"];
  for(const event of events)window.addEventListener(event,update);
  return ()=>{for(const event of events)window.removeEventListener(event,update);};
}

export function ReferralBanner({locale}:{locale:Locale}){
  const {status}=useAuth();
  const invite=useSyncExternalStore(subscribe,readInvite,()=>"");
  const guest=status==="guest"&&invite==="guest";
  const member=status==="authenticated"&&isReferralCode(invite);
  if(!guest&&!member)return null;
  const vi=locale==="vi";
  const action=guest
    ? (vi?"Đăng ký ngay":"Sign up now")
    : (vi?"Xem lời mời":"View invitation");
  const href=guest?siteAuthHref("register",locale):`/account/${locale}?tab=referrals&ref=${encodeURIComponent(invite)}`;
  function dismiss(){
    document.cookie=`${INVITE_BANNER_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax`;
    window.dispatchEvent(new Event("nfv-invite-dismiss"));
  }
  const title=vi?"Lời mời từ bạn bè":"An invitation from a friend";
  return <aside className="home-shell home-invite" aria-label={title}>
    <p><Icon name="leaf" size={22}/>{title}</p>
    <div className="home-invite-actions">
      <ActionLink href={href}>{action}</ActionLink>
      <Button variant="outline" onClick={dismiss}>{vi?"Khám phá trước":"Explore first"}</Button>
    </div>
  </aside>;
}
