import React, { createContext, useContext, useState, useEffect } from 'react';
import type { User, RoleDefinition } from '../types/index.ts';
import { api, getStoredToken, setStoredToken, removeStoredToken } from '../lib/api.ts';

const GUEST_FAVORITES_KEY = 'rea_guest_saved';
const USER_FAVORITES_PREFIX = 'rea_favorites_';

function readStoredFavorites(key: string): string[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return Array.from(new Set(parsed.filter((id): id is string => typeof id === 'string' && id.trim().length > 0)));
  } catch {
    return [];
  }
}

function writeStoredFavorites(key: string, ids: string[]): void {
  try {
    localStorage.setItem(key, JSON.stringify(Array.from(new Set(ids))));
  } catch {
    // Ignore storage quota errors
  }
}

interface AuthContextType {
  user: User | null;
  roleDefinition: RoleDefinition | null;
  roles: RoleDefinition[];
  isLoading: boolean;
  login: (credentials: { email: string; password: string }) => Promise<User>;
  register: (data: any) => Promise<{ user: User; message: string }>;
  logout: () => void;
  refreshUser: () => Promise<void>;
  hasPermission: (module: string, action: string) => boolean;
  isSuperAdmin: boolean;
  isStaff: boolean;
  isAgent: boolean;
  isEmployee: boolean;
  isClient: boolean;
  isTradesperson: boolean;
  savedPropertyIds: string[];
  toggleSavedProperty: (propertyId: string) => Promise<boolean>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [roleDefinition, setRoleDefinition] = useState<RoleDefinition | null>(null);
  const [roles, setRoles] = useState<RoleDefinition[]>([]);
  const [savedPropertyIds, setSavedPropertyIds] = useState<string[]>(() =>
    readStoredFavorites(GUEST_FAVORITES_KEY)
  );
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const refreshUser = async () => {
    const token = getStoredToken();
    if (!token) {
      setUser(null);
      setRoleDefinition(null);
      setSavedPropertyIds(readStoredFavorites(GUEST_FAVORITES_KEY));
      setIsLoading(false);
      return;
    }

    try {
      const res = await api.getCurrentUser();
      setUser(res.user);
      setRoleDefinition(res.roleDefinition || null);

      const userFavKey = `${USER_FAVORITES_PREFIX}${res.user.id}`;
      const serverIds = Array.isArray(res.user.savedPropertyIds) ? res.user.savedPropertyIds : [];
      const localUserIds = readStoredFavorites(userFavKey);
      const guestIds = readStoredFavorites(GUEST_FAVORITES_KEY);

      // Merge any guest bookmarks created prior to login and sync to server
      const missingFromServer = Array.from(
        new Set([...guestIds, ...localUserIds].filter(id => !serverIds.includes(id)))
      );

      let resolvedIds = Array.from(new Set([...serverIds, ...missingFromServer]));
      if (guestIds.length > 0) {
        try {
          localStorage.removeItem(GUEST_FAVORITES_KEY);
        } catch {
          // ignore
        }
      }

      if (missingFromServer.length > 0) {
        for (const propId of missingFromServer) {
          try {
            const toggleRes = await api.toggleSavedProperty(propId);
            resolvedIds = toggleRes.savedIds;
          } catch {
            // Keep merged list locally even if offline/unavailable
          }
        }
      }

      setSavedPropertyIds(resolvedIds);
      writeStoredFavorites(userFavKey, resolvedIds);

      if (['Super Admin', 'Admin', 'Manager', 'Web Developer'].includes(res.user.role)) {
        try {
          const rolesRes = await api.getRoles();
          setRoles(rolesRes.roles);
        } catch {
          // ignore
        }
      }
    } catch (err) {
      console.warn('Failed to restore session:', err);
      removeStoredToken();
      setUser(null);
      setRoleDefinition(null);
      setSavedPropertyIds(readStoredFavorites(GUEST_FAVORITES_KEY));
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    refreshUser();
  }, []);

  const login = async (credentials: { email: string; password: string }): Promise<User> => {
    const res = await api.login(credentials);
    setStoredToken(res.token);
    setUser(res.user);
    await refreshUser();
    return res.user;
  };

  const register = async (data: any): Promise<{ user: User; message: string }> => {
    const res = await api.register(data);
    setStoredToken(res.token);
    setUser(res.user);
    await refreshUser();
    return { user: res.user, message: res.message };
  };

  const logout = () => {
    removeStoredToken();
    setUser(null);
    setRoleDefinition(null);
    setSavedPropertyIds(readStoredFavorites(GUEST_FAVORITES_KEY));
  };

  const toggleSavedProperty = async (propertyId: string): Promise<boolean> => {
    const exists = savedPropertyIds.includes(propertyId);
    const optimisticNext = exists
      ? savedPropertyIds.filter(id => id !== propertyId)
      : [...savedPropertyIds, propertyId];

    setSavedPropertyIds(optimisticNext);

    if (!user) {
      writeStoredFavorites(GUEST_FAVORITES_KEY, optimisticNext);
      return !exists;
    }

    const userFavKey = `${USER_FAVORITES_PREFIX}${user.id}`;
    writeStoredFavorites(userFavKey, optimisticNext);

    try {
      const res = await api.toggleSavedProperty(propertyId);
      setSavedPropertyIds(res.savedIds);
      writeStoredFavorites(userFavKey, res.savedIds);
      return res.saved;
    } catch {
      return !exists;
    }
  };

  const hasPermission = (module: string, action: string): boolean => {
    if (!user) return false;
    if (user.role === 'Super Admin') return true;

    const activeRole =
      roleDefinition ||
      roles.find(r => r.name.toLowerCase() === user.role.toLowerCase() || (user.customRoleId && r.id === user.customRoleId));

    if (!activeRole || activeRole.isActive === false) return false;

    const modPerm = activeRole.permissions.find(p => p.module === module);
    if (!modPerm) return false;

    return modPerm.actions.includes(action as any) || modPerm.actions.includes('manage' as any);
  };

  const isSuperAdmin = user?.role === 'Super Admin';
  const isAgent = user?.role === 'Sales Agent' || roleDefinition?.dashboardAccess === 'agent';
  const isEmployee = user?.role === 'Employee' || roleDefinition?.dashboardAccess === 'employee';
  const isClient = user?.role === 'Client / Property Owner' || roleDefinition?.dashboardAccess === 'client';
  const isTradesperson = user?.role === 'Tradesperson';
  const isStaff =
    !!user &&
    (['Super Admin', 'Admin', 'Sales Agent', 'Manager', 'Employee', 'Web Developer', 'Marketer'].includes(user.role) ||
      ['admin', 'superadmin', 'agent', 'employee'].includes(roleDefinition?.dashboardAccess || ''));

  return (
    <AuthContext.Provider
      value={{
        user,
        roleDefinition,
        roles,
        isLoading,
        login,
        register,
        logout,
        refreshUser,
        hasPermission,
        isSuperAdmin,
        isStaff,
        isAgent,
        isEmployee,
        isClient,
        isTradesperson,
        savedPropertyIds,
        toggleSavedProperty
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
