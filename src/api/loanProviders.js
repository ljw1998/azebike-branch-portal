import apiClient from './client';

const BASE = '/loan-providers';

export const loanProvidersApi = {
  getLoanProviders: (params) => apiClient.get(BASE, { params }),
  getLoanProvider: (id) => apiClient.get(`${BASE}/${id}`),
};
