import { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Card, Tag, Button, Space, Modal, Form, Tooltip, Dropdown,
  Input, Spin, message, Divider, Row, Col, Typography, Table,
} from 'antd';
import {
  ArrowLeftOutlined, EditOutlined, StopOutlined, CheckOutlined, CloseOutlined,
  MoreOutlined, FileTextOutlined, LinkOutlined, LockOutlined,
} from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { quotationsApi } from '../api/quotations';
import { getErrorMessage } from '../utils/apiHelpers';
import { CURRENCY } from '../utils/constants';
import PageHeader from '../components/common/PageHeader';
import dayjs from 'dayjs';

const { Text } = Typography;

const STATUS_COLORS = {
  draft: 'default', pending_hq_approval: 'volcano', pending_branch_approval: 'orange',
  approved: 'green', rejected: 'red', cancelled: 'default',
};

const STATUS_LABEL_FALLBACK = {
  draft: 'Draft', pending_hq_approval: 'Pending HQ Approval',
  pending_branch_approval: 'Pending Branch Approval', approved: 'Approved',
  rejected: 'Rejected', cancelled: 'Cancelled',
};

const getStatusLabel = (t, s) =>
  t(`quotations.status.${s}`, { defaultValue: STATUS_LABEL_FALLBACK[s] || s });

const STATUS_BAR_COLORS = {
  draft: '#d9d9d9',
  pending_hq_approval: '#fa541c',
  pending_branch_approval: '#fa8c16',
  approved: '#52c41a',
  rejected: '#ff4d4f',
  cancelled: '#bfbfbf',
};

// Admin can freely click these statuses (approved is locked — use approve/reject buttons)
const ADMIN_CHANGEABLE_STATUSES = [
  'draft', 'pending_hq_approval', 'pending_branch_approval',
];

const STATUS_FLOW = [
  'pending_branch_approval', 'approved',
];

const EXCEPTION_STATUSES = ['cancelled', 'rejected'];

const fmt = (v) => `${CURRENCY.SYMBOL} ${Number(v || 0).toLocaleString('en-MY', { minimumFractionDigits: 2 })}`;
const labelStyle = { color: '#8c8c8c', fontSize: 12, marginBottom: 2, textTransform: 'uppercase', letterSpacing: '0.5px' };
const valueStyle = { fontSize: 14 };

// ── Chevron Arrow ────────────────────────────────────────────────────────────

const CHEVRON_HEIGHT = 40;
const ARROW_WIDTH = 14;

