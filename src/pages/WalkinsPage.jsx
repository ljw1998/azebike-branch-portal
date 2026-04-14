import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Card, Button, Space, Select, DatePicker, Tag, Modal, Form, Input, Row, Col,
  message, Badge, Empty, Spin, Tooltip, Typography, Upload, Image,
  Table, Popconfirm,
} from 'antd';
import {
  PlusOutlined, PhoneOutlined, UserOutlined, CalendarOutlined,
  ShoppingCartOutlined, EyeOutlined, ReloadOutlined, SearchOutlined,
  EditOutlined, CheckOutlined, PictureOutlined, FileImageOutlined,
  CloseCircleFilled,
} from '@ant-design/icons';
import dayjs from 'dayjs';
import { useTranslation } from 'react-i18next';
import {
  getWalkins, getSalesChannels, createWalkin, updateWalkin, updateFollowup,
  getWalkinsAnalytics,
} from '../api/walkins';
import { getProducts } from '../api/catalogue';
import { salesOrdersApi } from '../api/salesOrders';
import { getErrorMessage } from '../utils/apiHelpers';
import { useAuth } from '../context/AuthContext';
import { hasPermission } from '../utils/permissions';
import { useNavigate, useSearchParams } from 'react-router-dom';

const { RangePicker } = DatePicker;
const { Text, Title } = Typography;

/* ------------------------------------------------------------------ */
/*  Constants                                                          */
/* ------------------------------------------------------------------ */
const OUTCOME_COLORS = { sales: 'green', no_sales: 'default', followup: 'orange' };
const getOutcomeLabel = (t, outcome) => {
  if (outcome === 'sales') return t('walkins.outcomeSalesShort');
  if (outcome === 'no_sales') return t('walkins.outcomeNoSalesShort');
  if (outcome === 'followup') return t('walkins.outcomeFollowupShort');
  return outcome;
};

const DATE_PRESETS = [
  { value: 'today', label: 'Today' },
  { value: 'last_7_days', label: 'Last 7 Days' },
  { value: 'last_30_days', label: 'Last 30 Days' },
  { value: 'this_month', label: 'This Month' },
  { value: 'last_month', label: 'Last Month' },
  { value: 'custom', label: 'Custom Range' },
];

function getDateRangeFromPreset(preset) {
  const today = dayjs();
  switch (preset) {
    case 'today': return [today.startOf('day'), today];
    case 'last_7_days': return [today.subtract(7, 'day'), today];
    case 'last_30_days': return [today.subtract(30, 'day'), today];
    case 'this_month': return [today.startOf('month'), today];
    case 'last_month': return [today.subtract(1, 'month').startOf('month'), today.subtract(1, 'month').endOf('month')];
    default: return [today.subtract(30, 'day'), today];
  }
}

const KANBAN_COLUMNS = [
  { id: 'followup', title: 'Follow-up', color: '#1677ff' },
  { id: 'no_sales', title: 'No Sale',   color: '#faad14' },
  { id: 'sales',    title: 'Sales',     color: '#52c41a' },
];

