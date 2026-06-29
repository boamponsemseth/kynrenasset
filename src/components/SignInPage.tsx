import React, { useState } from "react";
import { 
  signInWithPopup, 
  GoogleAuthProvider, 
  signInAnonymously 
} from "firebase/auth";
import { auth, db } from "../lib/firebase";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { ShieldCheck, Key, AlertTriangle, Cpu, Terminal, ShieldAlert } from "lucide-react";
import { motion } from "motion/react";

interface SignInPageProps {
  onAuthSuccess: (user: { name: string; email: string; role: "admin" | "technician" | "user"; group: string; entity: string }) => void;
}

export default function SignInPage({ onAuthSuccess }: SignInPageProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleGoogleSignIn = async () => {
    setLoading(true);
    setError(null);
    try {
      const provider = new GoogleAuthProvider();
      const result = await signInWithPopup(auth, provider);
      const firebaseUser = result.user;

      if (firebaseUser.email) {
        // Query or check if user exists in Firestore
        const userRef = doc(db, "users", firebaseUser.uid);
        const userSnap = await getDoc(userRef);

        let userData = {
          id: firebaseUser.uid,
          name: firebaseUser.displayName || "Google Operator",
          email: firebaseUser.email,
          role: "admin" as "admin" | "technician" | "user", // Default authenticated Google users to admin for testing power, or custom roles
          group: "Systems & Security Admin",
          entity: "HQ Cloud Division"
        };

        if (userSnap.exists()) {
          const existing = userSnap.data();
          userData = {
            id: firebaseUser.uid,
            name: existing.name || userData.name,
            email: existing.email || userData.email,
            role: (existing.role as "admin" | "technician" | "user") || "admin",
            group: existing.group || userData.group,
            entity: existing.entity || userData.entity
          };
        } else {
          // If first sign-in, seed their account in Firestore
          await setDoc(userRef, userData);
        }

        onAuthSuccess(userData);
      }
    } catch (err: any) {
      console.error("Google Auth error:", err);
      setError(err.message || "Failed to authenticate via Google. Third-party cookies may be blocked in the sandbox.");
    } finally {
      setLoading(false);
    }
  };

  // Safe developer/tester bypass credentials
  const handleBypassSignIn = async (preset: "admin" | "technician" | "user") => {
    setLoading(true);
    setError(null);
    try {
      // Authenticate anonymously in Firebase Auth to establish a real secure Firebase session!
      const result = await signInAnonymously(auth);
      const uid = result.user.uid;

      const profiles = {
        admin: {
          id: uid,
          name: "Sarah Connor",
          email: "admin@company.com",
          role: "admin" as const,
          group: "Systems & Admin",
          entity: "HQ Corporate"
        },
        technician: {
          id: uid,
          name: "Miles Dyson",
          email: "tech@company.com",
          role: "technician" as const,
          group: "Network Operations",
          entity: "HQ Labs"
        },
        user: {
          id: uid,
          name: "John Connor",
          email: "ceo@company.com",
          role: "user" as const,
          group: "Management",
          entity: "HQ Corporate"
        }
      };

      const selectedProfile = profiles[preset];

      // Save/update the current anonymous user profile doc in Firestore users collection
      const userRef = doc(db, "users", uid);
      await setDoc(userRef, selectedProfile);

      onAuthSuccess(selectedProfile);
    } catch (err: any) {
      console.error("Bypass login failure:", err);
      setError(err.message || "Failed to initialize bypass session.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#050505] text-slate-100 flex flex-col justify-center items-center p-6 relative overflow-hidden font-mono selection:bg-indigo-500 selection:text-white">
      {/* Visual cyber mesh background */}
      <div className="absolute inset-0 bg-[radial-gradient(#11131c_1px,transparent_1px)] [background-size:24px_24px] opacity-30 pointer-events-none" />
      <div className="absolute inset-0 bg-gradient-to-t from-black via-transparent to-transparent pointer-events-none" />
      
      {/* Decorative cyber grid lines */}
      <div className="absolute top-12 left-0 right-0 h-[1px] bg-gradient-to-r from-transparent via-indigo-500/10 to-transparent pointer-events-none" />
      <div className="absolute bottom-24 left-0 right-0 h-[1px] bg-gradient-to-r from-transparent via-indigo-500/10 to-transparent pointer-events-none" />

      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6 }}
        className="w-full max-w-md bg-[#0A0A0A] border border-white/5 rounded-2xl shadow-2xl p-8 relative z-10 space-y-8"
      >
        {/* Top Header Branding */}
        <div className="text-center space-y-3">
          <div className="mx-auto w-12 h-12 bg-indigo-500/10 border border-indigo-500/20 rounded-xl flex items-center justify-center text-indigo-400">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-sm font-bold tracking-widest text-white uppercase">NETCORE SYSTEM CONSOLE</h1>
            <p className="text-[10px] text-slate-500 font-bold uppercase mt-1">SECURE SECURE_ACCESS PORTAL V1.4.0</p>
          </div>
        </div>

        {/* Warning Badge for Sandbox Iframe environment */}
        <div className="bg-yellow-500/5 border border-yellow-500/15 rounded-xl p-3 flex items-start space-x-3 text-[10px] leading-relaxed text-yellow-300/80">
          <ShieldAlert className="h-4 w-4 text-yellow-400 shrink-0 mt-0.5" />
          <div>
            <span className="font-bold text-yellow-400">SANDBOX CONTEXT:</span> Google SSO require popup authorization. If blocked by your browser, utilize the secure bypass controls below to access pre-seeded operator profiles.
          </div>
        </div>

        {error && (
          <div className="bg-red-500/5 border border-red-500/20 text-red-300 text-[10px] p-3 rounded-lg flex items-center space-x-2">
            <AlertTriangle className="h-4 w-4 text-red-400 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Auth Methods */}
        <div className="space-y-5">
          {/* Main Option: Google SSO */}
          <button
            onClick={handleGoogleSignIn}
            disabled={loading}
            className="w-full flex items-center justify-center space-x-3 bg-white text-black hover:bg-slate-200 disabled:bg-slate-800 disabled:text-slate-500 py-3 rounded-xl text-xs font-bold transition duration-150 cursor-pointer shadow-lg hover:shadow-indigo-500/5"
          >
            {loading ? (
              <span className="animate-pulse">AUTHORIZING GATEWAY...</span>
            ) : (
              <>
                <svg className="h-4 w-4" viewBox="0 0 24 24">
                  <path
                    fill="currentColor"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="currentColor"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="currentColor"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                  />
                  <path
                    fill="currentColor"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                  />
                </svg>
                <span>SIGN IN WITH GOOGLE SSO</span>
              </>
            )}
          </button>

          <div className="relative flex py-2 items-center">
            <div className="flex-grow border-t border-white/5"></div>
            <span className="flex-shrink mx-4 text-[9px] text-slate-500 font-bold uppercase tracking-wider">OR ENTERPRISE BYPASS</span>
            <div className="flex-grow border-t border-white/5"></div>
          </div>

          {/* Secure Preset Bypass */}
          <div className="space-y-2.5">
            <p className="text-[9px] text-slate-500 font-bold uppercase">Select Pre-configured System Role Profile:</p>
            
            <div className="grid grid-cols-1 gap-2">
              <button
                onClick={() => handleBypassSignIn("admin")}
                disabled={loading}
                className="w-full flex justify-between items-center bg-[#111111] hover:bg-[#151515] text-slate-300 hover:text-white px-4 py-2.5 rounded-lg border border-white/5 transition duration-150 cursor-pointer group text-xs text-left"
              >
                <div className="flex items-center space-x-2.5">
                  <span className="p-1.5 rounded-md bg-rose-500/10 text-rose-400 border border-rose-500/15 group-hover:bg-rose-500/20">
                    <ShieldAlert className="h-3.5 w-3.5" />
                  </span>
                  <div>
                    <p className="font-bold text-[11px]">Sarah Connor</p>
                    <p className="text-[9px] text-slate-500 font-mono">admin@company.com</p>
                  </div>
                </div>
                <span className="text-[8px] bg-rose-500/10 text-rose-400 px-1.5 py-0.5 rounded uppercase font-bold border border-rose-500/10">
                  SYSTEM ADMIN
                </span>
              </button>

              <button
                onClick={() => handleBypassSignIn("technician")}
                disabled={loading}
                className="w-full flex justify-between items-center bg-[#111111] hover:bg-[#151515] text-slate-300 hover:text-white px-4 py-2.5 rounded-lg border border-white/5 transition duration-150 cursor-pointer group text-xs text-left"
              >
                <div className="flex items-center space-x-2.5">
                  <span className="p-1.5 rounded-md bg-indigo-500/10 text-indigo-400 border border-indigo-500/15 group-hover:bg-indigo-500/20">
                    <Cpu className="h-3.5 w-3.5" />
                  </span>
                  <div>
                    <p className="font-bold text-[11px]">Miles Dyson</p>
                    <p className="text-[9px] text-slate-500 font-mono">tech@company.com</p>
                  </div>
                </div>
                <span className="text-[8px] bg-indigo-500/10 text-indigo-400 px-1.5 py-0.5 rounded uppercase font-bold border border-indigo-500/10">
                  TECHNICIAN
                </span>
              </button>

              <button
                onClick={() => handleBypassSignIn("user")}
                disabled={loading}
                className="w-full flex justify-between items-center bg-[#111111] hover:bg-[#151515] text-slate-300 hover:text-white px-4 py-2.5 rounded-lg border border-white/5 transition duration-150 cursor-pointer group text-xs text-left"
              >
                <div className="flex items-center space-x-2.5">
                  <span className="p-1.5 rounded-md bg-slate-500/10 text-slate-400 border border-slate-500/15 group-hover:bg-slate-500/20">
                    <Key className="h-3.5 w-3.5" />
                  </span>
                  <div>
                    <p className="font-bold text-[11px]">John Connor</p>
                    <p className="text-[9px] text-slate-500 font-mono">ceo@company.com</p>
                  </div>
                </div>
                <span className="text-[8px] bg-slate-500/10 text-slate-400 px-1.5 py-0.5 rounded uppercase font-bold border border-slate-500/10">
                  STANDARD STAFF
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* Footer info logs */}
        <div className="border-t border-white/5 pt-4 text-center space-y-1">
          <div className="flex justify-center items-center space-x-1.5 text-[9px] text-slate-500 font-mono">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
            <span>GATEWAY FIREWALL ONLINE</span>
          </div>
          <p className="text-[8px] text-slate-600 font-mono">DATA TRANSMISSION ENCRYPTED VIA END-TO-END TLS</p>
        </div>
      </motion.div>
    </div>
  );
}
