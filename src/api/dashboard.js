import apiClient from './client';

const BASE = '/dashboard';

export const dashboardApi = {
  getPending: () => apiClient.get(`${BASE}/pending`),
};
