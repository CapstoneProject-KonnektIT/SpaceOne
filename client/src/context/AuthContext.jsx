import { createContext, useContext, useState, useEffect } from 'react';
import { authAPI, userAPI, setAccessToken } from '../services/api';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [authError, setAuthError] = useState(null);

  // Silently check and restore session via HttpOnly cookie on initial load
  useEffect(() => {
    let isMounted = true;

    const restoreSession = async () => {
      try {
        const res = await authAPI.refresh();
        if (res.success && res.data) {
          if (isMounted) {
            setAccessToken(res.data.accessToken);
            setUser(res.data.user);
          }
        }
      } catch {
        if (isMounted) {
          setAccessToken(null);
          setUser(null);
        }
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
  }, []);

  const login = async (email, password) => {
    setAuthError(null);
    try {
      const res = await authAPI.login({ email, password });
      if (res.success && res.data) {
        setAccessToken(res.data.accessToken);
        setUser(res.data.user);
        return res.data.user;
      }
    } catch (err) {
      setAuthError(err.message || 'Login failed');
      throw err;
    }
  };

  const register = async (name, email, password) => {
    setAuthError(null);
    try {
      const res = await authAPI.register({ name, email, password });
      if (res.success && res.data) {
        setAccessToken(res.data.accessToken);
        setUser(res.data.user);
        return res.data.user;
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
      setAccessToken(null);
      setUser(null);
    }
  };

  const updateProfile = async (updates) => {
    const res = await userAPI.updateProfile(updates);
    if (res.success && res.data) {
      setUser(res.data.user);
      return res.data.user;
    }
  };

  const changePassword = async (currentPassword, newPassword) => {
    const res = await authAPI.changePassword({ currentPassword, newPassword });
    // After password change, all sessions are revoked; user should re-login
    setAccessToken(null);
    setUser(null);
    return res;
  };

  const value = {
    user,
    isLoading,
    authError,
    setAuthError,
    login,
    register,
    logout,
    updateProfile,
    changePassword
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
