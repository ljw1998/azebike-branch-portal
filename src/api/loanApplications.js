import apiClient from './client';

const BASE = '/loan-applications';

export const loanApplicationsApi = {
  getLoanApplications: (params) => apiClient.get(BASE, { params }),
  getLoanApplicationsGrouped: (params) => apiClient.get(`${BASE}/grouped`, { params }),
  getTabCounts: (params) => apiClient.get(`${BASE}/tab-counts`, { params }),
  getLoanApplication: (id) => apiClient.get(`${BASE}/${id}`),
  getByOrder: (salesOrderId) => apiClient.get(`${BASE}/by-order/${salesOrderId}`),
  create: (data) => apiClient.post(BASE, data),
  update: (id, data) => apiClient.put(`${BASE}/${id}`, data),
  submit: (id, notes) => apiClient.put(`${BASE}/${id}/submit`, { notes }),
  cancel: (id) => apiClient.put(`${BASE}/${id}/cancel`),
  uploadDocuments: (id, files, documentTypes) => {
    const formData = new FormData();
    files.forEach((file) => formData.append('documents', file));
    formData.append('document_types', documentTypes.join(','));
    return apiClient.post(`${BASE}/${id}/documents`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },
  deleteDocument: (id, documentId) => apiClient.delete(`${BASE}/${id}/documents/${documentId}`),
};
