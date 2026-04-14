import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Card, Input, Space, Row, Col, Tag, Typography, Button, Empty, Spin,
  message, Select, Pagination,
} from 'antd';
import {
  EyeOutlined, PlusOutlined, SearchOutlined, SyncOutlined, FileTextOutlined,
} from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { loanApplicationsApi } from '../api/loanApplications';
import { loanProvidersApi } from '../api/loanProviders';
import { getErrorMessage } from '../utils/apiHelpers';
import { CURRENCY, PAGINATION_CONFIG } from '../utils/constants';
import dayjs from 'dayjs';

const { Text, Title } = Typography;

const STATUS_COLORS = {
  draft: 'default', pending_submission: 'orange', submitted: 'blue',
  pending_approval: 'gold', approved: 'green', rejected: 'red',
  disbursed: 'cyan', cancelled: 'default',
};

const STATUS_FALLBACK = {
  draft: 'Draft', pending_submission: 'Pending Submission', submitted: 'Submitted',
  pending_approval: 'Pending Approval', approved: 'Approved', rejected: 'Rejected',
  disbursed: 'Disbursed', cancelled: 'Cancelled',
};

const ALL_STATUSES = ['draft', 'pending_submission', 'submitted', 'pending_approval', 'approved', 'disbursed', 'rejected', 'cancelled'];

const getStatusLabel = (t, s) => t(`loans.status.${s}`, { defaultValue: STATUS_FALLBACK[s] || s });

const fmt = (v) => `${CURRENCY.SYMBOL} ${Number(v || 0).toFixed(2)}`;

