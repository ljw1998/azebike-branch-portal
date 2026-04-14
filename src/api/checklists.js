import apiClient from './client';

const BASE = '/checklists';

export const getChecklistComplianceDashboard = async (params = {}) =>
  apiClient.get(`${BASE}/compliance-dashboard`, { params });

export const getChecklistTemplate = async (id) =>
  apiClient.get(`${BASE}/templates/${id}`);

export const getChecklistCompletion = async (id) =>
  apiClient.get(`${BASE}/completions/${id}`);

export const completeChecklist = async (data) =>
  apiClient.post(`${BASE}/completions`, data);

export const updateChecklistCompletion = async (id, data) =>
  apiClient.put(`${BASE}/completions/${id}`, data);
