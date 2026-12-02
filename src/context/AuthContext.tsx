import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  User as FirebaseUser,
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
} from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase.ts';
import { DbUser, Department, UserRole } from '../types/index.ts';

export interface RealtimeEvent {
  type: string;
  payload: Record<string, unknown>;
  timestamp: string;
}

interface UnclaimedFacultySummary {
  id: number;
  facultyCode: string;
  fullName: string;
  designation: string;
  departmentId: number;
}

interface AuthContextValue {
  firebaseUser: FirebaseUser | null;
  dbUser: DbUser | null;
  facultyProfileId: number | null;
  canSwitchRoles: boolean;
  departments: Department[];
  availableFacultyToClaim: UnclaimedFacultySummary[];
  allFacultySummary: UnclaimedFacultySummary[];
  loading: boolean;
  authError: string | null;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  switchRole: (role: UserRole, facultyProfileId?: number) => Promise<void>;
  apiFetch: <T>(url: string, options?: RequestInit) => Promise<T>;
  subscribeRealtime: (listener: (event: RealtimeEvent) => void) => () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [dbUser, setDbUser] = useState<DbUser | null>(null);
  const [facultyProfileId, setFacultyProfileId] = useState<number | null>(null);
  const [canSwitchRoles, setCanSwitchRoles] = useState(false);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [availableFacultyToClaim, setAvailableFacultyToClaim] = useState<
    UnclaimedFacultySummary[]
  >([]);
  const [allFacultySummary, setAllFacultySummary] = useState<
    UnclaimedFacultySummary[]
  >([]);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

  const tokenRef = useRef<string | null>(null);
  const listenersRef = useRef<Set<(event: RealtimeEvent) => void>>(new Set());
  const wsRef = useRef<WebSocket | null>(null);

  const getFreshToken = useCallback(async (user: FirebaseUser | null) => {
    if (!user) {
      tokenRef.current = null;
      return null;
    }
    const token = await user.getIdToken();
    tokenRef.current = token;
    return token;
  }, []);

  const apiFetch = useCallback(
    async <T,>(url: string, options: RequestInit = {}): Promise<T> => {
      const currentUser = auth.currentUser;
      const token = currentUser
        ? await currentUser.getIdToken()
        : tokenRef.current;

      const headers = new Headers(options.headers || {});
      if (token) {
        headers.set('Authorization', `Bearer ${token}`);
      }
      if (options.body && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }

      const response = await fetch(url, { ...options, headers });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.error || `Request failed (${response.status})`);
      }
      return data as T;
    },
    []
  );

  const loadBackendProfile = useCallback(
    async (user: FirebaseUser) => {
      await getFreshToken(user);
      const data = await apiFetch<{
        user: DbUser;
        facultyProfile: { id: number } | null;
        canSwitchRoles: boolean;
        departments: Department[];
        availableFacultyToClaim: UnclaimedFacultySummary[];
        allFacultySummary: UnclaimedFacultySummary[];
      }>('/api/auth/me');

      setDbUser(data.user);
      setFacultyProfileId(data.facultyProfile?.id ?? null);
      setCanSwitchRoles(data.canSwitchRoles);
      setDepartments(data.departments);
      setAvailableFacultyToClaim(data.availableFacultyToClaim);
      setAllFacultySummary(data.allFacultySummary || []);
    },
    [apiFetch, getFreshToken]
  );

  const refreshProfile = useCallback(async () => {
    if (!auth.currentUser) return;
    await loadBackendProfile(auth.currentUser);
  }, [loadBackendProfile]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setLoading(true);
      setAuthError(null);
      setFirebaseUser(user);
      if (user) {
        try {
          await loadBackendProfile(user);
        } catch (err) {
          console.error('Failed to sync profile:', err);
          setAuthError(
            err instanceof Error ? err.message : 'Failed to load account profile'
          );
        }
      } else {
        tokenRef.current = null;
        setDbUser(null);
        setFacultyProfileId(null);
        setCanSwitchRoles(false);
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, [loadBackendProfile]);

  // WebSocket connection synced with authenticated user
  useEffect(() => {
    if (!firebaseUser || !dbUser) {
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
      return;
    }

    let cancelled = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    const connect = async () => {
      if (cancelled) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${protocol}//${window.location.host}/ws`);
      wsRef.current = ws;

      ws.onopen = async () => {
        try {
          const token = await firebaseUser.getIdToken();
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'auth', token }));
          }
        } catch {
          // ignore
        }
      };

      ws.onmessage = (event) => {
        try {
          const parsed = JSON.parse(event.data) as RealtimeEvent;
          for (const listener of listenersRef.current) {
            listener(parsed);
          }
        } catch {
          // ignore malformed messages
        }
      };

      ws.onclose = () => {
        if (!cancelled) {
          reconnectTimer = setTimeout(connect, 3000);
        }
      };
    };

    connect();

    return () => {
      cancelled = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [firebaseUser, dbUser?.id]);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleAuthProvider);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Google sign-in failed';
      setAuthError(message);
      throw err;
    }
  }, []);

  const signOut = useCallback(async () => {
    await firebaseSignOut(auth);
    tokenRef.current = null;
    setDbUser(null);
    setFacultyProfileId(null);
  }, []);

  const switchRole = useCallback(
    async (role: UserRole, targetFacultyId?: number) => {
      await apiFetch('/api/auth/switch-role', {
        method: 'POST',
        body: JSON.stringify({ role, facultyProfileId: targetFacultyId }),
      });
      await refreshProfile();
    },
    [apiFetch, refreshProfile]
  );

  const subscribeRealtime = useCallback(
    (listener: (event: RealtimeEvent) => void) => {
      listenersRef.current.add(listener);
      return () => {
        listenersRef.current.delete(listener);
      };
    },
    []
  );

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        dbUser,
        facultyProfileId,
        canSwitchRoles,
        departments,
        availableFacultyToClaim,
        allFacultySummary,
        loading,
        authError,
        signInWithGoogle,
        signOut,
        refreshProfile,
        switchRole,
        apiFetch,
        subscribeRealtime,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
