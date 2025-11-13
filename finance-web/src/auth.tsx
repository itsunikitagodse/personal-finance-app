import React, { createContext, useContext, useEffect, useState } from "react";
import {
  fetchAuthSession,
  signIn,
  signOut,
  signUp,
  confirmSignUp,
  getCurrentUser,
} from "aws-amplify/auth";

type UserCtx = {
  user: any | null;
  token: string | null;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (email: string, password: string) => Promise<void>;
  confirmEmail: (email: string, code: string) => Promise<void>;
  logout: () => Promise<void>;
};

const Ctx = createContext<UserCtx>(null!);
export const useAuth = () => useContext(Ctx);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<any>(null);
  const [token, setToken] = useState<string | null>(null);

  // refresh user + tokens
  const refresh = async () => {
    try {
      const currentUser = await getCurrentUser();
      setUser(currentUser);

      const session = await fetchAuthSession();
      const idToken = session.tokens?.idToken?.toString() ?? null;

      setToken(idToken);
      if (idToken) localStorage.setItem("idToken", idToken);
      console.log("✅ Auth refreshed");
    } catch (err) {
      console.warn("⚠️ No active session", err);
      setUser(null);
      setToken(null);
      localStorage.removeItem("idToken");
    }
  };

  useEffect(() => {
    refresh();
  }, []);

  const signInWithEmail = async (email: string, password: string) => {
    console.log("🔐 Signing in...");
    await signIn({ username: email, password });
    await refresh();
  };

  const signUpWithEmail = async (email: string, password: string) => {
    console.log("📝 Signing up...");
    await signUp({
      username: email,
      password,
      options: {
        userAttributes: { email },
        autoSignIn: true,
      },
    });
  };

  const confirmEmail = async (email: string, code: string) => {
    console.log("📨 Confirming sign-up...");
    await confirmSignUp({ username: email, confirmationCode: code });
  };

  const logout = async () => {
    console.log("🚪 Logging out...");
    await signOut();
    localStorage.removeItem("idToken");
    await refresh();
  };

  return (
    <Ctx.Provider
      value={{ user, token, signInWithEmail, signUpWithEmail, confirmEmail, logout }}
    >
      {children}
    </Ctx.Provider>
  );
}