function ChevronArrow({ color, isFirst, isLast, isActive, isCurrent, label, onClick, clickable }) {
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
          position: 'absolute', inset: 0,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          paddingLeft: isFirst ? 0 : ARROW_WIDTH / 2,
          paddingRight: isLast ? 0 : ARROW_WIDTH / 2,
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

function StatusArrowFlow({ currentStatus, requiresHqApproval, t }) {
  let flow = STATUS_FLOW;
  if (!requiresHqApproval) {
    flow = flow.filter(s => s !== 'pending_hq_approval');
  }
  const isException = EXCEPTION_STATUSES.includes(currentStatus);
  const currentIdx = flow.indexOf(currentStatus);

  return (
    <div style={{ marginBottom: 16 }}>
      <div style={{ display: 'flex', gap: 2 }}>
        {flow.map((status, idx) => {
          const color = STATUS_BAR_COLORS[status] || '#d9d9d9';
          const isActive = currentIdx >= 0 ? idx <= currentIdx : false;
          const isCurrent = !isException && status === currentStatus;

          return (
            <div key={status} style={{ flex: 1, display: 'flex' }}>
              <ChevronArrow
                color={color}
                isFirst={idx === 0}
                isLast={idx === flow.length - 1}
                isActive={isActive}
                isCurrent={isCurrent}
                label={getStatusLabel(t, status)}
                clickable={false}
              />
            </div>
          );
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

// ── Main Page ─────────────────────────────────────────────────────────────────

export default function QuotationDetailPage() {
  const { t } = useTranslation();
  const { id } = useParams();
  const navigate = useNavigate();

  const [quotation, setQuotation] = useState(null);
  const [loading, setLoading] = useState(true);

  // Chevron status change
  const [chevronTarget, setChevronTarget] = useState(null);
  const [chevronLoading, setChevronLoading] = useState(false);
  const [chevronForm] = Form.useForm();

  // Approve / Reject
  const [approveLoading, setApproveLoading] = useState(false);
  const [rejectModalOpen, setRejectModalOpen] = useState(false);
  const [rejectLoading, setRejectLoading] = useState(false);
  const [rejectForm] = Form.useForm();

  const fetchQuotation = useCallback(async () => {
    setLoading(true);
    try {
      const res = await quotationsApi.getQuotation(id);
      setQuotation(res.data);
    } catch (error) {
      message.error(getErrorMessage(error, t('quotations.loadFailedOne')));
    } finally {
      setLoading(false);
    }
  }, [id, t]);

  useEffect(() => { fetchQuotation(); }, [id]);

  // ── Chevron click ───────────────────────────────────────────────────────────

  const handleChevronClick = (targetStatus) => {
    setChevronTarget(targetStatus);
  };

  const handleChevronConfirm = async () => {
    if (!chevronTarget) return;
    try {
      setChevronLoading(true);
      const values = await chevronForm.validateFields();
      await quotationsApi.updateStatus(id, { status: chevronTarget, notes: values.notes || null });
      message.success(t('quotations.statusChangedTo', { status: getStatusLabel(t, chevronTarget) }));
      setChevronTarget(null);
      chevronForm.resetFields();
      fetchQuotation();
    } catch (error) {
      if (error.errorFields) return;
      message.error(getErrorMessage(error, t('quotations.updateStatusFailed')));
    } finally {
      setChevronLoading(false);
    }
  };

  // ── Approve / Reject ─────────────────────────────────────────────────────────

  const handleApprove = () => {
    Modal.confirm({
      title: t('quotations.approveQuotationTitle'),
      content: t('quotations.approveQuotationContent'),
      okText: t('quotations.approve'),
      cancelText: t('common.cancel'),
      onOk: async () => {
        try {
          setApproveLoading(true);
          await quotationsApi.approveQuotation(id);
          message.success(t('quotations.approveSuccess'));
          fetchQuotation();
        } catch (error) {
          message.error(getErrorMessage(error, t('quotations.approveFailed')));
        } finally {
          setApproveLoading(false);
        }
      },
    });
  };

  const handleReject = async () => {
    try {
      const values = await rejectForm.validateFields();
      setRejectLoading(true);
      await quotationsApi.rejectQuotation(id, { branch_rejection_reason: values.rejection_reason });
      message.success(t('quotations.rejectSuccess'));
      setRejectModalOpen(false);
      rejectForm.resetFields();
      fetchQuotation();
    } catch (error) {
      if (error.errorFields) return;
      message.error(getErrorMessage(error, t('quotations.rejectFailed')));
    } finally {
      setRejectLoading(false);
    }
  };

  // ── Render ──────────────────────────────────────────────────────────────────

  if (loading) return <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: 400 }}><Spin size="large" /></div>;
  if (!quotation) return <div>{t('quotations.notFound')}</div>;

  const currentStatus = quotation.status;
  const canEdit = currentStatus === 'draft';

  const invoiceColumns = [
    {
      title: t('quotations.invoiceCol'),
      dataIndex: 'invoice_ref',
      render: (text, record) => (
        <Button type="link" style={{ padding: 0, height: 'auto' }} onClick={() => navigate(`/invoices/${record.id}`)}>
          {text}
        </Button>
      ),
    },
    { title: t('common.status'), dataIndex: 'status', render: (s) => <Tag>{t(`invoices.status.${s}`, { defaultValue: s })}</Tag> },
    { title: t('quotations.totalCol'), dataIndex: 'total_amount', render: (v) => fmt(v) },
    { title: t('quotations.balanceCol'), dataIndex: 'balance', render: (v) => fmt(v) },
  ];

  return (
    <div>
      <PageHeader
        title={
          <Space>
            <ArrowLeftOutlined onClick={() => navigate('/quotations')} style={{ cursor: 'pointer' }} />
            <span>{t('quotations.quotation')}</span>
          </Space>
        }
        extra={
          <Space>
            {currentStatus === 'pending_branch_approval' && (
              <>
                <Button type="primary" icon={<CheckOutlined />} loading={approveLoading} onClick={handleApprove}>
                  {t('quotations.approve')}
                </Button>
                <Button danger icon={<CloseOutlined />} onClick={() => { rejectForm.resetFields(); setRejectModalOpen(true); }}>
                  {t('quotations.reject')}
                </Button>
              </>
            )}
          </Space>
        }
      />

      {/* Status Arrow Flow — read-only (branch users cannot change status via chevron) */}
      <StatusArrowFlow
        currentStatus={currentStatus}
        requiresHqApproval={quotation.requires_hq_approval}
        t={t}
      />

      {/* Quotation Document */}
      <Card
        style={{ borderRadius: 8 }}
        styles={{ body: { padding: '32px 40px' } }}
      >
        {/* Document Header */}
        <Row justify="space-between" align="top" style={{ marginBottom: 32 }}>
          <Col>
            <h2 style={{ margin: 0, letterSpacing: 1 }}>{t('quotations.quotationTitle')}</h2>
            <Tag
              color={STATUS_COLORS[currentStatus]}
              style={{ marginTop: 8, fontSize: 13, padding: '2px 12px' }}
            >
              {getStatusLabel(t, currentStatus)}
            </Tag>
          </Col>
          <Col style={{ textAlign: 'right' }}>
            <div style={{ fontSize: 20, fontWeight: 700, fontFamily: 'monospace' }}>{quotation.quotation_number}</div>
            <div style={{ ...labelStyle, marginTop: 8 }}>{t('quotations.created')}</div>
            <div>{dayjs(quotation.created_at).format('YYYY-MM-DD HH:mm')}</div>
            {quotation.requires_hq_approval && (
              <div style={{ marginTop: 8, fontSize: 12, color: '#fa541c', fontWeight: 500 }}>
                {t('quotations.hqApprovalRequired')}
              </div>
            )}
          </Col>
        </Row>

        <Divider style={{ margin: '0 0 24px 0' }} />

        {/* Source / Branch / Billing */}
        <Row gutter={32} style={{ marginBottom: 28 }}>
          <Col xs={24} sm={6}>
            <div style={labelStyle}>{t('quotations.source')}</div>
            {quotation.repair_order ? (
              <Button type="link" icon={<LinkOutlined />} style={{ padding: 0, height: 'auto' }} onClick={() => navigate(`/repairs/${quotation.source_id}`)}>
                {quotation.repair_order.repair_ref}
              </Button>
            ) : (
              <div style={valueStyle}>{quotation.source_type}</div>
            )}
          </Col>
          <Col xs={24} sm={6}>
            <div style={labelStyle}>{t('quotations.branchLabel')}</div>
            <div style={{ ...valueStyle, fontWeight: 600 }}>{quotation.repair_order?.branches?.name || '-'}</div>
          </Col>
          <Col xs={24} sm={6}>
            <div style={labelStyle}>{t('quotations.billedTo')}</div>
            <div style={{ ...valueStyle, fontWeight: 600 }}>{quotation.customers?.name || '-'}</div>
            {quotation.customers?.phone && (
              <div style={{ fontSize: 13, color: '#595959' }}>{quotation.customers.phone}</div>
            )}
          </Col>
          <Col xs={24} sm={6}>
            <div style={labelStyle}>{t('quotations.invoiced')}</div>
            {quotation.is_invoiced ? <Tag color="green">{t('quotations.invoicedYes')}</Tag> : <Tag>{t('quotations.invoicedNo')}</Tag>}
          </Col>
        </Row>

        {/* Repair Order Info */}
        {quotation.repair_order && (
          <div style={{ background: '#fafafa', borderRadius: 6, padding: '12px 16px', marginBottom: 24 }}>
            <Row gutter={24}>
              <Col xs={24} sm={18}>
                <div style={labelStyle}>{t('quotations.issueDescription')}</div>
                <div style={{ fontSize: 13 }}>
                  {(quotation.repair_order.issue_description || '').slice(0, 300)}
                  {(quotation.repair_order.issue_description || '').length > 300 ? '...' : ''}
                </div>
              </Col>
              <Col xs={24} sm={6}>
                <div style={labelStyle}>{t('quotations.customerLabel')}</div>
                <div>{quotation.repair_order.customers?.name || '-'}</div>
              </Col>
            </Row>
          </div>
        )}

        {/* Line Items — invoice style */}
        <div style={{ border: '1px solid #f0f0f0', borderRadius: 6, overflow: 'hidden' }}>
          <div style={{ display: 'flex', padding: '10px 16px', background: '#fafafa', borderBottom: '1px solid #f0f0f0', fontSize: 13, color: '#8c8c8c', fontWeight: 500 }}>
            <div style={{ width: 40 }}>#</div>
            <div style={{ flex: 1 }}>{t('quotations.description')}</div>
            <div style={{ width: 60, textAlign: 'center' }}>{t('quotations.qty')}</div>
            <div style={{ width: 120, textAlign: 'right' }}>{t('quotations.unitPrice')}</div>
            <div style={{ width: 140, textAlign: 'right' }}>{t('quotations.amountCol')}</div>
          </div>
          {(quotation.items || []).map((item, idx) => (
            <div key={item.id} style={{ display: 'flex', padding: '12px 16px', borderBottom: idx < quotation.items.length - 1 ? '1px solid #f0f0f0' : 'none', alignItems: 'center' }}>
              <div style={{ width: 40, color: '#8c8c8c' }}>{idx + 1}</div>
              <div style={{ flex: 1 }}>
                <Text strong>{item.product_name}</Text>
                {item.is_miscellaneous && <Tag color="orange" style={{ marginLeft: 8, fontSize: 10 }}>{t('quotations.misc')}</Tag>}
                {item.product_variants?.sku_code && (
                  <div><Text type="secondary" style={{ fontSize: 11 }}>SKU: {item.product_variants.sku_code}</Text></div>
                )}
              </div>
              <div style={{ width: 60, textAlign: 'center' }}>{item.quantity}</div>
              <div style={{ width: 120, textAlign: 'right' }}>{fmt(item.unit_price)}</div>
              <div style={{ width: 140, textAlign: 'right' }}><Text strong>{fmt(item.subtotal)}</Text></div>
            </div>
          ))}
        </div>

        {/* Totals */}
        <div style={{ maxWidth: 400, marginLeft: 'auto', marginTop: 16 }}>
          <Row justify="end" style={{ padding: '4px 0' }}>
            <Col span={12}>{t('quotations.subtotalItems', { n: (quotation.items || []).length })}</Col>
            <Col span={12} style={{ textAlign: 'right' }}>{fmt(quotation.total_amount)}</Col>
          </Row>
          <Divider style={{ margin: '8px 0' }} />
          <Row justify="end" style={{ padding: '8px 0', background: '#fafafa', borderRadius: 4, paddingLeft: 12, paddingRight: 12 }}>
            <Col span={12}><Text strong style={{ fontSize: 16 }}>{t('quotations.total')}</Text></Col>
            <Col span={12} style={{ textAlign: 'right' }}><Text strong style={{ fontSize: 16 }}>{fmt(quotation.total_amount)}</Text></Col>
          </Row>
        </div>

        {/* Notes */}
        {quotation.notes && (
          <div style={{ marginTop: 24, padding: '12px 16px', background: '#fffbe6', borderRadius: 6, border: '1px solid #ffe58f' }}>
            <div style={labelStyle}>{t('quotations.notesTitle')}</div>
            <div>{quotation.notes}</div>
          </div>
        )}

        <Divider style={{ margin: '28px 0 20px' }} />

        {/* Footer: Approvals */}
        <Row gutter={24}>
          <Col xs={24} sm={8}>
            <div style={labelStyle}>{t('quotations.hqApproved')}</div>
            <div style={valueStyle}>
              {quotation.hq_approved_at
                ? <>{dayjs(quotation.hq_approved_at).format('YYYY-MM-DD HH:mm')}<br /><Text type="secondary" style={{ fontSize: 12 }}>{t('quotations.by')} {quotation.hq_approved_by_user?.full_name || '—'}</Text></>
                : '—'}
            </div>
          </Col>
          <Col xs={24} sm={8}>
            <div style={labelStyle}>{t('quotations.branchApproved')}</div>
            <div style={valueStyle}>
              {quotation.branch_approved_at
                ? <>{dayjs(quotation.branch_approved_at).format('YYYY-MM-DD HH:mm')}<br /><Text type="secondary" style={{ fontSize: 12 }}>{t('quotations.by')} {quotation.branch_approved_by_user?.full_name || '—'}</Text></>
                : '—'}
            </div>
          </Col>
          <Col xs={24} sm={8}>
            {quotation.branch_rejected_at && (
              <>
                <div style={labelStyle}>{t('quotations.branchRejected')}</div>
                <div style={valueStyle}>
                  {dayjs(quotation.branch_rejected_at).format('YYYY-MM-DD HH:mm')}<br />
                  <Text type="secondary" style={{ fontSize: 12 }}>{t('quotations.by')} {quotation.branch_rejected_by_user?.full_name || '—'}</Text>
                  {quotation.branch_rejection_reason && (
                    <div style={{ marginTop: 4, fontSize: 12, color: '#ff4d4f' }}>{quotation.branch_rejection_reason}</div>
                  )}
                </div>
              </>
            )}
            {!quotation.branch_rejected_at && (
              <>
                <div style={labelStyle}>{t('quotations.createdBy')}</div>
                <div style={valueStyle}>{quotation.created_by_user?.full_name || '-'}</div>
              </>
            )}
          </Col>
        </Row>

        {/* Invoices */}
        {(quotation.invoices || []).length > 0 && (
          <>
            <Divider style={{ margin: '20px 0 16px' }} />
            <Row gutter={24}>
              <Col xs={24}>
                <div style={labelStyle}>{t('quotations.invoicesTitle')}</div>
                <Space direction="vertical" size={4} style={{ marginTop: 4 }}>
                  {quotation.invoices.map((inv) => (
                    <div key={inv.id} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <Button
                        type="link"
                        size="small"
                        style={{ padding: 0, height: 'auto' }}
                        onClick={() => navigate(`/invoices/${inv.id}`)}
                      >
                        {inv.invoice_ref}
                      </Button>
                      <Tag color={inv.status === 'paid' ? 'green' : inv.status === 'issued' ? 'blue' : inv.status === 'partially_paid' ? 'orange' : 'default'}>{t(`invoices.status.${inv.status}`, { defaultValue: inv.status })}</Tag>
                      <Text strong>{fmt(inv.total_amount)}</Text>
                    </div>
                  ))}
                </Space>
              </Col>
            </Row>
          </>
        )}
      </Card>

      {/* Chevron Status Change Confirmation */}
      <Modal
        title={t('quotations.changeStatusTitle')}
        open={!!chevronTarget}
        onOk={handleChevronConfirm}
        onCancel={() => { setChevronTarget(null); chevronForm.resetFields(); }}
        confirmLoading={chevronLoading}
        okText={t('quotations.confirm')}
        cancelText={t('common.cancel')}
        okButtonProps={chevronTarget === 'cancelled' ? { danger: true } : {}}
        destroyOnClose
      >
        <div style={{ marginBottom: 16 }}>
          <Text>{t('quotations.changeStatusFromTo')} </Text>
          <Tag color={STATUS_COLORS[currentStatus]}>{getStatusLabel(t, currentStatus)}</Tag>
          <Text> {t('quotations.changeStatusTo')} </Text>
          <Tag color={STATUS_COLORS[chevronTarget]}>{chevronTarget ? getStatusLabel(t, chevronTarget) : ''}</Tag>
        </div>
        <Form form={chevronForm} layout="vertical">
          <Form.Item
            name="notes"
            label={chevronTarget === 'rejected' ? t('quotations.rejectionReason') : t('quotations.notesOptional')}
            rules={chevronTarget === 'rejected' ? [{ required: true, message: t('quotations.rejectionReasonRequired') }] : []}
            style={{ marginBottom: 0 }}
          >
            <Input.TextArea rows={3} placeholder={chevronTarget === 'rejected' ? t('quotations.rejectionReasonPlaceholder') : t('quotations.notesForStatusChange')} />
          </Form.Item>
        </Form>
      </Modal>

      {/* Reject Modal */}
      <Modal
        title={t('quotations.rejectQuotationTitle')}
        open={rejectModalOpen}
        onOk={handleReject}
        onCancel={() => { setRejectModalOpen(false); rejectForm.resetFields(); }}
        confirmLoading={rejectLoading}
        okText={t('quotations.reject')}
        cancelText={t('common.cancel')}
        okButtonProps={{ danger: true }}
        destroyOnClose
      >
        <Form form={rejectForm} layout="vertical">
          <Form.Item
            name="rejection_reason"
            label={t('quotations.rejectionReason')}
            rules={[{ required: true, message: t('quotations.provideRejectionReason') }]}
          >
            <Input.TextArea rows={3} placeholder={t('quotations.whyReject')} />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
