import apiClient from './client';

const BASE = '/orders';

export const salesOrdersApi = {
  getSalesOrders: (params) => apiClient.get(BASE, { params }),
  getSalesOrder: (id) => apiClient.get(`${BASE}/${id}`),
  createSalesOrder: (data) => apiClient.post(BASE, data),
  updateSalesOrder: (id, data) => apiClient.put(`${BASE}/${id}`, data),
  submitForApproval: (id) => apiClient.put(`${BASE}/${id}/submit`),
  revertToNewOrder: (id) => apiClient.put(`${BASE}/${id}/revert`),
  branchApprove: (id) => apiClient.put(`${BASE}/${id}/approve`),
  cancelOrder: (id, notes) => apiClient.put(`${BASE}/${id}/cancel`, { notes }),
  setOnHold: (id, notes) => apiClient.put(`${BASE}/${id}/on-hold`, { notes }),
  getTabCounts: (params) => apiClient.get(`${BASE}/tab-counts`, { params }),
};
