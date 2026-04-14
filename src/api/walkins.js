import apiClient from './client';

export const getWalkins = async ({ search, outcome, page, limit } = {}) => {
  const params = {};
  if (search) params.search = search;
  if (outcome) params.outcome = outcome;
  if (page) params.page = page;
  if (limit) params.limit = limit;
  const response = await apiClient.get('/walkins', { params });
  return { walkins: response.data, pagination: response.pagination };
};

export const getSalesChannels = async () => {
  const response = await apiClient.get('/walkins/channels');
  return response.data;
};

/**
 * Build FormData for create/update with photo files (matches admin pattern).
 */
function buildFormData(data, newFiles = []) {
  const fd = new FormData();

  const fields = [
    'customer_name', 'customer_phone', 'sales_channel_id', 'salesman_id',
    'test_drive_product_id', 'outcome', 'followup_date', 'order_id', 'notes',
  ];

  for (const key of fields) {
    if (data[key] !== undefined && data[key] !== null && data[key] !== '') {
      fd.append(key, data[key]);
    }
  }

  // existing_photos: URLs to keep (for update)
  if (data.existing_photos) {
    fd.append('existing_photos', JSON.stringify(data.existing_photos));
  }

  // Append new photo files
  for (const file of newFiles) {
    fd.append('photos', file);
  }

  return fd;
}

export const createWalkin = async (data, files = []) => {
  const fd = buildFormData(data, files);
  const response = await apiClient.post('/walkins', fd, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 60000,
  });
  return response.data;
};

export const updateWalkin = async (id, data, files = []) => {
  const fd = buildFormData(data, files);
  const response = await apiClient.put(`/walkins/${id}`, fd, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 60000,
  });
  return response.data;
};

export const updateFollowup = async (id, data) => {
  const response = await apiClient.put(`/walkins/${id}/followup`, data);
  return response.data;
};

export const getWalkinDashboard = async (params = {}) => {
  const response = await apiClient.get('/walkins/dashboard', { params });
  return response;
};

export const getWalkinsAnalytics = async ({ date_from, date_to } = {}) => {
  const params = {};
  if (date_from) params.date_from = date_from;
  if (date_to) params.date_to = date_to;
  const response = await apiClient.get('/walkins/analytics', { params });
  return response.data;
};
