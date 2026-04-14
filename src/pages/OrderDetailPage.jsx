import { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Card, Descriptions, Table, Tag, Button, Space, Modal, Form, Select, Tooltip, Dropdown,
  Input, DatePicker, Timeline, Spin, message, Divider, Row, Col, Typography, Progress,
} from 'antd';
import {
  ArrowLeftOutlined, StopOutlined, PauseCircleOutlined, LockOutlined,
  MoreOutlined, FileTextOutlined, EditOutlined, RollbackOutlined,
} from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { salesOrdersApi } from '../api/salesOrders';
import { loanApplicationsApi } from '../api/loanApplications';
import { invoicesApi } from '../api/invoices';
import { getErrorMessage } from '../utils/apiHelpers';
import PageHeader from '../components/common/PageHeader';
import { CURRENCY } from '../utils/constants';
import { useAuth } from '../context/AuthContext';
import { hasPermission } from '../utils/permissions';
import dayjs from 'dayjs';

const { Text, Title } = Typography;

const STATUS_COLORS = {
  new_order: 'blue', pending_branch_approval: 'orange', pending_hq_approval: 'volcano',
  pending_payment: 'gold', processing: 'cyan', ready_for_loading: 'geekblue',
  ready_to_ship: 'purple', out_for_delivery: 'lime', delivery_failed: 'red',
  ready_for_pickup: 'magenta', completed: 'green', cancelled: 'default', on_hold: 'warning',
};

const STATUS_LABEL_FALLBACK = {
  new_order: 'New Order', pending_branch_approval: 'Pending Branch Approval',
  pending_hq_approval: 'Pending HQ Approval', pending_payment: 'Pending Payment',
  processing: 'Processing', ready_for_loading: 'Ready for Loading',
  ready_to_ship: 'Ready to Ship', out_for_delivery: 'Out for Delivery',
  delivery_failed: 'Delivery Failed', ready_for_pickup: 'Ready for Pickup',
  completed: 'Completed', cancelled: 'Cancelled', on_hold: 'On Hold',
};

// Translation-aware status label lookup. Falls back to English if a key isn't in the locale.
const getStatusLabel = (t, status) =>
  t(`orders.status.${status}`, { defaultValue: STATUS_LABEL_FALLBACK[status] || status });

// Statuses that admin can freely click/change to via the chevron arrows
const ADMIN_CHANGEABLE_STATUSES = [
  'new_order', 'pending_branch_approval', 'pending_hq_approval', 'pending_payment', 'processing',
];

// Tooltips for statuses that cannot be manually changed by admin
const AUTO_STATUS_TOOLTIPS = {
  ready_for_loading: 'Updated by Planner when delivery is planned',
  ready_to_ship: 'Updated by Loader after items are loaded onto vehicle',
  ready_for_pickup: 'Updated by Planner when pickup is planned',
  out_for_delivery: 'Updated by Driver when delivery starts',
  completed: 'Updated automatically when delivery is confirmed or customer picks up',
};

// Define the main happy-path flow for the arrow stepper
const STATUS_FLOW_DELIVERY = [
  'new_order', 'pending_branch_approval', 'pending_hq_approval',
  'processing', 'ready_for_loading', 'ready_to_ship', 'out_for_delivery', 'completed',
];
const STATUS_FLOW_DELIVERY_LOAN = [
  'new_order', 'pending_branch_approval', 'pending_hq_approval', 'pending_payment',
  'processing', 'ready_for_loading', 'ready_to_ship', 'out_for_delivery', 'completed',
];
const STATUS_FLOW_PICKUP = [
  'new_order', 'pending_branch_approval', 'pending_hq_approval',
  'processing', 'ready_for_pickup', 'completed',
];
const STATUS_FLOW_PICKUP_LOAN = [
  'new_order', 'pending_branch_approval', 'pending_hq_approval', 'pending_payment',
  'processing', 'ready_for_pickup', 'completed',
];
const EXCEPTION_STATUSES = ['cancelled', 'on_hold', 'delivery_failed'];

// Colors per status for the arrow bar
const STATUS_BAR_COLORS = {
  new_order: '#1890ff',
  pending_branch_approval: '#fa8c16',
  pending_hq_approval: '#fa541c',
  pending_payment: '#faad14',
  processing: '#13c2c2',
  ready_for_loading: '#2f54eb',
  ready_to_ship: '#722ed1',
  out_for_delivery: '#52c41a',
  ready_for_pickup: '#eb2f96',
  completed: '#87d068',
  cancelled: '#bfbfbf',
  on_hold: '#faad14',
  delivery_failed: '#ff4d4f',
};

const CHEVRON_HEIGHT = 40;
const ARROW_WIDTH = 14;

