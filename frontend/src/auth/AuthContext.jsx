import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { getMe, login as apiLogin, logout as apiLogout } from "../api/auth";
import { setAccessDeniedHandler } from "../api/client";

// Context lets any component read the login state without passing props down.
const AuthContext = createContext(null);

const SIGNED_OUT = { status: "out", username: null };

export function AuthProvider({ children }) {
  // status: "loading" | "in" | "out" | "error" (server unreachable)
  const [state, setState] = useState({ status: "loading", username: null });

  // `quiet` = a background re-check: a network failure must not replace the
  // whole app with an error screen.
  const checkSession = useCallback(async (quiet = false) => {
    try {
      const me = await getMe();
      setState(me.authenticated ? { status: "in", username: me.username } : SIGNED_OUT);
    } catch {
      if (!quiet) setState({ status: "error", username: null });
    }
  }, []);

  useEffect(() => {
    checkSession();
    setAccessDeniedHandler(() => checkSession(true));
  }, [checkSession]);

  const login = useCallback(async (username, password) => {
    await getMe(); // makes sure the CSRF cookie exists before we POST
    const me = await apiLogin(username, password);
    setState({ status: "in", username: me.username });
  }, []);

  const logout = useCallback(async () => {
    await apiLogout();
    setState(SIGNED_OUT);
  }, []);

  const value = useMemo(
    () => ({ ...state, login, logout, retry: () => checkSession() }),
    [state, login, logout, checkSession]
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside <AuthProvider>");
  return value;
}