export default function LoanApplicationsPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();

  const [groupedData, setGroupedData] = useState([]);
  const [totalGroups, setTotalGroups] = useState(0);
  const [loading, setLoading] = useState(false);
  const [refreshLoading, setRefreshLoading] = useState(false);
  const [providers, setProviders] = useState([]);

  const [statusFilter, setStatusFilter] = useState(undefined);
  const [providerFilter, setProviderFilter] = useState(undefined);
  const [searchInput, setSearchInput] = useState('');
  const [searchText, setSearchText] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(PAGINATION_CONFIG.DEFAULT_LIMIT);

  const fetchProviders = useCallback(async () => {
    try {
      const res = await loanProvidersApi.getLoanProviders();
      setProviders(res.data || []);
    } catch { /* ignore */ }
  }, []);

  const fetchApplications = useCallback(async () => {
    setLoading(true);
    try {
      const params = { page: currentPage, limit: pageSize };
      if (statusFilter) params.status = statusFilter;
      if (providerFilter) params.loan_provider_id = providerFilter;
      if (searchText) params.search = searchText;

      const res = await loanApplicationsApi.getLoanApplicationsGrouped(params);
      setGroupedData(res.data || []);
      setTotalGroups(res.pagination?.totalItems || 0);
    } catch (error) {
      message.error(getErrorMessage(error, t('loans.loadFailed')));
    } finally {
      setLoading(false);
    }
  }, [statusFilter, providerFilter, searchText, currentPage, pageSize, t]);

  useEffect(() => { fetchProviders(); }, [fetchProviders]);
  useEffect(() => { fetchApplications(); }, [fetchApplications]);

  const handleSearch = (value) => {
    setSearchText(value);
    setCurrentPage(1);
  };

  const handleRefresh = async () => {
    setRefreshLoading(true);
    try { await fetchApplications(); }
    finally { setRefreshLoading(false); }
  };

  const statusOptions = ALL_STATUSES.map((s) => ({ value: s, label: getStatusLabel(t, s) }));

  return (
    <div>
      <Card>
        <Space direction="vertical" size="large" style={{ width: '100%' }}>
          {/* Header */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
            <Title level={2} style={{ margin: 0 }}>{t('loans.title')}</Title>
            <Space>
              <Button icon={<SyncOutlined spin={refreshLoading} />} onClick={handleRefresh} loading={refreshLoading}>
                {t('common.refresh')}
              </Button>
              <Button type="primary" icon={<PlusOutlined />} onClick={() => navigate('/loan-applications/new')}>
                {t('loans.createLoan')}
              </Button>
            </Space>
          </div>

          {/* Filters */}
          <Row gutter={[16, 12]}>
            <Col xs={24} sm={12} md={8}>
              <Input.Search
                placeholder={t('loans.searchPlaceholder')}
                prefix={<SearchOutlined />}
                allowClear
                value={searchInput}
                onChange={(e) => {
                  setSearchInput(e.target.value);
                  if (!e.target.value) handleSearch('');
                }}
                onSearch={handleSearch}
              />
            </Col>
            <Col xs={24} sm={12} md={4}>
              <Select
                placeholder={t('common.status')}
                allowClear
                style={{ width: '100%' }}
                value={statusFilter}
                onChange={(v) => { setStatusFilter(v); setCurrentPage(1); }}
                options={statusOptions}
              />
            </Col>
            <Col xs={24} sm={12} md={4}>
              <Select
                placeholder={t('loans.loanProvider')}
                allowClear
                style={{ width: '100%' }}
                value={providerFilter}
                onChange={(v) => { setProviderFilter(v); setCurrentPage(1); }}
                options={providers.map((p) => ({ label: p.name, value: p.id }))}
              />
            </Col>
          </Row>
        </Space>
      </Card>

      <div style={{ height: 16 }} />

      {loading ? (
        <div style={{ textAlign: 'center', padding: 60 }}><Spin size="large" /></div>
      ) : groupedData.length === 0 ? (
        <Empty description={t('loans.noLoansFound')} style={{ padding: '40px 0' }} />
      ) : (
        <>
          <Space direction="vertical" size={12} style={{ width: '100%' }}>
            {groupedData.map(({ salesOrder, applications }) => {
              const totalApplied = applications.reduce((sum, a) => sum + Number(a.applied_amount || 0), 0);
              return (
                <Card
                  key={salesOrder?.id || 'unknown'}
                  size="small"
                  title={
                    <Space>
                      <FileTextOutlined />
                      <Button
                        type="link"
                        size="small"
                        style={{ padding: 0, fontWeight: 600, fontSize: 14 }}
                        onClick={() => navigate(`/orders/${salesOrder?.id}`)}
                      >
                        {salesOrder?.order_ref || 'Unknown'}
                      </Button>
                      {salesOrder?.customers?.name && (
                        <>
                          <Text type="secondary">—</Text>
                          <Text type="secondary">{salesOrder.customers.name}</Text>
                        </>
                      )}
                    </Space>
                  }
                  extra={
                    <Text>
                      {t('common.total')}: <Text strong>{fmt(totalApplied)}</Text>
                    </Text>
                  }
                >
                  <div style={{ border: '1px solid #f0f0f0', borderRadius: 6, overflow: 'hidden' }}>
                    <div style={{
                      display: 'flex', alignItems: 'center', padding: '10px 16px', gap: 12,
                      background: '#fafafa', borderBottom: '1px solid #f0f0f0', fontSize: 13,
                      color: '#8c8c8c', fontWeight: 500,
                    }}>
                      <div style={{ flex: 2 }}>{t('loans.applicantName')}</div>
                      <div style={{ width: 110 }}>{t('loans.loanProvider')}</div>
                      <div style={{ width: 120 }}>{t('common.type')}</div>
                      <div style={{ width: 130, textAlign: 'right' }}>{t('common.amount')}</div>
                      <div style={{ width: 140 }}>{t('common.status')}</div>
                      <div style={{ width: 120 }}>{t('orders.orderRef')}</div>
                      <div style={{ width: 100 }}>{t('common.date')}</div>
                      <div style={{ width: 40 }} />
                    </div>

                    {applications.map((app, idx) => (
                      <div
                        key={app.id}
                        style={{
                          display: 'flex', alignItems: 'center', padding: '12px 16px', gap: 12,
                          borderBottom: idx < applications.length - 1 ? '1px solid #f0f0f0' : 'none',
                          background: ['cancelled', 'rejected'].includes(app.status) ? '#fafafa' : '#fff',
                          cursor: 'pointer',
                        }}
                        onClick={() => navigate(`/loan-applications/${app.id}`)}
                        onMouseEnter={(e) => { e.currentTarget.style.background = '#f5f5f5'; }}
                        onMouseLeave={(e) => { e.currentTarget.style.background = ['cancelled', 'rejected'].includes(app.status) ? '#fafafa' : '#fff'; }}
                      >
                        <div style={{ flex: 2 }}>
                          <Text strong>{app.applicant_name}</Text>
                          <br />
                          <Text type="secondary" style={{ fontSize: 13 }}>{app.applicant_ic_number}</Text>
                        </div>
                        <div style={{ width: 110 }}>
                          <Text>{app.loan_providers?.name || '-'}</Text>
                        </div>
                        <div style={{ width: 120 }}>
                          <Tag>{app.applicant_employment_type?.replace(/_/g, ' ')}</Tag>
                        </div>
                        <div style={{ width: 130, textAlign: 'right' }}>
                          <Text strong>{fmt(app.applied_amount)}</Text>
                        </div>
                        <div style={{ width: 140 }}>
                          <Tag color={STATUS_COLORS[app.status]}>
                            {getStatusLabel(t, app.status)}
                          </Tag>
                        </div>
                        <div style={{ width: 120 }}>
                          <Text>{app.reference_number || '-'}</Text>
                        </div>
                        <div style={{ width: 100 }}>
                          <Text type="secondary">{dayjs(app.created_at).format('YYYY-MM-DD')}</Text>
                        </div>
                        <div style={{ width: 40, textAlign: 'center' }}>
                          <EyeOutlined style={{ color: '#8c8c8c' }} />
                        </div>
                      </div>
                    ))}
                  </div>
                </Card>
              );
            })}
          </Space>

          <div style={{ marginTop: 20, textAlign: 'center' }}>
            <Pagination
              current={currentPage}
              pageSize={pageSize}
              total={totalGroups}
              onChange={(page, size) => {
                setCurrentPage(page);
                if (size && size !== pageSize) setPageSize(size);
              }}
              showSizeChanger
              showTotal={(total) => t('common.totalItems', { count: total })}
              pageSizeOptions={['10', '20', '50', '100']}
            />
          </div>
        </>
      )}
    </div>
  );
}
