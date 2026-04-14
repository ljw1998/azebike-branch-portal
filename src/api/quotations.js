import apiClient from './client';

const BASE = '/quotations';

export const quotationsApi = {
  getQuotations: (params) => apiClient.get(BASE, { params }),
  getQuotation: (id) => apiClient.get(`${BASE}/${id}`),
  approveQuotation: (id) => apiClient.put(`${BASE}/${id}/approve`),
  rejectQuotation: (id, data) => apiClient.put(`${BASE}/${id}/reject`, data),
  getBySource: (sourceType, sourceId) => apiClient.get(`${BASE}/by-source/${sourceType}/${sourceId}`),
  getTabCounts: (params) => apiClient.get(`${BASE}/tab-counts`, { params }),
};
