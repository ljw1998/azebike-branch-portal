import { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { authApi } from '../api/auth';
import {
  getAccessToken,
  getRefreshToken,
  getStoredUser,
  setAuthData,
  clearAuthData,
  isTokenExpired,
} from '../utils/auth';
import { getErrorMessage } from '../utils/apiHelpers';

const AuthContext = createContext(null);

const TOKEN_REFRESH_INTERVAL = 10 * 60 * 1000; // 10 minutes

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState(null);
  const refreshTimerRef = useRef(null);

  // Clear any existing refresh timer
  const clearRefreshTimer = useCallback(() => {
    if (refreshTimerRef.current) {
      clearInterval(refreshTimerRef.current);
      refreshTimerRef.current = null;
    }
  }, []);

  // Refresh the access token
  const refreshToken = useCallback(async () => {
    try {
      const token = getRefreshToken();
      if (!token) return false;
      await authApi.refreshAccessToken();
      return true;
    } catch {
      clearAuthData();
      setUser(null);
      setIsAuthenticated(false);
      clearRefreshTimer();
      return false;
    }
  }, [clearRefreshTimer]);

  // Start periodic token refresh
  const startRefreshTimer = useCallback(() => {
    clearRefreshTimer();
    refreshTimerRef.current = setInterval(() => {
      const accessToken = getAccessToken();
      if (accessToken && isTokenExpired(accessToken)) {
        refreshToken();
      }
    }, TOKEN_REFRESH_INTERVAL);
  }, [clearRefreshTimer, refreshToken]);

  // Refresh user data from server (swallows errors)
  const refreshUser = useCallback(async () => {
    try {
      const userData = await authApi.getCurrentUser();
      setUser(userData);
      return userData;
    } catch {
      return null;
    }
  }, []);

  // Initialize auth state on mount — two-tier recovery
  useEffect(() => {
    const initAuth = async () => {
      try {
        const accessToken = getAccessToken();
        const storedUser = getStoredUser();

        if (!accessToken || !storedUser) {
          setLoading(false);
          return;
        }

        // Validate token by fetching current user
        const userData = await authApi.getCurrentUser();
        setUser(userData);
        setIsAuthenticated(true);
        startRefreshTimer();
      } catch {
        // Token invalid — try refresh, then retry getCurrentUser
        const refreshed = await refreshToken();
        if (refreshed) {
          try {
            const userData = await authApi.getCurrentUser();
            setUser(userData);
            setIsAuthenticated(true);
            startRefreshTimer();
          } catch {
            clearAuthData();
          }
        } else {
          clearAuthData();
        }
      } finally {
        setLoading(false);
      }
    };

    initAuth();

    return () => clearRefreshTimer();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Refresh token when tab becomes visible
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && isAuthenticated) {
        const accessToken = getAccessToken();
        if (accessToken && isTokenExpired(accessToken)) {
          refreshToken();
        }
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [isAuthenticated, refreshToken]);

  // Login — pure state, returns result object
  const login = useCallback(async (email, password) => {
    try {
      setAuthError(null);
      const data = await authApi.login(email, password);
      setUser(data.user);
      setIsAuthenticated(true);
      startRefreshTimer();
      return { success: true, mustChangePassword: data.user?.mustChangePassword };
    } catch (error) {
      const message = getErrorMessage(error, 'Login failed');
      setAuthError(message);
      return { success: false, error: message };
    }
  }, [startRefreshTimer]);

  // Logout — clears state only, caller navigates
  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } catch {
      clearAuthData();
    } finally {
      setUser(null);
      setIsAuthenticated(false);
      setAuthError(null);
      clearRefreshTimer();
    }
  }, [clearRefreshTimer]);

  // Forgot password
  const forgotPassword = useCallback(async (email) => {
    try {
      const result = await authApi.forgotPassword(email);
      return { success: true, message: result?.message };
    } catch (error) {
      return { success: false, error: getErrorMessage(error, 'Request failed') };
    }
  }, []);

  // Reset password (via token from email)
  const resetPassword = useCallback(async (token, newPassword) => {
    try {
      const result = await authApi.resetPassword(token, newPassword);
      return { success: true, message: result?.message };
    } catch (error) {
      return { success: false, error: getErrorMessage(error, 'Reset failed') };
    }
  }, []);

  // Change password (authenticated)
  const changePassword = useCallback(async (currentPassword, newPassword) => {
    try {
      const result = await authApi.changePassword(currentPassword, newPassword);
      return { success: true, message: result?.message };
    } catch (error) {
      return { success: false, error: getErrorMessage(error, 'Change failed') };
    }
  }, []);

  // Force change password (first login)
  const forceChangePassword = useCallback(async (newPassword) => {
    try {
      const result = await authApi.forceChangePassword(newPassword);

      // Flip mustChangePassword locally so route guard releases
      setUser((prev) => (prev ? { ...prev, mustChangePassword: false } : prev));
      const storedUser = getStoredUser();
      if (storedUser) {
        setAuthData({ user: { ...storedUser, mustChangePassword: false } });
      }

      return { success: true, message: result?.message };
    } catch (error) {
      return { success: false, error: getErrorMessage(error, 'Change failed') };
    }
  }, []);

  // Update profile
  const updateProfile = useCallback(async (profileData) => {
    try {
      const updatedUser = await authApi.updateProfile(profileData);
      setUser(updatedUser);
      return { success: true, data: updatedUser };
    } catch (error) {
      return { success: false, error: getErrorMessage(error, 'Update failed') };
    }
  }, []);

  // Update language preference
  const updateLanguage = useCallback(async (language) => {
    try {
      const result = await authApi.updateLanguage(language);
      setUser((prev) => (prev ? { ...prev, languagePref: language } : prev));
      const storedUser = getStoredUser();
      if (storedUser) {
        setAuthData({ user: { ...storedUser, languagePref: language } });
      }
      return { success: true, message: result?.message };
    } catch (error) {
      return { success: false, error: getErrorMessage(error, 'Update failed') };
    }
  }, []);

  const value = {
    user,
    isAuthenticated,
    loading,
    authError,
    login,
    logout,
    forgotPassword,
    resetPassword,
    changePassword,
    forceChangePassword,
    updateProfile,
    updateLanguage,
    refreshUser,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
}

export default AuthContext;