/* ------------------------------------------------------------------ */
/*  Walk-in Card (matches admin card design, no drag)                  */
/* ------------------------------------------------------------------ */
function WalkinCard({ walkin, onView, onEdit }) {
  const w = walkin;
  const isOverdueFollowup = w.outcome === 'followup' && w.followup_date && dayjs(w.followup_date).isBefore(dayjs(), 'day');
  const photoCount = Array.isArray(w.test_drive_photo_url) ? w.test_drive_photo_url.length : (w.test_drive_photo_url ? 1 : 0);

  const testDriveLabel = w.test_drive_product
    ? w.test_drive_product.name
    : null;

  const followupDays = w.outcome === 'followup'
    ? dayjs().diff(dayjs(w.logged_at), 'day')
    : null;

  return (
    <Card
      size="small"
      hoverable
      onClick={() => onView(w)}
      style={{
        marginBottom: 10,
        cursor: 'pointer',
        borderRadius: 10,
        border: '1px solid #f0f0f0',
        boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
      }}
      styles={{ body: { padding: 0 } }}
    >
      {/* Top accent bar */}
      <div style={{
        height: 3,
        borderRadius: '10px 10px 0 0',
        background: isOverdueFollowup ? '#ff4d4f' : 'transparent',
      }} />

      <div style={{ padding: '12px 14px' }}>
        {/* Header: name + badges */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
          <div style={{
            width: 32, height: 32, borderRadius: '50%',
            background: '#f0f5ff', color: '#1677ff',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 14, fontWeight: 600, flexShrink: 0,
          }}>
            {(w.customer_name || 'W').charAt(0).toUpperCase()}
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <Text strong style={{ fontSize: 14, display: 'block', lineHeight: 1.3 }}>
              {w.customer_name || 'Walk-in Customer'}
            </Text>
            <Text type="secondary" style={{ fontSize: 12 }}>
              {w.customer_phone || ''}
            </Text>
          </div>
          {isOverdueFollowup && (
            <Tag color="error" style={{ fontSize: 10, lineHeight: '18px', margin: 0, padding: '0 6px' }}>Overdue</Tag>
          )}
          {followupDays !== null && !isOverdueFollowup && (
            <Tag
              color={followupDays >= 14 ? 'red' : followupDays >= 7 ? 'orange' : 'processing'}
              style={{ fontSize: 10, lineHeight: '18px', margin: 0, padding: '0 6px' }}
            >
              {followupDays === 0 ? 'Today' : `${followupDays}d`}
            </Tag>
          )}
        </div>

        {/* Meta: channel + photo count */}
        <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginBottom: 8 }}>
          <Tag color="blue" style={{ fontSize: 11, margin: 0, borderRadius: 4 }}>{w.channel?.name || 'N/A'}</Tag>
          {photoCount > 0 && (
            <Tag icon={<PictureOutlined />} style={{ fontSize: 11, margin: 0, borderRadius: 4 }}>{photoCount}</Tag>
          )}
        </div>

        {/* Test drive + follow-up date */}
        {(testDriveLabel || w.followup_date) && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2, marginBottom: 8 }}>
            {testDriveLabel && (
              <Text type="secondary" style={{ fontSize: 12 }}>
                <ShoppingCartOutlined style={{ marginRight: 4 }} />{testDriveLabel}
              </Text>
            )}
            {w.followup_date && (
              <Text style={{ fontSize: 12, color: isOverdueFollowup ? '#ff4d4f' : '#1677ff' }}>
                <CalendarOutlined style={{ marginRight: 4 }} />
                Follow-up: {dayjs(w.followup_date).format('DD MMM YYYY')}
              </Text>
            )}
          </div>
        )}

        {/* Footer */}
        <div style={{
          display: 'flex', justifyContent: 'space-between', alignItems: 'center',
          paddingTop: 8, borderTop: '1px solid #f5f5f5',
        }}>
          <Text type="secondary" style={{ fontSize: 11 }}>
            {dayjs(w.logged_at).format('DD MMM, h:mm A')}
            {w.created_by_user?.full_name ? ` \u00b7 ${w.created_by_user.full_name}` : ''}
          </Text>
          <Space size={0}>
            <Tooltip title="View">
              <Button type="text" size="small" icon={<EyeOutlined style={{ fontSize: 13 }} />}
                onClick={(e) => { e.stopPropagation(); onView(w); }}
                style={{ color: '#8c8c8c', width: 28, height: 28 }} />
            </Tooltip>
            <Tooltip title="Edit">
              <Button type="text" size="small" icon={<EditOutlined style={{ fontSize: 13 }} />}
                onClick={(e) => { e.stopPropagation(); onEdit(w); }}
                style={{ color: '#8c8c8c', width: 28, height: 28 }} />
            </Tooltip>
          </Space>
        </div>
      </div>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/*  Static Kanban Column (no drag-and-drop)                            */
