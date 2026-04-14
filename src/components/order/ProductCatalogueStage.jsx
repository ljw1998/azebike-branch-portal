import { useState, useEffect, useCallback } from 'react';
import { Input, Select, Row, Col, Spin, Empty, Pagination } from 'antd';
import { SearchOutlined, InboxOutlined, ShoppingCartOutlined, InfoCircleOutlined } from '@ant-design/icons';
import { Typography } from 'antd';

const { Text } = Typography;
import { useTranslation } from 'react-i18next';
import { getCategories, getProducts } from '../../api/catalogue';
import ProductCard from './ProductCard';
import CartSidePanel from './CartSidePanel';

/**
 * ProductCatalogueStage — the "pick items" stage shared by Purchase Order and Repair Order wizards.
 *
 * Props:
 *   cart               — Map<variantId, { quantity, isFreeGift }>
 *   onCartChange        — (newCart: Map) => void
 *   showBranchPricing   — whether to display branch tier pricing on cards
 *   isBranchPurchase    — if true, branch tier price is the primary price
 *   repairItemsOnly     — if true, filter to products where isRepairItem === true
 *   confirmLabel        — text for the cart panel confirm button
 *   confirmLoading      — boolean
 *   onConfirm           — () => void — called when cart confirm button is clicked
 */
export default function ProductCatalogueStage({
  cart,
  onCartChange,
  showBranchPricing = false,
  isBranchPurchase = false,
  repairItemsOnly = false,
  confirmLabel,
  confirmLoading = false,
  onConfirm,
  onProductsLoaded,
}) {
  const { t } = useTranslation();
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState(undefined);
  const [pagination, setPagination] = useState({ page: 1, limit: 20, totalItems: 0 });

  const fetchCategories = useCallback(async () => {
    try {
      const data = await getCategories();
      setCategories(data || []);
    } catch { /* ignore */ }
  }, []);

  const fetchProducts = useCallback(async () => {
    setLoading(true);
    try {
      const { products: prods, pagination: pag } = await getProducts({
        search,
        categoryId: selectedCategory,
        page: pagination.page,
        limit: pagination.limit,
      });
      // Filter repair-only if needed (server may not filter, so do it client-side as well)
      const filtered = repairItemsOnly ? (prods || []).filter((p) => p.isRepairItem) : (prods || []);
      setProducts(filtered);
      if (onProductsLoaded) onProductsLoaded(filtered);
      setPagination((prev) => ({ ...prev, totalItems: pag?.totalItems || 0 }));
    } catch { /* ignore */ }
    finally { setLoading(false); }
  }, [search, selectedCategory, pagination.page, pagination.limit, repairItemsOnly]);

  useEffect(() => { fetchCategories(); }, [fetchCategories]);
  useEffect(() => { fetchProducts(); }, [fetchProducts]);

  const handleSearch = (value) => {
    setSearch(value);
    setPagination((prev) => ({ ...prev, page: 1 }));
  };

  const handleQuantityChange = (variantId, quantity) => {
    const next = new Map(cart);
    const existing = next.get(variantId) || { quantity: 0, isFreeGift: false };
    if (quantity <= 0) {
      next.delete(variantId);
    } else {
      next.set(variantId, { ...existing, quantity });
    }
    onCartChange(next);
  };

  const handleFreeGiftToggle = (variantId, isFreeGift) => {
    const next = new Map(cart);
    const existing = next.get(variantId);
    if (existing) {
      next.set(variantId, { ...existing, isFreeGift });
      onCartChange(next);
    }
  };

  const handleRemove = (variantId) => {
    const next = new Map(cart);
    next.delete(variantId);
    onCartChange(next);
  };

  return (
    <div>
      <div style={{ marginBottom: 16 }}>
        <Text type="secondary" style={{ fontSize: 13 }}>
          <ShoppingCartOutlined style={{ marginRight: 6, color: '#85c4bd' }} />
          Browse products and use the <strong>+ / −</strong> buttons to add items to your cart. Click the <strong>Cart</strong> button to review and proceed.
        </Text>
      </div>
      {/* Filters */}
      <Row gutter={[12, 12]} style={{ marginBottom: 20 }}>
        <Col xs={24} sm={14} md={10}>
          <Input.Search
            placeholder={t('catalogue.searchPlaceholder')}
            prefix={<SearchOutlined />}
            allowClear
            onSearch={handleSearch}
            onChange={(e) => !e.target.value && handleSearch('')}
          />
        </Col>
        <Col xs={24} sm={10} md={6}>
          <Select
            placeholder={t('catalogue.allCategories')}
            allowClear
            style={{ width: '100%' }}
            onChange={(v) => { setSelectedCategory(v); setPagination((prev) => ({ ...prev, page: 1 })); }}
            options={categories.map((c) => ({ value: c.id, label: c.name }))}
          />
        </Col>
      </Row>

      {/* Product grid */}
      {loading ? (
        <div style={{ textAlign: 'center', padding: 60 }}><Spin size="large" /></div>
      ) : products.length === 0 ? (
        <Empty
          image={<InboxOutlined style={{ fontSize: 48, color: '#bfbfbf' }} />}
          description={t('catalogue.noProductsFound')}
        />
      ) : (
        <>
          <Row gutter={[16, 16]}>
            {products.map((product) => (
              <Col xs={24} sm={12} lg={8} xl={6} key={product.id}>
                <ProductCard
                  product={product}
                  cart={cart}
                  onQuantityChange={handleQuantityChange}
                  onFreeGiftToggle={handleFreeGiftToggle}
                  showBranchPricing={showBranchPricing}
                  isBranchPurchase={isBranchPurchase}
                  t={t}
                />
              </Col>
            ))}
          </Row>

          {pagination.totalItems > pagination.limit && (
            <div style={{ textAlign: 'center', marginTop: 24 }}>
              <Pagination
                current={pagination.page}
                pageSize={pagination.limit}
                total={pagination.totalItems}
                onChange={(page) => setPagination((prev) => ({ ...prev, page }))}
                showSizeChanger={false}
              />
            </div>
          )}
        </>
      )}

      {/* Cart side panel */}
      <CartSidePanel
        cart={cart}
        products={products}
        onQuantityChange={handleQuantityChange}
        onFreeGiftToggle={handleFreeGiftToggle}
        onRemove={handleRemove}
        onConfirm={onConfirm}
        confirmLabel={confirmLabel}
        confirmLoading={confirmLoading}
        isBranchPurchase={isBranchPurchase}
        t={t}
      />
    </div>
  );
}
