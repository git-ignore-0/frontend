"use client";

import {createContext,useCallback,useContext,useEffect,useMemo,useRef,useState,type ReactNode} from "react";
import * as service from "./auth-service";
import type {AuthSnapshot} from "./auth-types";
import {retainBuyAgainOwner} from "@/store/buy-again-session";
import {sameAuthSession} from "./session-equality";
import {capturePageSession,isPageSessionCurrent,onPageSessionRetired,retirePageSession} from "./public-session-context";

type AuthState=AuthSnapshot & {revision:number;lastConfirmedSubject:string|null};
const initial:AuthState={status:"checking",session:null,error:"",revision:0,lastConfirmedSubject:null};
type AuthContextValue=AuthSnapshot & {lastConfirmedSubject:string|null;refresh:()=>Promise<void>;expire:()=>void};
const AuthContext=createContext<AuthContextValue|null>(null);

export function useAuth():AuthContextValue {
  const value=useContext(AuthContext);
  if(!value)throw new Error("AuthProvider is required");
  return value;
}

/** The same-origin BFF is the sole owner of the encrypted OAuth session. */
export function AuthProvider({children}:{children:ReactNode}){
  const [{status,session,error,revision:shownRevision,lastConfirmedSubject},setSnapshot]=useState(initial);
  /** The snapshot on screen, readable before React renders it. */
  const shown=useRef(initial);
  /** Counts the checks. Only the latest one may change the snapshot. */
  const revision=useRef(0);
  const show=useCallback((next:AuthState)=>{shown.current=next;setSnapshot(next);},[]);

  /** `conceal` hides the private pages until the check settles; otherwise it runs behind them. */
  const check=useCallback(async(conceal:boolean)=>{
    const version=++revision.current;
    // Retain only the owner key for local drafts while the session is unverified.
    if(conceal)show({...shown.current,status:"checking",session:null,error:"",revision:version});
    try {
      const session=await service.getSession(()=>version===revision.current);
      if(version!==revision.current)return;
      const status=session?"authenticated":"guest";
      // Every private resource reloads with a new session object, so an unchanged one stays.
      if(shown.current.status===status&&sameAuthSession(shown.current.session,session))return;
      show({status,session,error:"",revision:version,lastConfirmedSubject:session?.subject??null});
    } catch(error){
      if(error&&typeof error==="object"&&"code" in error&&error.code==="session_changed"){
        window.location.reload();
        return;
      }
      if(version!==revision.current)return;
      if(service.isUnauthorized(error)){
        retirePageSession();
        show({...initial,status:"expired",error:"Phiên đăng nhập đã hết hạn.",revision:version});
        return;
      }
      // A failed check behind a page says nothing about its session.
      if(shown.current.status!=="checking")return;
      const message=error instanceof Error?error.message:"Không thể kiểm tra phiên đăng nhập.";
      show({...shown.current,status:"error",session:null,error:message,revision:version});
    }
  },[show]);
  const refresh=useCallback(()=>check(true),[check]);

  const showExpired=useCallback(()=>{
    show({...initial,status:"expired",error:"Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.",revision:++revision.current});
  },[show]);
  useEffect(()=>onPageSessionRetired(showExpired),[showExpired]);

  useEffect(()=>{
    let active=true;
    queueMicrotask(()=>{if(active)void refresh();});
    return ()=>{active=false;revision.current+=1;};
  },[refresh]);
  // A browser Back restore or return from the public website must recheck the session.
  useEffect(()=>{
    const signedIn=()=>shown.current.status==="authenticated";
    // A restored page can be older than the session, so it stays hidden until confirmed.
    const onPageShow=(event:PageTransitionEvent)=>{if(event.persisted)void check(signedIn());};
    // The cookies already tell whether another tab signed out or in.
    const onVisible=()=>{
      if(document.visibilityState==="visible")void check(signedIn()&&!isPageSessionCurrent(capturePageSession()));
    };
    window.addEventListener("pageshow",onPageShow);
    document.addEventListener("visibilitychange",onVisible);
    return ()=>{window.removeEventListener("pageshow",onPageShow);document.removeEventListener("visibilitychange",onVisible);};
  },[check]);
  const authenticatedRevision=status==="authenticated"?shownRevision:null;
  const expire=useCallback(()=>{
    // A 401 from the previous account cannot cancel or expire a newer verification.
    if(authenticatedRevision!==shown.current.revision)return;
    retirePageSession();
    showExpired();
  },[authenticatedRevision,showExpired]);
  useEffect(()=>{
    if(status!=="authenticated"&&status!=="guest")return;
    try{retainBuyAgainOwner(window.sessionStorage,status==="authenticated"?session?.subject??null:null)}catch{}
  },[status,session?.subject]);
  const value=useMemo(()=>({status,session,error,lastConfirmedSubject,refresh,expire}),[status,session,error,lastConfirmedSubject,refresh,expire]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
