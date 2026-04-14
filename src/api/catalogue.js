import apiClient from './client';

export const getCategories = async () => {
  const response = await apiClient.get('/catalogue/categories');
  return response.data;
};

export const getProducts = async ({ search, categoryId, page, limit } = {}) => {
  const params = {};
  if (search) params.search = search;
  if (categoryId) params.category_id = categoryId;
  if (page) params.page = page;
  if (limit) params.limit = limit;

  const response = await apiClient.get('/catalogue/products', { params });
  return { products: response.data, pagination: response.pagination };
};

export const getProduct = async (id) => {
  const response = await apiClient.get(`/catalogue/products/${id}`);
  return response.data;
};

export const getStockDetails = async (variantIds) => {
  const response = await apiClient.get('/catalogue/products/stock-details', {
    params: { variant_ids: variantIds.join(',') },
  });
  return response.data;
};
