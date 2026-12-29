import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { AppState, Platform } from 'react-native';
import { canPreview, supabase } from '../../services/supabase';

const AuthContext = createContext({
  ready: false,
  signedIn: false,
  preview: false,
  enterPreview: () => {},
  signOut: async () => {},
});
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(!supabase);
  const [userId, setUserId] = useState<string>();
  const [preview, setPreview] = useState(false);

  useEffect(() => {
    if (!supabase) return;
    const { auth } = supabase;
    const { data } = auth.onAuthStateChange((event, session) => {
      setUserId(session?.user.id);
      setReady(true);
    });
    const refresh = (state: string) => {
      if (state === 'active') void auth.startAutoRefresh();
      else void auth.stopAutoRefresh();
    };
    const listener =
      Platform.OS === 'web'
        ? null
        : AppState.addEventListener('change', refresh);
    if (listener && AppState.currentState) refresh(AppState.currentState);
    return () => {
      data.subscription.unsubscribe();
      listener?.remove();
      if (listener) void auth.stopAutoRefresh();
    };
  }, []);

  async function signOut() {
    if (supabase) {
      const { error } = await supabase.auth.signOut({ scope: 'local' });
      if (error) throw error;
    }
    setPreview(false);
    setUserId(undefined);
  }

  return (
    <AuthContext.Provider
      key={userId ?? 'guest'}
      value={{
        ready,
        signedIn: !!userId || preview,
        preview,
        enterPreview: () => setPreview(canPreview),
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
