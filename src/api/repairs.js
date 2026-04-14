import apiClient from './client';

export const getRepairTabCounts = async ({ search } = {}) => {
  const params = {};
  if (search) params.search = search;
  const response = await apiClient.get('/repairs/tab-counts', { params });
  return response.data;
};

export const getRepairs = async ({ status, search, page, limit } = {}) => {
  const params = {};
  if (status) params.status = status;
  if (search) params.search = search;
  if (page) params.page = page;
  if (limit) params.limit = limit;
  const response = await apiClient.get('/repairs', { params });
  return { repairs: response.data, pagination: response.pagination };
};

export const getRepair = async (id) => {
  const response = await apiClient.get(`/repairs/${id}`);
  return response.data;
};

export const createRepair = async (data) => {
  const response = await apiClient.post('/repairs', data);
  return response.data;
};

export const updateRepair = async (id, data) => {
  const response = await apiClient.put(`/repairs/${id}`, data);
  return response.data;
};

export const cancelRepair = async (id, notes) => {
  const response = await apiClient.put(`/repairs/${id}/cancel`, { notes });
  return response.data;
};
