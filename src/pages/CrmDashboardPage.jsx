import { useState, useEffect, useCallback } from 'react';
import { Card, Row, Col, Select, DatePicker, Space, Table, Tag, Progress, Spin, message, Typography } from 'antd';
import { TeamOutlined, ShoppingCartOutlined, ClockCircleOutlined, RiseOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import dayjs from 'dayjs';
import { getWalkinDashboard } from '../api/walkins';
import { useAuth } from '../context/AuthContext';
import { getErrorMessage } from '../utils/apiHelpers';

const { RangePicker } = DatePicker;
const { Text, Title } = Typography;

const DATE_PRESETS = [
  { value: 'last_7_days', label: 'Last 7 Days' },
  { value: 'last_30_days', label: 'Last 30 Days' },
  { value: 'last_90_days', label: 'Last 90 Days' },
  { value: 'this_month', label: 'This Month' },
  { value: 'last_month', label: 'Last Month' },
  { value: 'custom', label: 'Custom Range' },
];

function getDateRangeFromPreset(preset) {
  const today = dayjs();
  switch (preset) {
    case 'last_7_days': return [today.subtract(7, 'day'), today];
    case 'last_30_days': return [today.subtract(30, 'day'), today];
    case 'last_90_days': return [today.subtract(90, 'day'), today];
    case 'this_month': return [today.startOf('month'), today];
    case 'last_month': return [today.subtract(1, 'month').startOf('month'), today.subtract(1, 'month').endOf('month')];
    default: return [today.subtract(30, 'day'), today];
  }
}

export default function CrmDashboardPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [branchFilter, setBranchFilter] = useState(undefined);
  const [datePreset, setDatePreset] = useState('last_30_days');
  const [dateRange, setDateRange] = useState([dayjs().subtract(30, 'day'), dayjs()]);

  const userBranches = user?.branches || [];

  const fetchDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const params = {};
      if (branchFilter) params.branch_id = branchFilter;
      if (dateRange?.[0]) params.start_date = dateRange[0].format('YYYY-MM-DD');
      if (dateRange?.[1]) params.end_date = dateRange[1].format('YYYY-MM-DD');
      const res = await getWalkinDashboard(params);
      setData(res.data || null);
    } catch (err) {
      message.error(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [branchFilter, dateRange]);

  useEffect(() => { fetchDashboard(); }, [fetchDashboard]);

  const s = data?.summary;
  const fm = data?.followup_metrics;

  const branchColumns = [
    { title: 'Branch', dataIndex: 'name', key: 'name', fixed: 'left' },
    { title: 'Walk-ins', dataIndex: 'total', key: 'total', sorter: (a, b) => a.total - b.total, width: 90 },
    { title: 'Sales', dataIndex: 'sales', key: 'sales', width: 70, render: (v) => <Text style={{ color: '#52c41a' }}>{v}</Text> },
    { title: 'No Sale', dataIndex: 'no_sales', key: 'no_sales', width: 80 },
    { title: 'Follow-up', dataIndex: 'followup', key: 'followup', width: 90 },
    { title: 'Conversion', dataIndex: 'conversion_rate', key: 'conv', width: 110, sorter: (a, b) => a.conversion_rate - b.conversion_rate, render: (v) => <Progress percent={v} size="small" strokeColor={v >= 30 ? '#52c41a' : v >= 15 ? '#faad14' : '#ff4d4f'} style={{ minWidth: 80 }} /> },
  ];

  const userColumns = [
    { title: 'Staff', dataIndex: 'name', key: 'name', fixed: 'left' },
    { title: 'Branch', dataIndex: 'branch_name', key: 'branch', width: 140 },
    { title: 'Walk-ins', dataIndex: 'total', key: 'total', sorter: (a, b) => a.total - b.total, width: 90 },
    { title: 'Sales', dataIndex: 'sales', key: 'sales', width: 70, render: (v) => <Text style={{ color: '#52c41a' }}>{v}</Text> },
    { title: 'Follow-up', dataIndex: 'followup', key: 'followup', width: 90 },
    { title: 'Conversion', dataIndex: 'conversion_rate', key: 'conv', width: 110, sorter: (a, b) => a.conversion_rate - b.conversion_rate, render: (v) => <Progress percent={v} size="small" strokeColor={v >= 30 ? '#52c41a' : v >= 15 ? '#faad14' : '#ff4d4f'} style={{ minWidth: 80 }} /> },
  ];

  const channelColumns = [
    { title: 'Channel', dataIndex: 'name', key: 'name' },
    { title: 'Walk-ins', dataIndex: 'total', key: 'total', sorter: (a, b) => a.total - b.total, width: 100 },
    { title: 'Sales', dataIndex: 'sales', key: 'sales', width: 80 },
    { title: 'Conversion', dataIndex: 'conversion_rate', key: 'conv', width: 120, render: (v) => <Progress percent={v} size="small" strokeColor={v >= 30 ? '#52c41a' : v >= 15 ? '#faad14' : '#ff4d4f'} /> },
  ];

  const agingData = fm?.aging_buckets ? Object.entries(fm.aging_buckets).map(([range, count]) => ({ range, count, key: range })) : [];

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
        <Title level={3} style={{ margin: 0 }}>CRM Dashboard</Title>
        <Space wrap>
          {userBranches.length > 1 && (
            <Select placeholder="All Branches" value={branchFilter} onChange={setBranchFilter} allowClear style={{ width: 180 }} showSearch optionFilterProp="label"
              options={userBranches.map((b) => ({ value: b.id, label: b.name }))} />
          )}
          <Select value={datePreset} onChange={(val) => { setDatePreset(val); if (val !== 'custom') setDateRange(getDateRangeFromPreset(val)); }} style={{ width: 150 }} options={DATE_PRESETS} />
          <RangePicker value={dateRange} onChange={(r) => { setDateRange(r); if (r) setDatePreset('custom'); }} allowClear={false} style={{ width: 260 }} />
        </Space>
      </div>

      {loading && !data ? (
        <div style={{ textAlign: 'center', padding: 60 }}><Spin size="large" /></div>
      ) : s && (
        <div style={{ position: 'relative' }}>
          {loading && <div style={{ position: 'absolute', inset: 0, background: 'rgba(255,255,255,0.5)', zIndex: 10 }} />}

          <Row gutter={[12, 12]} style={{ marginBottom: 24 }}>
            {[
              { title: 'Total Walk-ins', value: s.total_walkins, icon: <TeamOutlined />, bg: '#f0f5ff', color: '#1677ff' },
              { title: 'Sales', value: s.sales_converted, icon: <ShoppingCartOutlined />, bg: '#f6ffed', color: '#52c41a' },
              { title: 'No Sale', value: s.no_sale_visits, bg: '#fffbe6', color: '#faad14' },
              { title: 'Follow-ups', value: s.followups_pending, icon: <ClockCircleOutlined />, bg: '#e6f4ff', color: '#1677ff' },
              { title: 'Conversion', value: s.conversion_rate, suffix: '%', icon: <RiseOutlined />, bg: '#f6ffed', color: '#52c41a' },
            ].map((item) => (
              <Col xs={12} sm={8} md={4} key={item.title}>
                <Card size="small" style={{ borderRadius: 10 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    {item.icon && <div style={{ width: 36, height: 36, borderRadius: 8, background: item.bg, color: item.color, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16 }}>{item.icon}</div>}
                    <div>
                      <Text type="secondary" style={{ fontSize: 11 }}>{item.title}</Text>
                      <div style={{ fontSize: 20, fontWeight: 600, color: item.color, lineHeight: 1.2 }}>{item.value}{item.suffix || ''}</div>
                    </div>
                  </div>
                </Card>
              </Col>
            ))}
          </Row>

          {fm && agingData.length > 0 && (
            <Card title="Follow-up Aging" size="small" style={{ borderRadius: 10, marginBottom: 24 }}>
              <Row gutter={16}>
                {agingData.map((item) => (
                  <Col key={item.range} xs={12} sm={8} md={4}>
                    <div style={{ textAlign: 'center', padding: '8px 0' }}>
                      <Text type="secondary" style={{ fontSize: 12 }}>{item.range}</Text>
                      <div style={{ fontSize: 20, fontWeight: 600, color: item.range === '30d+' ? '#ff4d4f' : item.range === '15-30d' ? '#faad14' : '#1677ff' }}>{item.count}</div>
                    </div>
                  </Col>
                ))}
              </Row>
            </Card>
          )}

          {(data.by_branch || []).length > 0 && (
            <Card title="Branch Performance" size="small" style={{ borderRadius: 10, marginBottom: 24 }}>
              <Table dataSource={data.by_branch} columns={branchColumns} rowKey="branch_id" pagination={false} size="small" scroll={{ x: 700 }} />
            </Card>
          )}

          <Card title="Staff Performance" size="small" style={{ borderRadius: 10, marginBottom: 24 }}>
            <Table dataSource={data.by_user || []} columns={userColumns} rowKey="user_id" pagination={false} size="small" scroll={{ x: 700 }} />
          </Card>

          <Card title="Sales Channel Performance" size="small" style={{ borderRadius: 10 }}>
            <Table dataSource={data.top_channels || []} columns={channelColumns} rowKey="name" pagination={false} size="small" />
          </Card>
        </div>
      )}
    </div>
  );
}
