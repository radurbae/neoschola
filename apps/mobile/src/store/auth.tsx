import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useMemo,
  useRef,
} from "react";
import {
  DEFAULT_SCHOOL_CONFIG,
  type User,
  type Student,
  type Class,
  type SchoolConfig,
} from "@neoschola/shared";
import * as api from "../lib/api";
import { disablePush } from "../lib/push";
import { storageGet, storageRemove, storageSet } from "../lib/storage";
import { getVariantWrongRoleMessage, useI18n } from "../i18n";
import {
  ACTIVE_APP_VARIANT,
  isRoleAllowedInCurrentVariant,
} from "../config/appVariant";

const TOKEN_STORAGE_KEY = "neoschola_auth_token";
const ACTIVE_STUDENT_STORAGE_KEY = "neoschola_active_student_id";

export interface AuthContextType {
  token: string | null;
  user: User | null;
  school: SchoolConfig;
  students: Student[];
  classes: Class[];
  activeStudentId: string | null;
  activeStudent: Student | null;
  unreadNotificationCount: number;
  isLoading: boolean;
  isReady: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<void>;
  refreshUnreadNotifications: () => Promise<void>;
  setActiveStudentId: (id: string) => void;
  setSchool: (school: SchoolConfig) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const { language } = useI18n();
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [school, setSchool] = useState<SchoolConfig>(DEFAULT_SCHOOL_CONFIG);
  const [students, setStudents] = useState<Student[]>([]);
  const [classes, setClasses] = useState<Class[]>([]);
  const [activeStudentId, setActiveStudentIdState] = useState<string | null>(null);
  const [unreadNotificationCount, setUnreadNotificationCount] = useState<number>(0);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isReady, setIsReady] = useState<boolean>(false);
  const clearingSessionRef = useRef<boolean>(false);
  const languageRef = useRef(language);

  useEffect(() => {
    languageRef.current = language;
  }, [language]);

  const clearLocalSession = useCallback(async () => {
    api.setAuthToken(null);
    await Promise.all([
      storageRemove(TOKEN_STORAGE_KEY),
      storageRemove(ACTIVE_STUDENT_STORAGE_KEY),
    ]);
    setToken(null);
    setUser(null);
    setStudents([]);
    setClasses([]);
    setActiveStudentIdState(null);
    setUnreadNotificationCount(0);
  }, []);

  useEffect(() => {
    api.setUnauthorizedHandler(() => {
      if (clearingSessionRef.current) return;
      clearingSessionRef.current = true;
      void clearLocalSession().finally(() => {
        clearingSessionRef.current = false;
      });
    });
    return () => {
      api.setUnauthorizedHandler(null);
    };
  }, [clearLocalSession]);

  const refreshUnreadNotifications = useCallback(async () => {
    try {
      const res = await api.getNotifications();
      setUnreadNotificationCount(res.unread_count || 0);
    } catch {
      // Abaikan kesalahan jaringan sementara saat memperbarui badge notifikasi
    }
  }, []);

  // Helper untuk memuat data siswa & menyetel active student
  const loadStudentsForUser = async (currentUser: User, meClasses?: Class[]) => {
    setClasses(meClasses ?? []);
    if (currentUser.role === "GUARDIAN") {
      try {
        const { students: fetchedStudents } = await api.getStudents();
        setStudents(fetchedStudents);

        const savedStudentId = await storageGet(ACTIVE_STUDENT_STORAGE_KEY);
        const matchingSaved = fetchedStudents.find((s) => s.id === savedStudentId);

        if (matchingSaved) {
          setActiveStudentIdState(matchingSaved.id);
        } else if (fetchedStudents.length > 0) {
          setActiveStudentIdState(fetchedStudents[0].id);
          await storageSet(ACTIVE_STUDENT_STORAGE_KEY, fetchedStudents[0].id);
        } else {
          setActiveStudentIdState(null);
        }
      } catch (err) {
        setStudents([]);
        setActiveStudentIdState(null);
      }
    } else {
      setStudents([]);
      setActiveStudentIdState(null);
    }
  };

  // Inisialisasi awal saat aplikasi dibuka
  useEffect(() => {
    let isMounted = true;

    async function initSession() {
      setIsLoading(true);
      const savedToken = await storageGet(TOKEN_STORAGE_KEY);

      if (savedToken) {
        try {
          api.setAuthToken(savedToken);
          const meRes = await api.getMe();
          if (!isRoleAllowedInCurrentVariant(meRes.user.role)) {
            await api.logout(savedToken).catch(() => {});
            throw new Error(
              getVariantWrongRoleMessage(languageRef.current, ACTIVE_APP_VARIANT)
            );
          }
          if (isMounted) {
            setToken(savedToken);
            setUser(meRes.user);
            if (meRes.school) {
              setSchool(meRes.school);
            }
            await Promise.all([
              loadStudentsForUser(meRes.user, meRes.classes),
              refreshUnreadNotifications(),
            ]);
          }
        } catch (error) {
          // Token kedaluwarsa, ditolak server, atau tidak cocok dengan varian aplikasi
          if (isMounted) {
            await clearLocalSession();
          }
        }
      }

      if (isMounted) {
        setIsLoading(false);
        setIsReady(true);
      }
    }

    initSession();

    return () => {
      isMounted = false;
    };
  }, [refreshUnreadNotifications, clearLocalSession]);

  const login = useCallback(
    async (email: string, password: string) => {
      setIsLoading(true);
      try {
        const res = await api.login({ email: email.trim(), password });
        if (!isRoleAllowedInCurrentVariant(res.user.role)) {
          await api.logout(res.token).catch(() => {});
          await clearLocalSession();
          throw new Error(
            getVariantWrongRoleMessage(languageRef.current, ACTIVE_APP_VARIANT)
          );
        }

        api.setAuthToken(res.token);
        await storageSet(TOKEN_STORAGE_KEY, res.token);

        setToken(res.token);
        setUser(res.user);

        const meRes = await api.getMe().catch(() => null);
        if (meRes?.school) {
          setSchool(meRes.school);
        }
        await Promise.all([
          loadStudentsForUser(res.user, meRes?.classes),
          refreshUnreadNotifications(),
        ]);
      } finally {
        setIsLoading(false);
      }
    },
    [refreshUnreadNotifications, clearLocalSession]
  );

  const logout = useCallback(async () => {
    setIsLoading(true);
    try {
      await disablePush().catch(() => {});
      await api.logout().catch(() => {});
      await clearLocalSession();
    } finally {
      setIsLoading(false);
    }
  }, [clearLocalSession]);

  const refreshSession = useCallback(async () => {
    if (!token) return;
    try {
      const meRes = await api.getMe();
      setUser(meRes.user);
      if (meRes.school) {
        setSchool(meRes.school);
      }
      await Promise.all([
        loadStudentsForUser(meRes.user, meRes.classes),
        refreshUnreadNotifications(),
      ]);
    } catch {
      // Biarkan state yang ada jika refresh sementara gagal
    }
  }, [token, refreshUnreadNotifications]);

  const setActiveStudentId = useCallback((id: string) => {
    setActiveStudentIdState(id);
    void storageSet(ACTIVE_STUDENT_STORAGE_KEY, id);
  }, []);

  const activeStudent = useMemo(() => {
    if (!activeStudentId || students.length === 0) {
      return students[0] || null;
    }
    return students.find((s) => s.id === activeStudentId) || students[0] || null;
  }, [students, activeStudentId]);

  const value = useMemo<AuthContextType>(
    () => ({
      token,
      user,
      school,
      students,
      classes,
      activeStudentId,
      activeStudent,
      unreadNotificationCount,
      isLoading,
      isReady,
      login,
      logout,
      refreshSession,
      refreshUnreadNotifications,
      setActiveStudentId,
      setSchool,
    }),
    [
      token,
      user,
      school,
      students,
      classes,
      activeStudentId,
      activeStudent,
      unreadNotificationCount,
      isLoading,
      isReady,
      login,
      logout,
      refreshSession,
      refreshUnreadNotifications,
      setActiveStudentId,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextType {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth harus digunakan di dalam komponen AuthProvider");
  }
  return context;
}
