import { useState, useEffect, useCallback, useRef } from 'react';
import {
  Form, Input, Select, Switch, Button, Space, Row, Col, Typography, Spin, message, Tag, Divider, Card,
} from 'antd';
import {
  PlusOutlined, PhoneOutlined, CloseCircleFilled, ShoppingCartOutlined,
  UserOutlined, InfoCircleOutlined, CameraOutlined,
} from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { customersApi } from '../../api/customers_v2';
import { branchesApi } from '../../api/branches';
import { createCustomer } from '../../api/customers';
import { getSalesChannels } from '../../api/walkins';
import { getProducts } from '../../api/catalogue';
import AddressPicker from '../../components/common/AddressPicker';
import { Upload, Image } from 'antd';
import { hasPermission } from '../../utils/permissions';
import { getErrorMessage } from '../../utils/apiHelpers';

const { Text } = Typography;
const CUSTOMER_PAGE_SIZE = 20;

/**
 * Stage 1 — Customer & Delivery context for Purchase Order wizard.
 *
 * Props:
 *   form           — AntD form instance (shared across wizard)
 *   user           — current user object
 *   isEditMode     — boolean
 *   initialData    — loaded order data (for edit mode)
 *   onNext         — () => void — called when stage validates OK
 */
export default function CustomerStage({ form, user, isEditMode, initialData, walkinPrefill, onCustomerChange, onNext }) {
  const { t } = useTranslation();
  const canCreateBranchPurchase = hasPermission(user, 'orders.create_branch_purchase');
  const watchedOrderType = Form.useWatch('order_type', form);
  const isBranchPurchase = watchedOrderType === 'branch_purchase';
  const [customers, setCustomers] = useState([]);
  const [customerPage, setCustomerPage] = useState(1);
  const [customerHasMore, setCustomerHasMore] = useState(true);
  const [customerLoading, setCustomerLoading] = useState(false);
  const [customerSearch, setCustomerSearch] = useState('');
  const customerSearchTimer = useRef(null);
  const [branchCustomerIds, setBranchCustomerIds] = useState(new Set());
  const [selectedBranchData, setSelectedBranchData] = useState(null);
  const [selectedCustomerData, setSelectedCustomerData] = useState(null);
  const [showNewCustomer, setShowNewCustomer] = useState(false);
  const [newCustomerForm] = Form.useForm();
  const [creatingCustomer, setCreatingCustomer] = useState(false);

  // Walk-in log inline
  const [logWalkin, setLogWalkin] = useState(false);
  const [salesChannels, setSalesChannels] = useState([]);
  const [testDriveProducts, setTestDriveProducts] = useState([]);
  const [walkinPhotoFiles, setWalkinPhotoFiles] = useState([]);

  // Branch staff for salesman dropdown
  const [branchStaff, setBranchStaff] = useState([]);
  const [customerSelectOpen, setCustomerSelectOpen] = useState(false);

  // Fetch customers
  const fetchCustomers = useCallback(async ({ page = 1, search = '', reset = false } = {}) => {
    setCustomerLoading(true);
    try {
      const res = await customersApi.getCustomers({ page, limit: CUSTOMER_PAGE_SIZE, search });
      const list = res.data || [];
      if (reset) {
        setCustomers(list);
      } else {
        setCustomers((prev) => [...prev, ...list]);
      }
      setCustomerPage(page);
      setCustomerHasMore(list.length === CUSTOMER_PAGE_SIZE);
    } catch { /* ignore */ }
    finally { setCustomerLoading(false); }
  }, []);

  // Fetch branch-linked customer IDs
  const fetchBranchCustomerIds = useCallback(async () => {
    try {
      const res = await customersApi.getCustomers({ page: 1, limit: 500, linked_branch: true });
      setBranchCustomerIds(new Set((res.data || []).map((c) => c.id)));
    } catch { /* ignore */ }
  }, []);

  // Branch data
  const handleBranchLoad = useCallback(async () => {
    try {
      const branchId = localStorage.getItem('az_branch_selected_branch_id');
      if (!branchId) return;
      const res = await branchesApi.getBranch(branchId);
      const b = res.data || res;
      setSelectedBranchData(b);
    } catch { /* ignore */ }
  }, []);

  // Fetch sales channels + products for walk-in section
  const fetchWalkinLookups = useCallback(async () => {
    try {
      const [channelsData, productsRes] = await Promise.all([
        getSalesChannels(),
        getProducts({ limit: 200 }),
      ]);
      setSalesChannels(channelsData || []);
      setTestDriveProducts(productsRes.products || []);
    } catch { /* ignore */ }
  }, []);

  // Fetch branch staff for salesman dropdown
  const fetchBranchStaff = useCallback(async () => {
    try {
      const { getUsers } = await import('../../api/branchUsers');
      const res = await getUsers({ limit: 100, status: 'active' });
      const list = res.data || [];
      setBranchStaff(list.length > 0 ? list : [{ id: user?.id, full_name: user?.fullName || user?.email }]);
    } catch {
      if (user) setBranchStaff([{ id: user.id, full_name: user.fullName || user.email }]);
    }
  }, [user]);

  useEffect(() => {
    fetchCustomers({ page: 1, reset: true });
    fetchBranchCustomerIds();
    handleBranchLoad();
    fetchWalkinLookups();
    fetchBranchStaff();
    // Default salesman to current user
    if (user?.id) {
      form.setFieldsValue({ walkin_salesman_id: user.id });
    }

  }, [fetchCustomers, fetchBranchCustomerIds, handleBranchLoad, fetchWalkinLookups, fetchBranchStaff, user, form]);

  // Walk-in prefill — when navigating from walkin modal "+ Create New Purchase Order"
  useEffect(() => {
    if (!walkinPrefill) return;
    setLogWalkin(true);
    setShowNewCustomer(true);
    // Pre-fill walk-in form fields
    form.setFieldsValue({
      walkin_sales_channel_id: walkinPrefill.sales_channel_id || undefined,
      walkin_salesman_id: walkinPrefill.salesman_id || user?.id,
      walkin_test_drive_product_id: walkinPrefill.test_drive_product_id || undefined,
      walkin_notes: walkinPrefill.notes || '',
    });
    // Pre-fill new customer form with walk-in customer data
    setTimeout(() => {
      newCustomerForm.setFieldsValue({
        name: walkinPrefill.customer_name || '',
        phone: walkinPrefill.customer_phone || '',
      });
    }, 500);
    // Photos from walk-in prefill are not transferred (they'd need re-upload)
  }, [walkinPrefill, form, newCustomerForm, user]);

  // When order type switches to branch_purchase, auto-set customer to branch customer
  useEffect(() => {
    if (isBranchPurchase && selectedBranchData) {
      // Find the branch's linked customer
      const branchCustomer = customers.find((c) => branchCustomerIds.has(c.id));
      if (branchCustomer) {
        form.setFieldsValue({ customer_id: branchCustomer.id });
      }
    }
  }, [isBranchPurchase, selectedBranchData, customers, branchCustomerIds, form]);

  // Customer search
  const handleCustomerSearch = (value) => {
    setCustomerSearch(value);
    if (customerSearchTimer.current) clearTimeout(customerSearchTimer.current);
    customerSearchTimer.current = setTimeout(() => {
      fetchCustomers({ page: 1, search: value, reset: true });
    }, 400);
  };

  // Customer scroll pagination
  const handleCustomerScroll = (e) => {
    const { target } = e;
    if (target.scrollTop + target.offsetHeight >= target.scrollHeight - 20 && customerHasMore && !customerLoading) {
      fetchCustomers({ page: customerPage + 1, search: customerSearch });
    }
  };

  // When customer is selected, store full data + hide create section
  const handleCustomerSelect = (customerId) => {
    const c = customers.find((x) => x.id === customerId);
    setSelectedCustomerData(c || null);
    setShowNewCustomer(false);
    if (onCustomerChange) onCustomerChange(c || null);
  };


  // Inline create customer
  const handleCreateCustomer = async () => {
    try {
      const values = await newCustomerForm.validateFields();
      setCreatingCustomer(true);
      const res = await createCustomer(values);
      const newCust = res.data || res;
      message.success(t('customers.createSuccess'));
      setCustomers((prev) => [newCust, ...prev]);
      form.setFieldsValue({ customer_id: newCust.id });
      setSelectedCustomerData(newCust);
      setShowNewCustomer(false);
      newCustomerForm.resetFields();
      if (onCustomerChange) onCustomerChange(newCust);
    } catch (err) {
      if (err.errorFields) return;
      message.error(getErrorMessage(err));
    } finally {
      setCreatingCustomer(false);
    }
  };

  // Validate & proceed
  const handleNext = async () => {
    try {
      if (!isBranchPurchase && showNewCustomer) {
        message.error('Please create the customer first before proceeding');
        return;
      }
      await form.validateFields(['order_type', ...(!isBranchPurchase ? ['customer_id'] : [])]);
      onNext();
    } catch {
      message.error(t('common.required'));
    }
  };

  return (
    <Row gutter={24}>
      {/* LEFT — Order Type + Customer */}
      <Col xs={24} lg={14}>
        <Card title={<Space><ShoppingCartOutlined style={{ color: '#85c4bd' }} />{t('orders.orderType')} & {t('common.customer')}</Space>} size="small" style={{ marginBottom: 16 }}>
          <Text type="secondary" style={{ display: 'block', marginBottom: 12, fontSize: 12 }}>
            <InfoCircleOutlined style={{ marginRight: 4 }} />
            Select the order type and the customer for this purchase order.
          </Text>
          <Form.Item name="order_type" label={<Space size={4}><ShoppingCartOutlined />{t('orders.orderType')}</Space>} rules={[{ required: true }]} initialValue="customer_purchase">
            <Select disabled={!canCreateBranchPurchase} options={[
              { value: 'customer_purchase', label: t('orders.customerPurchase') },
              ...(canCreateBranchPurchase ? [{ value: 'branch_purchase', label: t('orders.branchPurchase') }] : []),
            ]} />
          </Form.Item>

          {!isBranchPurchase && (
            <>
              <Form.Item name="customer_id" label={<Space size={4}><UserOutlined />{t('common.customer')}</Space>} rules={[{ required: true, message: t('common.required') }]}>
                <Select
                  showSearch filterOption={false}
                  placeholder={t('common.selectPlaceholder')}
                  onSearch={handleCustomerSearch}
                  onPopupScroll={handleCustomerScroll}
                  onChange={handleCustomerSelect}
                  open={customerSelectOpen}
                  onDropdownVisibleChange={setCustomerSelectOpen}
                  notFoundContent={customerLoading ? <Spin size="small" /> : null}
                  loading={customerLoading}
                  dropdownRender={(menu) => (
                    <>
                      {menu}
                      <Divider style={{ margin: '8px 0' }} />
                      <Button type="link" icon={<PlusOutlined />}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => { setShowNewCustomer(true); setCustomerSelectOpen(false); }}
                        style={{ width: '100%', textAlign: 'left' }}>
                        {t('orders.inlineCreateCustomer')}
                      </Button>
                    </>
                  )}
                >
                  {customers.map((c) => (
                    <Select.Option key={c.id} value={c.id}>
                      <Space>
                        <Text strong>{c.name}</Text>
                        {c.phone && <Text type="secondary">{c.phone}</Text>}
                        {branchCustomerIds.has(c.id) && <Tag color="purple" style={{ fontSize: 10 }}>{t('common.branch')}</Tag>}
                      </Space>
                    </Select.Option>
                  ))}
                </Select>
              </Form.Item>

              {/* Selected customer info (read-only) */}
              {!showNewCustomer && selectedCustomerData && (
                <div style={{ background: '#f0fdfb', borderRadius: 8, padding: 16, marginBottom: 16, border: '1px solid #85c4bd' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
                    <div style={{ width: 36, height: 36, borderRadius: '50%', background: '#e6f7f5', color: '#0F766E', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16, fontWeight: 600 }}>
                      {(selectedCustomerData.name || 'C').charAt(0).toUpperCase()}
                    </div>
                    <div>
                      <Text strong style={{ fontSize: 14 }}>{selectedCustomerData.name}</Text>
                      {selectedCustomerData.phone && <Text type="secondary" style={{ marginLeft: 8 }}>{selectedCustomerData.phone}</Text>}
                    </div>
                  </div>
                  <Row gutter={16}>
                    {selectedCustomerData.email && (
                      <Col span={12}>
                        <Text type="secondary" style={{ fontSize: 11 }}>{t('common.email')}</Text>
                        <div style={{ fontSize: 13 }}>{selectedCustomerData.email}</div>
                      </Col>
                    )}
                    {selectedCustomerData.address && (
                      <Col span={12}>
                        <Text type="secondary" style={{ fontSize: 11 }}>{t('common.address')}</Text>
                        <div style={{ fontSize: 13 }}>{selectedCustomerData.address}</div>
                        {(selectedCustomerData.address_postcode || selectedCustomerData.address_city || selectedCustomerData.address_state) && (
                          <div style={{ fontSize: 12, color: '#595959' }}>
                            {[selectedCustomerData.address_postcode, selectedCustomerData.address_city, selectedCustomerData.address_state].filter(Boolean).join(', ')}
                          </div>
                        )}
                      </Col>
                    )}
                    {selectedCustomerData.id_number && (
                      <Col span={12} style={{ marginTop: 8 }}>
                        <Text type="secondary" style={{ fontSize: 11 }}>ID</Text>
                        <div style={{ fontSize: 13 }}>{selectedCustomerData.id_type?.toUpperCase()}: {selectedCustomerData.id_number}</div>
                      </Col>
                    )}
                  </Row>
                </div>
              )}

              {showNewCustomer && (
                <div style={{ background: '#fafafa', borderRadius: 8, padding: 16, marginBottom: 16, border: '1px solid #f0f0f0' }}>
                  <Text strong style={{ marginBottom: 12, display: 'block' }}>{t('orders.inlineCreateCustomer')}</Text>
                  <Form form={newCustomerForm} layout="vertical" size="small">
                    <Row gutter={12}>
                      <Col span={12}><Form.Item name="name" label={t('customers.customerName')} rules={[{ required: true }]}><Input /></Form.Item></Col>
                      <Col span={12}><Form.Item name="phone" label={t('common.phone')} rules={[{ required: true }]}><Input /></Form.Item></Col>
                    </Row>
                    <Form.Item name="email" label={t('common.email')}><Input /></Form.Item>
                    <AddressPicker form={newCustomerForm}
                      fieldNames={{ address: 'address', postcode: 'address_postcode', city: 'address_city', state: 'address_state', gps_lat: 'address_gps_lat', gps_lng: 'address_gps_lng' }}
                      label={t('common.address')} />
                    <Space>
                      <Button type="primary" onClick={handleCreateCustomer} loading={creatingCustomer}>{t('common.create')}</Button>
                      <Button onClick={() => { setShowNewCustomer(false); newCustomerForm.resetFields(); }}>{t('common.cancel')}</Button>
                    </Space>
                  </Form>
                </div>
              )}
            </>
          )}
        </Card>
      </Col>

      <Col xs={24} lg={10}>
        {!isBranchPurchase && (
          <Card
            title={<Space><PhoneOutlined style={{ color: '#85c4bd' }} />{t('orders.createWalkinLog')}</Space>}
            size="small" style={{ marginBottom: 16 }}
            extra={<Switch size="small" checked={logWalkin} onChange={setLogWalkin} />}
          >
            {!logWalkin ? (
              <Text type="secondary" style={{ fontSize: 12 }}>Toggle to log this transaction as a walk-in record for CRM tracking.</Text>
            ) : (
              <>
                <Form.Item name="walkin_sales_channel_id" label={t('walkins.salesChannel')}
                  rules={[{ required: logWalkin, message: t('walkins.channelRequired') }]}>
                  <Select placeholder={t('walkins.salesChannelPlaceholder')} options={salesChannels.map((c) => ({ value: c.id, label: c.name }))} />
                </Form.Item>
                <Form.Item name="walkin_salesman_id" label="Salesman" initialValue={user?.id}>
                  <Select showSearch optionFilterProp="label" options={branchStaff.map((s) => ({ value: s.id, label: s.full_name }))} />
                </Form.Item>
                <Form.Item name="walkin_test_drive_product_id" label={t('walkins.testDriveProduct')}>
                  <Select allowClear showSearch optionFilterProp="label"
                    placeholder={t('walkins.testDriveProductPlaceholder')}
                    options={testDriveProducts.map((p) => ({ value: p.id, label: p.name }))} />
                </Form.Item>
                <div style={{ marginBottom: 16 }}>
                  <div style={{ fontWeight: 500, marginBottom: 8 }}>{t('walkins.testDrivePhoto')}</div>
                  <Space size={16} wrap align="start">
                    {walkinPhotoFiles.map((file, idx) => {
                      const url = URL.createObjectURL(file);
                      return (
                        <div key={`wf-${idx}`} style={{ position: 'relative', display: 'inline-block', padding: 4 }}>
                          <Image src={url} width={80} height={80} style={{ objectFit: 'cover', borderRadius: 6 }} />
                          <CloseCircleFilled onClick={() => setWalkinPhotoFiles((prev) => prev.filter((_, i) => i !== idx))}
                            style={{ position: 'absolute', top: 2, right: 2, fontSize: 16, color: '#ff4d4f', background: '#fff', borderRadius: '50%', cursor: 'pointer', zIndex: 1 }} />
                        </div>
                      );
                    })}
                    {walkinPhotoFiles.length < 10 && (
                      <Upload multiple accept="image/jpeg,image/png,image/webp" showUploadList={false}
                        beforeUpload={(file) => { if (file.size > 5 * 1024 * 1024) { message.error('Max 5MB'); return Upload.LIST_IGNORE; } setWalkinPhotoFiles((prev) => [...prev, file]); return false; }}>
                        <div style={{ width: 80, height: 80, border: '1px dashed #d9d9d9', borderRadius: 6, background: '#fafafa', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: '#8c8c8c', transition: 'border-color 0.2s' }}
                          onMouseEnter={(e) => { e.currentTarget.style.borderColor = '#85c4bd'; e.currentTarget.style.color = '#85c4bd'; }}
                          onMouseLeave={(e) => { e.currentTarget.style.borderColor = '#d9d9d9'; e.currentTarget.style.color = '#8c8c8c'; }}>
                          <PlusOutlined style={{ fontSize: 18, marginBottom: 2 }} /><div style={{ fontSize: 11 }}>Add</div>
                        </div>
                      </Upload>
                    )}
                  </Space>
                </div>
                <Form.Item name="walkin_notes" label={t('common.notes')}>
                  <Input.TextArea rows={2} placeholder={t('common.notes')} />
                </Form.Item>
              </>
            )}
          </Card>
        )}
      </Col>

      {/* BOTTOM — Next */}
      <Col span={24}>
        <div style={{ textAlign: 'right', paddingTop: 16, borderTop: '1px solid #f0f0f0' }}>
          <Button type="primary" size="large" onClick={handleNext}>
            {t('orders.selectItemsStage')} →
          </Button>
        </div>
      </Col>
    </Row>
  );
}
