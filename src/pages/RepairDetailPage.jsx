import { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Card, Tag, Button, Space, Modal, Form, Select, Tooltip, Dropdown,
  Input, Timeline, Spin, message, Divider, Row, Col, Typography, Table, Image,
} from 'antd';
import {
  ArrowLeftOutlined, StopOutlined, LockOutlined,
  MoreOutlined, FileAddOutlined, EditOutlined, ToolOutlined,
} from '@ant-design/icons';
import { repairOrdersApi } from '../api/repairOrders';
import { useTranslation } from 'react-i18next';
import { getErrorMessage } from '../utils/apiHelpers';
import PageHeader from '../components/common/PageHeader';
import dayjs from 'dayjs';

const { Text, Title } = Typography;

const STATUS_COLORS = {
  new_request: 'blue', pickup_assigned: 'orange', customer_no_show: 'volcano',
  quotation_pending: 'gold', repairing: 'cyan', ready_for_loading: 'geekblue',
  ready_to_ship: 'purple', out_for_delivery: 'lime', delivery_failed: 'red',
  completed: 'green', cancelled: 'default', unrepairable: 'red',
};

const STATUS_LABEL_FALLBACK = {
  new_request: 'New Request', pickup_assigned: 'Pickup Assigned',
  customer_no_show: 'Customer No-Show', quotation_pending: 'Quotation Pending',
  repairing: 'Repairing', ready_for_loading: 'Ready for Loading',
  ready_to_ship: 'Ready to Ship', out_for_delivery: 'Out for Delivery',
  delivery_failed: 'Delivery Failed', completed: 'Completed',
  cancelled: 'Cancelled', unrepairable: 'Unrepairable',
};

const getStatusLabel = (t, s) => t(`repairs.status.${s}`, { defaultValue: STATUS_LABEL_FALLBACK[s] || s });

// Statuses that admin can freely click/change to via the chevron arrows (Diagnostic Stage only)
const ADMIN_CHANGEABLE_STATUSES = [
  'new_request', 'pickup_assigned', 'quotation_pending',
];

// Tooltips for statuses that cannot be manually changed by admin
const AUTO_STATUS_TOOLTIPS = {
  repairing: 'Requires an approved quotation or quotation skipped before proceeding',
  ready_for_loading: 'Updated when repair is done and unit needs shipping back',
  ready_to_ship: 'Updated by Loader after unit is loaded',
  out_for_delivery: 'Updated by Driver when delivery starts',
  completed: 'Updated automatically when delivery confirmed or repair finished on-site',
};

// Stage definitions
const STAGES_ONSITE = [
  { label: 'Diagnostic', statuses: ['new_request', 'pickup_assigned', 'quotation_pending'] },
  { label: 'Progress', statuses: ['repairing'] },
  { label: 'Completed', statuses: ['completed'] },
];
const STAGES_HQ = [
  { label: 'Diagnostic', statuses: ['new_request', 'pickup_assigned', 'quotation_pending'] },
  { label: 'Progress', statuses: ['repairing'] },
  { label: 'Logistics', statuses: ['ready_for_loading', 'ready_to_ship', 'out_for_delivery'] },
  { label: 'Completed', statuses: ['completed'] },
];

// Flat flows derived from stages
const STATUS_FLOW_ONSITE = STAGES_ONSITE.flatMap(s => s.statuses);
const STATUS_FLOW_HQ = STAGES_HQ.flatMap(s => s.statuses);

const EXCEPTION_STATUSES = ['cancelled', 'unrepairable', 'delivery_failed', 'customer_no_show'];

// Colors per status for the arrow bar
const STATUS_BAR_COLORS = {
  new_request: '#1890ff',
  pickup_assigned: '#fa8c16',
  customer_no_show: '#fa541c',
  quotation_pending: '#faad14',
  repairing: '#13c2c2',
  ready_for_loading: '#2f54eb',
  ready_to_ship: '#722ed1',
  out_for_delivery: '#52c41a',
  completed: '#87d068',
  cancelled: '#bfbfbf',
  unrepairable: '#ff4d4f',
  delivery_failed: '#ff4d4f',
};

const LOCATION_TYPE_LABELS = {
  branch: 'Branch', customer_address: 'Customer Address', other: 'Other Location',
};

