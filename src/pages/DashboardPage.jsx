import { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Typography, Card, Row, Col, Table, Tag, Button, Space, Empty, message, Badge, Spin, Segmented } from 'antd';
import {
  SyncOutlined, RightOutlined, CheckCircleOutlined, FileTextOutlined,
  DollarOutlined, TruckOutlined, PhoneOutlined, CheckSquareOutlined,
  ShoppingCartOutlined, ToolOutlined, FileProtectOutlined, LockOutlined,
  WarningOutlined, CreditCardOutlined,
} from '@ant-design/icons';
import iconWalkin from '../assets/icon-walkin.png';
import iconPO from '../assets/icon-po.png';
import iconRO from '../assets/icon-ro.png';
import iconLA from '../assets/icon-la.png';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../context/AuthContext';
import { dashboardApi } from '../api/dashboard';
import { getErrorMessage } from '../utils/apiHelpers';
import { CURRENCY } from '../utils/constants';
import dayjs from 'dayjs';

const { Title, Text } = Typography;

// Design tokens matching admin HR dashboard
const INK = '#1d1d1d';
const MUTED = '#8c8c8c';
const BORDER = '#e8e8e8';
const SURFACE = '#fafafa';

const CATEGORY_META = {
  awaiting_approval: { color: '#fa8c16', dot: '#fa8c16', label: 'Approvals' },
  awaiting_action: { color: '#1677ff', dot: '#1677ff', label: 'Actions' },
  awaiting_payment: { color: '#ff4d4f', dot: '#ff4d4f', label: 'Payments' },
  awaiting_confirmation: { color: '#722ed1', dot: '#722ed1', label: 'Confirmations' },
  followup_reminders: { color: '#13c2c2', dot: '#13c2c2', label: 'Follow-ups' },
  compliance_due: { color: '#d46b08', dot: '#d46b08', label: 'Compliance' },
};

// Per-item-type icons so users can instantly identify what needs attention
const ITEM_TYPE_ICON = {
  po_pending_branch_approval: { icon: <CheckCircleOutlined />, color: '#fa8c16', bg: '#fffbe6' },
  quotation_pending_branch_approval: { icon: <FileTextOutlined />, color: '#fa8c16', bg: '#fffbe6' },
  po_draft_to_submit: { icon: <ShoppingCartOutlined />, color: '#1677ff', bg: '#e6f4ff' },
  loan_draft: { icon: <FileProtectOutlined />, color: '#1677ff', bg: '#e6f4ff' },
  so_needs_loan_application: { icon: <WarningOutlined />, color: '#ff4d4f', bg: '#fff1f0' },
  must_change_password: { icon: <LockOutlined />, color: '#1677ff', bg: '#e6f4ff' },
  invoice_unpaid: { icon: <DollarOutlined />, color: '#ff4d4f', bg: '#fff1f0' },
  invoice_overdue: { icon: <WarningOutlined />, color: '#ff4d4f', bg: '#fff1f0' },
  receipt_voucher_rejected: { icon: <CreditCardOutlined />, color: '#ff4d4f', bg: '#fff1f0' },
  delivery_method3_in_transit: { icon: <TruckOutlined />, color: '#722ed1', bg: '#f9f0ff' },
  walkin_followup_due: { icon: <PhoneOutlined />, color: '#13c2c2', bg: '#e6fffb' },
  checklist_pending: { icon: <CheckSquareOutlined />, color: '#d46b08', bg: '#fff7e6' },
};

