import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  reload,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
  type User,
} from "firebase/auth";
import {
  getFirebaseAuth,
  isFirebaseConfigured,
  mapFirebaseAuthError,
} from "../../lib/firebaseClient";
import {
  fetchCloudMe,
  syncCloudProfile,
  type CloudUserProfile,
} from "./cloudApi";

interface AuthContextValue {
  user: User | null;
  emailVerified: boolean;
  profile: CloudUserProfile | null;
  authReady: boolean;
  firebaseConfigured: boolean;
  profileLoading: boolean;
  profileError: string | null;
  register: (email: string, password: string, displayName: string) => Promise<void>;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  resendVerificationEmail: () => Promise<void>;
  refreshAuthAndProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [emailVerified, setEmailVerified] = useState<boolean>(false);
  const [profile, setProfile] = useState<CloudUserProfile | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(!isFirebaseConfigured);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);

  const loadOrSyncProfile = useCallback(async (currentUser: User, explicitName?: string) => {
    setProfileLoading(true);
    setProfileError(null);
    try {
      const synced = await syncCloudProfile(currentUser, explicitName);
      setProfile(synced.profile);
    } catch (syncErr) {
      try {
        const existing = await fetchCloudMe(currentUser);
        setProfile(existing.profile);
      } catch {
        setProfile(null);
        setProfileError(
          syncErr instanceof Error
            ? syncErr.message
            : "Could not sync your profile with the cloud database."
        );
      }
    } finally {
      setProfileLoading(false);
    }
  }, []);

  useEffect(() => {
    const auth = getFirebaseAuth();
    if (!auth) {
      setAuthReady(true);
      return;
    }

    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setEmailVerified(Boolean(nextUser?.emailVerified));
      setAuthReady(true);

      if (nextUser) {
        void loadOrSyncProfile(nextUser);
      } else {
        setProfile(null);
        setProfileError(null);
      }
    });

    return () => unsubscribe();
  }, [loadOrSyncProfile]);

  const register = useCallback(
    async (email: string, password: string, displayName: string) => {
      const auth = getFirebaseAuth();
      if (!auth) {
        throw new Error("Firebase Authentication is not configured yet.");
      }

      try {
        const cleanName = displayName.trim();
        const credential = await createUserWithEmailAndPassword(auth, email.trim(), password);
        if (cleanName) {
          await updateProfile(credential.user, { displayName: cleanName });
        }
        await sendEmailVerification(credential.user);
        setUser(credential.user);
        setEmailVerified(Boolean(credential.user.emailVerified));
        await loadOrSyncProfile(credential.user, cleanName || undefined);
      } catch (err) {
        throw new Error(mapFirebaseAuthError(err));
      }
    },
    [loadOrSyncProfile]
  );

  const login = useCallback(async (email: string, password: string) => {
    const auth = getFirebaseAuth();
    if (!auth) {
      throw new Error("Firebase Authentication is not configured yet.");
    }

    try {
      const credential = await signInWithEmailAndPassword(auth, email.trim(), password);
      setUser(credential.user);
      setEmailVerified(Boolean(credential.user.emailVerified));
    } catch (err) {
      throw new Error(mapFirebaseAuthError(err));
    }
  }, []);

  const logout = useCallback(async () => {
    const auth = getFirebaseAuth();
    if (!auth) return;
    await signOut(auth);
    setUser(null);
    setEmailVerified(false);
    setProfile(null);
    setProfileError(null);
  }, []);

  const resetPassword = useCallback(async (email: string) => {
    const auth = getFirebaseAuth();
    if (!auth) {
      throw new Error("Firebase Authentication is not configured yet.");
    }
    try {
      await sendPasswordResetEmail(auth, email.trim());
    } catch (err) {
      throw new Error(mapFirebaseAuthError(err));
    }
  }, []);

  const resendVerificationEmail = useCallback(async () => {
    const auth = getFirebaseAuth();
    if (!auth || !auth.currentUser) {
      throw new Error("Please sign in first to resend your verification email.");
    }
    try {
      await sendEmailVerification(auth.currentUser);
    } catch (err) {
      throw new Error(mapFirebaseAuthError(err));
    }
  }, []);

  const refreshAuthAndProfile = useCallback(async () => {
    const auth = getFirebaseAuth();
    if (!auth || !auth.currentUser) return;
    await reload(auth.currentUser);
    await auth.currentUser.getIdToken(true);
    setUser(auth.currentUser);
    setEmailVerified(Boolean(auth.currentUser.emailVerified));
    await loadOrSyncProfile(auth.currentUser);
  }, [loadOrSyncProfile]);

  return (
    <AuthContext.Provider
      value={{
        user,
        emailVerified,
        profile,
        authReady,
        firebaseConfigured: isFirebaseConfigured,
        profileLoading,
        profileError,
        register,
        login,
        logout,
        resetPassword,
        resendVerificationEmail,
        refreshAuthAndProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside an AuthProvider.");
  }
  return ctx;
}