const fmtAmount = (v) => `RM ${Number(v || 0).toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

// ── Chevron Arrow (same as SalesOrderDetailPage) ─────────────────────────────

const CHEVRON_HEIGHT = 40;
const ARROW_WIDTH = 14;

function ChevronArrow({ color, isFirst, isLast, isActive, isCurrent, isRectangle, label, onClick, clickable }) {
  const bg = isActive ? color : '#e8e8e8';
  const textColor = isActive ? '#fff' : 'rgba(0,0,0,0.35)';

  return (
    <div
      style={{
        display: 'flex', alignItems: 'center', flex: 1, position: 'relative', width: '100%',
        cursor: clickable ? 'pointer' : 'default',
        transition: 'filter 0.15s',
      }}
      onClick={clickable ? onClick : undefined}
      onMouseEnter={(e) => { if (clickable) e.currentTarget.style.filter = 'brightness(0.9)'; }}
      onMouseLeave={(e) => { e.currentTarget.style.filter = 'none'; }}
    >
      {isRectangle ? (
        <div
          style={{
            width: '100%', height: CHEVRON_HEIGHT, borderRadius: 4,
            background: bg,
            border: isCurrent ? '2px solid #fff' : 'none',
          }}
        />
      ) : (
        <svg
          width="100%"
          height={CHEVRON_HEIGHT}
          viewBox={`0 0 200 ${CHEVRON_HEIGHT}`}
          preserveAspectRatio="none"
          style={{ display: 'block' }}
        >
          <path
            d={
              isFirst
                ? `M0,0 L${200 - ARROW_WIDTH},0 L200,${CHEVRON_HEIGHT / 2} L${200 - ARROW_WIDTH},${CHEVRON_HEIGHT} L0,${CHEVRON_HEIGHT} Z`
                : isLast
                  ? `M0,0 L200,0 L200,${CHEVRON_HEIGHT} L0,${CHEVRON_HEIGHT} L${ARROW_WIDTH},${CHEVRON_HEIGHT / 2} Z`
                  : `M0,0 L${200 - ARROW_WIDTH},0 L200,${CHEVRON_HEIGHT / 2} L${200 - ARROW_WIDTH},${CHEVRON_HEIGHT} L0,${CHEVRON_HEIGHT} L${ARROW_WIDTH},${CHEVRON_HEIGHT / 2} Z`
            }
            fill={bg}
            stroke={isCurrent ? '#fff' : 'none'}
            strokeWidth={isCurrent ? 2 : 0}
          />
        </svg>
      )}
      <div
        style={{
          position: 'absolute', inset: 0,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          paddingLeft: isRectangle || isFirst ? 0 : ARROW_WIDTH / 2,
          paddingRight: isRectangle || isLast ? 0 : ARROW_WIDTH / 2,
          pointerEvents: 'none',
        }}
      >
        <span
          style={{
            fontSize: 11, fontWeight: isCurrent ? 700 : 500,
            color: textColor, textAlign: 'center', lineHeight: 1.2,
            textShadow: isActive ? '0 1px 2px rgba(0,0,0,0.15)' : 'none',
          }}
        >
          {label}
        </span>
      </div>
    </div>
  );
}

function StatusArrowFlow({ currentStatus, repairPath, requiresQuotation, hasDriver, canStartRepairing, onStatusClick }) {
  const { t } = useTranslation();
  const rawStages = repairPath === 'hq' ? STAGES_HQ : STAGES_ONSITE;

  // Filter out quotation_pending if not required
  const stages = rawStages.map(stage => ({
    ...stage,
    statuses: requiresQuotation === false
      ? stage.statuses.filter(s => s !== 'quotation_pending')
      : stage.statuses,
  })).filter(stage => stage.statuses.length > 0);

  const flatFlow = stages.flatMap(s => s.statuses);
  const isException = EXCEPTION_STATUSES.includes(currentStatus);
  const isTerminal = ['completed', 'cancelled'].includes(currentStatus);
  const currentIdx = flatFlow.indexOf(currentStatus);

  let globalIdx = 0;

  return (
    <div style={{ marginBottom: 16 }}>
      <div style={{ display: 'flex', gap: 12 }}>
        {stages.map((stage, stageIdx) => (
          <div key={stage.label} style={{ flex: stage.statuses.length, minWidth: 0 }}>
            <div style={{ fontSize: 11, color: '#8c8c8c', fontWeight: 600, marginBottom: 4, textTransform: 'uppercase', letterSpacing: '0.5px', textAlign: 'center' }}>
              {stage.label}
            </div>
            <div style={{ display: 'flex', gap: 2 }}>
              {stage.statuses.map((status, idx) => {
                const flatIdx = globalIdx++;
                const color = STATUS_BAR_COLORS[status] || '#d9d9d9';
                let isActive = currentIdx >= 0 ? flatIdx <= currentIdx : status === currentStatus;
                if (status === 'pickup_assigned' && !hasDriver) {
                  isActive = false;
                }
                const isCurrent = !isException && status === currentStatus;
                const autoTooltip = AUTO_STATUS_TOOLTIPS[status];

                // Branch portal: chevron is read-only (status changes are handled via action buttons)
                const chevron = (
                  <ChevronArrow
                    color={color}
                    isFirst={idx === 0}
                    isLast={idx === stage.statuses.length - 1}
                    isRectangle={stage.statuses.length === 1}
                    isActive={isActive}
                    isCurrent={isCurrent}
                    label={getStatusLabel(t, status)}
                    clickable={false}
                  />
                );

                if (autoTooltip && !isTerminal) {
                  return (
                    <Tooltip key={status} title={<><LockOutlined style={{ marginRight: 4 }} />{autoTooltip}</>} placement="bottom">
                      <div style={{ flex: 1, display: 'flex' }}>
                        {chevron}
                      </div>
                    </Tooltip>
                  );
                }

                return <div key={status} style={{ flex: 1, display: 'flex' }}>{chevron}</div>;
              })}
            </div>
          </div>
        ))}
      </div>
      {isException && (
        <div style={{ marginTop: 10, textAlign: 'center' }}>
          <Tag
            color={STATUS_BAR_COLORS[currentStatus]}
            style={{ fontSize: 12, padding: '2px 12px' }}
          >
            {getStatusLabel(t, currentStatus)}
          </Tag>
        </div>
      )}
    </div>
  );
}

// ── Main Page ─────────────────────────────────────────────────────────────────

export default function RepairOrderDetailPage() {
  const { t } = useTranslation();
  const { id } = useParams();
  const navigate = useNavigate();

  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);

  // Chevron click
  const [chevronTarget, setChevronTarget] = useState(null);
  const [chevronLoading, setChevronLoading] = useState(false);
  const [chevronForm] = Form.useForm();
  const watchedDriverId = Form.useWatch('assigned_driver_id', chevronForm);

  // Cancel / Unrepairable modal
  const [actionModalOpen, setActionModalOpen] = useState(false);
  const [actionType, setActionType] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [actionForm] = Form.useForm();

  // Skip quotation modal
  const [skipQuotModalOpen, setSkipQuotModalOpen] = useState(false);
  const [skipQuotLoading, setSkipQuotLoading] = useState(false);
  const [skipQuotForm] = Form.useForm();

  // Drivers list (for pickup_assigned transition)
  const [drivers, setDrivers] = useState([]);

  const fetchOrder = useCallback(async () => {
    setLoading(true);
    try {
      const res = await repairOrdersApi.getRepairOrder(id);
      setOrder(res.data);
    } catch (error) {
      message.error(getErrorMessage(error, t('repairs.loadOneFailed')));
    } finally {
      setLoading(false);
    }
  }, [id]);

  // Branch portal doesn't assign drivers — HQ admin does
  const fetchDrivers = useCallback(async () => {}, []);

  useEffect(() => {
    fetchOrder();
    fetchDrivers();
  }, [id]);

  // ── Chevron click handler ───────────────────────────────────────────────────

  // Check if clicking pickup_assigned from a later status (driver-assign only, no status change)
  const isDriverAssignOnly = (targetStatus) => {
    if (targetStatus !== 'pickup_assigned') return false;
    const flow = order?.repair_path === 'hq' ? STATUS_FLOW_HQ : STATUS_FLOW_ONSITE;
    const currentIdx = flow.indexOf(order?.status);
    const targetIdx = flow.indexOf('pickup_assigned');
    return currentIdx > targetIdx;
  };

  const handleChevronClick = (targetStatus) => {
    // Pre-fill driver when assigning from a later status
    if (targetStatus === 'pickup_assigned' && order?.assigned_driver_id) {
      chevronForm.setFieldsValue({ assigned_driver_id: order.assigned_driver_id });
    }
    // Intercept quotation_pending — redirect to create quotation
    if (targetStatus === 'quotation_pending') {
      Modal.confirm({
        title: t('repairs.createQuotationRequired'),
        content: t('repairs.createQuotationRequiredContent'),
        okText: t('repairs.createQuotation'),
        cancelText: t('common.cancel'),
        onOk: () => navigate(`/quotations/new?repair_order_id=${id}`),
      });
      return;
    }
    setChevronTarget(targetStatus);
  };

  const handleChevronConfirm = async () => {
    if (!chevronTarget) return;
    try {
      setChevronLoading(true);
      const values = await chevronForm.validateFields();

      // If clicking pickup_assigned from a later status, only assign driver without changing status
      if (isDriverAssignOnly(chevronTarget)) {
        await repairOrdersApi.assignDriver(id, {
          assigned_driver_id: values.assigned_driver_id,
        });
        message.success(t('common.save'));
      } else {
        const payload = {
          status: chevronTarget,
          notes: values.notes || null,
        };

        // Include driver when transitioning to pickup_assigned
        if (chevronTarget === 'pickup_assigned' && values.assigned_driver_id) {
          payload.assigned_driver_id = values.assigned_driver_id;
        }

        await repairOrdersApi.updateStatus(id, payload);
        message.success(getStatusLabel(t, chevronTarget));
      }

      setChevronTarget(null);
      chevronForm.resetFields();
      fetchOrder();
    } catch (error) {
      if (error.errorFields) return;
      message.error(getErrorMessage(error, t('errors.generic')));
    } finally {
      setChevronLoading(false);
    }
  };

  // ── Cancel / Unrepairable ───────────────────────────────────────────────────

  const openActionModal = (type) => {
    setActionType(type);
    actionForm.resetFields();
    setActionModalOpen(true);
  };

  const handleActionSubmit = async () => {
    try {
      const values = await actionForm.validateFields();
      setActionLoading(true);
      await repairOrdersApi.cancelRepairOrder(id, values.notes);
      message.success(t('orders.cancelSuccess'));
      setActionModalOpen(false);
      setActionType(null);
      fetchOrder();
    } catch (error) {
      if (error.errorFields) return;
      message.error(getErrorMessage(error, t('errors.generic')));
    } finally {
      setActionLoading(false);
    }
  };

  // ── Skip / Re-enable Quotation ──────────────────────────────────────────────

  const handleSkipQuotation = async () => {
    try {
      const values = await skipQuotForm.validateFields();
      setSkipQuotLoading(true);
      const reason = values.skip_quotation_reason === '__other__'
        ? values.custom_skip_reason
        : values.skip_quotation_reason;
      await repairOrdersApi.toggleQuotation(id, {
        requires_quotation: false,
        skip_quotation_reason: reason,
      });
      message.success(t('common.save'));
      setSkipQuotModalOpen(false);
      skipQuotForm.resetFields();
      fetchOrder();
    } catch (error) {
      if (error.errorFields) return;
      message.error(getErrorMessage(error, t('errors.generic')));
    } finally {
      setSkipQuotLoading(false);
    }
  };

  const handleReenableQuotation = async () => {
    Modal.confirm({
      title: 'Re-enable Quotation Requirement',
      content: 'This will set the repair order back to requiring a quotation. Continue?',
      okText: 'Re-enable',
      onOk: async () => {
        try {
          await repairOrdersApi.toggleQuotation(id, {
            requires_quotation: true,
            skip_quotation_reason: null,
          });
          message.success(t('common.save'));
          fetchOrder();
        } catch (error) {
          message.error(getErrorMessage(error, t('errors.generic')));
        }
      },
    });
  };

  // ── Render ──────────────────────────────────────────────────────────────────

  if (loading) return <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: 400 }}><Spin size="large" /></div>;
  if (!order) return <div>Repair order not found</div>;

  const currentStatus = order.status;
  const isTerminal = ['completed', 'cancelled'].includes(currentStatus);
  // Branch users can only edit a repair order while it's still in `new_request`.
  // Once a driver/quotation/repair is in motion, the form is locked.
  const canEdit = currentStatus === 'new_request';
  const canToggleQuotation = !isTerminal &&
    ['new_request', 'pickup_assigned', 'customer_no_show', 'quotation_pending'].includes(currentStatus);
  const hasActiveQuotation = (order.quotations || []).some(q =>
    ['draft', 'pending_hq_approval', 'pending_branch_approval', 'approved'].includes(q.status)
  );
  const hasApprovedQuotation = (order.quotations || []).some(q => q.status === 'approved');
  const canStartRepairing = hasApprovedQuotation || order.requires_quotation === false;

  const labelStyle = { color: '#8c8c8c', fontSize: 12, marginBottom: 2, textTransform: 'uppercase', letterSpacing: '0.5px' };
  const valueStyle = { fontSize: 14 };

  const quotationColumns = [
    {
      title: t('quotations.quotationRef'),
      dataIndex: 'quotation_number',
      key: 'quotation_number',
      render: (text, record) => (
        <Button type="link" style={{ padding: 0, height: 'auto' }} onClick={() => navigate(`/quotations/${record.id}`)}>
          {text}
        </Button>
      ),
    },
    {
      title: t('common.status'),
      dataIndex: 'status',
      key: 'status',
      render: (s) => {
        const colors = { draft: 'default', pending_hq_approval: 'volcano', pending_branch_approval: 'orange', approved: 'green', rejected: 'red', cancelled: 'default' };
        return <Tag color={colors[s] || 'blue'}>{t(`quotations.status.${s}`, { defaultValue: (s || '').replace(/_/g, ' ') })}</Tag>;
      },
    },
    {
      title: t('common.total'),
      dataIndex: 'total_amount',
      key: 'total_amount',
      align: 'right',
      render: (v) => <Text strong>{fmtAmount(v)}</Text>,
    },
    {
      title: t('quotations.invoiced'),
      dataIndex: 'is_invoiced',
      key: 'is_invoiced',
      render: (v) => v ? <Tag color="green">{t('common.yes')}</Tag> : <Tag>{t('common.no')}</Tag>,
    },
    {
      title: t('common.createdAt'),
      dataIndex: 'created_at',
      key: 'created_at',
      render: (v) => dayjs(v).format('YYYY-MM-DD HH:mm'),
    },
  ];

  return (
    <div>
      <PageHeader
        title={
          <Space>
            <ArrowLeftOutlined onClick={() => navigate('/repairs')} style={{ cursor: 'pointer' }} />
            <span>{t('repairs.repairOrder')}</span>
          </Space>
        }
        extra={
          <Space>
            {canEdit && (
              <Button icon={<EditOutlined />} onClick={() => navigate(`/repairs/${id}/edit`)}>
                {t('common.edit')}
              </Button>
            )}
            {!isTerminal && ['new_request', 'pickup_assigned', 'customer_no_show', 'quotation_pending'].includes(currentStatus) && (
              <Dropdown
                menu={{
                  items: [
                    {
                      key: 'cancel',
                      icon: <StopOutlined />,
                      label: t('repairs.cancelRepairOrder'),
                      danger: true,
                      onClick: () => openActionModal('cancelled'),
                    },
                  ],
                }}
                trigger={['click']}
                >
                  <Button icon={<MoreOutlined />} />
                </Dropdown>
            )}
          </Space>
        }
      />

      {/* Status Arrow Flow */}
      <StatusArrowFlow
        currentStatus={currentStatus}
        repairPath={order.repair_path}
        requiresQuotation={order.requires_quotation}
        hasDriver={!!order.assigned_driver_id}
        canStartRepairing={canStartRepairing}
        onStatusClick={null}
      />

      {/* Invoice-style Document Card */}
      <Card
        style={{ borderRadius: 8 }}
        styles={{ body: { padding: '32px 40px' } }}
      >
        {/* Document Header */}
        <Row justify="space-between" align="top" style={{ marginBottom: 32 }}>
          <Col>
            <Title level={3} style={{ margin: 0, letterSpacing: 1 }}>{t('repairs.title').toUpperCase()}</Title>
            <Tag
              color={STATUS_COLORS[currentStatus]}
              style={{ marginTop: 8, fontSize: 13, padding: '2px 12px' }}
            >
              {getStatusLabel(t, currentStatus)}
            </Tag>
            {order.repair_path && (
              <Tag style={{ marginTop: 8, marginLeft: 4, fontSize: 13, padding: '2px 12px' }} color="purple">
                {order.repair_path.toUpperCase()} {t('repairs.title').toUpperCase()}
              </Tag>
            )}
          </Col>
          <Col style={{ textAlign: 'right' }}>
            <div style={{ fontSize: 20, fontWeight: 700, fontFamily: 'monospace' }}>{order.repair_ref}</div>
            <div style={{ ...labelStyle, marginTop: 8 }}>{t('common.createdAt').toUpperCase()}</div>
            <div>{dayjs(order.created_at).format('YYYY-MM-DD HH:mm')}</div>
          </Col>
        </Row>

        <Divider style={{ margin: '0 0 24px 0' }} />

        {/* Branch / Customer / Driver */}
        <Row gutter={32} style={{ marginBottom: 28 }}>
          <Col xs={24} sm={8}>
            <div style={labelStyle}>{t('common.branch').toUpperCase()}</div>
            <div style={{ ...valueStyle, fontWeight: 600 }}>{order.branches?.name || '-'}</div>
            {order.branches?.code && (
              <div style={{ fontSize: 13, color: '#595959' }}>{order.branches.code}</div>
            )}
          </Col>
          <Col xs={24} sm={8}>
            <div style={labelStyle}>{t('common.customer').toUpperCase()}</div>
            <div style={{ ...valueStyle, fontWeight: 600 }}>{order.customers?.name || '-'}</div>
            {order.customers?.phone && (
              <div style={{ fontSize: 13, color: '#595959' }}>{order.customers.phone}</div>
            )}
            {order.customers?.email && (
              <div style={{ fontSize: 12, color: '#8c8c8c' }}>{order.customers.email}</div>
            )}
          </Col>
          <Col xs={24} sm={8}>
            <div style={labelStyle}>{t('repairs.assignedDriver').toUpperCase()}</div>
            <div style={{ ...valueStyle, fontWeight: 600 }}>
              {order.assigned_driver?.full_name || <Text type="secondary">—</Text>}
            </div>
            {order.requires_quotation !== undefined && (
              <>
                <div style={{ ...labelStyle, marginTop: 10 }}>{t('quotations.title').toUpperCase()}</div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 4 }}>
                  <Tag color={order.requires_quotation ? 'blue' : 'default'}>
                    {order.requires_quotation ? t('common.yes') : t('common.no')}
                  </Tag>
                </div>
                {order.skip_quotation_reason && (
                  <div style={{ marginTop: 6 }}>
                    <div style={labelStyle}>{t('common.notes').toUpperCase()}</div>
                    <div style={{ fontSize: 12, color: '#595959' }}>{order.skip_quotation_reason}</div>
                  </div>
                )}
              </>
            )}
          </Col>
        </Row>

        {/* Repair Location */}
        <div style={{ background: '#fafafa', borderRadius: 6, padding: '12px 16px', marginBottom: 24 }}>
          <Row gutter={24}>
            <Col xs={24} sm={4}>
              <div style={labelStyle}>{t('common.type').toUpperCase()}</div>
              <div style={valueStyle}>{t(`repairs.locationType.${order.repair_location_type}`, { defaultValue: LOCATION_TYPE_LABELS[order.repair_location_type] || '-' })}</div>
            </Col>
            <Col xs={24} sm={12}>
              <div style={labelStyle}>{t('common.address').toUpperCase()}</div>
              <div style={valueStyle}>{order.repair_location_address || '-'}</div>
              {(order.repair_location_postcode || order.repair_location_city || order.repair_location_state) && (
                <div style={{ ...valueStyle, color: '#595959', fontSize: 13, marginTop: 4 }}>
                  {[order.repair_location_postcode, order.repair_location_city, order.repair_location_state].filter(Boolean).join(', ')}
                </div>
              )}
            </Col>
            {order.repair_location_gps_lat && order.repair_location_gps_lng && (
              <Col xs={24} sm={8}>
                <div style={labelStyle}>GPS</div>
                <div style={valueStyle}>
                  {order.repair_location_gps_lat}, {order.repair_location_gps_lng}
                </div>
              </Col>
            )}
          </Row>
        </div>

        {/* COD + Return Required */}
        {(order.is_cod || order.return_required != null) && (
          <div style={{ background: '#fafafa', borderRadius: 6, padding: '12px 16px', marginBottom: 24 }}>
            <Row gutter={24}>
              {order.is_cod && (
                <Col xs={12} sm={8}>
                  <div style={labelStyle}>COD</div>
                  <Tag color="orange">{fmtAmount(order.cod_amount)}</Tag>
                </Col>
              )}
              {order.return_required != null && (
                <Col xs={12} sm={8}>
                  <div style={labelStyle}>RETURN REQUIRED</div>
                  <Tag color={order.return_required ? 'blue' : 'default'}>
                    {order.return_required ? t('common.yes') : t('common.no')}
                  </Tag>
                </Col>
              )}
            </Row>
          </div>
        )}

        {/* Appointment Info */}
        <div style={{ background: '#fafafa', borderRadius: 6, padding: '12px 16px', marginBottom: 24 }}>
          <Row gutter={24}>
            <Col xs={24} sm={12}>
              <div style={labelStyle}>{t('repairs.suggestedAppointment').toUpperCase()}</div>
              <div style={valueStyle}>
                {order.suggested_appointment_date
                  ? `${dayjs(order.suggested_appointment_date).format('YYYY-MM-DD')}${order.suggested_appointment_time_slot ? ` (${order.suggested_appointment_time_slot})` : ''}`
                  : t('repairs.notRequested')}
              </div>
            </Col>
            <Col xs={24} sm={12}>
              <div style={labelStyle}>{t('repairs.confirmedAppointment').toUpperCase()}</div>
              <div style={{ ...valueStyle, fontWeight: 600 }}>
                {order.confirmed_appointment_date
                  ? `${dayjs(order.confirmed_appointment_date).format('YYYY-MM-DD')}${order.confirmed_appointment_time_slot ? ` (${order.confirmed_appointment_time_slot})` : ''}`
                  : t('repairs.notConfirmed')}
              </div>
            </Col>
          </Row>
        </div>

        {/* Issue Description */}
        <div style={{ marginBottom: 24 }}>
          <div style={labelStyle}>{t('repairs.issueDescriptionLabel').toUpperCase()}</div>
          <div style={{
            padding: '12px 16px', background: '#fff', border: '1px solid #f0f0f0',
            borderRadius: 6, whiteSpace: 'pre-wrap', fontSize: 14, lineHeight: 1.6,
          }}>
            {order.issue_description}
          </div>
        </div>

        {/* Photos */}
        {order.photos && order.photos.length > 0 && (
          <div style={{ marginBottom: 24 }}>
            <div style={labelStyle}>{t('repairs.photos').toUpperCase()} ({order.photos.length})</div>
            <Image.PreviewGroup>
              <Space wrap style={{ marginTop: 8 }}>
                {order.photos.map((url, idx) => (
                  <Image key={idx} src={url} width={100} height={100} style={{ objectFit: 'cover', borderRadius: 4 }} />
                ))}
              </Space>
            </Image.PreviewGroup>
          </div>
        )}

        <Divider style={{ margin: '28px 0 20px' }} />

        {/* Footer: Created By + Quotations summary */}
        <Row gutter={24}>
          <Col xs={24} sm={8}>
            <div style={labelStyle}>{t('repairs.createdBy').toUpperCase()}</div>
            <div style={valueStyle}>{order.created_by_user?.full_name || '-'}</div>
          </Col>
          <Col xs={24} sm={8}>
            <div style={labelStyle}>{t('repairs.repairPath').toUpperCase()}</div>
            <div style={{ marginTop: 4 }}>
              {order.repair_path
                ? <Tag color="purple">{order.repair_path === 'hq' ? t('repairs.hqRepair') : t('repairs.onSiteRepair')}</Tag>
                : <Text type="secondary">{t('repairs.notDetermined')}</Text>
              }
            </div>
          </Col>
          <Col xs={24} sm={8}>
          </Col>
        </Row>
      </Card>

      {/* Supplementary Cards below the document */}
      <Row gutter={[16, 16]} style={{ marginTop: 16 }}>
        {/* Quotations Table */}
        {(order.quotations || []).length > 0 && (
          <Col xs={24}>
            <Card
              title={`${t('quotations.title')} (${order.quotations.length})`}
              size="small"
              extra={
                !isTerminal && order.requires_quotation !== false && !hasActiveQuotation && (
                  <Button
                    type="primary"
                    size="small"
                    icon={<FileAddOutlined />}
                    onClick={() => navigate(`/quotations/new?repair_order_id=${id}`)}
                  >
                    {t('repairs.createQuotation')}
                  </Button>
                )
              }
            >
              <Table
                rowKey="id"
                columns={quotationColumns}
                dataSource={order.quotations}
                pagination={false}
                size="small"
                onRow={(record) => ({
                  onClick: () => navigate(`/quotations/${record.id}`),
                  style: { cursor: 'pointer' },
                })}
              />
            </Card>
          </Col>
        )}

        {/* Status History */}
        <Col xs={24}>
          <Card title={t('repairs.statusHistory')} size="small">
            <Timeline
              mode="left"
              items={(order.status_log || []).map(log => ({
                color: STATUS_COLORS[log.to_status] === 'default' ? 'gray' : (STATUS_COLORS[log.to_status] || 'blue'),
                children: (
                  <div>
                    <div>
                      <Tag color={STATUS_COLORS[log.to_status]} size="small">
                        {getStatusLabel(t, log.to_status)}
                      </Tag>
                      <Text type="secondary" style={{ fontSize: 12, marginLeft: 8 }}>
                        {dayjs(log.changed_at).format('YYYY-MM-DD HH:mm')}
                        {log.changed_by_user && ` — ${log.changed_by_user.full_name}`}
                      </Text>
                    </div>
                    {log.notes && <div style={{ fontSize: 12, color: '#555', marginTop: 4 }}>{log.notes}</div>}
                  </div>
                ),
              }))}
            />
          </Card>
        </Col>
      </Row>

      {/* Chevron Status Change Confirmation */}
      <Modal
        title={chevronTarget && isDriverAssignOnly(chevronTarget) ? t('repairs.assignedDriver') : t('orders.orderStatus')}
        open={!!chevronTarget}
        onOk={handleChevronConfirm}
        onCancel={() => { setChevronTarget(null); chevronForm.resetFields(); }}
        confirmLoading={chevronLoading}
        okText={t('common.confirm')}
        cancelText={t('common.cancel')}
        okButtonProps={{
          disabled: !!(chevronTarget && isDriverAssignOnly(chevronTarget) &&
            watchedDriverId === order?.assigned_driver_id),
        }}
        destroyOnClose
      >
        {chevronTarget && isDriverAssignOnly(chevronTarget) ? (
          <div style={{ marginBottom: 16 }}>
            <Tag color={STATUS_COLORS[currentStatus]}>{getStatusLabel(t, currentStatus)}</Tag>
          </div>
        ) : (
          <div style={{ marginBottom: 16 }}>
            <Tag color={STATUS_COLORS[currentStatus]}>{getStatusLabel(t, currentStatus)}</Tag>
            <Text> → </Text>
            <Tag color={STATUS_COLORS[chevronTarget]}>{getStatusLabel(t, chevronTarget)}</Tag>
          </div>
        )}
        <Form form={chevronForm} layout="vertical">
          {/* Show driver selector when transitioning to pickup_assigned and no driver assigned yet */}
          {chevronTarget === 'pickup_assigned' && (!order?.assigned_driver_id || isDriverAssignOnly(chevronTarget)) && (
            <Form.Item
              name="assigned_driver_id"
              label={t('repairs.assignedDriver')}
              rules={[{ required: true, message: t('repairs.assignedDriver') }]}
            >
              <Select
                placeholder={t('repairs.assignedDriver')}
                showSearch
                optionFilterProp="label"
                options={drivers.map(d => ({ label: d.full_name, value: d.id }))}
              />
            </Form.Item>
          )}
          {!(chevronTarget && isDriverAssignOnly(chevronTarget)) && (
            <Form.Item name="notes" label={t('common.notes')} style={{ marginBottom: 0 }}>
              <Input.TextArea rows={3} placeholder={t('common.notes')} />
            </Form.Item>
          )}
        </Form>
      </Modal>

      {/* Cancel / Unrepairable Modal */}
      <Modal
        title={actionType === 'cancelled' ? t('repairs.cancelRepairOrder') : t('repairs.markUnrepairable')}
        open={actionModalOpen}
        onOk={handleActionSubmit}
        onCancel={() => { setActionModalOpen(false); setActionType(null); }}
        confirmLoading={actionLoading}
        okText={actionType === 'cancelled' ? t('repairs.cancelRepairOrder') : t('repairs.markUnrepairableShort')}
        cancelText={t('common.cancel')}
        okButtonProps={{ danger: true }}
        destroyOnClose
      >
        <Form form={actionForm} layout="vertical">
          <Form.Item
            name="notes"
            label={t('common.notes')}
            rules={[{ required: true, message: t('common.required') }]}
          >
            <Input.TextArea
              rows={3}
              placeholder={t('common.notes')}
            />
          </Form.Item>
        </Form>
      </Modal>

      {/* Skip Quotation Modal */}
      <Modal
        title="Skip Quotation"
        open={skipQuotModalOpen}
        onOk={handleSkipQuotation}
        onCancel={() => { setSkipQuotModalOpen(false); skipQuotForm.resetFields(); }}
        confirmLoading={skipQuotLoading}
        okText="Skip Quotation"
        destroyOnClose
      >
        <div style={{ marginBottom: 16 }}>
          <Text type="secondary">
            This will mark the repair order as not requiring a quotation. You can re-enable it later if needed.
          </Text>
        </div>
        <Form form={skipQuotForm} layout="vertical">
          <Form.Item
            name="skip_quotation_reason"
            label="Reason for skipping"
            rules={[{ required: true, message: 'Please select a reason' }]}
          >
            <Select
              placeholder="Select a reason"
              options={[
                { label: 'Under warranty', value: 'Under warranty' },
                { label: 'Goodwill', value: 'Goodwill' },
                { label: 'Minor adjustment', value: 'Minor adjustment' },
                { label: 'No parts needed', value: 'No parts needed' },
                { label: 'Other', value: '__other__' },
              ]}
            />
          </Form.Item>
          <Form.Item noStyle shouldUpdate={(prev, cur) => prev.skip_quotation_reason !== cur.skip_quotation_reason}>
            {({ getFieldValue }) =>
              getFieldValue('skip_quotation_reason') === '__other__' ? (
                <Form.Item
                  name="custom_skip_reason"
                  label="Custom reason"
                  rules={[{ required: true, message: 'Please enter a reason' }]}
                >
                  <Input.TextArea rows={2} placeholder="Enter reason for skipping quotation..." />
                </Form.Item>
              ) : null
            }
          </Form.Item>
        </Form>
      </Modal>

    </div>
  );
}
