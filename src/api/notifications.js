import apiClient from './client';

const BASE = '/notifications';

export const getNotifications = async (params) => {
  return apiClient.get(BASE, { params });
};

export const markAsRead = async (id) => {
  return apiClient.put(`${BASE}/${id}/read`);
};

export const markAllAsRead = async () => {
  return apiClient.put(`${BASE}/read-all`);
};

export const getUnreadCount = async () => {
  return apiClient.get(`${BASE}/unread-count`);
};
