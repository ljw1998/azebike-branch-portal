import { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Tabs, Card, Input, Space, Row, Col, Tag, Typography, Button, Badge, Empty, Spin,
  message, Select, Pagination, Progress,
} from 'antd';
import {
  PlusOutlined, SearchOutlined, SyncOutlined, EyeOutlined,
} from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { salesOrdersApi } from '../api/salesOrders';
import { getErrorMessage } from '../utils/apiHelpers';
import { PAGINATION_CONFIG } from '../utils/constants';
import { useAuth } from '../context/AuthContext';
import { hasPermission } from '../utils/permissions';
import dayjs from 'dayjs';

const { Title, Text } = Typography;

// ── Status constants ──────────────────────────────────────────────────────────

const STATUS_COLORS = {
  new_order: 'blue', pending_branch_approval: 'orange', pending_hq_approval: 'volcano',
  pending_payment: 'gold', processing: 'cyan', ready_for_loading: 'geekblue',
  ready_to_ship: 'purple', out_for_delivery: 'lime', delivery_failed: 'red',
  ready_for_pickup: 'magenta', completed: 'green', cancelled: 'default', on_hold: 'warning',
};

const getStatusLabel = (t, status) => t(`orders.status.${status}`, { defaultValue: status });

const getOrderTypeLabel = (t, type) => {
  if (type === 'customer_purchase') return t('orders.customerPurchase');
  if (type === 'branch_purchase') return t('orders.branchPurchase');
  return type;
};

// Tab definitions — each tab groups one or more statuses.
// Descriptions are dropped here in favour of the inline status-tag row inside each tab,
// which is i18n-friendly without needing per-locale prose.
const buildTabConfig = (t) => [
  { key: 'all', label: t('common.all'), statuses: [], showCount: false },
  { key: 'new_orders', label: t('orders.status.new_order'), statuses: ['new_order'], showCount: true },
  { key: 'pending_approval', label: t('orders.tabs.pendingApproval'), statuses: ['pending_branch_approval', 'pending_hq_approval'], showCount: true },
  { key: 'pending_payment', label: t('orders.status.pending_payment', { defaultValue: 'Pending Payment' }), statuses: ['pending_payment'], showCount: true },
  { key: 'processing', label: t('orders.status.processing'), statuses: ['processing', 'ready_for_loading'], showCount: true },
  { key: 'delivery', label: t('orders.status.out_for_delivery'), statuses: ['ready_to_ship', 'out_for_delivery', 'ready_for_pickup', 'delivery_failed'], showCount: true },
  { key: 'completed', label: t('orders.tabs.completed'), statuses: ['completed'], showCount: false },
  { key: 'on_hold', label: t('orders.status.on_hold', { defaultValue: 'On Hold' }), statuses: ['on_hold'], showCount: true },
  { key: 'cancelled', label: t('orders.tabs.cancelled'), statuses: ['cancelled'], showCount: false },
];

// ── Loan constants ────────────────────────────────────────────────────────────

const LOAN_STATUS_COLORS = {
  draft: 'default', pending_submission: 'orange', submitted: 'blue',
  pending_approval: 'gold', approved: 'green', rejected: 'red',
  disbursed: 'cyan', cancelled: 'default',
};

const LOAN_STATUS_LABELS = {
  draft: 'Draft', pending_submission: 'Pending Sub.', submitted: 'Submitted',
  pending_approval: 'Pending Appr.', approved: 'Approved', rejected: 'Rejected',
  disbursed: 'Disbursed', cancelled: 'Cancelled',
};

