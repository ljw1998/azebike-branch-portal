import apiClient from './client';

// Branch portal doesn't have direct pricing APIs — tier pricing is resolved by the catalogue service
// These stubs exist to match the admin import pattern
export const pricingApi = {
  getProductDiscounts: (params) => apiClient.get('/catalogue/products', { params }),
  getPricesByTier: (tierId) => Promise.resolve({ data: [] }),
  getPricesByVariant: (variantId) => Promise.resolve({ data: [] }),
};

export default pricingApi;
