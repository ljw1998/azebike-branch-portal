import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Typography, Button, Space, Tag, Card, Table, Spin, Image, Row, Col, Modal, Radio, message,
} from 'antd';
import {
  ArrowLeftOutlined, ShoppingCartOutlined, InboxOutlined,
} from '@ant-design/icons';
import dayjs from 'dayjs';
import { useTranslation } from 'react-i18next';
import { getProduct, getStockDetails } from '../api/catalogue';
import { getErrorMessage } from '../utils/apiHelpers';
import { useAuth } from '../context/AuthContext';
import { hasPermission } from '../utils/permissions';

const { Title, Text, Paragraph } = Typography;

function formatRM(v) {
  return `RM ${Number(v).toLocaleString('en-MY', { minimumFractionDigits: 2 })}`;
}

const STOCK_TYPE_LABELS = {
  stocked_assembly: 'Assembled Vehicle',
  stocked_direct: 'Direct Stock',
  non_stock: 'Non-stock (Service/Fee)',
};

export default function ProductDetailPage() {
  const { t } = useTranslation();
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [product, setProduct] = useState(null);
  const [loading, setLoading] = useState(true);
  const [selectedImage, setSelectedImage] = useState(0);
  const [previewVisible, setPreviewVisible] = useState(false);
  const [stockDetails, setStockDetails] = useState({});
  const [soModalOpen, setSoModalOpen] = useState(false);
  const [soVariantId, setSoVariantId] = useState(null);
  const [orderType, setOrderType] = useState('customer_purchase');

  // Visibility of branch tier (cost) pricing is controlled by the
  // `orders.branch_pricing` permission. Roles without it never see the toggle
  // and never see the branch tier price column / banner.
  const canViewBranchTier = hasPermission(user, 'orders.branch_pricing');
  // Whether the user can create branch_purchase orders. If not, the order-type
  // picker modal is skipped entirely and we go straight to a customer purchase.
  const canCreateBranchPurchase = hasPermission(user, 'orders.create_branch_purchase');

  useEffect(() => {
    setLoading(true);
    getProduct(id)
      .then((prod) => {
        setProduct(prod);
        // Fetch stock movement details for variants with pending assembly or ETA
        const expandableIds = (prod.variants || [])
          .filter((v) => v.inventory && (v.inventory.pendingAssembly > 0 || v.inventory.etaStock > 0))
          .map((v) => v.id);
        if (expandableIds.length > 0) {
          getStockDetails(expandableIds)
            .then(setStockDetails)
            .catch(() => {});
        }
      })
      .catch((err) => {
        message.error(getErrorMessage(err, t('catalogue.loadProductFailed')));
        navigate('/catalogue');
      })
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) {
    return <div style={{ textAlign: 'center', padding: 80 }}><Spin size="large" /></div>;
  }

  if (!product) return null;

  const images = product.images?.length > 0 ? product.images : [];

  const tierPrices = product.variants?.map((v) => v.sellingPrice).filter((p) => p != null) || [];
  const minTierPrice = tierPrices.length > 0 ? Math.min(...tierPrices) : 0;
  const maxTierPrice = tierPrices.length > 0 ? Math.max(...tierPrices) : 0;

  // Customer-facing "Total Price" — uses defaultPrice (the actual number) with rrp struck through.
  const totalPrices = product.variants?.map((v) => v.defaultPrice).filter((p) => p != null) || [];
  const minTotalPrice = totalPrices.length > 0 ? Math.min(...totalPrices) : null;
  const maxTotalPrice = totalPrices.length > 0 ? Math.max(...totalPrices) : null;

  const rrps = product.variants?.map((v) => v.rrp).filter((p) => p != null) || [];
  const minRrp = rrps.length > 0 ? Math.min(...rrps) : null;
  const maxRrp = rrps.length > 0 ? Math.max(...rrps) : null;
  const showRrpSlash = minRrp != null && minTotalPrice != null && minRrp > minTotalPrice;

  const hasDiscount = product.variants?.some((v) => v.discount);

  const handleCreateSO = () => {
    setSoModalOpen(false);
    navigate(`/orders/new?type=${orderType}&variantId=${soVariantId}`);
  };

  const openSoModal = (variantId) => {
    // Users without branch-purchase permission can only create customer purchases —
    // skip the type-picker modal and go straight to a customer purchase order.
    if (!canCreateBranchPurchase) {
      navigate(`/orders/new?type=customer_purchase&variantId=${variantId}`);
      return;
    }
    setSoVariantId(variantId);
    setOrderType('customer_purchase');
    setSoModalOpen(true);
  };

  // Check if a variant can create SO (has stock or incoming stock)
  const canCreateSO = (variant) => {
    if (product.stockType === 'non_stock') return true;
    if (!variant.inventory) return false;
    const { stockOnHand, pendingAssembly, etaStock } = variant.inventory;
    return stockOnHand > 0 || pendingAssembly > 0 || etaStock > 0;
  };

  // Check if variant has expandable details
  const isExpandable = (variant) => {
    if (!variant.inventory) return false;
    return variant.inventory.pendingAssembly > 0 || variant.inventory.etaStock > 0;
  };

  const showBranchTierColumn = canViewBranchTier;

  const variantColumns = [
    { title: t('catalogue.variantLabel'), dataIndex: 'variantName', key: 'name' },
    { title: t('common.sku'), dataIndex: 'skuCode', key: 'sku', width: 130 },
    {
      title: t('catalogue.totalPrice'), key: 'totalPrice', width: 200,
      render: (_, v) => (
        v.defaultPrice != null ? (
          <Space size={6} wrap>
            <Text strong>{formatRM(v.defaultPrice)}</Text>
            {v.rrp != null && v.rrp > v.defaultPrice && (
              <Text delete type="secondary" style={{ fontSize: 12 }}>{formatRM(v.rrp)}</Text>
            )}
          </Space>
        ) : <Text type="secondary">—</Text>
      ),
    },
    ...(showBranchTierColumn ? [{
      title: t('catalogue.branchTierPrice'), key: 'branchTierPrice', width: 200,
      render: (_, v) => (
        <div>
          <Text strong>{formatRM(v.sellingPrice)}</Text>
          {v.discount && (
            <Tag color="red" style={{ marginLeft: 8 }}>-{formatRM(v.discount.amount)}</Tag>
          )}
        </div>
      ),
    }] : []),
    {
      title: t('common.stock'), key: 'stock', width: 220,
      render: (_, v) => {
        if (product.stockType === 'non_stock') return <Tag>{t('catalogue.nonStock')}</Tag>;
        if (!v.inventory) return <Tag>—</Tag>;
        const { stockOnHand, pendingAssembly, etaStock } = v.inventory;
        return (
          <Space size={4} wrap>
            {stockOnHand > 0 ? <Tag color="green">{t('catalogue.stockOnHand', { n: stockOnHand })}</Tag> : <Tag color="red">{t('catalogue.outOfStock')}</Tag>}
            {pendingAssembly > 0 && <Tag color="orange">{t('catalogue.assembling', { n: pendingAssembly })}</Tag>}
            {etaStock > 0 && <Tag color="blue">{t('catalogue.incoming', { n: etaStock })}</Tag>}
          </Space>
        );
      },
    },
    {
      title: '', key: 'actions', width: 140, align: 'right',
      render: (_, v) => (
        <Button
          type="primary"
          size="small"
          icon={<ShoppingCartOutlined />}
          disabled={!canCreateSO(v)}
          onClick={() => openSoModal(v.id)}
        >
          {t('catalogue.createSO')}
        </Button>
      ),
    },
  ];

  // Expanded row: ETA shipment records + assembling summary
  const expandedRowRender = (variant) => {
    const etaRecords = (stockDetails[variant.id] || []).map((r, i) => ({
      ...r, key: `eta-${i}`, type: 'eta',
    }));

    // Add assembling as a single summary row from the inventory aggregate
    const assemblingRows = variant.inventory?.pendingAssembly > 0
      ? [{ key: 'assembling', type: 'assembling', quantity: variant.inventory.pendingAssembly }]
      : [];

    const rows = [...assemblingRows, ...etaRecords];

    if (rows.length === 0) {
      return <Text type="secondary" style={{ padding: 8, display: 'block' }}>{t('catalogue.noStockDetails')}</Text>;
    }

    return (
      <Table
        dataSource={rows}
        rowKey="key"
        size="small"
        pagination={false}
        style={{ margin: '0 0 0 32px' }}
        columns={[
          {
            title: t('catalogue.stockDetailsType'), key: 'type', width: 130,
            render: (_, r) => (
              <Tag color={r.type === 'eta' ? 'blue' : 'orange'}>
                {r.type === 'eta' ? t('catalogue.incomingEta') : t('catalogue.assembling', { n: '' }).trim()}
              </Tag>
            ),
          },
          { title: t('common.qty'), dataIndex: 'quantity', key: 'qty', width: 80, align: 'center' },
          {
            title: t('catalogue.etaDate'), key: 'eta', width: 130,
            render: (_, r) => r.etaDate ? dayjs(r.etaDate).format('DD MMM YYYY') : '—',
          },
          {
            title: t('common.notes'), key: 'notes', ellipsis: true,
            render: (_, r) => r.notes || (r.type === 'assembling' ? t('catalogue.unitsPendingAssembly') : '—'),
          },
          {
            title: t('catalogue.loggedAt'), key: 'logged', width: 140,
            render: (_, r) => r.createdAt ? dayjs(r.createdAt).format('DD MMM YYYY HH:mm') : '—',
          },
        ]}
      />
    );
  };

  return (
    <div>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
        <Button icon={<ArrowLeftOutlined />} onClick={() => navigate('/catalogue')}>{t('common.back')}</Button>
      </div>

      {/* Main content: image + info */}
      <Row gutter={32}>
        {/* Left: Image gallery */}
        <Col xs={24} md={12} lg={10}>
          <Card styles={{ body: { padding: 0 } }} style={{ marginBottom: 16 }}>
            {/* Main image */}
            <div
              style={{
                width: '100%',
                aspectRatio: '1',
                background: '#F5F5F5',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: images.length > 0 ? 'pointer' : 'default',
                overflow: 'hidden',
                borderRadius: '8px 8px 0 0',
              }}
              onClick={() => images.length > 0 && setPreviewVisible(true)}
            >
              {images.length > 0 ? (
                <img
                  src={images[selectedImage]}
                  alt={product.name}
                  style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                />
              ) : (
                <InboxOutlined style={{ fontSize: 64, color: '#D9D9D9' }} />
              )}
            </div>

            {/* Thumbnail carousel */}
            {images.length > 1 && (
              <div style={{ padding: '12px 16px', display: 'flex', gap: 8, overflowX: 'auto' }}>
                {images.map((img, i) => (
                  <div
                    key={i}
                    onClick={() => setSelectedImage(i)}
                    style={{
                      width: 64,
                      height: 64,
                      minWidth: 64,
                      borderRadius: 6,
                      overflow: 'hidden',
                      border: i === selectedImage ? '2px solid #1677ff' : '2px solid transparent',
                      cursor: 'pointer',
                      background: '#F5F5F5',
                    }}
                  >
                    <img src={img} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  </div>
                ))}
              </div>
            )}
          </Card>

          {/* Hidden Image.PreviewGroup for lightbox */}
          <div style={{ display: 'none' }}>
            <Image.PreviewGroup
              preview={{
                visible: previewVisible,
                onVisibleChange: setPreviewVisible,
                current: selectedImage,
                onChange: (i) => setSelectedImage(i),
              }}
            >
              {images.map((img, i) => (
                <Image key={i} src={img} />
              ))}
            </Image.PreviewGroup>
          </div>
        </Col>

        {/* Right: Product info */}
        <Col xs={24} md={12} lg={14}>
          {/* Product title + tags */}
          <Title level={3} style={{ margin: '0 0 8px', lineHeight: 1.3 }}>{product.name}</Title>
          <Space size={6} wrap style={{ marginBottom: 16 }}>
            {product.category && <Tag color="blue">{product.category.name}</Tag>}
            {product.isRepairItem && <Tag color="volcano">{t('catalogue.repairPart')}</Tag>}
            <Tag>{STOCK_TYPE_LABELS[product.stockType] || product.stockType}</Tag>
          </Space>

          {/* Customer Price banner — teal */}
          <div style={{
            padding: '16px 20px',
            background: 'linear-gradient(135deg, #E6F7F5 0%, #F0FDFB 100%)',
            border: '1px solid #B5E0DB',
            borderRadius: 8,
            marginBottom: 12,
          }}>
            <div style={{ display: 'flex', alignItems: 'baseline', flexWrap: 'wrap', gap: 12 }}>
              <Text style={{ fontSize: 28, fontWeight: 700, color: '#0F766E', lineHeight: 1 }}>
                {minTotalPrice == null
                  ? '—'
                  : (minTotalPrice === maxTotalPrice
                    ? formatRM(minTotalPrice)
                    : `${formatRM(minTotalPrice)} - ${formatRM(maxTotalPrice)}`)}
              </Text>
              {showRrpSlash && (
                <Text delete type="secondary" style={{ fontSize: 16 }}>
                  {minRrp === maxRrp ? formatRM(minRrp) : `${formatRM(minRrp)} - ${formatRM(maxRrp)}`}
                </Text>
              )}
            </div>
            <div style={{ marginTop: 4 }}>
              <Text style={{ fontSize: 12, color: '#0F766E', fontWeight: 500, textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                {t('catalogue.totalPrice')}
              </Text>
            </div>
          </div>

          {/* Branch Tier Price banner — darker blue */}
          {showBranchTierColumn && (
            <div style={{
              padding: '14px 20px',
              background: 'linear-gradient(135deg, #E6F0FA 0%, #EEF4FB 100%)',
              border: '1px solid #A6C4E6',
              borderRadius: 8,
              marginBottom: 20,
            }}>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 12, flexWrap: 'wrap' }}>
                <Text style={{ fontSize: 20, fontWeight: 700, color: '#0B3D91', lineHeight: 1 }}>
                  {minTierPrice === maxTierPrice ? formatRM(minTierPrice) : `${formatRM(minTierPrice)} - ${formatRM(maxTierPrice)}`}
                </Text>
                {hasDiscount && (
                  <Tag color="geekblue" style={{ verticalAlign: 'middle' }}>{t('catalogue.promo')}</Tag>
                )}
              </div>
              <div style={{ marginTop: 4 }}>
                <Text style={{ fontSize: 12, color: '#0B3D91', fontWeight: 500, textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                  {t('catalogue.branchTierPrice')}
                </Text>
              </div>
            </div>
          )}

          {/* Description section */}
          {product.description && (
            <div style={{
              border: '1px solid #F0F0F0',
              borderRadius: 8,
              padding: '14px 16px',
              background: '#FFFFFF',
            }}>
              <Text strong style={{ fontSize: 14, display: 'block', marginBottom: 8 }}>{t('catalogue.productDescription')}</Text>
              <Paragraph style={{ margin: 0, color: '#595959', lineHeight: 1.8, whiteSpace: 'pre-wrap' }}>
                {product.description}
              </Paragraph>
            </div>
          )}
        </Col>
      </Row>

      {/* Variants table with expandable rows */}
      <Card title={`${t('catalogue.variants')} (${product.variants?.length || 0})`} size="small" style={{ marginTop: 16 }}>
        <Table
          dataSource={product.variants || []}
          rowKey="id"
          size="small"
          pagination={false}
          columns={variantColumns}
          expandable={{
            expandedRowRender,
            rowExpandable: (record) => isExpandable(record),
          }}
        />
      </Card>

      {/* Create SO modal — choose order type */}
      <Modal
        title={t('catalogue.createSalesOrder')}
        open={soModalOpen}
        onCancel={() => setSoModalOpen(false)}
        onOk={handleCreateSO}
        okText={t('catalogue.continue')}
        cancelText={t('common.cancel')}
      >
        <p style={{ marginBottom: 16 }}>{t('catalogue.selectOrderType')}</p>
        <Radio.Group value={orderType} onChange={(e) => setOrderType(e.target.value)}>
          <Space direction="vertical">
            <Radio value="customer_purchase">{t('catalogue.customerPurchaseDescription')}</Radio>
            <Radio value="branch_purchase">{t('catalogue.branchPurchaseDescription')}</Radio>
          </Space>
        </Radio.Group>
      </Modal>
    </div>
  );
}
