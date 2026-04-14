import apiClient from './client';

const BASE = '/customers';

export const customersApi = {
  getCustomers: (params) => apiClient.get(BASE, { params }),
  getCustomer: (id) => apiClient.get(`${BASE}/${id}`),
  createCustomer: (data) => apiClient.post(BASE, data),
  updateCustomer: (id, data) => apiClient.put(`${BASE}/${id}`, data),
  getCustomersByBranch: (branchId, params) => apiClient.get(BASE, { params }),
  getBranchCustomers: () => apiClient.get(`${BASE}/branch-customers`),
};
