import { useState } from "react";
import { useAuth } from "../auth";

export default function AuthPage() {
  const { signInWithEmail, signUpWithEmail, confirmEmail } = useAuth();
  const [mode, setMode] = useState<"signin"|"signup"|"confirm">("signin");
  const [email, setEmail] = useState(""); const [pwd, setPwd] = useState(""); const [code, setCode] = useState("");

  return (
    <div style={{maxWidth:420, margin:"64px auto", padding:24, border:"1px solid #eee", borderRadius:12}}>
      <h2>{mode==="signin"?"Sign In":mode==="signup"?"Sign Up":"Confirm Email"}</h2>

      {mode!=="confirm" ? <>
        <input placeholder="Email" value={email} onChange={e=>setEmail(e.target.value)} />
        <input type="password" placeholder="Password" value={pwd} onChange={e=>setPwd(e.target.value)} />
        <div style={{display:"flex", gap:8, marginTop:12}}>
          {mode==="signin" ? (
            <>
              <button onClick={()=>signInWithEmail(email,pwd)}>Sign In</button>
              <button onClick={()=>setMode("signup")}>Create account</button>
            </>
          ) : (
            <>
              <button onClick={()=>signUpWithEmail(email,pwd).then(()=>setMode("confirm"))}>Sign Up</button>
              <button onClick={()=>setMode("signin")}>Back</button>
            </>
          )}
        </div>
      </> : (
        <>
          <input placeholder="Email" value={email} onChange={e=>setEmail(e.target.value)} />
          <input placeholder="Code" value={code} onChange={e=>setCode(e.target.value)} />
          <div style={{display:"flex", gap:8, marginTop:12}}>
            <button onClick={()=>confirmEmail(email, code).then(()=>setMode("signin"))}>Confirm</button>
            <button onClick={()=>setMode("signin")}>Back</button>
          </div>
        </>
      )}
    </div>
  );
}