const fmt = (v) => Number(v || 0).toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export default function DashboardPage() {
  const { user } = useAuth();
  const { t } = useTranslation();
  const navigate = useNavigate();

  const [items, setItems] = useState([]);
  const [counts, setCounts] = useState({});
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState('all');

  const fetchPending = useCallback(async () => {
    setLoading(true);
    try {
      const res = await dashboardApi.getPending();
      // Deduplicate items from server (checklist items can produce duplicates)
      const raw = res.data?.items || [];
      const seen = new Set();
      const deduped = raw.filter((it) => {
        const key = `${it.category}-${it.id}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
      setItems(deduped);
      setCounts(res.data?.counts || {});
    } catch (error) {
      message.error(getErrorMessage(error, t('dashboard.loadPendingFailed')));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => { fetchPending(); }, [fetchPending]);

  const categoryLabel = useCallback((key) => {
    switch (key) {
      case 'awaiting_approval':    return t('dashboard.awaitingApproval');
      case 'awaiting_action':      return t('dashboard.awaitingAction');
      case 'awaiting_payment':     return t('dashboard.awaitingPayment');
      case 'awaiting_confirmation':return t('dashboard.awaitingConfirmation');
      case 'followup_reminders':   return t('dashboard.followupReminders');
      case 'compliance_due':       return t('dashboard.complianceDue');
      default:                     return key;
    }
  }, [t]);

  const filteredItems = useMemo(() => {
    const list = activeTab === 'all' ? items : items.filter((it) => it.category === activeTab);
    // Deduplicate by id to prevent rendering duplicates
    const seen = new Set();
    return list.filter((it) => {
      const key = `${it.category}-${it.id}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [items, activeTab]);

  const quickActions = [
    { image: iconWalkin, label: t('walkins.logWalkin'), route: '/walkins?create=true' },
    { image: iconPO, label: t('orders.createPurchaseOrder'), route: '/orders/new' },
    { image: iconRO, label: t('repairs.createRepair'), route: '/repairs/new' },
    { image: iconLA, label: t('loans.createLoan'), route: '/loan-applications/new' },
  ];

  return (
    <div>
      <Title level={3} style={{ marginBottom: 16 }}>
        {t('dashboard.title')}
      </Title>

      {/* Quick Action Buttons */}
      <Row gutter={[16, 16]} style={{ marginBottom: 24 }}>
        {quickActions.map((action) => (
          <Col xs={12} sm={12} md={6} key={action.route}>
            <Card
              hoverable
              onClick={() => navigate(action.route)}
              style={{ borderRadius: 12, border: 'none', textAlign: 'center', cursor: 'pointer', background: '#CCE6F0' }}
              styles={{ body: { padding: '16px 12px' } }}
            >
              <img
                src={action.image}
                alt={action.label}
                style={{ width: '100%', maxWidth: 140, height: 'auto', margin: '0 auto 10px', display: 'block', objectFit: 'contain' }}
              />
              <Text strong style={{ fontSize: 13, color: '#1d1d1d', display: 'block', lineHeight: 1.3 }}>
                {action.label}
              </Text>
            </Card>
          </Col>
        ))}
      </Row>

      {/* KPI Strip — matching HR dashboard pattern */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12, marginBottom: 20 }}>
        {[
          { label: 'Pending Tasks', value: items.length, color: items.length > 0 ? '#fa8c16' : MUTED, footer: `${user?.fullName || 'User'} · ${user?.roleName || ''}` },
          { label: 'Awaiting Approval', value: counts.awaiting_approval || 0, color: (counts.awaiting_approval || 0) > 0 ? '#fa8c16' : MUTED, footer: 'POs & quotations' },
          { label: 'Awaiting Action', value: counts.awaiting_action || 0, color: (counts.awaiting_action || 0) > 0 ? '#1677ff' : MUTED, footer: 'Drafts & loan apps' },
          { label: 'Awaiting Payment', value: counts.awaiting_payment || 0, color: (counts.awaiting_payment || 0) > 0 ? '#ff4d4f' : MUTED, footer: 'Invoices to pay' },
          { label: 'Follow-ups', value: counts.followup_reminders || 0, color: (counts.followup_reminders || 0) > 0 ? '#13c2c2' : MUTED, footer: 'Walk-in follow-ups' },
        ].map((card) => (
          <div key={card.label} style={{ position: 'relative', background: '#fff', border: `1px solid ${BORDER}`, borderRadius: 10, padding: '16px 18px', overflow: 'hidden', cursor: 'pointer' }}
            onClick={() => {
              const key = card.label === 'Pending Tasks' ? 'all' : card.label === 'Awaiting Approval' ? 'awaiting_approval' : card.label === 'Awaiting Action' ? 'awaiting_action' : card.label === 'Awaiting Payment' ? 'awaiting_payment' : 'followup_reminders';
              setActiveTab(key);
            }}>
            <div style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: 3, background: card.color }} />
            <div style={{ fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.6, color: MUTED, marginBottom: 6 }}>{card.label}</div>
            <div style={{ fontSize: 32, fontWeight: 700, color: card.color, lineHeight: 1.1, marginBottom: 4 }}>{card.value}</div>
            <div style={{ fontSize: 11, color: MUTED }}>{card.footer}</div>
          </div>
        ))}
      </div>

      {/* Two-column: Pending list + Category breakdown */}
      <Spin spinning={loading}>
        <div style={{ display: 'grid', gridTemplateColumns: '1.5fr 1fr', gap: 16, alignItems: 'start' }}>
          {/* Left: Pending items list */}
          <div style={{ background: '#fff', border: `1px solid ${BORDER}`, borderRadius: 12, padding: 18 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <div style={{ fontSize: 14, fontWeight: 600, color: INK }}>
                {t('dashboard.myPendingTasks')} <span style={{ color: MUTED, fontWeight: 400, fontSize: 12 }}>({filteredItems.length})</span>
              </div>
              <Space size={8}>
                <Segmented value={activeTab} onChange={setActiveTab} size="small"
                  options={[
                    { value: 'all', label: 'All' },
                    { value: 'awaiting_approval', label: `Approval${(counts.awaiting_approval || 0) > 0 ? ` (${counts.awaiting_approval})` : ''}` },
                    { value: 'awaiting_action', label: `Action${(counts.awaiting_action || 0) > 0 ? ` (${counts.awaiting_action})` : ''}` },
                    { value: 'awaiting_payment', label: `Payment${(counts.awaiting_payment || 0) > 0 ? ` (${counts.awaiting_payment})` : ''}` },
                    { value: 'followup_reminders', label: `Follow-ups${(counts.followup_reminders || 0) > 0 ? ` (${counts.followup_reminders})` : ''}` },
                    { value: 'compliance_due', label: `Compliance${(counts.compliance_due || 0) > 0 ? ` (${counts.compliance_due})` : ''}` },
                  ]}
                />
                <Button icon={<SyncOutlined />} onClick={fetchPending} size="small" type="text" />
              </Space>
            </div>

            {filteredItems.length === 0 ? (
              <Empty description={t('dashboard.noPendingTasks')} image={Empty.PRESENTED_IMAGE_SIMPLE} />
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {filteredItems.slice(0, 15).map((item) => {
                  const meta = CATEGORY_META[item.category] || { color: MUTED, dot: MUTED };
                  const typeIcon = ITEM_TYPE_ICON[item.type] || { icon: <FileTextOutlined />, color: meta.color, bg: SURFACE };
                  return (
                    <div
                      key={`${item.category}-${item.id}`}
                      onClick={() => navigate(item.route)}
                      style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 14px', borderRadius: 8, border: `1px solid ${BORDER}`, cursor: 'pointer', transition: 'background 0.15s' }}
                      onMouseEnter={(e) => { e.currentTarget.style.background = SURFACE; }}
                      onMouseLeave={(e) => { e.currentTarget.style.background = '#fff'; }}
                    >
                      <div style={{ width: 32, height: 32, borderRadius: 8, background: typeIcon.bg, color: typeIcon.color, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16, flexShrink: 0 }}>
                        {typeIcon.icon}
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 13, fontWeight: 600, color: INK }}>{item.title}</div>
                        <div style={{ fontSize: 11, color: MUTED }}>
                          {item.ref}{item.detail ? ` · ${item.detail}` : ''}
                          {item.amount ? ` · ${CURRENCY.SYMBOL} ${fmt(item.amount)}` : ''}
                        </div>
                      </div>
                      <div style={{ fontSize: 11, color: MUTED, flexShrink: 0 }}>
                        {item.created_at ? dayjs(item.created_at).format('D MMM') : ''}
                      </div>
                      <RightOutlined style={{ color: MUTED, fontSize: 10 }} />
                    </div>
                  );
                })}
                {filteredItems.length > 15 && (
                  <div style={{ textAlign: 'center', padding: 8 }}>
                    <Text type="secondary" style={{ fontSize: 12 }}>+{filteredItems.length - 15} more items</Text>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right: Category breakdown + branch info */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {/* At a glance */}
            <div style={{ background: '#fff', border: `1px solid ${BORDER}`, borderRadius: 12, padding: 18 }}>
              <div style={{ fontSize: 14, fontWeight: 600, color: INK, marginBottom: 14 }}>At a glance</div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 10 }}>
                {Object.entries(CATEGORY_META).map(([key, meta]) => {
                  const count = counts[key] || 0;
                  return (
                    <div key={key} onClick={() => setActiveTab(key)}
                      style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 10px', borderRadius: 8, background: SURFACE, cursor: 'pointer' }}>
                      <span style={{ width: 8, height: 8, borderRadius: '50%', background: count > 0 ? meta.color : '#d9d9d9', flexShrink: 0 }} />
                      <div>
                        <div style={{ fontSize: 16, fontWeight: 700, color: count > 0 ? meta.color : MUTED, lineHeight: 1 }}>{count}</div>
                        <div style={{ fontSize: 10, color: MUTED, marginTop: 2 }}>{meta.label}</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

          </div>
        </div>
      </Spin>
    </div>
  );
}
