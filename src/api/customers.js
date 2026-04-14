import apiClient from './client';

export const getCustomers = async ({ search, page, limit } = {}) => {
  const params = {};
  if (search) params.search = search;
  if (page) params.page = page;
  if (limit) params.limit = limit;
  const response = await apiClient.get('/customers', { params });
  return { customers: response.data, pagination: response.pagination };
};

export const getCustomer = async (id) => {
  const response = await apiClient.get(`/customers/${id}`);
  return response.data;
};

export const createCustomer = async (data) => {
  const response = await apiClient.post('/customers', data);
  return response.data;
};

export const updateCustomer = async (id, data) => {
  const response = await apiClient.put(`/customers/${id}`, data);
  return response.data;
};
