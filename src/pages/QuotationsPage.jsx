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
import { quotationsApi } from '../api/quotations';
import { getErrorMessage } from '../utils/apiHelpers';
import { PAGINATION_CONFIG } from '../utils/constants';
import dayjs from 'dayjs';

const { Title, Text } = Typography;

const STATUS_COLORS = {
  draft: 'default', pending_hq_approval: 'volcano', pending_branch_approval: 'orange',
  approved: 'green', rejected: 'red', cancelled: 'default',
};

const STATUS_FALLBACK = {
  draft: 'Draft', pending_hq_approval: 'Pending HQ Approval',
  pending_branch_approval: 'Pending Branch Approval', approved: 'Approved',
  rejected: 'Rejected', cancelled: 'Cancelled',
};

const getStatusLabel = (t, s) =>
  t(`quotations.status.${s}`, { defaultValue: STATUS_FALLBACK[s] || s });

const buildTabConfig = (t) => [
  { key: 'all', label: t('common.all'), statuses: [], showCount: false },
  { key: 'pending', label: t('orders.tabs.pendingApproval'), statuses: ['pending_branch_approval'], showCount: true },
  { key: 'approved', label: getStatusLabel(t, 'approved'), statuses: ['approved'], showCount: false },
  { key: 'rejected', label: getStatusLabel(t, 'rejected'), statuses: ['rejected'], showCount: false },
  { key: 'cancelled', label: t('orders.tabs.cancelled'), statuses: ['cancelled'], showCount: false },
];

const fmtAmount = (v) => `RM ${Number(v || 0).toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

// ── Quotation Card ───────────────────────────────────────────────────────────

function QuotationCard({ quotation, onViewDetails }) {
  const { t } = useTranslation();
  return (
    <Card
      style={{ marginBottom: 12 }}
      hoverable
      onClick={() => onViewDetails(quotation)}
      styles={{ body: { padding: '16px 20px' } }}
    >
      <Row gutter={16} align="top">
        <Col xs={24} md={7}>
          <Space direction="vertical" size={4}>
            <Text strong style={{ fontFamily: 'monospace', fontSize: 15 }}>
              {quotation.quotation_number}
            </Text>
            <Space size={4} wrap>
              <Tag color={STATUS_COLORS[quotation.status]}>
                {getStatusLabel(t, quotation.status)}
              </Tag>
              {quotation.is_invoiced && <Tag color="green">{t('nav.invoices')}</Tag>}
            </Space>
          </Space>
        </Col>

        <Col xs={24} md={11}>
          {quotation.repair_order && (
            <Space direction="vertical" size={2}>
              <Text type="secondary" style={{ fontSize: 12 }}>{t('repairs.title')}</Text>
              <Text style={{ fontFamily: 'monospace', fontSize: 13 }}>
                {quotation.repair_order.repair_ref}
              </Text>
              <Text type="secondary" style={{ fontSize: 12 }}>
                {quotation.repair_order.branches?.name || '-'}
              </Text>
            </Space>
          )}
          {quotation.customers && (
            <div style={{ marginTop: 4 }}>
              <Text type="secondary" style={{ fontSize: 12 }}>
                {quotation.customers.name}
              </Text>
            </div>
          )}
        </Col>

        <Col xs={24} md={6} style={{ textAlign: 'right' }}>
          <Space direction="vertical" size={4} style={{ width: '100%', alignItems: 'flex-end' }}>
            <Text strong style={{ fontSize: 16 }}>{fmtAmount(quotation.total_amount)}</Text>
            <Text type="secondary" style={{ fontSize: 12 }}>
              {dayjs(quotation.created_at).format('YYYY-MM-DD')}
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

export default function QuotationsPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const TAB_CONFIG = buildTabConfig(t);

  const [activeTab, setActiveTab] = useState(searchParams.get('tab') || 'all');
  const [quotations, setQuotations] = useState([]);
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

  const fetchQuotations = useCallback(async () => {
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



      const res = await quotationsApi.getQuotations(params);
      const results = res.data || [];

      if (searchText && results.length > 0) {
        const firstStatus = results[0].status;
        const matchingTab = getTabForStatus(firstStatus);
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

      setQuotations(results);
      setPagination((prev) => ({
        ...prev,
        current: res.pagination?.page || prev.current,
        total: res.pagination?.totalItems || 0,
      }));
    } catch (error) {
      message.error(getErrorMessage(error, t('quotations.loadFailed')));
    } finally {
      setLoading(false);
    }
  }, [activeTab, pagination.current, pagination.pageSize, searchText, getActiveStatuses, t]);

  const fetchTabCounts = useCallback(async () => {
    try {
      const params = {};
      if (searchText) params.search = searchText;

      const res = await quotationsApi.getTabCounts(params);
      setTabCounts(res.data || {});
    } catch { /* silent */ }
  }, [searchText]);

  useEffect(() => { fetchQuotations(); }, [fetchQuotations]);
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
      await Promise.all([fetchQuotations(), fetchTabCounts()]);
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
            <Title level={2} style={{ margin: 0 }}>{t('quotations.title')}</Title>
            <Space>
              <Button icon={<SyncOutlined />} onClick={handleRefresh} loading={refreshLoading}>
                {t('common.refresh')}
              </Button>
            </Space>
          </div>

          <Row gutter={[16, 12]}>
            <Col xs={24} sm={12} md={8}>
              <Input.Search
                placeholder={t('quotations.searchPlaceholder')}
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
                  {quotations.length === 0 ? (
                    <Empty description={t('quotations.noQuotationsFound')} style={{ padding: '40px 0' }} />
                  ) : (
                    <>
                      {quotations.map((q) => (
                        <QuotationCard
                          key={q.id}
                          quotation={q}
                          onViewDetails={(qt) => navigate(`/quotations/${qt.id}`)}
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
