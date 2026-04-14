import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Space, Select, Tag, message, Input, Typography, Table, Button,
} from 'antd';
import {
  SearchOutlined, SyncOutlined, LinkOutlined,
} from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { invoicesApi } from '../api/invoices';
import { getErrorMessage } from '../utils/apiHelpers';
import { CURRENCY } from '../utils/constants';
import dayjs from 'dayjs';

const { Text } = Typography;

const STATUS_COLORS = {
  draft: 'default', issued: 'blue', partially_paid: 'orange',
  paid: 'green', overdue: 'red', cancelled: 'default',
};

const fmt = (v) => `${CURRENCY.SYMBOL} ${Number(v || 0).toLocaleString('en-MY', { minimumFractionDigits: 2 })}`;

export default function InvoicesPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(false);
  const [pagination, setPagination] = useState({ current: 1, pageSize: 20, total: 0 });
  const [filters, setFilters] = useState({ status: undefined, billing_mode: undefined, search: '' });
  const [searchInput, setSearchInput] = useState('');

  const fetchData = useCallback(async (page = 1, currentFilters = filters) => {
    setLoading(true);
    try {
      const params = { page, limit: pagination.pageSize };
      if (currentFilters.status) params.status = currentFilters.status;
      if (currentFilters.billing_mode) params.billing_mode = currentFilters.billing_mode;
      if (currentFilters.search) params.search = currentFilters.search;

      const res = await invoicesApi.getInvoices(params);
      setData(res.data || []);
      setPagination(prev => ({ ...prev, current: page, total: res.pagination?.totalItems || 0 }));
    } catch (error) {
      message.error(getErrorMessage(error, t('invoices.loadFailed')));
    } finally {
      setLoading(false);
    }
  }, [filters, pagination.pageSize, t]);

  useEffect(() => { fetchData(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleFilterChange = (key, value) => {
    const newFilters = { ...filters, [key]: value };
    setFilters(newFilters);
    fetchData(1, newFilters);
  };

  const handleSearch = (value) => {
    setSearchInput(value);
    handleFilterChange('search', value);
  };

  const statusOptions = ['draft', 'issued', 'partially_paid', 'paid', 'overdue', 'cancelled']
    .map((value) => ({ value, label: t(`invoices.status.${value}`) }));
  const billingOptions = [
    { value: 'per_order', label: t('invoices.billingModeLabel.per_order') },
    { value: 'consolidated', label: t('invoices.billingModeLabel.consolidated') },
  ];

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <h2 style={{ margin: 0 }}>{t('invoices.title')}</h2>
        <Button icon={<SyncOutlined />} onClick={() => fetchData(pagination.current)} loading={loading}>{t('common.refresh')}</Button>
      </div>

      <Space style={{ marginBottom: 16 }} wrap>
        <Input.Search
          placeholder={t('invoices.searchPlaceholder')}
          allowClear
          value={searchInput}
          onChange={(e) => { setSearchInput(e.target.value); if (!e.target.value) handleFilterChange('search', ''); }}
          onSearch={handleSearch}
          style={{ width: 250 }}
          prefix={<SearchOutlined />}
        />
        <Select placeholder={t('common.status')} allowClear style={{ width: 160 }} onChange={(v) => handleFilterChange('status', v)}
          options={statusOptions} />
        <Select placeholder={t('invoices.billingMode')} allowClear style={{ width: 150 }} onChange={(v) => handleFilterChange('billing_mode', v)}
          options={billingOptions} />
      </Space>

      <Table
        rowKey="id"
        columns={[
          {
            title: t('invoices.invoiceRef'),
            dataIndex: 'invoice_ref',
            width: 130,
            render: (text) => <Text strong>{text}</Text>,
          },
          {
            title: t('invoices.source'),
            dataIndex: 'source_type',
            width: 160,
            render: (_, inv) =>
              inv.source_type === 'sales_order' && inv.source_id ? (
                <Space size={6} onClick={(e) => { e.stopPropagation(); navigate(`/orders/${inv.source_id}`); }} style={{ cursor: 'pointer' }}>
                  <LinkOutlined style={{ color: '#1890ff' }} />
                  <Text style={{ color: '#1890ff' }}>{inv.source_ref || '-'}</Text>
                </Space>
              ) : <Text type="secondary">-</Text>,
          },
          {
            title: t('common.customer'),
            dataIndex: ['customers', 'name'],
            render: (text) => <Text>{text || '-'}</Text>,
          },
          {
            title: t('invoices.billingMode'),
            dataIndex: 'billing_mode',
            width: 100,
            render: (mode) => <Tag>{t(`invoices.billingModeLabel.${mode}`, { defaultValue: mode })}</Tag>,
          },
          {
            title: t('common.total'),
            dataIndex: 'total_amount',
            width: 130,
            align: 'right',
            render: (val) => <Text strong>{fmt(val)}</Text>,
          },
          {
            title: t('common.balance'),
            dataIndex: 'balance',
            width: 130,
            align: 'right',
            render: (val) => <Text type={Number(val) > 0 ? 'danger' : 'success'}>{fmt(val)}</Text>,
          },
          {
            title: t('common.status'),
            dataIndex: 'status',
            width: 110,
            render: (status) => <Tag color={STATUS_COLORS[status]}>{t(`invoices.status.${status}`, { defaultValue: status })}</Tag>,
          },
          {
            title: t('common.date'),
            dataIndex: 'created_at',
            width: 100,
            render: (date) => <Text type="secondary">{dayjs(date).format('YYYY-MM-DD')}</Text>,
          },
        ]}
        dataSource={data}
        loading={loading}
        scroll={{ x: 'max-content' }}
        pagination={{
          ...pagination,
          showSizeChanger: true,
          pageSizeOptions: ['10', '20', '50', '100'],
          showTotal: (total) => t('common.totalItems', { count: total }),
        }}
        onChange={(pag) => fetchData(pag.current)}
        onRow={(record) => ({
          onClick: () => navigate(`/invoices/${record.id}`),
          style: { cursor: 'pointer' },
        })}
        size="middle"
      />
    </div>
  );
}
