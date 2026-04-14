import axios from 'axios';
import { API_CONFIG } from '../utils/constants';
import {
  getAccessToken,
  getRefreshToken,
  setAuthData,
  clearAuthData,
  isTokenExpired,
} from '../utils/auth';

const apiClient = axios.create({
  baseURL: API_CONFIG.BASE_URL,
  timeout: API_CONFIG.TIMEOUT,
  headers: { 'Content-Type': 'application/json' },
});

let isRefreshing = false;
let failedQueue = [];

const processQueue = (error, token = null) => {
  failedQueue.forEach((prom) => {
    if (error) prom.reject(error);
    else prom.resolve(token);
  });
  failedQueue = [];
};

const refreshAccessToken = async () => {
  const refreshToken = getRefreshToken();
  if (!refreshToken) throw new Error('No refresh token available');

  const response = await axios.post(`${API_CONFIG.BASE_URL}/auth/refresh`, {
    refreshToken,
  });

  if (response.data.success) {
    const { accessToken, refreshToken: newRefreshToken } = response.data.data;
    setAuthData({ accessToken, refreshToken: newRefreshToken });
    return accessToken;
  }
  throw new Error('Token refresh failed');
};

// Branch ID injection — initialized from localStorage, synced by BranchContext.
// Treat the literal strings "null"/"undefined" as absent so we never send them to the server.
const _readStoredBranchId = () => {
  const v = localStorage.getItem('az_branch_selected_branch_id');
  return v && v !== 'null' && v !== 'undefined' ? v : null;
};
let _selectedBranchId = _readStoredBranchId();
export const setClientBranchId = (branchId) => {
  _selectedBranchId = branchId && branchId !== 'null' && branchId !== 'undefined' ? branchId : null;
};

// Request interceptor
apiClient.interceptors.request.use(
  async (config) => {
    let token = getAccessToken() || API_CONFIG.DEV_TOKEN;

    if (token && isTokenExpired(token) && getRefreshToken()) {
      try {
        token = await refreshAccessToken();
      } catch (error) {
        console.warn('Pre-request token refresh failed');
      }
    }

    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }

    // Attach selected branch ID
    if (_selectedBranchId) {
      config.headers['X-Branch-Id'] = _selectedBranchId;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor
apiClient.interceptors.response.use(
  (response) => response.data,
  async (error) => {
    const originalRequest = error.config;

    if (error.response?.status === 401 && !originalRequest._retry) {
      const refreshToken = getRefreshToken();

      if (!refreshToken) {
        clearAuthData();
        window.location.href = '/login';
        return Promise.reject(error);
      }

      if (isRefreshing) {
        return new Promise((resolve, reject) => {
          failedQueue.push({ resolve, reject });
        })
          .then((token) => {
            originalRequest.headers.Authorization = `Bearer ${token}`;
            return apiClient(originalRequest);
          })
          .catch((err) => Promise.reject(err));
      }

      originalRequest._retry = true;
      isRefreshing = true;

      try {
        const newToken = await refreshAccessToken();
        processQueue(null, newToken);
        originalRequest.headers.Authorization = `Bearer ${newToken}`;
        return apiClient(originalRequest);
      } catch (refreshError) {
        processQueue(refreshError, null);
        clearAuthData();
        window.location.href = '/login';
        return Promise.reject(refreshError);
      } finally {
        isRefreshing = false;
      }
    }

    return Promise.reject(error);
  }
);

export default apiClient;
