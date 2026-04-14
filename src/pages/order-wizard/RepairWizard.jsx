import { useState, useEffect, useCallback } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Form, Button, Space, Modal, Card, message, Spin, Typography,
  Input, Select, Row, Col, Upload, Image, DatePicker, Switch, Divider,
} from 'antd';
import {
  ArrowLeftOutlined, PlusOutlined, CloseCircleFilled,
  UserOutlined, FileTextOutlined, CameraOutlined, EnvironmentOutlined,
  CalendarOutlined, ToolOutlined, CheckSquareOutlined, InfoCircleOutlined,
} from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { repairOrdersApi } from '../../api/repairOrders';
import { branchesApi } from '../../api/branches';
import { customersApi } from '../../api/customers_v2';
import { createCustomer } from '../../api/customers';
import { getErrorMessage } from '../../utils/apiHelpers';
import { useAuth } from '../../context/AuthContext';
import { useNavigationGuard } from '../../context/NavigationGuardContext';
import PageHeader from '../../components/common/PageHeader';
import AddressPicker from '../../components/common/AddressPicker';
import dayjs from 'dayjs';

const { Text } = Typography;
const CUSTOMER_PAGE_SIZE = 20;

const TIME_SLOTS = [
  { value: '09:00-11:00', label: '09:00 - 11:00' },
  { value: '11:00-13:00', label: '11:00 - 13:00' },
  { value: '13:00-15:00', label: '13:00 - 15:00' },
  { value: '15:00-17:00', label: '15:00 - 17:00' },
  { value: '17:00-19:00', label: '17:00 - 19:00' },
];

