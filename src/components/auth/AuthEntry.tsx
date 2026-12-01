import type {Locale} from "@/types";
import {Icon} from "@/components/UI";
import {GuestAuthActions} from "./GuestAuthActions";

/** Lightweight guest state: no duplicate login/register forms in the app. */
export function AuthEntry({locale,expired=false,returnTo,embedded=false,notice}:{locale:Locale;expired?:boolean;returnTo?:string;embedded?:boolean;notice?:string}){
  const Heading=embedded?"h2":"h1";
  const card=<section className="nfv-auth-card" aria-labelledby="nfv-auth-heading">
      <div className="nfv-auth-mark"><Icon name="user" size={23}/></div>
      <Heading id="nfv-auth-heading">{locale==="vi"?"Tài khoản NFV":"NFV account"}</Heading>
      {expired&&<p className="nfv-auth-notice" role="status">{locale==="vi"?"Phiên đăng nhập đã hết hạn.":"Your session has expired."}</p>}
      <p className="nfv-auth-intro">{notice??(locale==="vi"?"Đăng nhập hoặc đăng ký bằng hệ thống tài khoản NFV.":"Sign in or register using your NFV account.")}</p>
      <GuestAuthActions locale={locale} returnTo={returnTo}/>
    </section>;
  return embedded?card:<main className="main-content nfv-auth-page"><div className="container">{card}</div></main>;
}
