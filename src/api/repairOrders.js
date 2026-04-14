import apiClient from './client';

const BASE = '/repairs';

export const repairOrdersApi = {
  getRepairOrders: (params) => apiClient.get(BASE, { params }),
  getRepairOrder: (id) => apiClient.get(`${BASE}/${id}`),
  createRepairOrder: (data) => apiClient.post(BASE, data),
  updateRepairOrder: (id, data) => apiClient.put(`${BASE}/${id}`, data),
  updateStatus: (id, data) => apiClient.put(`${BASE}/${id}/status`, data),
  assignDriver: (id, data) => apiClient.put(`${BASE}/${id}/assign-driver`, data),
  updateAppointment: (id, data) => apiClient.put(`${BASE}/${id}/appointment`, data),
  getStatusLog: (id) => apiClient.get(`${BASE}/${id}/status-log`),
  toggleQuotation: (id, data) => apiClient.put(`${BASE}/${id}/toggle-quotation`, data),
  updateRepairPath: (id, data) => apiClient.put(`${BASE}/${id}/repair-path`, data),
  cancelRepairOrder: (id, notes) => apiClient.put(`${BASE}/${id}/cancel`, { notes }),
  getTabCounts: (params) => apiClient.get(`${BASE}/tab-counts`, { params }),
};
