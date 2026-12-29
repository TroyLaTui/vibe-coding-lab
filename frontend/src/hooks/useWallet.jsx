import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { apiFetch } from "../services/api";
import { useAuth } from "./useAuth";

/* The balance has its own source. The Shop, the home page or the leaderboard may fail
   without turning the balance into a false zero, and the other way round. */
const WalletContext = createContext(null);

export function WalletProvider({ children }) {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const [state, setState] = useState({ owner: null, balance: null, status: "loading" });
  const sequence = useRef(0);

  const refresh = useCallback(async () => {
    if (!userId) return;
    const read = ++sequence.current;
    setState((current) => ({ ...(current.owner === userId ? current : { balance: null }), owner: userId, status: "loading" }));
    try {
      const { balance } = await apiFetch("/api/wallet");
      if (read === sequence.current) setState({ owner: userId, balance, status: "ready" });
    } catch {
      if (read === sequence.current) setState({ owner: userId, balance: null, status: "error" });
    }
  }, [userId]);

  /** A server reply already carried the new balance; an older read must not replace it. */
  const setBalance = useCallback((balance) => {
    if (!Number.isFinite(balance)) return;
    sequence.current++;
    setState({ owner: userId, balance, status: "ready" });
  }, [userId]);

  useEffect(() => { void refresh(); return () => { sequence.current++; }; }, [refresh]);

  const value = useMemo(() => {
    const own = state.owner === userId ? state : { balance: null, status: "loading" };
    return { balance: own.balance, status: own.status, refresh, setBalance };
  }, [state, userId, refresh, setBalance]);
  return <WalletContext.Provider value={value}>{children}</WalletContext.Provider>;
}

export const useWallet = () => useContext(WalletContext) ?? { balance: null, status: "loading", refresh: async () => {}, setBalance: () => {} };
