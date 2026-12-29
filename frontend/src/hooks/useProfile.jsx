import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { apiFetch } from "../services/api";
import { useAuth } from "./useAuth";

/* The name other learners may see. The login email is only shown on the learner's own profile. */
const ProfileContext = createContext(null);
const FALLBACK = "Học sinh";

export function ProfileProvider({ children }) {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const [state, setState] = useState({ owner: null, data: null, error: null });
  const load = useCallback(async () => {
    if (!userId) return;
    try { const data = await apiFetch("/api/profile"); setState({ owner: userId, data, error: null }); }
    catch (error) { setState({ owner: userId, data: null, error }); }
  }, [userId]);
  useEffect(() => { void load(); }, [load]);
  const save = useCallback(async (displayName) => {
    const data = await apiFetch("/api/profile", { method: "PUT", body: { displayName } });
    setState({ owner: userId, data, error: null });
    return data;
  }, [userId]);
  const value = useMemo(() => {
    const own = state.owner === userId ? state : { data: null, error: null };
    return { profile: own.data, error: own.error, publicName: own.data?.publicName ?? FALLBACK, load, save };
  }, [state, userId, load, save]);
  return <ProfileContext.Provider value={value}>{children}</ProfileContext.Provider>;
}

export const useProfile = () => useContext(ProfileContext) ?? { profile: null, error: null, publicName: FALLBACK, load: async () => {}, save: async () => {} };
