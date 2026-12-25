import React, { createContext, useContext, useEffect, useState } from "react";
import { auth, db } from "../core/firebase";
import { onAuthStateChanged, User } from "firebase/auth";
import { doc, onSnapshot, getDoc, setDoc, updateDoc } from "firebase/firestore";
import { UserRole, UserProfile, MembershipSettings } from "../core/types";
import { membershipService } from "../services/membershipService";

interface AuthContextType {
  user: User | null;
  profile: UserProfile | null;
  role: UserRole | null;
  loading: boolean;
  authError: string | null;
  membershipSettings: MembershipSettings | null;
  isLocked: boolean;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

// System Owner Configuration
const SYSTEM_OWNER_EMAIL = "nelymsjnr@gmail.com";
const SYSTEM_OWNER_UID = "lcfFiLMTu3WULPpiXb4joCX1W3s1";

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [role, setRole] = useState<UserRole | null>(null);
  const [membershipSettings, setMembershipSettings] = useState<MembershipSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    let unsubscribeProfile: (() => void) | null = null;

    const unsubscribeAuth = onAuthStateChanged(auth, async (firebaseUser) => {
      if (unsubscribeProfile) {
        unsubscribeProfile();
        unsubscribeProfile = null;
      }

      if (firebaseUser) {
        setLoading(true);
        setAuthError(null);
        setProfile(null);
        setRole(null);
        setUser(firebaseUser);
        const docRef = doc(db, "users", firebaseUser.uid);
        const isSystemOwner = firebaseUser.uid === SYSTEM_OWNER_UID ||
          firebaseUser.email?.toLowerCase() === SYSTEM_OWNER_EMAIL;

        // --- Session Migration Logic ---
        const smartSid = localStorage.getItem('smartprep_sid');
        const vsefaSid = localStorage.getItem('vsefa_sid');
        if (!smartSid && vsefaSid) {
          localStorage.setItem('smartprep_sid', vsefaSid);
        }
        // -------------------------------

        try {
          const docSnap = await getDoc(docRef);
          
          unsubscribeProfile = onSnapshot(docRef, (snap) => {
            if (snap.exists()) {
              const data = snap.data() as UserProfile;

              setProfile(data);
              setAuthError(null);
              // Default to 'student' if role is missing to prevent "Profile Not Resolved" screen
              // Default to 'student' if role is missing to prevent "Profile Not Resolved" screen
              setRole(isSystemOwner ? "admin" : (data.role || "student"));

              // --- Single Session Enforcement ---
              // Only enforce for students to avoid locking out admins
              if (data.role === 'student' && data.currentSessionId) {
                const persistentSid = localStorage.getItem('smartprep_sid');

                if (persistentSid && persistentSid !== data.currentSessionId) {
                  // Session mismatch! Another browser/device logged in.
                  alert("Security Alert: This account was logged in from another device or browser. You have been disconnected for security.");
                  auth.signOut();
                  localStorage.removeItem('smartprep_sid');
                  return;
                }
              }
              // ----------------------------------

              setLoading(false);
            } else {
              // Soft Delete Check:
              // Only sign out if the account is NOT brand new.
              // Brand new accounts are likely in the middle of the signup process.
              const creationTime = firebaseUser.metadata.creationTime;
              const accountAgeMs = creationTime ? Date.now() - new Date(creationTime).getTime() : 0;
              const isNewSignup = accountAgeMs < 60000; // 1 minute grace period

              if (!isNewSignup) {
                setProfile(null);
                setRole(null);
                // Store specific error for Login screen to pick up
                localStorage.setItem('smartprep_login_error', "Denial Access? (Contact Support)");
                auth.signOut();
                localStorage.removeItem('smartprep_sid');
                setLoading(false);
              } else {
                // Wait for the signup process to create the document.
                // We stay in the 'loading' state so the UI doesn't flicker or redirect.
                console.log("New account detected, waiting for profile document...");
              }
            }
          }, (error) => {
            console.error("Profile sync error:", error);
            setProfile(null);
            setRole(null);
            setAuthError("We couldn't verify your account. Check your connection and reload.");
            setLoading(false);
          });
        } catch (error) {
          console.error("Auth initialization failure:", error);
          setProfile(null);
          setRole(null);
          setAuthError("We couldn't verify your account. Check your connection and reload.");
          setLoading(false);
        }
      } else {
        // No firebase user exists (unauthenticated guest)
        setUser(null);
        setProfile(null);
        setRole(null);
        setAuthError(null);
        setLoading(false);
      }
    });

    return () => {
      unsubscribeAuth();
      if (unsubscribeProfile) unsubscribeProfile();
    };
  }, []);

  useEffect(() => {
    const unsubscribeSettings = membershipService.subscribeMembershipSettings((settings) => {
      setMembershipSettings(settings);
    });

    return () => unsubscribeSettings();
  }, []);

  const isLocked = React.useMemo(() => {
    if (!profile || !membershipSettings) return false; // Don't lock while still loading settings
    if (profile.role === 'admin') return false; // Admins never locked
    return !membershipService.checkAccess(profile, membershipSettings);
  }, [profile, membershipSettings]);

  // For students, keep the app in "loading" state until membership settings have also arrived.
  // This prevents the PaymentRequiredView from flashing before we know the real lock state.
  const effectiveLoading = loading;

  const logout = async () => {
    await auth.signOut();
    localStorage.removeItem('smartprep_sid');
    setUser(null);
    setProfile(null);
    setRole(null);
    setAuthError(null);
  };

  return (
    <AuthContext.Provider value={{ user, profile, role, loading: effectiveLoading, authError, membershipSettings, isLocked, logout }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
};
