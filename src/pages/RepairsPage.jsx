import { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Tabs, Card, Input, Space, Row, Col, Tag, Typography, Button, Badge, Empty, Spin,
  message, Select, Pagination,
} from 'antd';
import {
  PlusOutlined, SearchOutlined, SyncOutlined, EyeOutlined,
} from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { repairOrdersApi } from '../api/repairOrders';
import { getErrorMessage } from '../utils/apiHelpers';
import { PAGINATION_CONFIG } from '../utils/constants';
import dayjs from 'dayjs';

const { Title, Text } = Typography;

// ── Status constants ──────────────────────────────────────────────────────────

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

const getLocationTypeLabel = (t, type) => {
  if (type === 'branch') return t('common.branch');
  if (type === 'customer_address') return t('orders.customerAddress');
  if (type === 'other') return t('common.optional');
  return type;
};

const buildTabConfig = (t) => [
  { key: 'all', label: t('common.all'), statuses: [], showCount: false },
  { key: 'new_requests', label: getStatusLabel(t, 'new_request'), statuses: ['new_request'], showCount: true },
  { key: 'assigned', label: getStatusLabel(t, 'pickup_assigned'), statuses: ['pickup_assigned', 'customer_no_show'], showCount: true },
  { key: 'quotation', label: getStatusLabel(t, 'quotation_pending'), statuses: ['quotation_pending'], showCount: true },
  { key: 'repairing', label: getStatusLabel(t, 'repairing'), statuses: ['repairing', 'ready_for_loading'], showCount: true },
  { key: 'delivery', label: t('orders.status.out_for_delivery'), statuses: ['ready_to_ship', 'out_for_delivery', 'delivery_failed'], showCount: true },
  { key: 'completed', label: t('orders.tabs.completed'), statuses: ['completed'], showCount: false },
  { key: 'cancelled', label: t('orders.tabs.cancelled'), statuses: ['cancelled', 'unrepairable'], showCount: false },
];

// ── Repair Order Card ────────────────────────────────────────────────────────

function RepairCard({ order, onViewDetails }) {
  const { t } = useTranslation();
  const issuePreview = order.issue_description
    ? (order.issue_description.length > 120 ? order.issue_description.slice(0, 120) + '...' : order.issue_description)
    : '-';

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
              {order.repair_ref}
            </Text>
            <Text type="secondary">{order.customers?.name || '-'}</Text>
            <Space size={4} wrap>
              <Tag color={STATUS_COLORS[order.status]}>
                {getStatusLabel(t, order.status)}
              </Tag>
              {order.repair_location_type && (
                <Tag>{getLocationTypeLabel(t, order.repair_location_type)}</Tag>
              )}
            </Space>
          </Space>
        </Col>

        <Col xs={24} md={11}>
          <Text type="secondary" style={{ fontSize: 12 }}>{t('repairs.issueDescription')}</Text>
          <div style={{ marginTop: 4 }}>
            <Text style={{ fontSize: 13 }}>{issuePreview}</Text>
          </div>
          {order.assigned_driver && (
            <div style={{ marginTop: 8 }}>
              <Text type="secondary" style={{ fontSize: 12 }}>
                {order.assigned_driver.full_name}
              </Text>
            </div>
          )}
          {order.confirmed_appointment_date && (
            <div style={{ marginTop: 4 }}>
              <Text type="secondary" style={{ fontSize: 12 }}>
                {dayjs(order.confirmed_appointment_date).format('YYYY-MM-DD')}
                {order.confirmed_appointment_time_slot && ` (${order.confirmed_appointment_time_slot})`}
              </Text>
            </div>
          )}
        </Col>

        <Col xs={24} md={6} style={{ textAlign: 'right' }}>
          <Space direction="vertical" size={4} style={{ width: '100%', alignItems: 'flex-end' }}>
            <Text type="secondary" style={{ fontSize: 12 }}>
              {dayjs(order.created_at).format('YYYY-MM-DD')}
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
    </Card>
  );
}

// ── Main Page ─────────────────────────────────────────────────────────────────

export default function RepairOrdersPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const TAB_CONFIG = buildTabConfig(t);

  const [activeTab, setActiveTab] = useState(searchParams.get('tab') || 'all');
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(false);
  const [refreshLoading, setRefreshLoading] = useState(false);
  const [pagination, setPagination] = useState({ current: 1, pageSize: PAGINATION_CONFIG.DEFAULT_LIMIT, total: 0 });
  const [tabCounts, setTabCounts] = useState({});

  const [searchInput, setSearchInput] = useState(searchParams.get('search') || '');
  const [searchText, setSearchText] = useState(searchParams.get('search') || '');

  const getActiveStatuses = useCallback(() => {
    const tab = TAB_CONFIG.find((t) => t.key === activeTab);
    return tab ? tab.statuses : [];
  }, [activeTab]);

  const getTabForStatus = (status) => {
    const tab = TAB_CONFIG.find((t) => t.statuses.includes(status));
    return tab ? tab.key : null;
  };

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

      if (searchText) {
        params.search = searchText;
      } else {
        const statuses = getActiveStatuses();
        if (statuses.length > 0) params.status = statuses.join(',');
      }



      const res = await repairOrdersApi.getRepairOrders(params);
      const results = res.data || [];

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
      message.error(getErrorMessage(error, t('repairs.loadFailed')));
    } finally {
      setLoading(false);
    }
  }, [activeTab, pagination.current, pagination.pageSize, searchText, getActiveStatuses, t]);

  const fetchTabCounts = useCallback(async () => {
    try {
      const params = {};
      if (searchText) params.search = searchText;


      const res = await repairOrdersApi.getTabCounts(params);
      setTabCounts(res.data || {});
    } catch { /* silent */ }
  }, [searchText]);


  useEffect(() => { fetchOrders(); }, [fetchOrders]);
  useEffect(() => { fetchTabCounts(); }, [fetchTabCounts]);

  const handleTabChange = (key) => {
    setActiveTab(key);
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
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      if (value) { next.set('search', value); } else { next.delete('search'); }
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

  const getTabCount = (tabKey) => {
    const tab = TAB_CONFIG.find((t) => t.key === tabKey);
    if (!tab || !tabCounts) return 0;
    return tab.statuses.reduce((sum, s) => sum + (tabCounts[s] || 0), 0);
  };

  return (
    <div>
      <Card>
        <Space direction="vertical" size="large" style={{ width: '100%' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
            <Title level={2} style={{ margin: 0 }}>{t('repairs.title')}</Title>
            <Space>
              <Button icon={<SyncOutlined />} onClick={handleRefresh} loading={refreshLoading}>
                {t('common.refresh')}
              </Button>
              <Button type="primary" icon={<PlusOutlined />} onClick={() => navigate('/repairs/new')}>
                {t('repairs.createRepair')}
              </Button>
            </Space>
          </div>

          <Row gutter={[16, 12]}>
            <Col xs={24} sm={12} md={8}>
              <Input.Search
                placeholder={t('repairs.searchPlaceholder')}
                prefix={<SearchOutlined />}
                allowClear
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                onSearch={handleSearch}
              />
            </Col>
          </Row>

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
                      padding: '8px 12px', marginBottom: 12,
                      background: '#f6f8fa', borderRadius: 6, borderLeft: '3px solid #d9d9d9',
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
                    <Empty description={t('repairs.noRepairsFound')} style={{ padding: '40px 0' }} />
                  ) : (
                    <>
                      {orders.map((order) => (
                        <RepairCard
                          key={order.id}
                          order={order}
                          onViewDetails={(o) => navigate(`/repairs/${o.id}`)}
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
