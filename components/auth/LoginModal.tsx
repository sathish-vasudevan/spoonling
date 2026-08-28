"use client";

import { useEffect } from "react";

export function LoginModal({ loading, error, onGoogle, onClose }:{
  loading:boolean; error:string; onGoogle:()=>void; onClose:()=>void;
}) {
  useEffect(()=>{
    const close=(event:KeyboardEvent)=>{ if(event.key==="Escape"&&!loading) onClose(); };
    window.addEventListener("keydown",close); return()=>window.removeEventListener("keydown",close);
  },[loading,onClose]);
  return <div className="auth-modal-backdrop" role="presentation" onMouseDown={(event)=>{
    if(event.target===event.currentTarget&&!loading) onClose();
  }}>
    <section className="auth-modal" role="dialog" aria-modal="true" aria-labelledby="auth-title">
      <button className="auth-close" type="button" aria-label="Close" onClick={onClose} disabled={loading}>×</button>
      <h2 id="auth-title">Save your preferences</h2>
      <p>Sign in so your meal preferences and recommendations are remembered when you come back.</p>
      <button className="auth-google" type="button" onClick={onGoogle} disabled={loading}>
        {loading ? "Connecting…" : "Continue with Google"}
      </button>
      <button className="auth-not-now" type="button" onClick={onClose} disabled={loading}>Not now</button>
      {error&&<p className="auth-error" role="alert">{error}</p>}
    </section>
  </div>;
}
