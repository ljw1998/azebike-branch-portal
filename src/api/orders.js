import apiClient from './client';

export const getTabCounts = async ({ search, order_type } = {}) => {
  const params = {};
  if (search) params.search = search;
  if (order_type) params.order_type = order_type;
  const response = await apiClient.get('/orders/tab-counts', { params });
  return response.data;
};

export const getOrders = async ({ status, search, page, limit, order_type } = {}) => {
  const params = {};
  if (status) params.status = status;
  if (search) params.search = search;
  if (page) params.page = page;
  if (limit) params.limit = limit;
  if (order_type) params.order_type = order_type;
  const response = await apiClient.get('/orders', { params });
  return { orders: response.data, pagination: response.pagination };
};

export const getOrder = async (id) => {
  const response = await apiClient.get(`/orders/${id}`);
  return response.data;
};

export const createOrder = async (data) => {
  const response = await apiClient.post('/orders', data);
  return response.data;
};

export const updateOrder = async (id, data) => {
  const response = await apiClient.put(`/orders/${id}`, data);
  return response.data;
};

export const submitOrderForApproval = async (id) => {
  const response = await apiClient.put(`/orders/${id}/submit`);
  return response.data;
};

export const approveOrder = async (id) => {
  const response = await apiClient.put(`/orders/${id}/approve`);
  return response.data;
};

export const cancelOrder = async (id, notes) => {
  const response = await apiClient.put(`/orders/${id}/cancel`, { notes });
  return response.data;
};