function ChevronArrow({ color, isFirst, isLast, isActive, isCurrent, label, onClick, clickable, tooltip }) {
  const bg = isActive ? color : '#e8e8e8';
  const textColor = isActive ? '#fff' : 'rgba(0,0,0,0.35)';

  const arrow = (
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
      <div
        style={{
          position: 'absolute',
          inset: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          paddingLeft: isFirst ? 0 : ARROW_WIDTH / 2,
          paddingRight: isLast ? 0 : ARROW_WIDTH / 2,
          pointerEvents: 'none',
        }}
      >
        <span
          style={{
            fontSize: 11,
            fontWeight: isCurrent ? 700 : 500,
            color: textColor,
            textAlign: 'center',
            lineHeight: 1.2,
            textShadow: isActive ? '0 1px 2px rgba(0,0,0,0.15)' : 'none',
          }}
        >
          {label}
        </span>
      </div>
    </div>
  );

  // Wrap with Ant Tooltip only when there's a tooltip string (non-clickable auto statuses)
  // Import Tooltip from antd at the top of the file
  return arrow;
}

function StatusArrowFlow({ currentStatus, isSelfPickup, requiresLoan, statusLog, onStatusClick }) {
  const { t } = useTranslation();
  const flow = isSelfPickup
    ? (requiresLoan ? STATUS_FLOW_PICKUP_LOAN : STATUS_FLOW_PICKUP)
    : (requiresLoan ? STATUS_FLOW_DELIVERY_LOAN : STATUS_FLOW_DELIVERY);
  const isException = EXCEPTION_STATUSES.includes(currentStatus);
  const isTerminal = ['completed', 'cancelled'].includes(currentStatus);

  // Only highlight up to the current status position in the flow
  const currentIdx = flow.indexOf(currentStatus);

  return (
    <div style={{ marginBottom: 16 }}>
      <div style={{ display: 'flex', gap: 2 }}>
        {flow.map((status, idx) => {
          const color = STATUS_BAR_COLORS[status] || '#d9d9d9';
          const isActive = currentIdx >= 0 ? idx <= currentIdx : status === currentStatus;
          const isCurrent = !isException && status === currentStatus;
          const autoTooltip = AUTO_STATUS_TOOLTIPS[status];
          // Branch portal: chevron is read-only (status changes are handled via action buttons, not by clicking the bar)
          const chevron = (
            <ChevronArrow
              color={color}
              isFirst={idx === 0}
              isLast={idx === flow.length - 1}
              isActive={isActive}
              isCurrent={isCurrent}
              label={getStatusLabel(t, status)}
              clickable={false}
            />
          );

          // Wrap non-admin statuses with tooltip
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

const LOAN_STATUS_COLORS = {
  draft: 'default', pending_submission: 'orange', submitted: 'blue',
  pending_approval: 'gold', approved: 'green', rejected: 'red',
  disbursed: 'cyan', cancelled: 'default',
};

const fmt = (v) => Number(v || 0).toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export default function SalesOrderDetailPage() {
  const { t } = useTranslation();
  const { id } = useParams();
  const { user } = useAuth();
  const canApproveOrder = hasPermission(user, 'orders.approve_branch');
  const canCreateBranchPurchase = hasPermission(user, 'orders.create_branch_purchase');
  const navigate = useNavigate();

  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loanApps, setLoanApps] = useState([]);

  // Chevron click — change to any admin-changeable status
  const [chevronTarget, setChevronTarget] = useState(null); // status key to change to
  const [chevronLoading, setChevronLoading] = useState(false);

  // Cancel / On Hold modal
  const [actionModalOpen, setActionModalOpen] = useState(false);
  const [actionType, setActionType] = useState(null); // 'cancelled' or 'on_hold'
  const [actionLoading, setActionLoading] = useState(false);
  const [actionForm] = Form.useForm();


  const [backdateModalOpen, setBackdateModalOpen] = useState(false);
  const [backdateLoading, setBackdateLoading] = useState(false);
  const [backdateForm] = Form.useForm();

  // Issue invoice
  const [issuingInvoice, setIssuingInvoice] = useState(false);

  const fetchOrder = useCallback(async () => {
    setLoading(true);
    try {
      const res = await salesOrdersApi.getSalesOrder(id);
      // Permission guard: users without orders.create_branch_purchase cannot view branch_purchase orders
      if (res.data?.order_type === 'branch_purchase' && !canCreateBranchPurchase) {
        message.error(t('orders.loadOneFailed'));
        navigate('/orders');
        return;
      }
      setOrder(res.data);
    } catch (error) {
      message.error(getErrorMessage(error, t('orders.loadOneFailed')));
    } finally {
      setLoading(false);
    }
  }, [id, canCreateBranchPurchase, navigate, t]);

  const fetchLoanApps = useCallback(async () => {
    try {
      const res = await loanApplicationsApi.getByOrder(id);
      setLoanApps(res.data || []);
    } catch { /* ignore if no loan apps */ }
  }, [id]);

  useEffect(() => {
    fetchOrder();
    fetchLoanApps();
  }, [id]);

  // Chevron click handler — show confirmation
  const handleChevronClick = (targetStatus) => {
    setChevronTarget(targetStatus);
  };

  const handleChevronConfirm = async () => {
    if (!chevronTarget) return;
    try {
      setChevronLoading(true);
      await salesOrdersApi.updateStatus(id, { status: chevronTarget });
      message.success(getStatusLabel(t, chevronTarget));
      setChevronTarget(null);
      fetchOrder();
    } catch (error) {
      message.error(getErrorMessage(error, t('errors.generic')));
    } finally {
      setChevronLoading(false);
    }
  };

  // Cancel / On Hold handler
  const openActionModal = (type) => {
    setActionType(type);
    actionForm.resetFields();
    setActionModalOpen(true);
  };

  const handleActionSubmit = async () => {
    try {
      const values = await actionForm.validateFields();
      setActionLoading(true);
      if (actionType === 'on_hold') {
        await salesOrdersApi.setOnHold(id, values.notes);
        message.success(getStatusLabel(t, 'on_hold'));
      } else {
        await salesOrdersApi.cancelOrder(id, values.notes);
        message.success(t('orders.cancelSuccess'));
      }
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



  const handleIssueInvoice = (invoiceType) => {
    const label = invoiceType === 'hq_to_customer' ? 'Customer' : 'Branch';
    Modal.confirm({
      title: `Issue ${label} Invoice`,
      content: `Are you sure you want to generate a ${label.toLowerCase()} invoice for this sales order?`,
      okText: 'Yes, Issue Invoice',
      onOk: async () => {
        try {
          setIssuingInvoice(true);
          await invoicesApi.createFromSalesOrder({
            sales_order_id: id,
            invoice_type: invoiceType,
          });
          message.success(`${label} invoice created successfully`);
          fetchOrder();
        } catch (error) {
          message.error(getErrorMessage(error, 'Failed to create invoice'));
        } finally {
          setIssuingInvoice(false);
        }
      },
    });
  };

  const handleBackdate = async () => {
    try {
      const values = await backdateForm.validateFields();
      setBackdateLoading(true);
      await salesOrdersApi.backdateOrder(id, values.official_order_date.format('YYYY-MM-DD'));
      message.success('Order date updated');
      setBackdateModalOpen(false);
      fetchOrder();
    } catch (error) {
      if (error.errorFields) return;
      message.error(getErrorMessage(error, 'Failed to backdate'));
    } finally {
      setBackdateLoading(false);
    }
  };

  if (loading) return <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: 400 }}><Spin size="large" /></div>;
  if (!order) return <div>Order not found</div>;

  const currentStatus = order.status;
  const isTerminal = ['completed', 'cancelled'].includes(currentStatus);

  const items = order.items || [];
  const subtotal = items.reduce((sum, item) => sum + (item.unit_price * item.quantity), 0);
  const totalDiscount = items.reduce((sum, item) => sum + Number(item.hq_mandated_discount_amount || 0), 0)
    + Number(order.discount_voucher_amount || 0);
  const grandTotal = subtotal - totalDiscount;

  const itemColumns = [
    {
      title: '#',
      key: 'index',
      width: 45,
      align: 'center',
      render: (_, __, i) => <Text type="secondary">{i + 1}</Text>,
    },
    {
      title: t('common.product'),
      key: 'description',
      render: (_, r) => (
        <div>
          <div style={{ fontWeight: 500 }}>
            {r.product_variants?.products?.name || '-'}
            {r.is_free_gift && <Tag color="green" style={{ marginLeft: 8 }}>{t('orders.freeGift')}</Tag>}
          </div>
          <Text type="secondary" style={{ fontSize: 12 }}>
            {r.product_variants?.variant_name || '-'} &middot; {t('common.sku')}: {r.product_variants?.sku_code || '-'}
          </Text>
        </div>
      ),
    },
    {
      title: t('common.qty'),
      dataIndex: 'quantity',
      key: 'quantity',
      width: 70,
      align: 'center',
    },
    {
      title: t('common.unitPrice'),
      dataIndex: 'unit_price',
      key: 'unit_price',
      width: 130,
      align: 'right',
      render: (v) => fmt(v),
    },
    {
      title: t('common.discount'),
      key: 'discount',
      width: 130,
      align: 'right',
      render: (_, r) => r.hq_mandated_discount_amount > 0
        ? `(${fmt(r.hq_mandated_discount_amount)})`
        : '-',
    },
    {
      title: t('common.amount'),
      key: 'total',
      width: 140,
      align: 'right',
      render: (_, r) => {
        const lineTotal = (r.unit_price * r.quantity) - Number(r.hq_mandated_discount_amount || 0);
        return <Text strong>{fmt(lineTotal)}</Text>;
      },
    },
  ];

  const loanColumns = [
    {
      title: t('loans.loanProvider'),
      key: 'provider',
      width: 140,
      render: (_, r) => (
        <div>
          <Text strong style={{ fontSize: 13 }}>{r.loan_providers?.name || '-'}</Text>
          {r.loan_providers?.code && (
            <div><Text type="secondary" style={{ fontSize: 11 }}>{r.loan_providers.code}</Text></div>
          )}
        </div>
      ),
    },
    {
      title: t('loans.applicantName'),
      key: 'applicant',
      width: 180,
      render: (_, r) => (
        <div>
          <div>{r.applicant_name || '-'}</div>
          {r.applicant_ic_number && <Text type="secondary" style={{ fontSize: 11 }}>{r.applicant_ic_number}</Text>}
        </div>
      ),
    },
    {
      title: t('loans.appliedAmount'),
      dataIndex: 'applied_amount',
      key: 'amount',
      width: 130,
      align: 'right',
      render: (v) => <Text strong>{CURRENCY.SYMBOL} {fmt(v)}</Text>,
    },
    {
      title: t('common.status'),
      dataIndex: 'status',
      key: 'status',
      width: 140,
      render: (v) => <Tag color={LOAN_STATUS_COLORS[v]}>{t(`loans.status.${v}`, { defaultValue: (v || '').replace(/_/g, ' ') })}</Tag>,
    },
    {
      title: t('orders.orderRef'),
      dataIndex: 'reference_number',
      key: 'ref',
      width: 120,
      render: (v) => v ? <Text copyable style={{ fontSize: 12, fontFamily: 'monospace' }}>{v}</Text> : '-',
    },
    {
      title: t('common.date'),
      key: 'timeline',
      width: 160,
      render: (_, r) => {
        const dates = [
          r.submitted_at && { label: t('loans.submittedShort'), date: r.submitted_at },
          r.approved_at && { label: t('loans.approvedShort'), date: r.approved_at },
          r.disbursed_at && { label: t('loans.disbursedShort'), date: r.disbursed_at },
        ].filter(Boolean);
        if (dates.length === 0) return <Text type="secondary" style={{ fontSize: 11 }}>—</Text>;
        return (
          <div>
            {dates.map((d) => (
              <div key={d.label} style={{ fontSize: 11, lineHeight: '18px' }}>
                <Text type="secondary">{d.label}:</Text>{' '}
                <Text style={{ fontSize: 11 }}>{dayjs(d.date).format('DD MMM YYYY')}</Text>
              </div>
            ))}
          </div>
        );
      },
    },
    {
      title: t('common.notes'),
      key: 'notes',
      width: 200,
      render: (_, r) => {
        if (r.rejection_reason) return <Text type="danger" style={{ fontSize: 12, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{r.rejection_reason}</Text>;
        return r.notes ? <Text type="secondary" style={{ fontSize: 12, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{r.notes}</Text> : '-';
      },
    },
  ];

  const sectionStyle = { marginBottom: 16 };
  const labelStyle = { color: '#8c8c8c', fontSize: 12, marginBottom: 2, textTransform: 'uppercase', letterSpacing: '0.5px' };
  const valueStyle = { fontSize: 14 };

  return (
    <div>
      <PageHeader
        title={
          <Space>
            <ArrowLeftOutlined onClick={() => navigate('/orders')} style={{ cursor: 'pointer' }} />
            <span>{t('orders.orderDetail')}</span>
          </Space>
        }
        extra={
          <Space>
            {currentStatus === 'new_order' && (
              <Button type="primary" onClick={() => {
                Modal.confirm({
                  title: t('orders.submitApprovalTitle'),
                  content: t('orders.submitApprovalTitle'),
                  okText: t('common.confirm'),
                  cancelText: t('common.cancel'),
                  onOk: async () => {
                    try {
                      await salesOrdersApi.submitForApproval(order.id);
                      message.success(t('orders.submitApprovalSuccess'));
                      fetchOrder();
                    } catch (err) { message.error(getErrorMessage(err)); }
                  },
                });
              }}>
                {t('common.submitForApproval')}
              </Button>
            )}
            {currentStatus === 'pending_branch_approval' && canApproveOrder && (
              <Button type="primary" onClick={() => {
                Modal.confirm({
                  title: t('orders.approveTitle'),
                  content: t('orders.approveContent'),
                  okText: t('common.approve'),
                  cancelText: t('common.cancel'),
                  onOk: async () => {
                    try {
                      await salesOrdersApi.branchApprove(order.id);
                      message.success(t('orders.approveSuccess'));
                      fetchOrder();
                    } catch (err) { message.error(getErrorMessage(err)); }
                  },
                });
              }}>
                {t('common.approve')}
              </Button>
            )}
            {currentStatus === 'pending_branch_approval' && (
              <Button icon={<RollbackOutlined />} onClick={() => {
                Modal.confirm({
                  title: t('orders.revertTitle'),
                  content: t('orders.revertContent'),
                  okText: t('common.confirm'),
                  cancelText: t('common.cancel'),
                  onOk: async () => {
                    try {
                      await salesOrdersApi.revertToNewOrder(order.id);
                      message.success(t('orders.revertSuccess'));
                      fetchOrder();
                    } catch (err) { message.error(getErrorMessage(err)); }
                  },
                });
              }}>
                {t('orders.revertToNewOrder')}
              </Button>
            )}
            {currentStatus === 'new_order' && (
              <Button icon={<EditOutlined />} onClick={() => navigate(`/orders/${id}/edit`)}>
                {t('orders.editOrder')}
              </Button>
            )}
            {!isTerminal && (
              <Dropdown
                menu={{
                  items: [
                    (() => {
                      const activeInvoiceStatuses = ['draft', 'issued', 'partially_paid', 'overdue', 'paid'];
                      const hasActiveInvoice = (order.invoices || []).some(inv => activeInvoiceStatuses.includes(inv.status));
                      const activeLoanStatuses = ['draft', 'pending_submission', 'submitted', 'pending_approval', 'approved', 'disbursed'];
                      const hasActiveLoan = loanApps.some(l => activeLoanStatuses.includes(l.status));
                      const blocked = hasActiveInvoice || hasActiveLoan;
                      const cancelLabel = t('orders.cancelOrderTitle');
                      return {
                        key: 'cancel',
                        icon: <StopOutlined />,
                        label: blocked ? <Tooltip title={t('orders.cancelOrderContent')}>{cancelLabel}</Tooltip> : cancelLabel,
                        danger: true,
                        disabled: blocked,
                        onClick: blocked ? undefined : () => openActionModal('cancelled'),
                      };
                    })(),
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
        isSelfPickup={order.is_self_pickup}
        requiresLoan={order.requires_loan_application}
        statusLog={order.status_log}
        onStatusClick={null}
      />

      {/* Invoice-style Document */}
      <Card
        style={{ borderRadius: 8 }}
        styles={{ body: { padding: '32px 40px' } }}
      >
        {/* Document Header */}
        <Row justify="space-between" align="top" style={{ marginBottom: 32 }}>
          <Col>
            <Title level={3} style={{ margin: 0, letterSpacing: 1 }}>{t('orders.title').toUpperCase()}</Title>
            <Tag
              color={STATUS_COLORS[currentStatus]}
              style={{ marginTop: 8, fontSize: 13, padding: '2px 12px' }}
            >
              {getStatusLabel(t, currentStatus)}
            </Tag>
          </Col>
          <Col style={{ textAlign: 'right' }}>
            <div style={{ fontSize: 20, fontWeight: 700, fontFamily: 'monospace' }}>{order.order_ref}</div>
            <div style={{ ...labelStyle, marginTop: 8 }}>{t('orders.orderDate').toUpperCase()}</div>
            <div>{order.official_order_date || dayjs(order.created_at).format('YYYY-MM-DD')}</div>
            <div style={{ ...labelStyle, marginTop: 6 }}>{t('common.createdAt').toUpperCase()}</div>
            <div>{dayjs(order.created_at).format('YYYY-MM-DD HH:mm')}</div>
          </Col>
        </Row>

        <Divider style={{ margin: '0 0 24px 0' }} />

        {/* From / To / Order Info */}
        <Row gutter={32} style={{ marginBottom: 28 }}>
          <Col xs={24} sm={8}>
            <div style={labelStyle}>{t('common.branch').toUpperCase()}</div>
            <div style={{ ...valueStyle, fontWeight: 600 }}>{order.branches?.name || '-'}</div>
          </Col>
          <Col xs={24} sm={8}>
            <div style={labelStyle}>{t('common.customer').toUpperCase()}</div>
            <div style={{ ...valueStyle, fontWeight: 600 }}>{order.customers?.name || '-'}</div>
            {order.customers?.phone && (
              <div style={{ fontSize: 13, color: '#595959' }}>{order.customers.phone}</div>
            )}
          </Col>
          <Col xs={24} sm={8}>
            <div style={labelStyle}>{t('orders.orderType').toUpperCase()}</div>
            <Tag color={order.order_type === 'branch_purchase' ? 'purple' : 'blue'} style={{ marginTop: 2 }}>
              {order.order_type === 'branch_purchase' ? t('orders.branchPurchase') : t('orders.customerPurchase')}
            </Tag>
            {order.requires_loan_application && (
              <>
                <div style={{ ...labelStyle, marginTop: 10 }}>{t('orders.requiresLoan').toUpperCase()}</div>
                <Tag color="red">{t('common.yes')}</Tag>
              </>
            )}
            {order.is_cod && (
              <>
                <div style={{ ...labelStyle, marginTop: 10 }}>COD</div>
                <Tag color="orange">{CURRENCY.SYMBOL} {fmt(order.cod_amount)}</Tag>
              </>
            )}
          </Col>
        </Row>

        {/* Delivery Info */}
        {(!order.is_self_pickup && order.delivery_address) && (
          <div style={{ background: '#fafafa', borderRadius: 6, padding: '12px 16px', marginBottom: 24 }}>
            <Row gutter={24}>
              <Col xs={24} sm={14}>
                <div style={labelStyle}>{t('orders.deliveryAddress').toUpperCase()}</div>
                <div style={valueStyle}>{order.delivery_address}</div>
                {(order.delivery_postcode || order.delivery_city || order.delivery_state) && (
                  <div style={{ ...valueStyle, color: '#595959', fontSize: 13, marginTop: 4 }}>
                    {[order.delivery_postcode, order.delivery_city, order.delivery_state].filter(Boolean).join(', ')}
                  </div>
                )}
              </Col>
              {order.preferred_delivery_date && (
                <Col xs={24} sm={5}>
                  <div style={labelStyle}>{t('orders.deliveryDate').toUpperCase()}</div>
                  <div style={valueStyle}>{order.preferred_delivery_date} {order.preferred_delivery_time_slot || ''}</div>
                </Col>
              )}
              {order.delivery_remarks && (
                <Col xs={24} sm={5}>
                  <div style={labelStyle}>{t('common.remarks').toUpperCase()}</div>
                  <div style={valueStyle}>{order.delivery_remarks}</div>
                </Col>
              )}
            </Row>
          </div>
        )}
        {order.is_self_pickup && (
          <div style={{ background: '#fafafa', borderRadius: 6, padding: '12px 16px', marginBottom: 24 }}>
            <div style={labelStyle}>{t('orders.selfPickup').toUpperCase()}</div>
            <div style={valueStyle}>{t('orders.selfPickup')}</div>
          </div>
        )}

        {/* Line Items */}
        <Table
          rowKey="id"
          columns={itemColumns}
          dataSource={items}
          pagination={false}
          size="small"
          style={{ marginBottom: 0 }}
          rowClassName={(_, i) => i % 2 === 0 ? '' : 'ant-table-row-light'}
        />

        {/* Totals */}
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 2 }}>
          <div style={{ width: 320 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 16px', borderBottom: '1px solid #f0f0f0' }}>
              <Text type="secondary">{t('common.subtotal')}</Text>
              <Text>{CURRENCY.SYMBOL} {fmt(subtotal)}</Text>
            </div>

            {totalDiscount > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 16px', borderBottom: '1px solid #f0f0f0' }}>
                <Text type="secondary">{t('common.discount')}</Text>
                <Text type="danger">({CURRENCY.SYMBOL} {fmt(totalDiscount)})</Text>
              </div>
            )}

            {order.discount_voucher_amount > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 16px', borderBottom: '1px solid #f0f0f0' }}>
                <Text type="secondary" style={{ fontSize: 12, paddingLeft: 12 }}>{t('orders.discountVoucher')}</Text>
                <Text type="secondary" style={{ fontSize: 12 }}>({CURRENCY.SYMBOL} {fmt(order.discount_voucher_amount)})</Text>
              </div>
            )}

            {order.customer_deposit_amount > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 16px', borderBottom: '1px solid #f0f0f0' }}>
                <Text type="secondary">{t('orders.customerDeposit')} ({order.deposit_handling?.replace(/_/g, ' ')})</Text>
                <Text>{CURRENCY.SYMBOL} {fmt(order.customer_deposit_amount)}</Text>
              </div>
            )}

            <div style={{
              display: 'flex', justifyContent: 'space-between', padding: '14px 16px',
              background: '#f6f6f6', borderRadius: '0 0 6px 6px',
            }}>
              <Text strong style={{ fontSize: 15 }}>{t('common.total').toUpperCase()}</Text>
              <Text strong style={{ fontSize: 17 }}>{CURRENCY.SYMBOL} {fmt(grandTotal)}</Text>
            </div>
          </div>
        </div>

        {/* Notes */}
        {order.notes && (
          <div style={{ marginTop: 24, padding: '12px 16px', background: '#fffbe6', borderRadius: 6, border: '1px solid #ffe58f' }}>
            <div style={labelStyle}>{t('common.notes').toUpperCase()}</div>
            <div>{order.notes}</div>
          </div>
        )}

        <Divider style={{ margin: '28px 0 20px' }} />

        {/* Footer: Approvals + Invoice */}
        <Row gutter={24}>
          <Col xs={24} sm={8}>
            <div style={labelStyle}>{t('common.branch').toUpperCase()} {t('common.approve').toUpperCase()}</div>
            <div style={valueStyle}>
              {order.branch_approved_at
                ? <>{dayjs(order.branch_approved_at).format('YYYY-MM-DD HH:mm')}<br /><Text type="secondary" style={{ fontSize: 12 }}>{order.branch_approved_by_user?.full_name || '—'}</Text></>
                : '—'}
            </div>
          </Col>
          <Col xs={24} sm={8}>
            <div style={labelStyle}>HQ {t('common.approve').toUpperCase()}</div>
            <div style={valueStyle}>
              {order.hq_approved_at
                ? <>{dayjs(order.hq_approved_at).format('YYYY-MM-DD HH:mm')}<br /><Text type="secondary" style={{ fontSize: 12 }}>{order.hq_approved_by_user?.full_name || '—'}</Text></>
                : '—'}
            </div>
          </Col>
          <Col xs={24} sm={8}>
            <div style={labelStyle}>{t('nav.invoices').toUpperCase()}</div>
            {(order.invoices || []).filter(inv => inv.status !== 'draft').length > 0 ? (
              <Space direction="vertical" size={4}>
                {order.invoices.filter(inv => inv.status !== 'draft').map((inv) => (
                  <Button
                    key={inv.id}
                    type="link"
                    size="small"
                    style={{ padding: 0, height: 'auto' }}
                    onClick={() => window.open(`/invoices/${inv.id}`, '_blank')}
                  >
                    {inv.invoice_ref} <Tag color={inv.invoice_type === 'hq_to_branch' ? 'blue' : 'purple'} style={{ marginLeft: 4 }}>{inv.invoice_type === 'hq_to_branch' ? 'Branch' : 'Customer'}</Tag>
                    <Tag color={inv.status === 'paid' ? 'green' : inv.status === 'issued' ? 'blue' : inv.status === 'partially_paid' ? 'orange' : 'default'}>{inv.status}</Tag>
                  </Button>
                ))}
              </Space>
            ) : (
              <Tag>No</Tag>
            )}
          </Col>
        </Row>

      </Card>

      {/* Supplementary Cards below the document */}
      <Row gutter={[16, 16]} style={{ marginTop: 16 }}>
        {/* Loan Applications */}
        {order.requires_loan_application && (() => {
          const depositAmount = Number(order.customer_deposit_amount || 0);
          const deductDeposit = order.deposit_handling === 'deduct_from_loan';
          const loanAmountNeeded = deductDeposit ? grandTotal - depositAmount : grandTotal;

          const totalApplied = loanApps.reduce((s, l) => s + Number(l.applied_amount || 0), 0);
          const totalDisbursed = loanApps.filter((l) => l.status === 'disbursed').reduce((s, l) => s + Number(l.applied_amount || 0), 0);
          const totalApproved = loanApps.filter((l) => l.status === 'approved').reduce((s, l) => s + Number(l.applied_amount || 0), 0);
          const totalPending = loanApps.filter((l) => !['disbursed', 'approved', 'rejected', 'cancelled'].includes(l.status)).reduce((s, l) => s + Number(l.applied_amount || 0), 0);

          const disbursedPercent = loanAmountNeeded > 0 ? Math.min(100, Math.round((totalDisbursed / loanAmountNeeded) * 100)) : 0;
          const fullyDisbursed = totalDisbursed >= loanAmountNeeded && loanAmountNeeded > 0;
          const hasRejected = loanApps.some((l) => l.status === 'rejected');
          const shortfall = loanAmountNeeded - totalApplied;

          return (
          <Col xs={24}>
            <Card
              title={`${t('loans.title')} (${loanApps.length})`}
              size="small"

              extra={
                <Space>
                  {currentStatus === 'pending_payment' && (

                    <Button type="primary" style={{ marginTop: 16,marginBottom:16 }} size="small"  onClick={() => navigate(`/loan-applications/new?sales_order_id=${order.id}`)}>
                      {t('loans.createLoan')}
                    </Button>
                  )}
                  {loanApps.length === 0 && <Tag color="warning">{t('loans.noApplicationsYet')}</Tag>}
                </Space>
              }
            >
              {/* Loan overview summary */}
              <div style={{ marginBottom: 16, padding: '16px 20px', background: '#fafafa', borderRadius: 6 }}>
                <Row gutter={[24, 12]}>
                  <Col xs={12} sm={6}>
                    <div style={labelStyle}>{t('loans.orderTotal').toUpperCase()}</div>
                    <Text strong style={{ fontSize: 16 }}>{CURRENCY.SYMBOL} {fmt(grandTotal)}</Text>
                  </Col>
                  {deductDeposit && depositAmount > 0 && (
                    <Col xs={12} sm={6}>
                      <div style={labelStyle}>{t('loans.depositDeducted').toUpperCase()}</div>
                      <Text style={{ fontSize: 16 }}>- {CURRENCY.SYMBOL} {fmt(depositAmount)}</Text>
                    </Col>
                  )}
                  <Col xs={12} sm={6}>
                    <div style={labelStyle}>{t('loans.loanAmountNeeded').toUpperCase()}</div>
                    <Text strong style={{ fontSize: 16, color: '#1890ff' }}>{CURRENCY.SYMBOL} {fmt(loanAmountNeeded)}</Text>
                  </Col>
                  <Col xs={12} sm={6}>
                    <div style={labelStyle}>{t('loans.totalApplied').toUpperCase()}</div>
                    <Text strong style={{ fontSize: 16 }}>
                      {CURRENCY.SYMBOL} {fmt(totalApplied)}
                    </Text>
                    {shortfall > 0 && (
                      <div><Text type="danger" style={{ fontSize: 11 }}>{t('loans.shortfall')}: {CURRENCY.SYMBOL} {fmt(shortfall)}</Text></div>
                    )}
                  </Col>
                </Row>

                <Divider style={{ margin: '12px 0' }} />

                <Row gutter={[24, 8]} align="middle">
                  <Col xs={24} sm={16}>
                    <Row gutter={24}>
                      <Col>
                        <div style={labelStyle}>{t('loans.totalDisbursed').toUpperCase()}</div>
                        <Text strong style={{ fontSize: 15, color: fullyDisbursed ? '#52c41a' : undefined }}>
                          {CURRENCY.SYMBOL} {fmt(totalDisbursed)}
                        </Text>
                      </Col>
                      {totalApproved > 0 && (
                        <Col>
                          <div style={labelStyle}>{t('loans.totalApproved').toUpperCase()}</div>
                          <Text style={{ fontSize: 15, color: '#52c41a' }}>{CURRENCY.SYMBOL} {fmt(totalApproved)}</Text>
                        </Col>
                      )}
                      {totalPending > 0 && (
                        <Col>
                          <div style={labelStyle}>{t('loans.inProgress').toUpperCase()}</div>
                          <Text style={{ fontSize: 15, color: '#1890ff' }}>{CURRENCY.SYMBOL} {fmt(totalPending)}</Text>
                        </Col>
                      )}
                    </Row>
                  </Col>
                  <Col xs={24} sm={8}>
                    <div style={{ ...labelStyle, marginBottom: 4 }}>{t('loans.disbursement').toUpperCase()}</div>
                    <Progress
                      percent={disbursedPercent}
                      status={fullyDisbursed ? 'success' : hasRejected ? 'exception' : 'active'}
                      size="small"
                      format={(p) => `${p}%`}
                    />
                    <Text type="secondary" style={{ fontSize: 11 }}>
                      {t('loans.disbursedOf', {
                        applied: `${CURRENCY.SYMBOL} ${fmt(totalDisbursed)}`,
                        needed: `${CURRENCY.SYMBOL} ${fmt(loanAmountNeeded)}`,
                      })}
                    </Text>
                  </Col>
                </Row>
              </div>

              {loanApps.length > 0 ? (
                <Table
                  rowKey="id"
                  columns={loanColumns}
                  dataSource={loanApps}
                  pagination={false}
                  size="small"
                  scroll={{ x: 900 }}
                  onRow={(record) => ({
                    onClick: () => window.open(`/loan-applications/${record.id}`, '_blank'),
                    style: { cursor: 'pointer' },
                  })}
                />
              ) : (
                <div style={{ padding: '20px 0', textAlign: 'center' }}>
                  <Text type="secondary">{t('loans.noApplicationsForOrder')}</Text>
                </div>
              )}
            </Card>
          </Col>
          );
        })()}

        {/* Status History */}
        <Col xs={24}>
          <Card title={t('orders.statusHistory')} size="small">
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
        title={t('orders.orderStatus')}
        open={!!chevronTarget}
        onOk={handleChevronConfirm}
        onCancel={() => setChevronTarget(null)}
        confirmLoading={chevronLoading}
        okText={t('common.confirm')}
        cancelText={t('common.cancel')}
      >
        <div style={{ padding: '12px 0' }}>
          <Tag color={STATUS_COLORS[currentStatus]}>{getStatusLabel(t, currentStatus)}</Tag>
          <Text> → </Text>
          <Tag color={STATUS_COLORS[chevronTarget]}>{getStatusLabel(t, chevronTarget)}</Tag>
        </div>
      </Modal>

      {/* Cancel / On Hold Modal */}
      <Modal
        title={actionType === 'cancelled' ? t('orders.cancelOrderTitle') : getStatusLabel(t, 'on_hold')}
        open={actionModalOpen}
        onOk={handleActionSubmit}
        onCancel={() => { setActionModalOpen(false); setActionType(null); }}
        confirmLoading={actionLoading}
        okText={actionType === 'cancelled' ? t('orders.cancelOrderTitle') : getStatusLabel(t, 'on_hold')}
        cancelText={t('common.cancel')}
        okButtonProps={actionType === 'cancelled' ? { danger: true } : {}}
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

      {/* Backdate Modal */}
      <Modal
        title="Backdate Official Order Date"
        open={backdateModalOpen}
        onOk={handleBackdate}
        onCancel={() => setBackdateModalOpen(false)}
        confirmLoading={backdateLoading}
        destroyOnClose
      >
        <Form form={backdateForm} layout="vertical">
          <Form.Item name="official_order_date" label="Official Order Date" rules={[{ required: true }]}>
            <DatePicker style={{ width: '100%' }} />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