/* ------------------------------------------------------------------ */
function KanbanColumn({ column, walkins, onView, onEdit }) {
  return (
    <div style={{ minWidth: 320, maxWidth: 400, flex: '1 1 320px', display: 'flex', flexDirection: 'column', height: '100%' }}>
      <Card
        size="small"
        style={{ height: '100%', backgroundColor: '#fafafa', display: 'flex', flexDirection: 'column', borderRadius: 8 }}
        styles={{ body: { padding: 12, display: 'flex', flexDirection: 'column', flex: 1, overflow: 'hidden' } }}
      >
        <div style={{ marginBottom: 12, paddingBottom: 8, borderBottom: `2px solid ${column.color}`, flexShrink: 0 }}>
          <Space>
            <Text strong style={{ fontSize: 14 }}>{column.title}</Text>
            <Badge count={walkins.length} style={{ backgroundColor: column.color }} />
          </Space>
        </div>
        <div style={{ minHeight: 100, flex: 1, overflowY: 'auto', overflowX: 'hidden', paddingRight: 4 }}>
          {walkins.length === 0 ? (
            <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No records" style={{ margin: '40px 0' }} />
          ) : (
            walkins.map((w) => (
              <WalkinCard key={w.id} walkin={w} onView={onView} onEdit={onEdit} />
            ))
          )}
        </div>
      </Card>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Detail view (matches admin WalkinDetail)                           */
/* ------------------------------------------------------------------ */
function WalkinDetail({ walkin, t }) {
  const w = walkin;
  const outcomeMap = { sales: 'Sales', no_sales: 'No Sale', followup: 'Follow-up' };
  const colorMap = { sales: 'green', no_sales: 'orange', followup: 'blue' };

  const testDriveLabel = w.test_drive_product ? w.test_drive_product.name : '\u2014';
  const photos = Array.isArray(w.test_drive_photo_url) ? w.test_drive_photo_url : (w.test_drive_photo_url ? [w.test_drive_photo_url] : []);

  const items = [
    { label: t('common.createdBy'), value: w.salesman?.full_name || w.created_by_user?.full_name || '\u2014' },
    { label: t('common.customer'), value: w.customer_name || '\u2014' },
    { label: t('common.phone'), value: w.customer_phone || '\u2014' },
    { label: t('walkins.salesChannel'), value: w.channel?.name || '\u2014' },
    { label: t('walkins.testDriveProduct'), value: testDriveLabel },
    { label: t('walkins.outcome'), value: <Tag color={colorMap[w.outcome]}>{outcomeMap[w.outcome]}</Tag> },
    { label: t('walkins.followupDate'), value: w.followup_date ? dayjs(w.followup_date).format('DD MMM YYYY') : '\u2014' },
    { label: t('walkins.linkedSalesOrder'), value: w.order?.order_ref || '\u2014' },
    { label: t('common.notes'), value: w.notes || '\u2014' },
    { label: t('common.date'), value: dayjs(w.logged_at).format('DD MMM YYYY, h:mm A') },
  ];

  return (
    <div>
      {items.map(({ label, value }) => (
        <div key={label} style={{ display: 'flex', padding: '8px 0', borderBottom: '1px solid #f0f0f0' }}>
          <div style={{ width: 130, color: '#888', flexShrink: 0 }}>{label}</div>
          <div style={{ flex: 1 }}>{value}</div>
        </div>
      ))}
      {photos.length > 0 && (
        <div style={{ padding: '12px 0' }}>
          <div style={{ color: '#888', marginBottom: 8 }}>{t('walkins.testDrivePhoto')}</div>
          <Image.PreviewGroup>
            <Space size={8} wrap>
              {photos.map((url, i) => (
                <Image key={i} src={url} width={80} height={80} style={{ objectFit: 'cover', borderRadius: 6 }} />
              ))}
            </Space>
          </Image.PreviewGroup>
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Walk-in Form Modal                                                 */
/* ------------------------------------------------------------------ */
function WalkinFormModal({ open, onClose, onSuccess, editData = null }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);
  const [channels, setChannels] = useState([]);
  const [products, setProducts] = useState([]);
  const [branchStaff, setBranchStaff] = useState([]);
  const [existingPhotos, setExistingPhotos] = useState([]);
  const [newPhotoFiles, setNewPhotoFiles] = useState([]);
  const [customerOrders, setCustomerOrders] = useState([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const outcome = Form.useWatch('outcome', form);
  const testDriveProductId = Form.useWatch('test_drive_product_id', form);
  const isEdit = Boolean(editData);

  const fetchCustomerOrders = useCallback(async () => {
    setOrdersLoading(true);
    try {
      const res = await salesOrdersApi.getSalesOrders({
        order_type: 'customer_purchase',
        limit: 200,
      });
      setCustomerOrders(res.data || []);
    } catch { /* silent */ }
    finally { setOrdersLoading(false); }
  }, []);

  // Fetch branch staff
  const fetchBranchStaff = useCallback(async () => {
    try {
      const { getUsers } = await import('../api/branchUsers');
      const res = await getUsers({ limit: 100, status: 'active' });
      setBranchStaff(res.data || []);
    } catch {
      if (user) setBranchStaff([{ id: user.id, full_name: user.fullName || user.email }]);
    }
  }, [user]);

  // Navigate to PO wizard with walk-in data pre-filled
  const handleCreatePurchaseOrder = () => {
    const values = form.getFieldsValue(true);
    const walkinState = {
      customer_name: values.customer_name || '',
      customer_phone: values.customer_phone || '',
      sales_channel_id: values.sales_channel_id || null,
      salesman_id: values.salesman_id || null,
      test_drive_product_id: values.test_drive_product_id || null,
      notes: values.notes || '',
    };
    sessionStorage.setItem('walkin_prefill', JSON.stringify(walkinState));
    onClose();
    // Use window.location for reliable navigation from inside Select dropdown portal
    window.location.href = '/orders/new?walkin=true';
  };

  useEffect(() => {
    if (open) {
      getSalesChannels().then(setChannels).catch(() => {});
      getProducts({ limit: 100 }).then((r) => setProducts(r.products || [])).catch(() => {});
      fetchCustomerOrders();
      fetchBranchStaff();
      form.resetFields();
      setExistingPhotos([]);
      setNewPhotoFiles([]);
      form.setFieldsValue({ salesman_id: user?.id });
      if (editData) {
        form.setFieldsValue({
          customer_name: editData.customer_name,
          customer_phone: editData.customer_phone,
          salesman_id: editData.created_by_user?.id || editData.salesman_id || user?.id,
          sales_channel_id: editData.channel?.id || editData.sales_channel_id,
          test_drive_product_id: editData.test_drive_product?.id || editData.test_drive_product_id,
          outcome: editData.outcome,
          followup_date: editData.followup_date ? dayjs(editData.followup_date) : null,
          order_id: editData.order?.id || editData.order_id,
          notes: editData.notes,
        });
        const rawPhotos = editData.test_drive_photo_url;
        setExistingPhotos(Array.isArray(rawPhotos) ? rawPhotos : (rawPhotos ? [rawPhotos] : []));
      }
    }
  }, [open, form, editData, fetchCustomerOrders, fetchBranchStaff, user]);

  const handlePhotoBeforeUpload = (file) => {
    const isAllowed = ['image/jpeg', 'image/png', 'image/webp'].includes(file.type);
    if (!isAllowed) { message.error('Only JPG, PNG, or WebP allowed'); return Upload.LIST_IGNORE; }
    if (file.size > 5 * 1024 * 1024) { message.error('Max 5MB per photo'); return Upload.LIST_IGNORE; }
    setNewPhotoFiles((prev) => [...prev, file]);
    return false;
  };

  const handleRemoveExistingPhoto = (url) => { setExistingPhotos((prev) => prev.filter((u) => u !== url)); };
  const handleRemoveNewPhoto = (idx) => { setNewPhotoFiles((prev) => prev.filter((_, i) => i !== idx)); };

  const totalPhotos = existingPhotos.length + newPhotoFiles.length;

  const handleSubmit = async (values) => {
    setLoading(true);
    try {
      const payload = {
        customer_name: values.customer_name,
        customer_phone: values.customer_phone,
        sales_channel_id: values.sales_channel_id,
        salesman_id: values.salesman_id || null,
        test_drive_product_id: values.test_drive_product_id || null,
        outcome: values.outcome,
        followup_date: values.followup_date ? values.followup_date.format('YYYY-MM-DD') : null,
        order_id: values.outcome === 'sales' ? (values.order_id || null) : null,
        notes: values.notes || null,
      };
      if (isEdit) {
        payload.existing_photos = existingPhotos;
        await updateWalkin(editData.id, payload, newPhotoFiles);
        message.success(t('walkins.updateSuccess'));
      } else {
        await createWalkin(payload, newPhotoFiles);
        message.success(t('walkins.createSuccess'));
      }
      onSuccess();
      onClose();
    } catch (err) {
      message.error(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      title={isEdit ? t('walkins.editWalkin') : t('walkins.logWalkin')}
      open={open}
      onCancel={onClose}
      footer={null}
      destroyOnClose
      width={560}
    >
      <Form form={form} layout="vertical" onFinish={handleSubmit}>
        <Row gutter={12}>
          <Col span={12}>
            <Form.Item name="customer_name" label={t('walkins.customerName')} rules={[{ required: true, message: t('walkins.customerNameRequired') || 'Required' }]}>
              <Input placeholder={t('walkins.customerName')} />
            </Form.Item>
          </Col>
          <Col span={12}>
            <Form.Item name="customer_phone" label={t('common.phone')} rules={[{ required: true, message: t('walkins.phoneRequired') || 'Required' }]}>
              <Input placeholder="+60 12 345 6789" />
            </Form.Item>
          </Col>
        </Row>
        <Row gutter={12}>
          <Col span={12}>
            <Form.Item name="sales_channel_id" label={t('walkins.salesChannel')} rules={[{ required: true, message: t('walkins.channelRequired') }]}>
              <Select placeholder={t('walkins.salesChannelPlaceholder')} options={channels.map((c) => ({ value: c.id, label: c.name }))} />
            </Form.Item>
          </Col>
          <Col span={12}>
            <Form.Item name="salesman_id" label="Salesman" initialValue={user?.id}>
              <Select
                showSearch
                optionFilterProp="label"
                options={branchStaff.map((s) => ({ value: s.id, label: s.full_name }))}
              />
            </Form.Item>
          </Col>
        </Row>
        <Row gutter={12}>
          <Col span={12}>
            <Form.Item name="test_drive_product_id" label={t('walkins.testDriveProduct')}>
              <Select
                allowClear
                showSearch
                optionFilterProp="label"
                placeholder={t('walkins.testDriveProductPlaceholder')}
                options={products.map((p) => ({ value: p.id, label: p.name }))}
              />
            </Form.Item>
          </Col>
          <Col span={12} />
        </Row>

        {/* Multi-photo upload — matches admin pattern */}
        <div style={{ marginBottom: 16 }}>
          <div style={{ fontWeight: 500, marginBottom: 8 }}>{t('walkins.testDrivePhoto')}</div>
          <Space size={16} wrap align="start">
            <Image.PreviewGroup>
              {existingPhotos.map((url) => (
                <div key={url} style={{ position: 'relative', display: 'inline-block', padding: 4 }}>
                  <Image src={url} width={100} height={100} style={{ objectFit: 'cover', borderRadius: 6 }} />
                  <CloseCircleFilled
                    onClick={() => handleRemoveExistingPhoto(url)}
                    style={{ position: 'absolute', top: 4, right: 4, fontSize: 18, color: '#ff4d4f', background: '#fff', borderRadius: '50%', cursor: 'pointer', zIndex: 1 }}
                  />
                </div>
              ))}
              {newPhotoFiles.map((file, idx) => {
                const url = URL.createObjectURL(file);
                return (
                  <div key={`new-${idx}`} style={{ position: 'relative', display: 'inline-block', padding: 4 }}>
                    <Image src={url} width={100} height={100} style={{ objectFit: 'cover', borderRadius: 6 }} />
                    <CloseCircleFilled
                      onClick={() => handleRemoveNewPhoto(idx)}
                      style={{ position: 'absolute', top: 4, right: 4, fontSize: 18, color: '#ff4d4f', background: '#fff', borderRadius: '50%', cursor: 'pointer', zIndex: 1 }}
                    />
                  </div>
                );
              })}
            </Image.PreviewGroup>
            {totalPhotos < 10 && (
              <Upload multiple beforeUpload={handlePhotoBeforeUpload} showUploadList={false} accept="image/jpeg,image/png,image/webp">
                <div
                  style={{ width: 100, height: 100, border: '1px dashed #d9d9d9', borderRadius: 6, background: '#fafafa', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: '#8c8c8c', transition: 'border-color 0.2s' }}
                  onMouseEnter={(e) => { e.currentTarget.style.borderColor = '#85c4bd'; e.currentTarget.style.color = '#85c4bd'; }}
                  onMouseLeave={(e) => { e.currentTarget.style.borderColor = '#d9d9d9'; e.currentTarget.style.color = '#8c8c8c'; }}
                >
                  <PlusOutlined style={{ fontSize: 20, marginBottom: 4 }} />
                  <div style={{ fontSize: 12 }}>Add Photos</div>
                </div>
              </Upload>
            )}
          </Space>
          <div style={{ color: '#999', fontSize: 12, marginTop: 4 }}>Max 10 photos. JPG, PNG, WebP. Max 5MB each.</div>
        </div>

        <Row gutter={12}>
          <Col span={12}>
            <Form.Item name="outcome" label={t('walkins.outcome')} rules={[{ required: true, message: t('walkins.outcomeRequired') }]}>
              <Select options={[
                { value: 'sales', label: t('walkins.outcomeSales') },
                { value: 'no_sales', label: t('walkins.outcomeNoSales') },
                { value: 'followup', label: t('walkins.outcomeFollowup') },
              ]} />
            </Form.Item>
          </Col>
          <Col span={12}>
            <Form.Item noStyle shouldUpdate={(prev, cur) => prev.outcome !== cur.outcome}>
              {({ getFieldValue }) =>
                getFieldValue('outcome') === 'followup' ? (
                  <Form.Item name="followup_date" label={t('walkins.followupDate')}>
                    <DatePicker style={{ width: '100%' }} />
                  </Form.Item>
                ) : null
              }
            </Form.Item>
          </Col>
        </Row>

        {/* When outcome is sales, link an existing customer purchase order or create new */}
        {outcome === 'sales' && (
          <Form.Item name="order_id" label={t('walkins.linkedSalesOrder')}>
            <Select
              showSearch
              allowClear
              placeholder={t('walkins.linkedSalesOrderPlaceholder')}
              loading={ordersLoading}
              filterOption={(input, opt) =>
                (opt?.label ?? '').toLowerCase().includes(input.toLowerCase())
              }
              onChange={(orderId) => {
                if (!orderId) return;
                const order = customerOrders.find((o) => o.id === orderId);
                if (order?.customers) {
                  form.setFieldsValue({
                    customer_name: order.customers.name || form.getFieldValue('customer_name'),
                    customer_phone: order.customers.phone || form.getFieldValue('customer_phone'),
                  });
                }
              }}
              options={customerOrders.map((o) => ({
                value: o.id,
                label: `${o.order_ref}${o.customers?.name ? ` \u2014 ${o.customers.name}` : ''}`,
              }))}
              notFoundContent={ordersLoading ? t('walkins.loadingText') : t('walkins.noOrdersFound')}
              dropdownRender={(menu) => (
                <>
                  {menu}
                  <div style={{ borderTop: '1px solid #f0f0f0', padding: '4px 0' }}>
                    <Button
                      type="link"
                      icon={<PlusOutlined />}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={handleCreatePurchaseOrder}
                      style={{ width: '100%', textAlign: 'left' }}
                    >
                      {t('orders.createPurchaseOrder') || 'Create New Purchase Order'}
                    </Button>
                  </div>
                </>
              )}
            />
          </Form.Item>
        )}

        <Form.Item name="notes" label={t('common.notes')}>
          <Input.TextArea rows={2} placeholder={t('walkins.additionalNotes')} />
        </Form.Item>
        <Form.Item style={{ marginBottom: 0, textAlign: 'right' }}>
          <Space>
            <Button onClick={onClose}>{t('common.cancel')}</Button>
            <Button type="primary" htmlType="submit" loading={loading}>{isEdit ? t('common.update') : t('walkins.logWalkin')}</Button>
          </Space>
        </Form.Item>
      </Form>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/*  Main Page                                                          */
/* ------------------------------------------------------------------ */
export default function WalkinsPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [walkins, setWalkins] = useState([]);
  const [loading, setLoading] = useState(false);
  const [formOpen, setFormOpen] = useState(searchParams.get('create') === 'true');
  const [editData, setEditData] = useState(null);
  const [detailModal, setDetailModal] = useState(null);

  // Filter state
  const [channelFilter, setChannelFilter] = useState(undefined);
  const [datePreset, setDatePreset] = useState('last_30_days');
  const [dateRange, setDateRange] = useState([dayjs().subtract(30, 'day'), dayjs()]);
  const [searchText, setSearchText] = useState('');

  // Lookup data
  const [channels, setChannels] = useState([]);

  // Load channels
  useEffect(() => {
    getSalesChannels().then(setChannels).catch(() => {});
  }, []);

  /* ---------- Data fetching ---------- */
  const fetchWalkins = useCallback(async () => {
    setLoading(true);
    try {
      const params = { limit: 500 };
      if (channelFilter) params.sales_channel_id = channelFilter;
      if (dateRange?.[0]) params.start_date = dateRange[0].format('YYYY-MM-DD');
      if (dateRange?.[1]) params.end_date = dateRange[1].format('YYYY-MM-DD');
      if (searchText) params.search = searchText;

      const result = await getWalkins(params);
      let list = result.walkins || [];
      // If user can't view or create walk-ins, only show their own records
      if (!hasPermission(user, 'walkins.view') && !hasPermission(user, 'walkins.create')) {
        list = list.filter((w) => w.salesman_id === user?.id || w.salesman?.id === user?.id);
      }
      setWalkins(list);
    } catch (err) {
      message.error(getErrorMessage(err, t('walkins.loadFailed')));
    } finally {
      setLoading(false);
    }
  }, [channelFilter, dateRange, searchText, t]);

  useEffect(() => { fetchWalkins(); }, [fetchWalkins]);

  // Auto-open detail modal from URL param (from dashboard pending click)
  useEffect(() => {
    const detailId = searchParams.get('detail');
    if (detailId && walkins.length > 0 && !detailModal) {
      const found = walkins.find((w) => w.id === detailId);
      if (found) {
        setDetailModal(found);
        searchParams.delete('detail');
        setSearchParams(searchParams);
      }
    }
  }, [walkins, searchParams, setSearchParams, detailModal]);

  const grouped = useMemo(() => {
    const map = { sales: [], no_sales: [], followup: [] };
    walkins.forEach((w) => { if (map[w.outcome]) map[w.outcome].push(w); });
    return map;
  }, [walkins]);

  /* ---------- Handlers ---------- */
  const handleOpenCreate = () => {
    setEditData(null);
    setFormOpen(true);
  };

  const handleOpenEdit = (walkin) => {
    setEditData(walkin);
    setFormOpen(true);
  };

  const handleFollowupDone = async (walkinId) => {
    try {
      await updateFollowup(walkinId, { action: 'done' });
      message.success(t('walkins.followupDone'));
      fetchWalkins();
    } catch (err) { message.error(getErrorMessage(err)); }
  };


  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: 'calc(100vh - 112px)' }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <Title level={3} style={{ margin: 0 }}>{t('walkins.title')}</Title>
        <Space>
          <Button icon={<ReloadOutlined />} onClick={fetchWalkins}>{t('common.refresh') || 'Refresh'}</Button>
          <Button type="primary" icon={<PlusOutlined />} onClick={handleOpenCreate}>{t('walkins.logWalkin')}</Button>
        </Space>
      </div>

      {(
        <>
          {/* Filters */}
          <Space style={{ marginBottom: 16 }} wrap>
            <Select
              placeholder={t('walkins.salesChannel')}
              value={channelFilter}
              onChange={setChannelFilter}
              allowClear
              style={{ width: 160 }}
              options={channels.map((c) => ({ value: c.id, label: c.name }))}
            />
            <Select
              value={datePreset}
              onChange={(val) => {
                setDatePreset(val);
                if (val !== 'custom') setDateRange(getDateRangeFromPreset(val));
              }}
              style={{ width: 150 }}
              options={DATE_PRESETS}
            />
            <RangePicker
              value={dateRange}
              onChange={(range) => {
                setDateRange(range);
                if (range) setDatePreset('custom');
              }}
              allowClear={false}
              style={{ width: 260 }}
            />
            <Input.Search
              placeholder={t('walkins.searchPlaceholder')}
              allowClear
              onSearch={setSearchText}
              style={{ width: 200 }}
              prefix={<SearchOutlined />}
            />
          </Space>

          {/* Kanban Board (static, no drag) */}
          <div style={{ flex: 1, minHeight: 0, position: 'relative' }}>
            {loading && (
              <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(255,255,255,0.5)', zIndex: 10 }}>
                <Spin size="large" />
              </div>
            )}
            <div style={{ display: 'flex', gap: 16, overflowX: 'auto', overflowY: 'hidden', paddingBottom: 16, height: '100%' }}>
              {KANBAN_COLUMNS.map((column) => (
                <KanbanColumn
                  key={column.id}
                  column={column}
                  walkins={grouped[column.id] || []}
                  onView={(w) => setDetailModal(w)}
                  onEdit={handleOpenEdit}
                />
              ))}
            </div>
          </div>
        </>
      )}


      {/* Create / Edit Walk-in Modal */}
      <WalkinFormModal
        open={formOpen}
        onClose={() => { setFormOpen(false); setEditData(null); searchParams.delete('create'); setSearchParams(searchParams); }}
        onSuccess={fetchWalkins}
        editData={editData}
      />

      {/* Detail Modal */}
      <Modal
        title={t('walkins.walkinDetail')}
        open={!!detailModal}
        onCancel={() => setDetailModal(null)}
        footer={
          <Space>
            {detailModal?.outcome === 'followup' && !detailModal?.followup_notified && (
              <Popconfirm title={t('walkins.markFollowupDone')} onConfirm={() => { handleFollowupDone(detailModal.id); setDetailModal(null); }} okText={t('common.yes')}>
                <Button icon={<CheckOutlined />} style={{ color: '#52c41a' }}>{t('walkins.followupDone')}</Button>
              </Popconfirm>
            )}
            <Button onClick={() => { handleOpenEdit(detailModal); setDetailModal(null); }} icon={<EditOutlined />}>{t('common.edit') || 'Edit'}</Button>
            <Button onClick={() => setDetailModal(null)}>{t('common.close') || 'Close'}</Button>
          </Space>
        }
        width={500}
      >
        {detailModal && <WalkinDetail walkin={detailModal} t={t} />}
      </Modal>
    </div>
  );
}
