import apiClient from './client';

const BASE = '/credit-notes';

export const creditNotesApi = {
  getCreditNotes: (params) => apiClient.get(BASE, { params }),
  getCreditNote: (id) => apiClient.get(`${BASE}/${id}`),
};
