import axios from 'axios';
import { API_CONFIG } from '../utils/constants';
import {
  getAccessToken,
  getRefreshToken,
  setAuthData,
  clearAuthData,
  isTokenExpired,
} from '../utils/auth';

// Separate axios instance for auth endpoints (avoids circular dependency with apiClient interceptors)
const authClient = axios.create({
  baseURL: `${API_CONFIG.BASE_URL}/auth`,
  timeout: API_CONFIG.TIMEOUT,
});

export const login = async (email, password) => {
  const response = await authClient.post('/login', { email, password });
  if (response.data.success) {
    const { user, accessToken, refreshToken } = response.data.data;
    setAuthData({ accessToken, refreshToken, user });
    return response.data.data;
  }
  throw new Error(response.data.error?.message || 'Login failed');
};

export const refreshAccessToken = async () => {
  const refreshToken = getRefreshToken();
  if (!refreshToken) throw new Error('No refresh token available');

  const response = await authClient.post('/refresh', { refreshToken });
  if (response.data.success) {
    const { accessToken, refreshToken: newRefreshToken } = response.data.data;
    setAuthData({ accessToken, refreshToken: newRefreshToken });
    return response.data.data;
  }
  throw new Error('Token refresh failed');
};

export const logout = async () => {
  const accessToken = getAccessToken();
  const refreshToken = getRefreshToken();
  try {
    if (accessToken && refreshToken) {
      await authClient.post(
        '/logout',
        { refreshToken },
        { headers: { Authorization: `Bearer ${accessToken}` } }
      );
    }
  } catch (error) {
    console.warn('Logout API failed:', error.message);
  } finally {
    clearAuthData();
  }
};

export const getCurrentUser = async () => {
  const accessToken = getAccessToken();
  if (!accessToken) throw new Error('Not authenticated');

  const response = await authClient.get('/me', {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (response.data.success) {
    const user = response.data.data;
    setAuthData({ user });
    return user;
  }
  throw new Error('Failed to get user profile');
};

export const forgotPassword = async (email) => {
  const response = await authClient.post('/forgot-password', { email });
  return response.data;
};

export const resetPassword = async (token, newPassword) => {
  const response = await authClient.post('/reset-password', { token, newPassword });
  return response.data;
};

export const changePassword = async (currentPassword, newPassword) => {
  const accessToken = getAccessToken();
  const response = await authClient.put(
    '/change-password',
    { currentPassword, newPassword },
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  return response.data;
};

export const forceChangePassword = async (newPassword) => {
  const accessToken = getAccessToken();
  const response = await authClient.put(
    '/force-change-password',
    { newPassword },
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  return response.data;
};

export const updateLanguage = async (languagePref) => {
  const accessToken = getAccessToken();
  const response = await authClient.put(
    '/me/language',
    { language_pref: languagePref },
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  return response.data;
};

export const updateProfile = async (data) => {
  const accessToken = getAccessToken();
  const response = await authClient.put('/me/profile', data, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (response.data.success) {
    setAuthData({ user: response.data.data });
    return response.data.data;
  }
  throw new Error('Failed to update profile');
};

export const authApi = {
  login,
  logout,
  refreshAccessToken,
  getCurrentUser,
  forgotPassword,
  resetPassword,
  changePassword,
  forceChangePassword,
  updateProfile,
  updateLanguage,
};
