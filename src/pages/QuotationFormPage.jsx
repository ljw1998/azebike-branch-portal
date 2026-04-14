import { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  Card, Form, Input, Select, Button, Space, Typography, Row, Col, InputNumber,
  Switch, message, Spin, Divider,
} from 'antd';
import {
  ArrowLeftOutlined, PlusOutlined, DeleteOutlined, LinkOutlined,
} from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { quotationsApi } from '../api/quotations';
import { repairOrdersApi } from '../api/repairOrders';
import { getErrorMessage } from '../utils/apiHelpers';
import { CURRENCY } from '../utils/constants';
import PageHeader from '../components/common/PageHeader';

const { Text } = Typography;
const { TextArea } = Input;

const labelStyle = { color: '#8c8c8c', fontSize: 12, marginBottom: 2, textTransform: 'uppercase', letterSpacing: '0.5px' };
const fmt = (v) => `${CURRENCY.SYMBOL} ${Number(v || 0).toLocaleString('en-MY', { minimumFractionDigits: 2 })}`;

export default function QuotationFormPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const SOURCE_TYPE_OPTIONS = [
    { value: 'repair_order', label: t('quotations.repairOrder') },
  ];
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const isEditMode = !!id;

  const [form] = Form.useForm();
  const [submitting, setSubmitting] = useState(false);
  const [loading, setLoading] = useState(isEditMode);

  // Source
  const presetRepairOrderId = searchParams.get('repair_order_id');
  const [sourceType, setSourceType] = useState(presetRepairOrderId ? 'repair_order' : null);
  const [repairOrders, setRepairOrders] = useState([]);
  const [selectedRepairOrder, setSelectedRepairOrder] = useState(null);
  const [roLoading, setRoLoading] = useState(false);

  // Product variants
  const [variantOptions, setVariantOptions] = useState([]);
  const [variantMap, setVariantMap] = useState({});
  const [variantLoading, setVariantLoading] = useState(false);
  const [tierPriceMap, setTierPriceMap] = useState({});
  const tierPriceMapRef = useRef({});

  // Line items
  const [items, setItems] = useState([{ key: 0, product_variant_id: null, product_name: '', unit_price: 0, quantity: 1, is_miscellaneous: false }]);
  const [itemKeyCounter, setItemKeyCounter] = useState(1);

  // ── Fetch data ──────────────────────────────────────────────────────────────

  const fetchRepairOrders = useCallback(async (search = '') => {
    setRoLoading(true);
    try {
      const params = { limit: 50, needs_quotation: true };
      if (search) params.search = search;
      const res = await repairOrdersApi.getRepairOrders(params);
      setRepairOrders(res.data || []);
    } catch { /* silent */ } finally {
      setRoLoading(false);
    }
  }, []);

  const fetchVariants = useCallback(async (search = '') => {
    setVariantLoading(true);
    try {
      const { default: apiClient } = await import('../api/client');
      const res = await apiClient.get('/admin/products', {
        params: { search, is_repair_item: true, limit: 50 },
      });
      const products = res.data || [];
      const options = [];
      const map = {};
      for (const product of products) {
        for (const variant of (product.product_variants || [])) {
          options.push({
            value: variant.id,
            label: `${product.name} — ${variant.variant_name} (${variant.sku_code})`,
          });
          map[variant.id] = {
            product_name: `${product.name} — ${variant.variant_name}`,
            sku_code: variant.sku_code,
            default_price: variant.default_price,
          };
        }
      }
      setVariantOptions(options);
      setVariantMap(prev => ({ ...prev, ...map }));
    } catch { /* silent */ } finally {
      setVariantLoading(false);
    }
  }, []);

  const fetchTierPricing = useCallback(async (branchId) => {
    try {
      const { default: apiClient } = await import('../api/client');
      // Get all branch-as-customer records, find the one linked to this branch
      const custRes = await apiClient.get('/admin/customers/branch-customers');
      const allBranchCustomers = custRes.data || [];
      const branchCustomer = allBranchCustomers.find(c => c.linked_branch_id === branchId);
      if (!branchCustomer) {
        console.warn('No branch-as-customer found for branch:', branchId);
        return {};
      }
      if (!branchCustomer.tier_id) {
        console.warn('Branch customer has no tier_id:', branchCustomer.id);
        return {};
      }
      // Fetch tier pricing
      const tierRes = await apiClient.get(`/admin/pricing/by-tier/${branchCustomer.tier_id}`);
      const tierPrices = tierRes.data || [];
      const priceMap = {};
      for (const p of tierPrices) {
        priceMap[p.product_variant_id] = Number(p.price);
      }
      return priceMap;
    } catch (err) {
      console.error('Failed to fetch tier pricing:', err);
      return {};
    }
  }, []);

  // ── Load data ───────────────────────────────────────────────────────────────

  useEffect(() => {
    fetchVariants();
  }, [fetchVariants]);

  // Fetch repair orders when source type is repair_order
  useEffect(() => {
    if (sourceType === 'repair_order') {
      fetchRepairOrders();
    }
  }, [sourceType, fetchRepairOrders]);

  // Pre-select repair order from URL param
  useEffect(() => {
    if (presetRepairOrderId && repairOrders.length > 0) {
      const ro = repairOrders.find(r => r.id === presetRepairOrderId);
      if (ro) {
        setSelectedRepairOrder(ro);
        form.setFieldsValue({ source_type: 'repair_order', source_id: presetRepairOrderId });
        setSourceType('repair_order');
        fetchTierPricing(ro.branch_id).then(updateTierPriceMap);
      }
    }
  }, [presetRepairOrderId, repairOrders, form, fetchTierPricing]);

  // Load edit data
  useEffect(() => {
    if (!isEditMode) return;
    const loadEdit = async () => {
      try {
        const res = await quotationsApi.getQuotation(id);
        const q = res.data;

        // Only draft quotations can be edited
        if (q.status !== 'draft') {
          message.error(t('quotations.draftOnlyEditable'));
          navigate(`/quotations/${id}`);
          return;
        }

        setSourceType(q.source_type);
        form.setFieldsValue({ source_type: q.source_type, source_id: q.source_id, notes: q.notes });

        if (q.repair_order) {
          setSelectedRepairOrder(q.repair_order);
          const priceMap = await fetchTierPricing(q.repair_order.branch_id);
          updateTierPriceMap(priceMap);
        }

        const loadedItems = (q.items || []).map((item, idx) => ({
          key: idx,
          product_variant_id: item.product_variant_id,
          product_name: item.product_name,
          unit_price: Number(item.unit_price),
          quantity: item.quantity,
          is_miscellaneous: item.is_miscellaneous || false,
        }));
        setItems(loadedItems.length > 0 ? loadedItems : [{ key: 0, product_variant_id: null, product_name: '', unit_price: 0, quantity: 1, is_miscellaneous: false }]);
        setItemKeyCounter(loadedItems.length);
      } catch (error) {
        message.error(getErrorMessage(error, t('quotations.loadFailedOne')));
        navigate('/quotations');
      } finally {
        setLoading(false);
      }
    };
    loadEdit();
  }, [isEditMode, id, form, navigate, fetchTierPricing, t]);

  // Keep ref in sync
  const updateTierPriceMap = (map) => {
    setTierPriceMap(map);
    tierPriceMapRef.current = map;
  };

  // ── Handlers ────────────────────────────────────────────────────────────────

  const handleSourceTypeChange = (type) => {
    setSourceType(type);
    setSelectedRepairOrder(null);
    updateTierPriceMap({});
    form.setFieldValue('source_id', undefined);
  };

  const handleRepairOrderChange = async (roId) => {
    const ro = repairOrders.find(r => r.id === roId);
    setSelectedRepairOrder(ro || null);
    if (ro) {
      const priceMap = await fetchTierPricing(ro.branch_id);
      updateTierPriceMap(priceMap);
    } else {
      updateTierPriceMap({});
    }
  };

  const roSearchTimer = useRef(null);
  const handleRoSearch = (value) => {
    if (roSearchTimer.current) clearTimeout(roSearchTimer.current);
    roSearchTimer.current = setTimeout(() => fetchRepairOrders(value), 300);
  };

  const variantSearchTimer = useRef(null);
  const handleVariantSearch = (value) => {
    if (variantSearchTimer.current) clearTimeout(variantSearchTimer.current);
    variantSearchTimer.current = setTimeout(() => fetchVariants(value), 300);
  };

  const updateItem = (key, field, value) => {
    setItems(prev => prev.map(item => {
      if (item.key !== key) return item;
      const updated = { ...item, [field]: value };
      if (field === 'product_variant_id' && value) {
        const meta = variantMap[value];
        if (meta) {
          updated.product_name = meta.product_name;
          // Use tier price (from ref for freshness), fallback to default_price
          const currentTierMap = tierPriceMapRef.current;
          updated.unit_price = currentTierMap[value] !== undefined ? currentTierMap[value] : Number(meta.default_price || 0);
        }
      }
      if (field === 'is_miscellaneous' && value) {
        updated.product_variant_id = null;
      }
      return updated;
    }));
  };

  const addItem = () => {
    setItems(prev => [...prev, { key: itemKeyCounter, product_variant_id: null, product_name: '', unit_price: 0, quantity: 1, is_miscellaneous: false }]);
    setItemKeyCounter(prev => prev + 1);
  };

  const removeItem = (key) => {
    if (items.length <= 1) { message.warning(t('quotations.atLeastOneItemWarning')); return; }
    setItems(prev => prev.filter(i => i.key !== key));
  };

  const totalAmount = items.reduce((sum, item) => sum + (item.unit_price * item.quantity), 0);

  const handleSubmit = async () => {
    try {
      const values = await form.validateFields();

      if (items.length === 0) { message.error(t('quotations.atLeastOneItem')); return; }
      const emptyItems = items.filter(i => !i.product_name && !i.product_variant_id && !i.is_miscellaneous);
      if (emptyItems.length > 0) { message.error(t('quotations.allItemsNeedDescription')); return; }
      const zeroPrice = items.filter(i => !i.is_miscellaneous && (!i.unit_price || i.unit_price <= 0));
      if (zeroPrice.length > 0) { message.error(t('quotations.allItemsNeedPrice')); return; }

      setSubmitting(true);

      const payload = {
        source_type: values.source_type,
        source_id: values.source_id,
        notes: values.notes || null,
        items: items.map(item => ({
          product_variant_id: item.product_variant_id || null,
          product_name: item.product_name || 'Miscellaneous',
          unit_price: item.unit_price || 0,
          quantity: item.quantity || 1,
          is_miscellaneous: item.is_miscellaneous || false,
        })),
      };

      if (isEditMode) {
        await quotationsApi.updateQuotation(id, payload);
        message.success(t('quotations.updateSuccess'));
        navigate(`/quotations/${id}`);
      } else {
        const res = await quotationsApi.createQuotation(payload);
        message.success(t('quotations.createSuccess'));
        navigate(`/quotations/${res.data.id}`);
      }
    } catch (error) {
      if (error.errorFields) return;
      message.error(getErrorMessage(error, t('quotations.saveFailed')));
    } finally {
      setSubmitting(false);
    }
  };

  // ── Render ──────────────────────────────────────────────────────────────────

  if (loading) return <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: 400 }}><Spin size="large" /></div>;

  const isLocked = isEditMode || !!presetRepairOrderId;

  return (
    <div>
      <PageHeader
        title={
          <Space>
            <ArrowLeftOutlined onClick={() => navigate('/quotations')} style={{ cursor: 'pointer' }} />
            <span>{isEditMode ? t('quotations.editQuotation') : t('quotations.createQuotation')}</span>
          </Space>
        }
        extra={
          <Button type="primary" onClick={handleSubmit} loading={submitting}>
            {isEditMode ? t('common.saveChanges') : t('quotations.createQuotation')}
          </Button>
        }
      />

      {/* Quotation Document */}
      <Card style={{ marginTop: 16 }}>
        <Form form={form} layout="vertical" requiredMark={false}>
          {/* Header */}
          <Row gutter={[24, 16]}>
            <Col xs={24} md={12}>
              <h2 style={{ margin: 0, color: '#bfbfbf', letterSpacing: 1 }}>
                {isEditMode ? t('quotations.editQuotationUpper') : t('quotations.newQuotationUpper')}
              </h2>
            </Col>
            <Col xs={24} md={12} style={{ textAlign: 'right' }}>
              <div style={{ fontSize: 13, color: '#8c8c8c' }}>{t('quotations.autoGenerated')}</div>
            </Col>
          </Row>

          <Divider />

          {/* Source Section */}
          <Row gutter={[24, 16]}>
            <Col xs={24} sm={8}>
              <Form.Item
                name="source_type"
                label={<span style={labelStyle}>{t('quotations.sourceType')} *</span>}
                rules={[{ required: true, message: t('quotations.sourceTypeRequired') }]}
              >
                <Select
                  placeholder={t('quotations.sourceTypePlaceholder')}
                  options={SOURCE_TYPE_OPTIONS}
                  onChange={handleSourceTypeChange}
                  disabled={isLocked}
                />
              </Form.Item>
            </Col>
            {sourceType === 'repair_order' && (
              <Col xs={24} sm={16}>
                <Form.Item
                  name="source_id"
                  label={<span style={labelStyle}>{t('quotations.repairOrder')} *</span>}
                  rules={[{ required: true, message: t('quotations.repairOrderRequired') }]}
                >
                  <Select
                    placeholder={t('quotations.repairOrderPlaceholder')}
                    showSearch
                    disabled={isLocked}
                    onSearch={handleRoSearch}
                    onChange={handleRepairOrderChange}
                    loading={roLoading}
                    filterOption={false}
                    options={repairOrders
                      .filter(ro => ro.requires_quotation !== false)
                      .map(ro => ({
                        value: ro.id,
                        label: `${ro.repair_ref} — ${ro.branches?.name || 'Unknown'} — ${(ro.issue_description || '').slice(0, 50)}...`,
                      }))}
                  />
                </Form.Item>
              </Col>
            )}
          </Row>

          {/* Source info card */}
          {selectedRepairOrder && (
            <div style={{ background: '#fafafa', borderRadius: 6, padding: '12px 16px', marginBottom: 24 }}>
              <Row gutter={24}>
                <Col xs={24} sm={6}>
                  <div style={labelStyle}>{t('quotations.repairRef')}</div>
                  <Button
                    type="link"
                    icon={<LinkOutlined />}
                    style={{ padding: 0, height: 'auto' }}
                    onClick={() => window.open(`/repairs/${selectedRepairOrder.id}`, '_blank')}
                  >
                    {selectedRepairOrder.repair_ref}
                  </Button>
                </Col>
                <Col xs={24} sm={6}>
                  <div style={labelStyle}>{t('quotations.branchLabel')}</div>
                  <div>{selectedRepairOrder.branches?.name || '-'}</div>
                </Col>
                <Col xs={24} sm={6}>
                  <div style={labelStyle}>{t('quotations.customerLabel')}</div>
                  <div>{selectedRepairOrder.customers?.name || '-'}</div>
                </Col>
                <Col xs={24} sm={6}>
                  <div style={labelStyle}>{t('quotations.statusLabel')}</div>
                  <div>{t(`repairs.status.${selectedRepairOrder.status}`, { defaultValue: selectedRepairOrder.status })}</div>
                </Col>
              </Row>
            </div>
          )}

          {/* Notes */}
          <Form.Item name="notes" label={<span style={labelStyle}>{t('quotations.notesLabel')}</span>}>
            <TextArea rows={2} placeholder={t('quotations.notesPlaceholder')} />
          </Form.Item>

          <Divider />

          {/* Items — invoice-style custom table */}
          <div style={{ border: '1px solid #f0f0f0', borderRadius: 6, overflow: 'hidden' }}>
            {/* Table header */}
            <div style={{ display: 'flex', padding: '10px 16px', background: '#fafafa', borderBottom: '1px solid #f0f0f0', fontSize: 13, color: '#8c8c8c', fontWeight: 500, alignItems: 'center', gap: 8 }}>
              <div style={{ width: 50 }}>{t('quotations.misc')}</div>
              <div style={{ flex: 1 }}>{t('quotations.description')}</div>
              <div style={{ width: 80, textAlign: 'center' }}>{t('quotations.qty')}</div>
              <div style={{ width: 140, textAlign: 'center' }}>{t('quotations.unitPrice')}</div>
              <div style={{ width: 130, textAlign: 'right' }}>{t('quotations.subtotalCol')}</div>
              <div style={{ width: 40 }} />
            </div>

            {/* Item rows */}
            {items.map((item, idx) => (
              <div key={item.key} style={{ display: 'flex', padding: '10px 16px', borderBottom: idx < items.length - 1 ? '1px solid #f0f0f0' : 'none', alignItems: 'center', gap: 8 }}>
                <div style={{ width: 50 }}>
                  <Switch
                    size="small"
                    checked={item.is_miscellaneous}
                    onChange={(checked) => updateItem(item.key, 'is_miscellaneous', checked)}
                  />
                </div>
                <div style={{ flex: 1 }}>
                  {item.is_miscellaneous ? (
                    <Input
                      size="small"
                      placeholder={t('quotations.descriptionPlaceholder')}
                      value={item.product_name}
                      onChange={(e) => updateItem(item.key, 'product_name', e.target.value)}
                    />
                  ) : (
                    <Select
                      size="small"
                      placeholder={t('quotations.selectRepairItem')}
                      showSearch
                      allowClear
                      style={{ width: '100%' }}
                      value={item.product_variant_id}
                      onChange={(v) => updateItem(item.key, 'product_variant_id', v)}
                      onSearch={handleVariantSearch}
                      loading={variantLoading}
                      filterOption={false}
                      options={variantOptions}
                    />
                  )}
                </div>
                <div style={{ width: 80 }}>
                  <InputNumber
                    size="small"
                    min={1}
                    value={item.quantity}
                    onChange={(v) => updateItem(item.key, 'quantity', v || 1)}
                    style={{ width: '100%' }}
                  />
                </div>
                <div style={{ width: 140 }}>
                  <InputNumber
                    size="small"
                    min={0}
                    step={0.01}
                    value={item.unit_price}
                    onChange={(v) => updateItem(item.key, 'unit_price', v || 0)}
                    style={{ width: '100%' }}
                    formatter={(value) => `${value}`.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}
                    parser={(value) => value.replace(/,/g, '')}
                  />
                </div>
                <div style={{ width: 130, textAlign: 'right' }}>
                  <Text strong>{fmt(item.unit_price * item.quantity)}</Text>
                </div>
                <div style={{ width: 40, textAlign: 'center' }}>
                  <Button type="text" danger size="small" icon={<DeleteOutlined />} onClick={() => removeItem(item.key)} />
                </div>
              </div>
            ))}

            {/* Add item row */}
            <div style={{ padding: '10px 16px', borderTop: '1px solid #f0f0f0' }}>
              <Button type="dashed" icon={<PlusOutlined />} onClick={addItem} style={{ width: '100%' }}>
                {t('quotations.addItem')}
              </Button>
            </div>
          </div>

          {/* Totals — invoice style, right-aligned */}
          <div style={{ maxWidth: 400, marginLeft: 'auto', marginTop: 16 }}>
            <Row justify="end" style={{ padding: '4px 0' }}>
              <Col span={12}>{t('quotations.subtotalItems', { n: items.length })}</Col>
              <Col span={12} style={{ textAlign: 'right' }}>{fmt(totalAmount)}</Col>
            </Row>
            <Divider style={{ margin: '8px 0' }} />
            <Row justify="end" style={{ padding: '8px 0', background: '#fafafa', borderRadius: 4, paddingLeft: 12, paddingRight: 12 }}>
              <Col span={12}><Text strong style={{ fontSize: 16 }}>{t('quotations.total')}</Text></Col>
              <Col span={12} style={{ textAlign: 'right' }}><Text strong style={{ fontSize: 16 }}>{fmt(totalAmount)}</Text></Col>
            </Row>
          </div>
        </Form>
      </Card>
    </div>
  );
}
