"use client";

export function UserMenu({ name, avatarUrl, open, onToggle, onSignOut, signingOut }:{
  name:string; avatarUrl:string|null; open:boolean; onToggle:()=>void; onSignOut:()=>void; signingOut:boolean;
}) {
  return <div className="auth-user-wrap">
    <button className="auth-user" type="button" onClick={onToggle} aria-expanded={open}>
      {avatarUrl?<img src={avatarUrl} alt="" referrerPolicy="no-referrer"/>:<span className="auth-avatar-fallback">{name.charAt(0)}</span>}
      <span>{name}</span><small>▾</small>
    </button>
    {open&&<div className="auth-menu">
      <p>Personalization saved ✓</p>
      <button type="button" onClick={onSignOut} disabled={signingOut}>{signingOut?"Signing out…":"Sign out"}</button>
    </div>}
  </div>;
}
