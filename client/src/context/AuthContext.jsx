import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import {
  authAPI,
  userAPI,
  setAccessToken,
  setActiveInstitutionHeader,
  setActiveRecruiterOrgHeader
} from '../services/api';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [rbac, setRbac] = useState(null);
  const [activeInstitutionId, setActiveInstitutionId] = useState(null);
  const [activeRecruiterOrgId, setActiveRecruiterOrgId] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [authError, setAuthError] = useState(null);

  const applySessionPayload = useCallback((payload = {}) => {
    if (payload.accessToken) {
      setAccessToken(payload.accessToken);
    }
    if (payload.user !== undefined) {
      setUser(payload.user);
    }
    if (payload.rbac !== undefined) {
      setRbac(payload.rbac);
      const scopes = payload.rbac?.institutionScopes || [];
      const resolvedOrgId = payload.resolvedOrganization?._id
        ? String(payload.resolvedOrganization._id)
        : null;
      setActiveInstitutionId((prev) => {
        if (resolvedOrgId && scopes.some((s) => String(s.institutionId) === resolvedOrgId)) {
          return resolvedOrgId;
        }
        if (prev && scopes.some((s) => String(s.institutionId) === String(prev))) {
          return prev;
        }
        return scopes[0]?.institutionId || null;
      });
      const recScopes = payload.rbac?.recruiterScopes || [];
      setActiveRecruiterOrgId((prev) => {
        if (prev && recScopes.some((s) => String(s.organizationId) === String(prev))) {
          return prev;
        }
        return recScopes[0]?.organizationId || null;
      });
    }
  }, []);

  const clearAuthState = useCallback(() => {
    setAccessToken(null);
    setActiveInstitutionHeader(null);
    setActiveRecruiterOrgHeader(null);
    setUser(null);
    setRbac(null);
    setActiveInstitutionId(null);
    setActiveRecruiterOrgId(null);
  }, []);

  useEffect(() => {
    setActiveInstitutionHeader(activeInstitutionId);
  }, [activeInstitutionId]);

  useEffect(() => {
    setActiveRecruiterOrgHeader(activeRecruiterOrgId);
  }, [activeRecruiterOrgId]);

  const refreshSession = useCallback(
    async ({ shouldCommit = () => true } = {}) => {
      try {
        const res = await authAPI.refresh();
        if (res.success && res.data && shouldCommit()) {
          applySessionPayload(res.data);
          if (!res.data.rbac) {
            const meRes = await authAPI.getMe();
            if (shouldCommit() && meRes.success && meRes.data) {
              applySessionPayload(meRes.data);
            }
          }
          return res.data.user;
        }
        return res?.data?.user || null;
      } catch {
        if (shouldCommit()) {
          clearAuthState();
        }
        return null;
      }
    },
    [applySessionPayload, clearAuthState]
  );

  // Silently check and restore session via HttpOnly cookie on initial load
  useEffect(() => {
    let isMounted = true;

    const restoreSession = async () => {
      try {
        await refreshSession({ shouldCommit: () => isMounted });
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    };

    restoreSession();

    return () => {
      isMounted = false;
    };
  }, [refreshSession]);

  const login = async (email, password, options = {}) => {
    setAuthError(null);
    try {
      const payload = {
        email,
        password,
        ...(options?.organizationSlug ? { organizationSlug: options.organizationSlug } : {}),
        ...(options?.organizationId ? { organizationId: options.organizationId } : {})
      };
      const res = await authAPI.login(payload);
      if (res.success && res.data) {
        applySessionPayload(res.data);
        return options?.returnFullPayload ? res.data : res.data.user;
      }
    } catch (err) {
      setAuthError(err.message || 'Login failed');
      throw err;
    }
  };

  const completeAccountSetup = async ({ token, password, name }) => {
    setAuthError(null);
    try {
      const res = await authAPI.completeSetup({ token, password, name });
      if (res.success && res.data) {
        applySessionPayload(res.data);
        return res.data;
      }
    } catch (err) {
      setAuthError(err.message || 'Account setup failed');
      throw err;
    }
  };

  const register = async (name, email, password) => {
    setAuthError(null);
    try {
      const res = await authAPI.register({ name, email, password });
      if (res.success && res.data) {
        applySessionPayload(res.data);
        return res.data;
      }
    } catch (err) {
      setAuthError(err.message || 'Registration failed');
      throw err;
    }
  };

  const logout = async () => {
    try {
      await authAPI.logout();
    } finally {
      clearAuthState();
    }
  };

  const logoutAll = async () => {
    try {
      await authAPI.logoutAll();
    } finally {
      clearAuthState();
    }
  };

  const updateProfile = async (updates) => {
    const res = await userAPI.updateProfile(updates);
    if (res.success && res.data) {
      setUser(res.data.user);
      return res.data.user;
    }
  };

  const uploadAvatar = async (payload) => {
    const res = await userAPI.uploadAvatar(payload);
    if (res.success && res.data?.user) {
      setUser(res.data.user);
      return res.data.user;
    }
    return null;
  };

  const deleteAvatar = async () => {
    const res = await userAPI.deleteAvatar();
    if (res.success && res.data?.user) {
      setUser(res.data.user);
      return res.data.user;
    }
    return null;
  };

  const changePassword = async (currentPassword, newPassword) => {
    const res = await authAPI.changePassword({ currentPassword, newPassword });
    // After password change, all sessions are revoked; user should re-login
    clearAuthState();
    return res;
  };

  const startOAuthLogin = async (provider) => {
    setAuthError(null);
    const res =
      provider === 'google'
        ? await authAPI.startGoogleOAuth('login')
        : await authAPI.startGitHubOAuth('login');
    if (res.data?.authUrl) {
      window.location.assign(res.data.authUrl);
    }
    return res;
  };

  const startOAuthLink = async (provider) => {
    setAuthError(null);
    const res = await authAPI.linkOAuthProvider({ provider });
    if (res.data?.authUrl) {
      window.location.assign(res.data.authUrl);
    }
    return res;
  };

  const completeOAuthCallback = useCallback(
    async (provider, payload) => {
      setAuthError(null);
      const res =
        provider === 'google'
          ? await authAPI.completeGoogleCallback(payload)
          : await authAPI.completeGitHubCallback(payload);
      if (res.success && res.data) {
        applySessionPayload(res.data);
        if (!res.data.rbac) {
          const meRes = await authAPI.getMe();
          if (meRes.success && meRes.data) {
            applySessionPayload(meRes.data);
          }
        }
      }
      return res;
    },
    [applySessionPayload]
  );

  const unlinkOAuthProvider = async (provider) => {
    const res = await authAPI.unlinkOAuthProvider(provider);
    if (res.success && res.data) {
      applySessionPayload(res.data);
    }
    return res;
  };

  const requestEmailVerification = async (payload = {}) => {
    return authAPI.requestEmailVerification(payload);
  };

  const verifyEmail = async (payload) => {
    const res = await authAPI.verifyEmail(payload);
    if (res.success && res.data && (res.data.accessToken || user)) {
      applySessionPayload(res.data);
    }
    return res;
  };

  const value = {
    user,
    rbac,
    activeInstitutionId,
    setActiveInstitutionId,
    activeRecruiterOrgId,
    setActiveRecruiterOrgId,
    isLoading,
    authError,
    setAuthError,
    refreshSession,
    login,
    completeAccountSetup,
    register,
    logout,
    logoutAll,
    updateProfile,
    uploadAvatar,
    deleteAvatar,
    changePassword,
    startOAuthLogin,
    startOAuthLink,
    completeOAuthCallback,
    unlinkOAuthProvider,
    requestEmailVerification,
    verifyEmail
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
