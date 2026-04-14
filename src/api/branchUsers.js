import apiClient from './client';

const BASE = '/branch-users';

export const getUsers = async (params) => apiClient.get(BASE, { params });
export const getUser = async (id) => apiClient.get(`${BASE}/${id}`);
export const createUser = async (data) => apiClient.post(BASE, data);
export const updateUser = async (id, data) => apiClient.put(`${BASE}/${id}`, data);
export const resetPassword = async (id) => apiClient.post(`${BASE}/${id}/reset-password`);

// Stubs for admin-specific features not used in branch
export const updateUserStatus = async (id, status) => apiClient.put(`${BASE}/${id}`, { status });
export const updateGeofenceExempt = async (id, geofenceExempt) => Promise.resolve({ data: {} });
export const getBranchAssignments = async (id) => Promise.resolve({ data: [] });
export const updateBranchAssignments = async (id, assignments) => Promise.resolve({ data: {} });
