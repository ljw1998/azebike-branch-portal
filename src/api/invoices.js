import apiClient from './client';

const BASE = '/invoices';

export const invoicesApi = {
  getInvoices: (params) => apiClient.get(BASE, { params }),
  getInvoice: (id) => apiClient.get(`${BASE}/${id}`),
};