const fmtAmount = (v) => `RM ${Number(v || 0).toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

// ── Order Card ────────────────────────────────────────────────────────────────

const VISIBLE_ITEMS = 2;

function OrderCard({ order, onViewDetails }) {
  const { t } = useTranslation();
  const [showAllItems, setShowAllItems] = useState(false);
  const items = order.items || [];
  const itemCount = items.length;
  const displayItems = showAllItems ? items : items.slice(0, VISIBLE_ITEMS);
  const hasMore = items.length > VISIBLE_ITEMS;

  return (
    <Card
      style={{ marginBottom: 12 }}
      hoverable
      onClick={() => onViewDetails(order)}
      styles={{ body: { padding: '16px 20px' } }}
    >
      <Row gutter={16} align="top">
        <Col xs={24} md={7}>
          <Space direction="vertical" size={4}>
            <Text strong style={{ fontFamily: 'monospace', fontSize: 15 }}>
              {order.order_ref}
            </Text>
            <Text type="secondary">{order.customers?.name || '-'}</Text>
            <Space size={4} wrap>
              <Tag color={order.order_type === 'branch_purchase' ? 'purple' : 'blue'}>
                {getOrderTypeLabel(t, order.order_type)}
              </Tag>
              <Tag color={STATUS_COLORS[order.status]}>
                {getStatusLabel(t, order.status)}
              </Tag>
              {order.is_self_pickup && <Tag color="green">{t('orders.selfPickup')}</Tag>}
              {order.requires_loan_application && <Tag color="red">{t('nav.loanApplications')}</Tag>}
            </Space>
          </Space>
        </Col>

        <Col xs={24} md={11}>
          <Text type="secondary" style={{ fontSize: 12 }}>{t('orders.lineItems')} ({itemCount})</Text>
          <div style={{ marginTop: 4 }}>
            {displayItems.map((item) => (
              <div
                key={item.id}
                style={{
                  display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                  padding: '4px 0', borderBottom: '1px solid #f5f5f5',
                }}
              >
                <div style={{ flex: 1, minWidth: 0 }}>
                  <Text ellipsis style={{ fontSize: 13 }}>
                    {item.product_variants?.products?.name || 'Unknown'}
                  </Text>
                  <br />
                  <Text type="secondary" style={{ fontSize: 11 }}>
                    {item.product_variants?.variant_name || '-'}
                    {item.is_free_gift && <Tag color="green" style={{ marginLeft: 4, fontSize: 10, lineHeight: '16px', padding: '0 4px' }}>{t('orders.freeGift')}</Tag>}
                  </Text>
                </div>
                <Text type="secondary" style={{ fontSize: 12, marginLeft: 8, whiteSpace: 'nowrap' }}>
                  x{item.quantity}
                </Text>
              </div>
            ))}
            {hasMore && !showAllItems && (
              <Button
                type="link"
                size="small"
                style={{ padding: '4px 0', fontSize: 12 }}
                onClick={(e) => {
                  e.stopPropagation();
                  setShowAllItems(true);
                }}
              >
                +{items.length - VISIBLE_ITEMS} more item{items.length - VISIBLE_ITEMS > 1 ? 's' : ''}
              </Button>
            )}
            {hasMore && showAllItems && (
              <Button
                type="link"
                size="small"
                style={{ padding: '4px 0', fontSize: 12 }}
                onClick={(e) => {
                  e.stopPropagation();
                  setShowAllItems(false);
                }}
              >
                Show less
              </Button>
            )}
            {itemCount === 0 && (
              <Text type="secondary" style={{ fontSize: 12 }}>{t('common.noData')}</Text>
            )}
          </div>

        </Col>

        <Col xs={24} md={6} style={{ textAlign: 'right' }}>
          <Space direction="vertical" size={4} style={{ width: '100%', alignItems: 'flex-end' }}>
            <Text type="secondary" style={{ fontSize: 12 }}>
              {order.official_order_date || dayjs(order.created_at).format('YYYY-MM-DD')}
            </Text>
            <Button
              size="small"
              icon={<EyeOutlined />}
              style={{ backgroundColor: '#000', borderColor: '#000', color: '#fff' }}
            >
              {t('common.details')}
            </Button>
          </Space>
        </Col>
      </Row>

      {/* Loan applications list */}
      {order.requires_loan_application && (() => {
        const loans = order.loan_applications || [];
        const activeLoans = loans.filter((l) => !['cancelled', 'rejected'].includes(l.status));
        if (loans.length === 0) {
          return (
            <div style={{ marginTop: 10, padding: '6px 10px', background: '#fff1f0', borderRadius: 4, border: '1px solid #ffa39e' }}>
              <Text type="secondary" style={{ fontSize: 12 }}>Loan required — no applications yet</Text>
            </div>
          );
        }
        const totalApplied = activeLoans.reduce((s, l) => s + Number(l.applied_amount || 0), 0);
        const totalDisbursed = activeLoans.filter((l) => l.status === 'disbursed').reduce((s, l) => s + Number(l.applied_amount || 0), 0);
        const disbursedPercent = totalApplied > 0 ? Math.round((totalDisbursed / totalApplied) * 100) : 0;
        const allDisbursed = totalDisbursed >= totalApplied && totalApplied > 0;
        const hasRejected = loans.some((l) => l.status === 'rejected');

        return (
          <div style={{ marginTop: 10, borderTop: '1px solid #f0f0f0', paddingTop: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
              <Text strong style={{ fontSize: 12 }}>Loan Applications ({loans.length})</Text>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Progress
                  percent={disbursedPercent}
                  size="small"
                  status={allDisbursed ? 'success' : hasRejected ? 'exception' : 'active'}
                  style={{ width: 80, marginBottom: 0 }}
                  format={() => ''}
                />
                <Text style={{ fontSize: 11, whiteSpace: 'nowrap', color: allDisbursed ? '#52c41a' : '#595959' }}>
                  {fmtAmount(totalDisbursed)} / {fmtAmount(totalApplied)}
                </Text>
              </div>
            </div>
            {loans.map((loan) => (
              <div
                key={loan.id}
                style={{
                  display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                  padding: '5px 8px', marginBottom: 2,
                  background: '#fafafa', borderRadius: 4,
                }}
              >
                <div style={{ flex: 1, minWidth: 0 }}>
                  <Text style={{ fontSize: 12 }}>{loan.loan_providers?.name || 'Unknown'}</Text>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Text type="secondary" style={{ fontSize: 11, whiteSpace: 'nowrap' }}>{fmtAmount(loan.applied_amount)}</Text>
                  <Tag
                    color={LOAN_STATUS_COLORS[loan.status]}
                    style={{ margin: 0, fontSize: 10, padding: '0 6px', lineHeight: '18px' }}
                  >
                    {LOAN_STATUS_LABELS[loan.status] || loan.status}
                  </Tag>
                </div>
              </div>
            ))}
          </div>
        );
      })()}
    </Card>
  );
}

// ── Main Page ─────────────────────────────────────────────────────────────────

export default function SalesOrdersPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const canCreateBranchPurchase = hasPermission(user, 'orders.create_branch_purchase');
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const TAB_CONFIG = buildTabConfig(t);

  // Tab & list state
  const [activeTab, setActiveTab] = useState(searchParams.get('tab') || 'all');
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(false);
  const [refreshLoading, setRefreshLoading] = useState(false);
  const [pagination, setPagination] = useState({ current: 1, pageSize: PAGINATION_CONFIG.DEFAULT_LIMIT, total: 0 });
  const [tabCounts, setTabCounts] = useState({});

  // Filters
  const [searchInput, setSearchInput] = useState(searchParams.get('search') || '');
  const [searchText, setSearchText] = useState(searchParams.get('search') || '');

  const [typeFilter, setTypeFilter] = useState(undefined);

  // ── Data fetching ───────────────────────────────────────────────────────────

  const getActiveStatuses = useCallback(() => {
    const tab = TAB_CONFIG.find((t) => t.key === activeTab);
    return tab ? tab.statuses : [];
  }, [activeTab]);

  // Find which tab a given status belongs to
  const getTabForStatus = (status) => {
    const tab = TAB_CONFIG.find((t) => t.statuses.includes(status));
    return tab ? tab.key : null;
  };

  // Prevent double-fetch when auto-switching tabs during search
  const skipNextFetchRef = useRef(false);

  const fetchOrders = useCallback(async () => {
    if (skipNextFetchRef.current) {
      skipNextFetchRef.current = false;
      return;
    }

    setLoading(true);
    try {
      const params = {
        page: pagination.current,
        limit: pagination.pageSize,
      };

      // When searching, query across ALL statuses so we can find the order regardless of tab
      if (searchText) {
        params.search = searchText;
      } else {
        // No search — filter by active tab's statuses
        const statuses = getActiveStatuses();
        if (statuses.length > 0) params.status = statuses.join(',');
      }


      if (canCreateBranchPurchase) {
        if (typeFilter) params.order_type = typeFilter;
      } else {
        // Users without branch_purchase permission only see customer_purchase orders
        params.order_type = 'customer_purchase';
      }

      const res = await salesOrdersApi.getSalesOrders(params);
      const results = res.data || [];

      // Auto-navigate to the matching tab when searching and results are found
      if (searchText && results.length > 0) {
        const firstOrderStatus = results[0].status;
        const matchingTab = getTabForStatus(firstOrderStatus);
        if (matchingTab && matchingTab !== activeTab) {
          skipNextFetchRef.current = true;
          setActiveTab(matchingTab);
          setSearchParams((prev) => {
            const next = new URLSearchParams(prev);
            next.set('tab', matchingTab);
            next.set('search', searchText);
            return next;
          });
        }
      }

      setOrders(results);
      setPagination((prev) => ({
        ...prev,
        current: res.pagination?.page || prev.current,
        total: res.pagination?.totalItems || 0,
      }));
    } catch (error) {
      message.error(getErrorMessage(error, t('orders.loadFailed')));
    } finally {
      setLoading(false);
    }
  }, [activeTab, pagination.current, pagination.pageSize, searchText, typeFilter, canCreateBranchPurchase, getActiveStatuses, t]);

  const fetchTabCounts = useCallback(async () => {
    try {
      const params = {};
      if (searchText) params.search = searchText;

      if (canCreateBranchPurchase) {
        if (typeFilter) params.order_type = typeFilter;
      } else {
        params.order_type = 'customer_purchase';
      }

      const res = await salesOrdersApi.getTabCounts(params);
      setTabCounts(res.data || {});
    } catch {
      // silent — counts are supplementary
    }
  }, [searchText, typeFilter, canCreateBranchPurchase]);

  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  useEffect(() => {
    fetchTabCounts();
  }, [fetchTabCounts]);

  // ── Tab / filter handlers ───────────────────────────────────────────────────

  const handleTabChange = (key) => {
    setActiveTab(key);
    // Clear search when manually switching tabs
    setSearchInput('');
    setSearchText('');
    setPagination((prev) => ({ ...prev, current: 1 }));
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('tab', key);
      next.delete('search');
      return next;
    });
  };

  const handleSearch = (value) => {
    setSearchText(value);
    setPagination((prev) => ({ ...prev, current: 1 }));
    // Update URL
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      if (value) {
        next.set('search', value);
      } else {
        next.delete('search');
      }
      return next;
    });
  };

  const handleRefresh = async () => {
    try {
      setRefreshLoading(true);
      await Promise.all([fetchOrders(), fetchTabCounts()]);
      message.success(t('common.refresh'));
    } finally {
      setRefreshLoading(false);
    }
  };

  // ── Helpers ─────────────────────────────────────────────────────────────────

  const getTabCount = (tabKey) => {
    const tab = TAB_CONFIG.find((t) => t.key === tabKey);
    if (!tab || !tabCounts) return 0;
    return tab.statuses.reduce((sum, s) => sum + (tabCounts[s] || 0), 0);
  };

  // ── Render ──────────────────────────────────────────────────────────────────

  const typeOptions = [
    { value: 'customer_purchase', label: t('orders.customerPurchase') },
    { value: 'branch_purchase', label: t('orders.branchPurchase') },
  ];

  return (
    <div>
      <Card>
        <Space direction="vertical" size="large" style={{ width: '100%' }}>
          {/* Header */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
            <Title level={2} style={{ margin: 0 }}>{t('orders.title')}</Title>
            <Space>
              <Button icon={<SyncOutlined />} onClick={handleRefresh} loading={refreshLoading}>
                {t('common.refresh')}
              </Button>
              <Button type="primary" icon={<PlusOutlined />} onClick={() => navigate('/orders/new')}>
                {t('orders.createOrder')}
              </Button>
            </Space>
          </div>

          {/* Filters */}
          <Row gutter={[16, 12]}>
            <Col xs={24} sm={12} md={8}>
              <Input.Search
                placeholder={t('orders.searchPlaceholder')}
                prefix={<SearchOutlined />}
                allowClear
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                onSearch={handleSearch}
              />
            </Col>
            {canCreateBranchPurchase && (
              <Col xs={24} sm={12} md={8}>
                <Select
                  placeholder={t('orders.filterByType')}
                  allowClear
                  style={{ width: '100%' }}
                  value={typeFilter}
                  onChange={(v) => { setTypeFilter(v); setPagination((p) => ({ ...p, current: 1 })); }}
                  options={typeOptions}
                />
              </Col>
            )}
          </Row>

          {/* Tabs + order cards */}
          <Tabs
            activeKey={activeTab}
            onChange={handleTabChange}
            items={TAB_CONFIG.map((tab) => ({
              key: tab.key,
              label: tab.showCount
                ? <Badge count={getTabCount(tab.key)} overflowCount={999} offset={[12, 0]}>{tab.label}</Badge>
                : tab.label,
              children: (
                <Spin spinning={loading}>
                  {tab.statuses.length > 1 && (
                    <div style={{
                      padding: '8px 12px',
                      marginBottom: 12,
                      background: '#f6f8fa',
                      borderRadius: 6,
                      borderLeft: '3px solid #d9d9d9',
                    }}>
                      <div>
                        {tab.statuses.map((s) => (
                          <Tag key={s} color={STATUS_COLORS[s]} style={{ fontSize: 11 }}>
                            {getStatusLabel(t, s)}
                          </Tag>
                        ))}
                      </div>
                    </div>
                  )}
                  {orders.length === 0 ? (
                    <Empty description={t('orders.noOrdersFound')} style={{ padding: '40px 0' }} />
                  ) : (
                    <>
                      {orders.map((order) => (
                        <OrderCard
                          key={order.id}
                          order={order}
                          onViewDetails={(o) => navigate(`/orders/${o.id}`)}
                        />
                      ))}
                      <div style={{ marginTop: 20, textAlign: 'center' }}>
                        <Pagination
                          current={pagination.current}
                          pageSize={pagination.pageSize}
                          total={pagination.total}
                          onChange={(page, pageSize) => setPagination({ ...pagination, current: page, pageSize })}
                          showSizeChanger
                          showTotal={(total) => t('common.totalItems', { count: total })}
                          pageSizeOptions={['10', '20', '50', '100']}
                        />
                      </div>
                    </>
                  )}
                </Spin>
              ),
            }))}
          />
        </Space>
      </Card>

    </div>
  );
}