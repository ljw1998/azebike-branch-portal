import { useState, useEffect, useCallback } from 'react';
import {
  Typography,
  Input,
  Select,
  Row,
  Col,
  Card,
  Tag,
  Badge,
  Space,
  Spin,
  Empty,
  Pagination,
  Button,
  message,
} from 'antd';
import {
  SearchOutlined,
  ShoppingOutlined,
  InboxOutlined,
} from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { getCategories, getProducts } from '../api/catalogue';
import { getErrorMessage } from '../utils/apiHelpers';
import { useAuth } from '../context/AuthContext';
import { hasPermission } from '../utils/permissions';

const { Title, Text } = Typography;
const { Meta } = Card;

function formatRM(value) {
  return `RM ${Number(value).toLocaleString('en-MY', { minimumFractionDigits: 2 })}`;
}

function StockBadge({ inventory, stockType, t }) {
  if (stockType === 'non_stock') {
    return <Tag color="default">{t('catalogue.nonStock')}</Tag>;
  }

  const { stockOnHand, pendingAssembly, etaStock } = inventory;

  return (
    <Space size={4} wrap>
      {stockOnHand > 0 ? (
        <Tag color="green">{t('catalogue.stockOnHand', { n: stockOnHand })}</Tag>
      ) : (
        <Tag color="red">{t('catalogue.outOfStock')}</Tag>
      )}
      {pendingAssembly > 0 && (
        <Tag color="orange">{t('catalogue.assembling', { n: pendingAssembly })}</Tag>
      )}
      {etaStock > 0 && (
        <Tag color="blue">{t('catalogue.incoming', { n: etaStock })}</Tag>
      )}
    </Space>
  );
}

function VariantPrice({ variant }) {
  return (
    <div style={{ lineHeight: 1.6 }}>
      <Text strong>{formatRM(variant.sellingPrice)}</Text>
      {variant.rrp && variant.rrp > variant.sellingPrice && (
        <Text
          delete
          type="secondary"
          style={{ marginLeft: 8, fontSize: 12 }}
        >
          {formatRM(variant.rrp)}
        </Text>
      )}
      {variant.discount && (
        <Tag color="red" style={{ marginLeft: 8 }}>
          -{formatRM(variant.discount.amount)}
        </Tag>
      )}
    </div>
  );
}

function ProductCard({ product, onClick, canViewBranchTier, t }) {
  const totalStock = product.variants?.reduce(
    (sum, v) => sum + (v.inventory?.stockOnHand || 0),
    0
  );

  // Customer price = defaultPrice (always shown to everyone).
  const customerPrices = product.variants?.map((v) => v.defaultPrice).filter((p) => p != null) || [];
  const minPrice = customerPrices.length > 0 ? Math.min(...customerPrices) : 0;
  const maxPrice = customerPrices.length > 0 ? Math.max(...customerPrices) : 0;

  // RRP range — struck-through next to customer price.
  const rrps = product.variants?.map((v) => v.rrp).filter((p) => p != null) || [];
  const minRrp = rrps.length > 0 ? Math.min(...rrps) : null;
  const maxRrp = rrps.length > 0 ? Math.max(...rrps) : null;
  const showRrpSlash = minRrp != null && minRrp > minPrice;

  // Branch tier pricing (cost) — only for non-branch-sales, optionally masked by page-level toggle.
  const tierPrices = product.variants?.map((v) => v.sellingPrice).filter((p) => p != null) || [];
  const minTier = tierPrices.length > 0 ? Math.min(...tierPrices) : 0;
  const maxTier = tierPrices.length > 0 ? Math.max(...tierPrices) : 0;
  const tierLabel = minTier === maxTier ? formatRM(minTier) : `${formatRM(minTier)} – ${formatRM(maxTier)}`;

  return (
    <Card
      hoverable
      onClick={() => onClick(product.id)}
      style={{ height: '100%' }}
      styles={{ body: { padding: 16 } }}
    >
      {/* Product image placeholder */}
      <div
        style={{
          height: 140,
          background: '#F5F5F5',
          borderRadius: 6,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          marginBottom: 12,
          overflow: 'hidden',
        }}
      >
        {product.images?.length > 0 ? (
          <img
            src={product.images[0]}
            alt={product.name}
            style={{ maxHeight: '100%', maxWidth: '100%', objectFit: 'contain' }}
          />
        ) : (
          <ShoppingOutlined style={{ fontSize: 40, color: '#BFBFBF' }} />
        )}
      </div>

      {/* Category tag */}
      {product.category && (
        <Tag style={{ marginBottom: 8 }}>{product.category.name}</Tag>
      )}
      {product.isRepairItem && (
        <Tag color="volcano" style={{ marginBottom: 8 }}>{t('catalogue.repairPart')}</Tag>
      )}

      {/* Product name */}
      <Title level={5} style={{ margin: '0 0 4px', fontSize: 15 }}>
        {product.name}
      </Title>

      {/* Customer price (always shown) */}
      <div style={{ display: 'flex', alignItems: 'baseline', flexWrap: 'wrap', gap: 8 }}>
        <Text strong style={{ fontSize: 16 }}>
          {minPrice === maxPrice ? formatRM(minPrice) : `${formatRM(minPrice)} – ${formatRM(maxPrice)}`}
        </Text>
        {showRrpSlash && (
          <Text delete type="secondary" style={{ fontSize: 12 }}>
            {minRrp === maxRrp ? formatRM(minRrp) : `${formatRM(minRrp)} – ${formatRM(maxRrp)}`}
          </Text>
        )}
      </div>

      {/* Branch tier (cost) price — only for users with branch_pricing permission */}
      {canViewBranchTier ? (
        <div style={{ marginBottom: 8, marginTop: 2 }}>
          <Text type="secondary" style={{ fontSize: 12 }}>
            {t('catalogue.branchPrice')}:&nbsp;
            <Text style={{ fontSize: 12, color: '#0B3D91', fontWeight: 600 }}>
              {tierLabel}
            </Text>
          </Text>
        </div>
      ) : (
        <div style={{ marginBottom: 8 }} />
      )}

      {/* Variants count + stock summary */}
      <Space size={4} wrap>
        <Tag>{t('catalogue.variantsCount', { n: product.variants?.length || 0 })}</Tag>
        {totalStock > 0 ? (
          <Tag color="green">{t('catalogue.totalStock', { n: totalStock })}</Tag>
        ) : (
          <Tag color="red">{t('catalogue.outOfStock')}</Tag>
        )}
        {product.variants?.some((v) => v.discount) && (
          <Tag color="red">{t('catalogue.promo')}</Tag>
        )}
      </Space>
    </Card>
  );
}

