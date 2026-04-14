const TOKEN_KEYS = {
  ACCESS_TOKEN: 'az_branch_access_token',
  REFRESH_TOKEN: 'az_branch_refresh_token',
  USER: 'az_branch_user',
};

export const getAccessToken = () => localStorage.getItem(TOKEN_KEYS.ACCESS_TOKEN);
export const getRefreshToken = () => localStorage.getItem(TOKEN_KEYS.REFRESH_TOKEN);

export const getStoredUser = () => {
  const userJson = localStorage.getItem(TOKEN_KEYS.USER);
  try {
    return userJson ? JSON.parse(userJson) : null;
  } catch {
    return null;
  }
};

export const setAuthData = ({ accessToken, refreshToken, user }) => {
  if (accessToken) localStorage.setItem(TOKEN_KEYS.ACCESS_TOKEN, accessToken);
  if (refreshToken) localStorage.setItem(TOKEN_KEYS.REFRESH_TOKEN, refreshToken);
  if (user) localStorage.setItem(TOKEN_KEYS.USER, JSON.stringify(user));
};

export const clearAuthData = () => {
  localStorage.removeItem(TOKEN_KEYS.ACCESS_TOKEN);
  localStorage.removeItem(TOKEN_KEYS.REFRESH_TOKEN);
  localStorage.removeItem(TOKEN_KEYS.USER);
};

export const checkIsAuthenticated = () => !!getAccessToken();

export const parseJwtPayload = (token) => {
  if (!token) return null;
  try {
    const base64Url = token.split('.')[1];
    const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
    const jsonPayload = decodeURIComponent(
      atob(base64)
        .split('')
        .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
        .join('')
    );
    return JSON.parse(jsonPayload);
  } catch {
    return null;
  }
};

export const isTokenExpired = (token) => {
  const payload = parseJwtPayload(token);
  if (!payload || !payload.exp) return true;
  return Date.now() >= payload.exp * 1000 - 10000; // 10s buffer
};