export default function RepairWizard() {
  const { t } = useTranslation();
  const { id: repairId } = useParams();
  const isEditMode = !!repairId;
  const navigate = useNavigate();
  const { user } = useAuth();

  const [form] = Form.useForm();
  const [submitting, setSubmitting] = useState(false);
  const [initialLoading, setInitialLoading] = useState(isEditMode);
  const [isDirty, setIsDirty] = useState(false);

  // Customer
  const [customers, setCustomers] = useState([]);
  const [customerLoading, setCustomerLoading] = useState(false);
  const [customerPage, setCustomerPage] = useState(1);
  const [customerHasMore, setCustomerHasMore] = useState(true);
  const [showNewCustomer, setShowNewCustomer] = useState(false);
  const [newCustomerForm] = Form.useForm();
  const [creatingCustomer, setCreatingCustomer] = useState(false);
  const [customerSelectOpen, setCustomerSelectOpen] = useState(false);

  // Photos
  const [photoFileList, setPhotoFileList] = useState([]);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewImage, setPreviewImage] = useState('');

  // Branch data
  const [branchData, setBranchData] = useState(null);
  const [selectedCustomerData, setSelectedCustomerData] = useState(null);

  const markDirty = () => { if (!isDirty) setIsDirty(true); };

  // Nav guard
  useEffect(() => {
    const handler = (e) => { if (isDirty) { e.preventDefault(); e.returnValue = ''; } };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [isDirty]);

  // In-app navigation guard (sidebar clicks etc.)
  const { setGuard, clearGuard } = useNavigationGuard();

  useEffect(() => {
    if (isDirty) {
      setGuard(() => new Promise((resolve) => {
        Modal.confirm({
          title: t('orders.unsavedChangesTitle'),
          content: t('orders.unsavedChangesContent'),
          okText: t('common.yes'),
          cancelText: t('common.cancel'),
          onOk: () => resolve(true),
          onCancel: () => resolve(false),
        });
      }));
    } else {
      clearGuard();
    }
    return () => clearGuard();
  }, [isDirty, setGuard, clearGuard, t]);

  const handleNavigateAway = useCallback(() => {
    if (isDirty) {
      Modal.confirm({
        title: t('orders.unsavedChangesTitle'), content: t('orders.unsavedChangesContent'),
        okText: t('common.yes'), cancelText: t('common.cancel'),
        onOk: () => navigate('/repairs'),
      });
    } else { navigate('/repairs'); }
  }, [isDirty, navigate, t]);

  // Fetch customers
  const fetchCustomers = useCallback(async ({ page = 1, search = '', reset = false } = {}) => {
    setCustomerLoading(true);
    try {
      const res = await customersApi.getCustomers({ page, limit: CUSTOMER_PAGE_SIZE, search });
      const list = res.data || [];
      if (reset) setCustomers(list); else setCustomers((prev) => [...prev, ...list]);
      setCustomerPage(page);
      setCustomerHasMore(list.length === CUSTOMER_PAGE_SIZE);
    } catch { /* ignore */ }
    finally { setCustomerLoading(false); }
  }, []);

  useEffect(() => {
    fetchCustomers({ page: 1, reset: true });
    const branchId = localStorage.getItem('az_branch_selected_branch_id');
    if (branchId) {
      branchesApi.getBranch(branchId).then((res) => {
        const b = res.data || res;
        setBranchData(b);
        form.setFieldsValue({ branch_id: branchId });
        // Default location to branch
        if (!isEditMode) {
          form.setFieldsValue({
            repair_location_type: 'branch',
            repair_location_address: b.address || '',
            repair_location_postcode: b.postcode || '',
            repair_location_city: b.city || '',
            repair_location_state: b.state || null,
            repair_location_gps_lat: b.gps_lat || null,
            repair_location_gps_lng: b.gps_lng || null,
          });
        }
      }).catch(() => {});
    }
  }, [fetchCustomers, form, isEditMode]);

  // Edit mode
  useEffect(() => {
    if (!isEditMode) return;
    const load = async () => {
      setInitialLoading(true);
      try {
        const res = await repairOrdersApi.getRepairOrder(repairId);
        const data = res.data;
        form.setFieldsValue({
          branch_id: data.branch_id, customer_id: data.customer_id,
          issue_description: data.issue_description,
          repair_location_type: data.repair_location_type,
          repair_location_address: data.repair_location_address,
          repair_location_postcode: data.repair_location_postcode,
          repair_location_city: data.repair_location_city,
          repair_location_state: data.repair_location_state,
          repair_location_gps_lat: data.repair_location_gps_lat,
          repair_location_gps_lng: data.repair_location_gps_lng,
          requires_quotation: data.requires_quotation,
          skip_quotation_reason: data.skip_quotation_reason,
          suggested_appointment_date: data.suggested_appointment_date ? dayjs(data.suggested_appointment_date) : null,
          suggested_appointment_time_slot: data.suggested_appointment_time_slot,
        });
        if (data.photos?.length > 0) {
          setPhotoFileList(data.photos.map((url, i) => ({ uid: `existing-${i}`, url, status: 'done', name: `photo-${i}` })));
        }
      } catch (err) {
        message.error(getErrorMessage(err, t('repairs.loadOneFailed')));
        navigate('/repairs');
      } finally { setInitialLoading(false); }
    };
    load();
  }, [repairId, isEditMode, form, navigate, t]);

  // Customer handlers
  const handleCustomerSelect = (id) => {
    const c = customers.find((x) => x.id === id);
    setSelectedCustomerData(c || null);
    setShowNewCustomer(false);
  };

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
    } catch (err) {
      if (err.errorFields) return;
      message.error(getErrorMessage(err));
    } finally { setCreatingCustomer(false); }
  };

  // Location auto-fill
  const handleLocationTypeChange = (val) => {
    if (val === 'branch' && branchData) {
      form.setFieldsValue({
        repair_location_address: branchData.address || '', repair_location_postcode: branchData.postcode || '',
        repair_location_city: branchData.city || '', repair_location_state: branchData.state || null,
        repair_location_gps_lat: branchData.gps_lat || null, repair_location_gps_lng: branchData.gps_lng || null,
      });
    } else if (val === 'customer_address' && selectedCustomerData) {
      form.setFieldsValue({
        repair_location_address: selectedCustomerData.address || '', repair_location_postcode: selectedCustomerData.address_postcode || '',
        repair_location_city: selectedCustomerData.address_city || '', repair_location_state: selectedCustomerData.address_state || null,
        repair_location_gps_lat: selectedCustomerData.address_gps_lat || null, repair_location_gps_lng: selectedCustomerData.address_gps_lng || null,
      });
    } else {
      form.setFieldsValue({
        repair_location_address: '', repair_location_postcode: '', repair_location_city: '',
        repair_location_state: null, repair_location_gps_lat: null, repair_location_gps_lng: null,
      });
    }
  };

  // Submit
  const handleSubmit = async () => {
    try {
      const values = await form.validateFields();
      if (!values.issue_description?.trim()) {
        message.error(t('repairs.issueDescriptionLabel') + ' is required');
        return;
      }
      const newFiles = photoFileList.filter((f) => f.originFileObj).map((f) => f.originFileObj);
      const existingUrls = photoFileList.filter((f) => !f.originFileObj).map((f) => f.url);

      const payload = {
        customer_id: values.customer_id || null,
        repair_location_type: values.repair_location_type || null,
        repair_location_address: values.repair_location_address || null,
        repair_location_postcode: values.repair_location_postcode || null,
        repair_location_city: values.repair_location_city || null,
        repair_location_state: values.repair_location_state || null,
        repair_location_gps_lat: values.repair_location_gps_lat ? parseFloat(values.repair_location_gps_lat) : null,
        repair_location_gps_lng: values.repair_location_gps_lng ? parseFloat(values.repair_location_gps_lng) : null,
        issue_description: values.issue_description.trim(),
        requires_quotation: values.requires_quotation !== undefined ? values.requires_quotation : true,
        skip_quotation_reason: values.skip_quotation_reason || null,
        suggested_appointment_date: values.suggested_appointment_date ? values.suggested_appointment_date.format('YYYY-MM-DD') : null,
        suggested_appointment_time_slot: values.suggested_appointment_time_slot || null,
        photos: existingUrls,
      };

      setSubmitting(true);
      if (isEditMode) {
        payload.existing_photos = existingUrls;
        await repairOrdersApi.updateRepairOrder(repairId, payload, newFiles);
        message.success(t('repairs.updateSuccess'));
      } else {
        await repairOrdersApi.createRepairOrder(payload, newFiles);
        message.success(t('repairs.createSuccess'));
      }
      setIsDirty(false);
      navigate('/repairs');
    } catch (err) {
      if (err.errorFields) return;
      message.error(getErrorMessage(err, 'Failed'));
    } finally { setSubmitting(false); }
  };

  if (initialLoading) {
    return <div style={{ textAlign: 'center', padding: 80 }}><Spin size="large" /></div>;
  }

  const watchedLocationType = Form.useWatch('repair_location_type', form);

  return (
    <div>
      <PageHeader
        title={
          <Space>
            <ArrowLeftOutlined onClick={handleNavigateAway} style={{ cursor: 'pointer' }} />
            <ToolOutlined style={{ color: '#85c4bd' }} />
            <span>{isEditMode ? t('repairs.editRepair') : t('repairs.createRepair')}</span>
          </Space>
        }
        extra={
          <Button type="primary" size="large" loading={submitting} onClick={handleSubmit}>
            {isEditMode ? t('common.update') : t('repairs.createRepair')}
          </Button>
        }
      />

      <Form form={form} layout="vertical" onValuesChange={markDirty}>
        <Row gutter={24}>
          {/* LEFT CARD — Customer + Issue + Photos */}
          <Col xs={24} lg={12}>
            <Card
              title={<Space><UserOutlined style={{ color: '#85c4bd' }} />{t('orders.selectCustomerStage')}</Space>}
              size="small" style={{ marginBottom: 16 }}
            >
              <Text type="secondary" style={{ display: 'block', marginBottom: 12, fontSize: 12 }}>
                <InfoCircleOutlined style={{ marginRight: 4 }} />
                Select the customer whose e-bike needs repair, or create a new customer record.
              </Text>
              <Form.Item name="customer_id" label={<Space size={4}><UserOutlined />{t('common.customer')}</Space>}>
                <Select
                  showSearch filterOption={false}
                  placeholder={t('common.selectPlaceholder')}
                  open={customerSelectOpen}
                  onDropdownVisibleChange={setCustomerSelectOpen}
                  onChange={handleCustomerSelect}
                  onPopupScroll={(e) => {
                    const { scrollTop, scrollHeight, clientHeight } = e.target;
                    if (scrollTop + clientHeight >= scrollHeight - 20 && customerHasMore && !customerLoading)
                      fetchCustomers({ page: customerPage + 1 });
                  }}
                  notFoundContent={customerLoading ? <Spin size="small" /> : null}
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
                      <Space><Text strong>{c.name}</Text>{c.phone && <Text type="secondary">{c.phone}</Text>}</Space>
                    </Select.Option>
                  ))}
                </Select>
              </Form.Item>

              {showNewCustomer && (
                <div style={{ background: '#fafafa', borderRadius: 8, padding: 16, marginBottom: 16, border: '1px solid #f0f0f0' }}>
                  <Text strong style={{ marginBottom: 12, display: 'block' }}>{t('orders.inlineCreateCustomer')}</Text>
                  <Form form={newCustomerForm} layout="vertical" size="small">
                    <Row gutter={12}>
                      <Col span={12}><Form.Item name="name" label={t('customers.customerName')} rules={[{ required: true }]}><Input /></Form.Item></Col>
                      <Col span={12}><Form.Item name="phone" label={t('common.phone')} rules={[{ required: true }]}><Input /></Form.Item></Col>
                    </Row>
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
            </Card>

            <Card
              title={<Space><FileTextOutlined style={{ color: '#85c4bd' }} />{t('repairs.issueDescriptionLabel')}</Space>}
              size="small" style={{ marginBottom: 16 }}
            >
              <Text type="secondary" style={{ display: 'block', marginBottom: 12, fontSize: 12 }}>
                <InfoCircleOutlined style={{ marginRight: 4 }} />
                Describe the issue in detail — what's broken, symptoms, when it started. The more detail, the faster the repair.
              </Text>
              <Form.Item name="issue_description" rules={[{ required: true }]} style={{ marginBottom: 12 }}>
                <Input.TextArea rows={4} placeholder="e.g. Battery not charging, motor making grinding noise when accelerating..." />
              </Form.Item>

              <div style={{ fontWeight: 500, marginBottom: 8 }}><CameraOutlined style={{ marginRight: 6, color: '#85c4bd' }} />{t('repairs.photos')}</div>
              <Text type="secondary" style={{ display: 'block', marginBottom: 8, fontSize: 12 }}>
                Take photos of the damage, error codes on display, or any visible issues.
              </Text>
              <Upload
                listType="picture-card"
                fileList={photoFileList}
                onChange={({ fileList }) => { setPhotoFileList(fileList); markDirty(); }}
                onPreview={(file) => { setPreviewImage(file.url || URL.createObjectURL(file.originFileObj)); setPreviewOpen(true); }}
                beforeUpload={() => false}
                accept="image/jpeg,image/png,image/webp" multiple
              >
                {photoFileList.length < 10 && (
                  <div><PlusOutlined /><div style={{ marginTop: 4, fontSize: 12 }}>Add Photo</div></div>
                )}
              </Upload>
              {previewOpen && <Image style={{ display: 'none' }} preview={{ visible: previewOpen, onVisibleChange: setPreviewOpen, src: previewImage }} />}
              <div style={{ color: '#999', fontSize: 12, marginTop: 4 }}>Max 10 photos. JPG, PNG, WebP. Max 5MB each.</div>
            </Card>
          </Col>

          {/* RIGHT CARD — Repair Location + Appointment */}
          <Col xs={24} lg={12}>
            <Card
              title={<Space><EnvironmentOutlined style={{ color: '#85c4bd' }} />{t('repairs.repairDetail') || 'Repair Detail'}</Space>}
              size="small" style={{ marginBottom: 16 }}
            >
              <Text type="secondary" style={{ display: 'block', marginBottom: 12, fontSize: 12 }}>
                <InfoCircleOutlined style={{ marginRight: 4 }} />
                Where is the e-bike currently? Select the location so HQ can plan pickup or on-site repair.
              </Text>
              <Form.Item name="repair_location_type" label={<Space size={4}><EnvironmentOutlined />{t('common.type')}</Space>}>
                <Select placeholder={t('common.selectPlaceholder')} onChange={handleLocationTypeChange}
                  options={[
                    { value: 'branch', label: '🏪 Branch (unit is at branch)' },
                    { value: 'customer_address', label: '🏠 ' + t('orders.customerAddress') },
                    { value: 'other', label: '📍 Other Location' },
                  ]} />
              </Form.Item>

              {watchedLocationType !== 'branch' && (
                <AddressPicker form={form}
                  fieldNames={{
                    address: 'repair_location_address', postcode: 'repair_location_postcode',
                    city: 'repair_location_city', state: 'repair_location_state',
                    gps_lat: 'repair_location_gps_lat', gps_lng: 'repair_location_gps_lng',
                  }}
                  label={t('common.address')}
                />
              )}

            </Card>

            <Card
              title={<Space><CalendarOutlined style={{ color: '#85c4bd' }} />{t('repairs.suggestedAppointment')}</Space>}
              size="small" style={{ marginBottom: 16 }}
            >
              <Text type="secondary" style={{ display: 'block', marginBottom: 12, fontSize: 12 }}>
                <InfoCircleOutlined style={{ marginRight: 4 }} />
                Suggest a preferred date and time for the pickup or repair visit. HQ will confirm the actual appointment.
              </Text>
              <Row gutter={12}>
                <Col span={12}>
                  <Form.Item name="suggested_appointment_date" label={<Space size={4}><CalendarOutlined />{t('repairs.appointmentDate')}</Space>}>
                    <DatePicker style={{ width: '100%' }} />
                  </Form.Item>
                </Col>
                <Col span={12}>
                  <Form.Item name="suggested_appointment_time_slot" label={t('repairs.appointmentTime')}>
                    <Select allowClear placeholder={t('repairs.appointmentTime')} options={TIME_SLOTS} />
                  </Form.Item>
                </Col>
              </Row>
            </Card>
          </Col>
        </Row>
      </Form>
    </div>
  );
}