export default function CataloguePage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const canViewBranchTier = hasPermission(user, 'orders.branch_pricing');
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(false);
  const [pagination, setPagination] = useState({ page: 1, limit: 20, totalItems: 0 });
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState(null);

  const fetchProducts = useCallback(
    async (params = {}) => {
      setLoading(true);
      try {
        const result = await getProducts({
          search: params.search ?? search,
          categoryId: params.categoryId ?? selectedCategory,
          page: params.page ?? pagination.page,
          limit: pagination.limit,
        });
        setProducts(result.products || []);
        if (result.pagination) {
          setPagination((prev) => ({ ...prev, ...result.pagination }));
        }
      } catch (err) {
        message.error(getErrorMessage(err, t('catalogue.loadFailed')));
      } finally {
        setLoading(false);
      }
    },
    [search, selectedCategory, pagination.page, pagination.limit, t]
  );

  useEffect(() => {
    getCategories()
      .then(setCategories)
      .catch(() => {});
  }, []);

  useEffect(() => {
    fetchProducts();
  }, [fetchProducts]);

  const handleSearch = (value) => {
    setSearch(value);
    setPagination((prev) => ({ ...prev, page: 1 }));
  };

  const handleCategoryChange = (value) => {
    setSelectedCategory(value || null);
    setPagination((prev) => ({ ...prev, page: 1 }));
  };

  const handlePageChange = (page) => {
    setPagination((prev) => ({ ...prev, page }));
  };

  const handleProductClick = (productId) => {
    navigate(`/catalogue/${productId}`);
  };

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <Title level={3} style={{ margin: 0 }}>
          {t('catalogue.title')}
        </Title>
      </div>

      {/* Filters */}
      <Row gutter={[12, 12]} style={{ marginBottom: 20 }}>
        <Col xs={24} sm={12} md={8}>
          <Input.Search
            placeholder={t('catalogue.searchPlaceholder')}
            prefix={<SearchOutlined />}
            allowClear
            onSearch={handleSearch}
            onChange={(e) => !e.target.value && handleSearch('')}
            style={{ width: '100%' }}
          />
        </Col>
        <Col xs={24} sm={12} md={6}>
          <Select
            placeholder={t('catalogue.allCategories')}
            allowClear
            onChange={handleCategoryChange}
            style={{ width: '100%' }}
            options={categories.map((c) => ({
              value: c.id,
              label: c.name,
            }))}
          />
        </Col>
      </Row>

      {/* Product Grid */}
      {loading ? (
        <div style={{ textAlign: 'center', padding: 60 }}>
          <Spin size="large" />
        </div>
      ) : products.length === 0 ? (
        <Empty
          image={<InboxOutlined style={{ fontSize: 48, color: '#BFBFBF' }} />}
          description={t('catalogue.noProductsFound')}
        />
      ) : (
        <>
          <Row gutter={[16, 16]}>
            {products.map((product) => (
              <Col xs={24} sm={12} md={8} lg={6} key={product.id}>
                <ProductCard
                  product={product}
                  onClick={handleProductClick}
                  canViewBranchTier={canViewBranchTier}
                  t={t}
                />
              </Col>
            ))}
          </Row>

          {pagination.totalItems > pagination.limit && (
            <div style={{ textAlign: 'center', marginTop: 24 }}>
              <Pagination
                current={pagination.page}
                total={pagination.totalItems}
                pageSize={pagination.limit}
                onChange={handlePageChange}
                showTotal={(total) => t('common.totalItems', { count: total })}
              />
            </div>
          )}
        </>
      )}

    </div>
  );
}
