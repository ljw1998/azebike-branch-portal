import apiClient from './client';

const BASE = '/catalogue';

export const productsApi = {
  getProducts: (params) => apiClient.get(`${BASE}/products`, { params }),
  getProduct: (id) => apiClient.get(`${BASE}/products/${id}`),
  getCategories: () => apiClient.get(`${BASE}/categories`),
  // Transform branch catalogue response to match admin's flat variant format.
  //
  // The branch catalogue endpoint returns two distinct prices per variant:
  //   - `defaultPrice` = the customer-facing default_price column (the regular customer price)
  //   - `sellingPrice` = the current branch's tier price (resolved via the branch-as-customer's tier_id),
  //                      falling back to default_price when no tier override exists
  //
  // We cache BOTH so the SO form can pick the right one based on order_type:
  //   - customer_purchase  → use `default_price`
  //   - branch_purchase    → use `selling_price` (the branch tier)
  getVariants: async (params) => {
    const res = await apiClient.get(`${BASE}/products`, { params: { ...params, limit: params?.limit || 100 } });
    const products = res.data || [];
    // Flatten products → variants
    const variants = [];
    for (const product of products) {
      for (const v of (product.variants || [])) {
        variants.push({
          id: v.id,
          product_id: product.id,
          variant_name: v.variantName || v.variant_name,
          sku_code: v.skuCode || v.sku_code,
          default_price: v.defaultPrice ?? v.default_price ?? 0,
          selling_price: v.sellingPrice ?? v.defaultPrice ?? v.default_price ?? 0,
          rrp: v.rrp || 0,
          products: { id: product.id, name: product.name },
        });
      }
    }
    return { data: variants, pagination: res.pagination };
  },
};

export default productsApi;
