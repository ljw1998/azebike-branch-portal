import { useState, useEffect, useCallback } from 'react';
import {
  Table, Tag, Space, Select, DatePicker, Button, Drawer, Descriptions,
  List, Checkbox, Tooltip, Typography, Empty, Spin, message, Segmented, Card, Row, Col, Progress,
} from 'antd';
import {
  ReloadOutlined, CheckCircleFilled, CloseCircleFilled, FileDoneOutlined,
  EditOutlined, CheckSquareOutlined,
} from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import dayjs from 'dayjs';
import {
  getChecklistComplianceDashboard, getChecklistCompletion, getChecklistTemplate,
  completeChecklist, updateChecklistCompletion,
} from '../api/checklists';
import { useAuth } from '../context/AuthContext';
import { getErrorMessage } from '../utils/apiHelpers';

const { Text, Title } = Typography;

const FREQUENCY_LABELS = { daily: 'Daily', weekly: 'Weekly', monthly: 'Monthly', annual: 'Annual' };
const FREQUENCY_COLORS = { daily: '#1677ff', weekly: '#13c2c2', monthly: '#722ed1', annual: '#eb2f96' };
const STATUS_TAG_COLOR = { completed: 'green', partial: 'orange', pending: 'blue', overdue: 'red' };
const STATUS_LABEL = { completed: 'Completed', partial: 'Partial', pending: 'Pending', overdue: 'Overdue' };

