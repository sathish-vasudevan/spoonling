"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/src/lib/supabase/client";
import { LoginModal } from "./LoginModal";
import { UserMenu } from "./UserMenu";

function presentation(user:User){
  const metadata=user.user_metadata??{};
  const fullName=typeof metadata.full_name==="string"?metadata.full_name:
    typeof metadata.name==="string"?metadata.name:"Saved";
  const firstName=fullName.trim().split(/\s+/)[0]||"Saved";
  const avatar=typeof metadata.avatar_url==="string"?metadata.avatar_url:
    typeof metadata.picture==="string"?metadata.picture:null;
  return {firstName,avatar};
}

export function AuthControl(){
  const [checking,setChecking]=useState(true);
  const [user,setUser]=useState<User|null>(null);
  const [modal,setModal]=useState(false);
  const [menu,setMenu]=useState(false);
  const [loading,setLoading]=useState(false);
  const [error,setError]=useState("");
  const linkedUser=useRef<string|null>(null);

  const link=useCallback(async(currentUser:User,accessToken:string)=>{
    if(linkedUser.current===currentUser.id)return;
    const response=await fetch("/api/auth/link",{method:"POST",headers:{Authorization:`Bearer ${accessToken}`}});
    if(!response.ok)throw new Error("link failed");
    linkedUser.current=currentUser.id; setUser(currentUser); setModal(false); setError("");
  },[]);

  useEffect(()=>{
    void supabase.auth.getSession().then(async({data})=>{
      try{
        if(data.session)await link(data.session.user,data.session.access_token);
        else setUser(null);
      }catch{setError("Signed in, but preferences could not be connected. Please retry.");}
      finally{setChecking(false);}
    });
    const {data:{subscription}}=supabase.auth.onAuthStateChange((event,session)=>{
      if(event==="SIGNED_OUT"){linkedUser.current=null;setUser(null);setChecking(false);return;}
      if(session)queueMicrotask(()=>void link(session.user,session.access_token).catch(()=>{
        setError("Preferences could not be connected. Your anonymous session is still safe.");setChecking(false);
      }));
    });
    return()=>subscription.unsubscribe();
  },[link]);

  async function startGoogle(){
    setLoading(true);setError("");
    try{
      const prepared=await fetch("/api/auth/prepare",{method:"POST"});
      if(!prepared.ok)throw new Error("prepare failed");
      const {error:oauthError}=await supabase.auth.signInWithOAuth({provider:"google",options:{redirectTo:window.location.origin}});
      if(oauthError)throw oauthError;
    }catch{setError("Google sign-in could not start. You can continue anonymously.");setLoading(false);}
  }

  async function signOut(){
    setLoading(true);setError("");
    try{
      const {data}=await supabase.auth.getSession();
      if(data.session)await fetch("/api/auth/sign-out",{method:"POST",headers:{Authorization:`Bearer ${data.session.access_token}`}});
      await supabase.auth.signOut();
      const response=await fetch("/api/session",{method:"POST"});
      if(response.ok){const {sessionId}=await response.json() as {sessionId:string};localStorage.setItem("session_id",sessionId);}
      window.location.reload();
    }catch{setError("Sign out could not be completed. Please retry.");setLoading(false);}
  }

  if(checking)return <span className="auth-loading" aria-label="Checking login status"/>;
  if(!user)return <>
    <button className="auth-login" type="button" onClick={()=>{setModal(true);setError("");}}>Login</button>
    {modal&&<LoginModal loading={loading} error={error} onGoogle={()=>void startGoogle()} onClose={()=>setModal(false)}/>} 
  </>;
  const info=presentation(user);
  return <><UserMenu name={info.firstName} avatarUrl={info.avatar} open={menu} onToggle={()=>setMenu(!menu)} onSignOut={()=>void signOut()} signingOut={loading}/>{error&&<span className="sr-only" role="alert">{error}</span>}</>;
}
