import apiClient from './client';

export const getUsers = async (params) => {
  return apiClient.get('/branch-users', { params });
};