export default function ChecklistCompliancePage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [loading, setLoading] = useState(false);
  const [autoOpened, setAutoOpened] = useState(false);
  const [dashboard, setDashboard] = useState(null);
  const [frequency, setFrequency] = useState(undefined);
  const [branchId, setBranchId] = useState(localStorage.getItem('az_branch_selected_branch_id') || undefined);
  const [referenceDate, setReferenceDate] = useState(dayjs());
  const [statusFilter, setStatusFilter] = useState('all');
  const [page, setPage] = useState(1);

  // Completion detail drawer
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailData, setDetailData] = useState(null);

  // Complete / edit drawer
  const [cobOpen, setCobOpen] = useState(false);
  const [cobLoading, setCobLoading] = useState(false);
  const [cobTemplateLoading, setCobTemplateLoading] = useState(false);
  const [cobRow, setCobRow] = useState(null);
  const [cobTemplate, setCobTemplate] = useState(null);
  const [cobCheckedMap, setCobCheckedMap] = useState({});
  const [cobNotesMap, setCobNotesMap] = useState({});
  const [cobCompletionId, setCobCompletionId] = useState(null);

  const userBranches = user?.branches || [];

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const params = { page, limit: 20 };
      if (frequency) params.frequency = frequency;
      if (branchId) params.branch_id = branchId;
      if (referenceDate) params.reference_date = referenceDate.format('YYYY-MM-DD');
      if (statusFilter && statusFilter !== 'all') params.status = statusFilter;
      const res = await getChecklistComplianceDashboard(params);
      setDashboard(res.data || null);
    } catch (err) {
      message.error(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [frequency, branchId, referenceDate, statusFilter, page]);

  useEffect(() => { loadDashboard(); }, [loadDashboard]);

  // Auto-open complete/edit drawer from URL params (from dashboard pending click)
  useEffect(() => {
    if (autoOpened || !dashboard) return;
    const action = searchParams.get('action');
    const templateId = searchParams.get('template_id');
    const paramBranchId = searchParams.get('branch_id');
    const periodDate = searchParams.get('period_date');
    const completionId = searchParams.get('completion_id');
    if (action === 'complete' && templateId && paramBranchId) {
      setAutoOpened(true);
      const row = { template_id: templateId, branch_id: paramBranchId, current_period_date: periodDate, branch_name: '' };
      // Find branch name from dashboard data
      const match = (dashboard.rows || []).find(r => r.template_id === templateId && r.branch_id === paramBranchId);
      if (match) { row.branch_name = match.branch_name; row.template_name = match.template_name; }
      openComplete(row, completionId || null);
      // Clean URL
      searchParams.delete('action'); searchParams.delete('template_id'); searchParams.delete('branch_id');
      searchParams.delete('period_date'); searchParams.delete('completion_id');
      setSearchParams(searchParams);
    }
  }, [dashboard, autoOpened, searchParams, setSearchParams]);

  const openCompletionDetail = async (completionId) => {
    setDetailOpen(true); setDetailLoading(true); setDetailData(null);
    try { const res = await getChecklistCompletion(completionId); setDetailData(res.data); }
    catch (err) { message.error(getErrorMessage(err)); }
    finally { setDetailLoading(false); }
  };

  const openComplete = async (row, editId = null) => {
    setCobRow(row); setCobCompletionId(editId); setCobOpen(true); setCobTemplateLoading(true);
    setCobTemplate(null); setCobCheckedMap({}); setCobNotesMap({});
    try {
      const tplRes = await getChecklistTemplate(row.template_id);
      setCobTemplate(tplRes.data);
      const initial = {}; const initialNotes = {};
      (tplRes.data?.items || []).forEach(it => { initial[it.id] = false; initialNotes[it.id] = ''; });
      if (editId) {
        const compRes = await getChecklistCompletion(editId);
        (compRes.data?.completion_items || []).forEach(ci => {
          initial[ci.checklist_item_id] = !!ci.is_checked;
          if (ci.notes) initialNotes[ci.checklist_item_id] = ci.notes;
        });
      }
      setCobCheckedMap(initial); setCobNotesMap(initialNotes);
    } catch (err) { message.error(getErrorMessage(err)); }
    finally { setCobTemplateLoading(false); }
  };

  const handleSubmit = async () => {
    if (!cobTemplate || !cobRow) return;
    const items = (cobTemplate.items || []).map(it => ({ checklist_item_id: it.id, is_checked: !!cobCheckedMap[it.id], notes: cobNotesMap[it.id] || null }));
    setCobLoading(true);
    try {
      if (cobCompletionId) {
        await updateChecklistCompletion(cobCompletionId, { items });
        message.success('Checklist updated');
      } else {
        await completeChecklist({ template_id: cobRow.template_id, branch_id: cobRow.branch_id, period_date: cobRow.current_period_date, items });
        message.success('Checklist completed');
      }
      setCobOpen(false); loadDashboard();
    } catch (err) { message.error(getErrorMessage(err)); }
    finally { setCobLoading(false); }
  };

  const summary = dashboard?.summary || { total: 0, completed: 0, partial: 0, pending: 0, overdue: 0, compliance_rate: 0 };
  const byFrequency = dashboard?.by_frequency || {};
  const rows = dashboard?.rows || [];
  const pagination = dashboard?.pagination;
  const complianceColor = summary.compliance_rate >= 80 ? '#52c41a' : summary.compliance_rate >= 50 ? '#fa8c16' : '#ff4d4f';

  const columns = [
    {
      title: 'Template', dataIndex: 'template_name', key: 'template_name',
      render: (v, r) => (
        <div>
          <Text strong style={{ fontSize: 13 }}>{v}</Text>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 2 }}>
            <span style={{ width: 6, height: 6, borderRadius: '50%', background: FREQUENCY_COLORS[r.frequency] || '#999' }} />
            <Text type="secondary" style={{ fontSize: 11 }}>{FREQUENCY_LABELS[r.frequency] || r.frequency}</Text>
          </div>
        </div>
      ),
    },
    { title: 'Branch', dataIndex: 'branch_name', key: 'branch_name', render: (v, r) => <div><Text style={{ fontSize: 13 }}>{v}</Text>{r.branch_code && <div style={{ fontSize: 11, color: '#999' }}>{r.branch_code}</div>}</div> },
    { title: 'Period', dataIndex: 'current_period_date', key: 'period', width: 130, render: v => v ? dayjs(v).format('DD MMM YYYY') : '—' },
    { title: 'Status', dataIndex: 'status', key: 'status', width: 100, render: v => <Tag color={STATUS_TAG_COLOR[v]}>{STATUS_LABEL[v] || v}</Tag> },
    { title: 'Completed', dataIndex: 'current_completed_at', key: 'completed', width: 150, render: v => v ? <Text style={{ fontSize: 12 }}>{dayjs(v).format('DD MMM HH:mm')}</Text> : <Text type="secondary">—</Text> },
    {
      title: '', key: 'actions', width: 80, align: 'right',
      render: (_, r) => r.current_completion_id ? (
        <Space size={0}>
          <Tooltip title="Edit"><Button size="small" type="text" icon={<EditOutlined />} onClick={() => openComplete(r, r.current_completion_id)} /></Tooltip>
          <Tooltip title="View"><Button size="small" type="text" icon={<FileDoneOutlined />} onClick={() => openCompletionDetail(r.current_completion_id)} style={{ color: '#1677ff' }} /></Tooltip>
        </Space>
      ) : (
        <Tooltip title="Complete"><Button size="small" type="text" icon={<CheckSquareOutlined />} onClick={() => openComplete(r)} style={{ color: '#52c41a' }} /></Tooltip>
      ),
    },
  ];

  const freqEntries = Object.entries(byFrequency);

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <Title level={3} style={{ margin: 0 }}><CheckSquareOutlined style={{ color: '#85c4bd', marginRight: 8 }} />Checklist Compliance</Title>
        <Button icon={<ReloadOutlined />} onClick={loadDashboard} loading={loading}>{t('common.refresh')}</Button>
      </div>

      {/* Filters */}
      <Card size="small" style={{ marginBottom: 16 }}>
        <Space wrap>
          <DatePicker value={referenceDate} onChange={d => setReferenceDate(d || dayjs())} allowClear={false} format="DD MMM YYYY" />
          <Select placeholder="All frequencies" value={frequency} onChange={setFrequency} allowClear style={{ width: 160 }}
            options={Object.entries(FREQUENCY_LABELS).map(([v, label]) => ({ value: v, label }))} />
          {userBranches.length > 1 && (
            <Select placeholder="All branches" value={branchId} onChange={setBranchId} allowClear showSearch optionFilterProp="label" style={{ width: 200 }}
              options={userBranches.map(b => ({ value: b.id, label: b.name }))} />
          )}
        </Space>
      </Card>

      <Spin spinning={loading}>
        {/* KPI cards */}
        <Row gutter={[12, 12]} style={{ marginBottom: 20 }}>
          {[
            { label: 'Compliance', value: `${summary.compliance_rate}%`, color: complianceColor, footer: `${summary.completed} of ${summary.total}` },
            { label: 'Completed', value: summary.completed, color: '#52c41a' },
            { label: 'Partial', value: summary.partial || 0, color: '#fa8c16' },
            { label: 'Pending', value: summary.pending, color: '#1677ff' },
            { label: 'Overdue', value: summary.overdue, color: summary.overdue > 0 ? '#ff4d4f' : '#999' },
          ].map(k => (
            <Col xs={12} sm={8} md={4} key={k.label}>
              <Card size="small" style={{ borderRadius: 10, borderTop: `3px solid ${k.color}` }}>
                <Text type="secondary" style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: 0.5 }}>{k.label}</Text>
                <div style={{ fontSize: 28, fontWeight: 700, color: k.color, lineHeight: 1.2 }}>{k.value}</div>
                {k.footer && <Text type="secondary" style={{ fontSize: 11 }}>{k.footer}</Text>}
              </Card>
            </Col>
          ))}
        </Row>

        {/* Two-column: compliance table + frequency breakdown */}
        <Row gutter={16}>
          <Col xs={24} lg={freqEntries.length > 0 ? 17 : 24}>
            <Card size="small" style={{ marginBottom: 16 }}
              title={<Space>Compliance rows <Text type="secondary" style={{ fontSize: 12 }}>({pagination?.totalItems || 0})</Text></Space>}
              extra={
                <Segmented value={statusFilter} onChange={v => { setStatusFilter(v); setPage(1); }} size="small"
                  options={[{ value: 'all', label: 'All' }, { value: 'completed', label: 'Completed' }, { value: 'partial', label: 'Partial' }, { value: 'pending', label: 'Pending' }, { value: 'overdue', label: 'Overdue' }]} />
              }>
              {summary.total === 0 && !loading ? (
                <Empty description="No templates assigned to your branch yet" />
              ) : (
                <Table dataSource={rows} columns={columns} rowKey={r => `${r.template_id}:${r.branch_id}`} size="small"
                  pagination={{ current: page, pageSize: 20, total: pagination?.totalItems || 0, onChange: p => setPage(p), size: 'small' }} />
              )}
            </Card>
          </Col>

          {freqEntries.length > 0 && (
            <Col xs={24} lg={7}>
              <Card size="small" title="By Frequency" style={{ marginBottom: 16 }}>
                {freqEntries.map(([freq, stats]) => {
                  const rate = stats.total > 0 ? Math.round((stats.completed / stats.total) * 100) : 0;
                  const accent = FREQUENCY_COLORS[freq] || '#999';
                  return (
                    <div key={freq} style={{ padding: '10px 0', borderBottom: '1px solid #f0f0f0' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                        <Space size={6}><span style={{ width: 8, height: 8, borderRadius: '50%', background: accent, display: 'inline-block' }} /><Text strong style={{ fontSize: 12 }}>{FREQUENCY_LABELS[freq]}</Text></Space>
                        <Text type="secondary" style={{ fontSize: 11 }}>{stats.completed}/{stats.total}</Text>
                      </div>
                      <Progress percent={rate} size="small" strokeColor={accent} showInfo={false} />
                      <Space size={8} style={{ marginTop: 4, fontSize: 11 }}>
                        {stats.pending > 0 && <Text type="secondary">Pending {stats.pending}</Text>}
                        {stats.overdue > 0 && <Text style={{ color: '#ff4d4f' }}>Overdue {stats.overdue}</Text>}
                      </Space>
                    </div>
                  );
                })}
              </Card>
            </Col>
          )}
        </Row>
      </Spin>

      {/* Completion Detail Drawer */}
      <Drawer title="Checklist Completion" open={detailOpen} onClose={() => setDetailOpen(false)} width={560} destroyOnClose>
        {detailLoading ? <Spin /> : detailData && (
          <Space direction="vertical" size={16} style={{ width: '100%' }}>
            <Descriptions column={1} size="small" bordered>
              <Descriptions.Item label="Template">{detailData.template?.name}</Descriptions.Item>
              <Descriptions.Item label="Frequency"><Tag color="blue">{detailData.template?.frequency}</Tag></Descriptions.Item>
              <Descriptions.Item label="Branch">{detailData.branch?.name}</Descriptions.Item>
              <Descriptions.Item label="Period">{detailData.period_date ? dayjs(detailData.period_date).format('DD MMM YYYY') : '—'}</Descriptions.Item>
              <Descriptions.Item label="Completed By">{detailData.completed_by_user?.full_name || '—'}</Descriptions.Item>
              <Descriptions.Item label="Completed At">{detailData.completed_at ? dayjs(detailData.completed_at).format('DD MMM YYYY HH:mm') : '—'}</Descriptions.Item>
              <Descriptions.Item label="Progress"><Text strong>{detailData.checked_items}/{detailData.total_items}</Text> ({detailData.completion_rate}%)</Descriptions.Item>
            </Descriptions>
            <List size="small" bordered
              dataSource={(detailData.template?.items || []).map(tplItem => {
                const ci = (detailData.completion_items || []).find(x => x.checklist_item_id === tplItem.id);
                return { ...tplItem, completion: ci };
              })}
              renderItem={item => (
                <List.Item>
                  <Space align="start" style={{ width: '100%' }}>
                    {item.completion?.is_checked ? <CheckCircleFilled style={{ color: '#52c41a', fontSize: 16 }} /> : <CloseCircleFilled style={{ color: '#ff4d4f', fontSize: 16 }} />}
                    <div style={{ flex: 1 }}>
                      <Text>{item.label}</Text>
                      {!item.is_required && <Tag style={{ marginLeft: 8 }}>Optional</Tag>}
                      {item.completion?.notes && <div><Text type="secondary" style={{ fontSize: 12 }}>Note: {item.completion.notes}</Text></div>}
                    </div>
                  </Space>
                </List.Item>
              )}
            />
          </Space>
        )}
      </Drawer>

      {/* Complete / Edit Drawer */}
      <Drawer title={cobCompletionId ? 'Edit Checklist' : 'Complete Checklist'} open={cobOpen} onClose={() => setCobOpen(false)} width={560} destroyOnClose
        footer={<Space style={{ display: 'flex', justifyContent: 'flex-end' }}><Button onClick={() => setCobOpen(false)}>Cancel</Button><Button type="primary" onClick={handleSubmit} loading={cobLoading} disabled={cobTemplateLoading}>{cobCompletionId ? 'Update' : 'Submit'}</Button></Space>}>
        {cobTemplateLoading ? <div style={{ textAlign: 'center', padding: 60 }}><Spin /></div> : cobTemplate && cobRow && (
          <Space direction="vertical" size={16} style={{ width: '100%' }}>
            <Card size="small" style={{ background: '#fafafa' }}>
              <Row gutter={24}>
                <Col><Text type="secondary" style={{ fontSize: 11 }}>Template</Text><div style={{ fontWeight: 600 }}>{cobTemplate.name}</div></Col>
                <Col><Text type="secondary" style={{ fontSize: 11 }}>Branch</Text><div>{cobRow.branch_name}</div></Col>
                <Col><Text type="secondary" style={{ fontSize: 11 }}>Period</Text><div>{dayjs(cobRow.current_period_date).format('DD MMM YYYY')}</div></Col>
              </Row>
            </Card>

            {(cobTemplate.items || []).map((item, idx) => (
              <div key={item.id} style={{ display: 'flex', gap: 12, padding: '10px 0', borderBottom: idx < (cobTemplate.items || []).length - 1 ? '1px solid #f0f0f0' : 'none' }}>
                <Checkbox checked={!!cobCheckedMap[item.id]} onChange={e => setCobCheckedMap(prev => ({ ...prev, [item.id]: e.target.checked }))} />
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 13 }}>{item.label} {!item.is_required && <Tag style={{ fontSize: 10 }}>Optional</Tag>}</div>
                  <input type="text" placeholder="Note (optional)" value={cobNotesMap[item.id] || ''} onChange={e => setCobNotesMap(prev => ({ ...prev, [item.id]: e.target.value }))}
                    style={{ width: '100%', marginTop: 6, padding: '4px 8px', border: '1px solid #e8e8e8', borderRadius: 4, fontSize: 12, outline: 'none', background: '#fafafa' }} />
                </div>
                <Text type="secondary" style={{ fontSize: 11 }}>{item.is_required ? 'Required' : 'Optional'}</Text>
              </div>
            ))}

            <Space size={8}>
              <Button size="small" onClick={() => { const all = {}; (cobTemplate.items || []).forEach(it => { all[it.id] = true; }); setCobCheckedMap(all); }}>Check all</Button>
              <Button size="small" onClick={() => { const none = {}; (cobTemplate.items || []).forEach(it => { none[it.id] = false; }); setCobCheckedMap(none); }}>Uncheck all</Button>
            </Space>
          </Space>
        )}
      </Drawer>
    </div>
  );
}
