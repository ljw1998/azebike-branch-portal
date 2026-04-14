import { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Card, Descriptions, Tag, Button, Space, Modal, Form, Input, Checkbox, Dropdown,
  Spin, message, List, Typography, Upload, Row, Col, Divider,
} from 'antd';
import {
  ArrowLeftOutlined, EditOutlined, UploadOutlined, DownloadOutlined,
  MoreOutlined, StopOutlined, CloseCircleOutlined,
} from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { loanApplicationsApi } from '../api/loanApplications';
import { getErrorMessage } from '../utils/apiHelpers';
import { CURRENCY } from '../utils/constants';
import PageHeader from '../components/common/PageHeader';
import dayjs from 'dayjs';

const { Text } = Typography;

const STATUS_COLORS = {
  draft: 'default', pending_submission: 'orange', submitted: 'blue',
  pending_approval: 'gold', approved: 'green', rejected: 'red',
  disbursed: 'cyan', cancelled: 'default',
};

const STATUS_LABEL_FALLBACK = {
  draft: 'Draft', pending_submission: 'Pending Submission', submitted: 'Submitted',
  pending_approval: 'Pending Approval', approved: 'Approved', rejected: 'Rejected',
  disbursed: 'Disbursed', cancelled: 'Cancelled',
};

const getStatusLabel = (t, s) => t(`loans.status.${s}`, { defaultValue: STATUS_LABEL_FALLBACK[s] || s });

// Chevron arrow flow
const LOAN_STATUS_FLOW = [
  'draft', 'pending_submission', 'submitted', 'pending_approval', 'approved', 'disbursed',
];
const LOAN_EXCEPTION_STATUSES = ['rejected', 'cancelled'];
const LOAN_BAR_COLORS = {
  draft: '#8c8c8c',

  pending_submission: '#fa8c16',
  submitted: '#1890ff',
  pending_approval: '#faad14',
  approved: '#52c41a',
  disbursed: '#13c2c2',
  rejected: '#ff4d4f',
  cancelled: '#bfbfbf',
};

const CHEVRON_HEIGHT = 36;
const ARROW_WIDTH = 12;

function ChevronArrow({ color, isFirst, isLast, isActive, isCurrent, label, clickable, onClick }) {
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
          position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
          paddingLeft: isFirst ? 0 : ARROW_WIDTH / 2,
          paddingRight: isLast ? 0 : ARROW_WIDTH / 2,
          pointerEvents: 'none',
        }}
      >
        <span style={{
          fontSize: 10, fontWeight: isCurrent ? 700 : 500, color: textColor,
          textAlign: 'center', lineHeight: 1.2,
          textShadow: isActive ? '0 1px 2px rgba(0,0,0,0.15)' : 'none',
        }}>
          {label}
        </span>
      </div>
    </div>
  );
}

function LoanStatusFlow({ currentStatus }) {
  const { t } = useTranslation();
  const isException = LOAN_EXCEPTION_STATUSES.includes(currentStatus);
  const currentIdx = LOAN_STATUS_FLOW.indexOf(currentStatus);

  return (
    <div style={{ marginBottom: 16 }}>
      <div style={{ display: 'flex', gap: 2 }}>
        {LOAN_STATUS_FLOW.map((status, idx) => (
          <ChevronArrow
            key={status}
            color={LOAN_BAR_COLORS[status] || '#d9d9d9'}
            isFirst={idx === 0}
            isLast={idx === LOAN_STATUS_FLOW.length - 1}
            isActive={currentIdx >= 0 ? idx <= currentIdx : false}
            isCurrent={!isException && status === currentStatus}
            label={getStatusLabel(t, status)}
            clickable={false}
          />
        ))}
      </div>
      {isException && (
        <div style={{ marginTop: 8 }}>
          <Tag color={LOAN_BAR_COLORS[currentStatus]} style={{ fontSize: 13, padding: '2px 12px' }}>
            {getStatusLabel(t, currentStatus)}
          </Tag>
        </div>
      )}
    </div>
  );
}

const getDocumentTypeLabel = (t, type) => t(`loans.documentTypes.${type}`, { defaultValue: type.replace(/_/g, ' ') });

export default function LoanApplicationDetailPage() {
  const { t } = useTranslation();
  const { id } = useParams();
  const navigate = useNavigate();

  const [app, setApp] = useState(null);
  const [loading, setLoading] = useState(true);

  // Exception status modal (cancelled/rejected — needs reason)
  const [exceptionModalOpen, setExceptionModalOpen] = useState(false);
  const [exceptionType, setExceptionType] = useState(null);
  const [exceptionLoading, setExceptionLoading] = useState(false);
  const [exceptionForm] = Form.useForm();

  // Document upload/delete/download
  const [uploadingDoc, setUploadingDoc] = useState(null);
  const [selectedDocIds, setSelectedDocIds] = useState([]);
  const [downloadingDocs, setDownloadingDocs] = useState(false);

  // Inline reference number edit
  const [editingRefNum, setEditingRefNum] = useState(false);
  const [refNumValue, setRefNumValue] = useState('');
  const [savingRefNum, setSavingRefNum] = useState(false);

  const fetchApp = useCallback(async () => {
    setLoading(true);
    try {
      const res = await loanApplicationsApi.getLoanApplication(id);
      setApp(res.data);
    } catch (error) {
      message.error(getErrorMessage(error, t('loans.loadFailed')));
      navigate('/loan-applications');
    } finally {
      setLoading(false);
    }
  }, [id, navigate, t]);

  useEffect(() => { fetchApp(); }, [fetchApp]);

  const handleExceptionSubmit = async () => {
    try {
      const values = await exceptionForm.validateFields();
      setExceptionLoading(true);
      await loanApplicationsApi.updateStatus(id, {
        status: exceptionType,
        rejection_reason: values.reason,
        notes: values.notes,
      });
      message.success(exceptionType === 'rejected' ? t('loans.applicationRejected') : t('loans.applicationCancelled'));
      setExceptionModalOpen(false);
      fetchApp();
    } catch (error) {
      if (error.errorFields) return;
      message.error(getErrorMessage(error, t('loans.updateStatusFailed')));
    } finally {
      setExceptionLoading(false);
    }
  };

  // Upload document for a specific type
  const handleUploadDoc = async (file, docType) => {
    setUploadingDoc(docType);
    try {
      await loanApplicationsApi.uploadDocuments(id, [file], [docType]);
      message.success(t('loans.uploadDocSuccess'));
      fetchApp();
    } catch (error) {
      message.error(getErrorMessage(error, t('loans.uploadDocFailed')));
    } finally {
      setUploadingDoc(null);
    }
    return false;
  };

  // Download selected documents as ZIP
  const handleDownloadSelected = async () => {
    if (selectedDocIds.length === 0) return;
    setDownloadingDocs(true);
    try {
      const res = await loanApplicationsApi.downloadDocuments([], selectedDocIds);
      const blob = res instanceof Blob ? res : new Blob([res], { type: 'application/zip' });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${app.sales_orders?.order_ref || 'loan'}_${app.applicant_name || 'documents'}.zip`.replace(/[^a-zA-Z0-9._\-]/g, '_');
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
      message.success(t('loans.downloadSuccess'));
    } catch (error) {
      message.error(getErrorMessage(error, t('loans.downloadFailed')));
    } finally {
      setDownloadingDocs(false);
    }
  };

  const handleSaveRefNum = async () => {
    setSavingRefNum(true);
    try {
      await loanApplicationsApi.updateReferenceNumber(id, refNumValue);
      message.success(t('loans.refNumberUpdated'));
      setApp(prev => ({ ...prev, reference_number: refNumValue || null }));
      setEditingRefNum(false);
    } catch (error) {
      message.error(getErrorMessage(error, t('loans.refNumberUpdateFailed')));
    } finally {
      setSavingRefNum(false);
    }
  };

  const toggleDocSelection = (docId) => {
    setSelectedDocIds(prev =>
      prev.includes(docId) ? prev.filter(id => id !== docId) : [...prev, docId]
    );
  };

  const allUploadedDocs = app?.documents || [];
  const toggleSelectAll = () => {
    if (selectedDocIds.length === allUploadedDocs.length) {
      setSelectedDocIds([]);
    } else {
      setSelectedDocIds(allUploadedDocs.map(d => d.id));
    }
  };

  if (loading || !app) {
    return (
      <div style={{ textAlign: 'center', padding: 80 }}>
        <Spin size="large" />
      </div>
    );
  }

  const isEditable = ['draft', 'pending_submission'].includes(app.status);

  return (
    <div>
      <PageHeader
        title={
          <Space>
            <ArrowLeftOutlined onClick={() => navigate('/loan-applications')} style={{ cursor: 'pointer' }} />
            <span>{t('loans.loanDetail')}</span>
          </Space>
        }
        extra={
          <Space>
            {app.status === 'draft' && (
              <Button type="primary" onClick={() => {
                Modal.confirm({
                  title: t('loans.submitForReview'),
                  content: t('loans.submitForReviewContent'),
                  okText: t('common.confirm'),
                  cancelText: t('common.cancel'),
                  onOk: async () => {
                    try {
                      await loanApplicationsApi.submit(id);
                      message.success(t('loans.submittedSuccess'));
                      fetchApp();
                    } catch (err) { message.error(getErrorMessage(err)); }
                  },
                });
              }}>
                {t('loans.submitForApproval')}
              </Button>
            )}
            {app.status === 'draft' && (
              <Button icon={<EditOutlined />} onClick={() => navigate(`/loan-applications/${id}/edit`)}>
                {t('common.edit')}
              </Button>
            )}
            {['draft', 'pending_submission'].includes(app.status) && (
              <Button danger onClick={() => {
                Modal.confirm({
                  title: t('loans.cancelLoan'),
                  content: t('loans.cancelConfirm'),
                  okText: t('common.confirm'),
                  cancelText: t('common.cancel'),
                  okButtonProps: { danger: true },
                  onOk: async () => {
                    try {
                      await loanApplicationsApi.cancel(id);
                      message.success(t('loans.cancelSuccess'));
                      fetchApp();
                    } catch (err) { message.error(getErrorMessage(err)); }
                  },
                });
              }}>
                {t('common.cancel')}
              </Button>
            )}
          </Space>
        }
      />

      {/* Status Flow — read-only chevrons (branch users cannot change loan status) */}
      <LoanStatusFlow currentStatus={app.status} />

      {/* Exception modal (Cancel / Reject) */}
      <Modal
        title={exceptionType === 'rejected' ? t('loans.rejectApplication') : t('loans.cancelApplication')}
        open={exceptionModalOpen}
        onOk={handleExceptionSubmit}
        onCancel={() => setExceptionModalOpen(false)}
        confirmLoading={exceptionLoading}
        okText={exceptionType === 'rejected' ? t('loans.rejectApplication') : t('loans.cancelApplication')}
        cancelText={t('common.cancel')}
        okButtonProps={{ danger: true }}
        destroyOnClose
      >
        <Form form={exceptionForm} layout="vertical">
          <Form.Item
            name="reason"
            label={exceptionType === 'rejected' ? t('loans.rejectionReason') : t('loans.cancellationReason')}
            rules={[{ required: true, message: t('loans.provideReason') }]}
          >
            <Input.TextArea rows={3} placeholder={t('loans.enterReason')} />
          </Form.Item>
          <Form.Item name="notes" label={t('common.notes')}>
            <Input.TextArea rows={2} placeholder={t('loans.optionalNotes')} />
          </Form.Item>
        </Form>
      </Modal>

      {/* Application Details */}
      <Card title={t('loans.applicationDetails')} size="small" style={{ marginBottom: 16 }}>
        <Row gutter={[24, 16]}>
          <Col xs={24} sm={12}>
            <Descriptions column={1} size="small" bordered>
              <Descriptions.Item label={t('loans.orderRef')}>
                <Button
                  type="link"
                  size="small"
                  style={{ padding: 0 }}
                  onClick={() => navigate(`/orders/${app.sales_order_id}`)}
                >
                  {app.sales_orders?.order_ref || '-'}
                </Button>
              </Descriptions.Item>
              <Descriptions.Item label={t('loans.provider')}>{app.loan_providers?.name || '-'}</Descriptions.Item>
              <Descriptions.Item label={t('loans.applicantName')}>{app.applicant_name}</Descriptions.Item>
              <Descriptions.Item label={t('loans.icNumber')}>{app.applicant_ic_number}</Descriptions.Item>
              <Descriptions.Item label={t('loans.employmentType')}>
                <Tag>{t(`loans.employmentTypeLabel.${app.applicant_employment_type}`, { defaultValue: app.applicant_employment_type?.replace(/_/g, ' ') })}</Tag>
              </Descriptions.Item>
              {app.applicant_office_address && (
                <Descriptions.Item label={t('loans.officeAddress')}>{app.applicant_office_address}</Descriptions.Item>
              )}
            </Descriptions>
          </Col>
          <Col xs={24} sm={12}>
            <Descriptions column={1} size="small" bordered>
              <Descriptions.Item label={t('loans.appliedAmount')}>
                {CURRENCY.SYMBOL} {Number(app.applied_amount).toFixed(2)}
              </Descriptions.Item>
              <Descriptions.Item label={t('loans.referenceNumber')}>
                {editingRefNum ? (
                  <Space size={4}>
                    <Input
                      size="small"
                      value={refNumValue}
                      onChange={(e) => setRefNumValue(e.target.value)}
                      placeholder={t('loans.enterRefNumber')}
                      style={{ width: 180 }}
                      onPressEnter={handleSaveRefNum}
                    />
                    <Button size="small" style={{ background: '#85c4bd', borderColor: '#85c4bd', color: '#fff' }} loading={savingRefNum} onClick={handleSaveRefNum}>{t('common.save')}</Button>
                    <Button size="small" onClick={() => setEditingRefNum(false)}>{t('common.cancel')}</Button>
                  </Space>
                ) : (
                  <Space size={4}>
                    <span>{app.reference_number || '-'}</span>
                    <Button
                      type="text"
                      size="small"
                      icon={<EditOutlined style={{ color: '#85c4bd' }} />}
                      onClick={() => { setRefNumValue(app.reference_number || ''); setEditingRefNum(true); }}
                    />
                  </Space>
                )}
              </Descriptions.Item>
              {app.rejection_reason && (
                <Descriptions.Item label={t('loans.rejectionReason')}>
                  <Text type="danger">{app.rejection_reason}</Text>
                </Descriptions.Item>
              )}
            </Descriptions>
          </Col>
        </Row>

        {/* Timestamps */}
        <Divider style={{ margin: '12px 0' }} />
        <Row gutter={16}>
          <Col>
            <Text type="secondary" style={{ fontSize: 12 }}>
              {t('loans.createdAt')}: {dayjs(app.created_at).format('YYYY-MM-DD HH:mm')}
            </Text>
          </Col>
          {app.submitted_at && (
            <Col>
              <Text type="secondary" style={{ fontSize: 12 }}>
                {t('loans.submittedAt')}: {dayjs(app.submitted_at).format('YYYY-MM-DD HH:mm')}
              </Text>
            </Col>
          )}
          {app.approved_at && (
            <Col>
              <Text type="secondary" style={{ fontSize: 12 }}>
                {t('loans.approvedAt')}: {dayjs(app.approved_at).format('YYYY-MM-DD HH:mm')}
              </Text>
            </Col>
          )}
          {app.disbursed_at && (
            <Col>
              <Text type="secondary" style={{ fontSize: 12 }}>
                {t('loans.disbursedAt')}: {dayjs(app.disbursed_at).format('YYYY-MM-DD HH:mm')}
              </Text>
            </Col>
          )}
        </Row>

        {app.notes && (
          <>
            <Divider style={{ margin: '12px 0' }} />
            <Text type="secondary">{t('common.notes')}: </Text>
            <Text>{app.notes}</Text>
          </>
        )}
      </Card>

      {/* Documents */}
      <Card
        title={`${t('loans.documents')} (${app.documents?.length || 0})`}
        size="small"
        style={{ marginBottom: 16 }}
        extra={
          <Space>
            {allUploadedDocs.length > 0 && (
              <Checkbox
                checked={selectedDocIds.length === allUploadedDocs.length && allUploadedDocs.length > 0}
                indeterminate={selectedDocIds.length > 0 && selectedDocIds.length < allUploadedDocs.length}
                onChange={toggleSelectAll}
                style={{ fontSize: 12 }}
              >
                {t('common.all')}
              </Checkbox>
            )}
            {selectedDocIds.length > 0 && (
              <Button
                size="small"
                type="primary"
                icon={<DownloadOutlined />}
                loading={downloadingDocs}
                onClick={handleDownloadSelected}
              >
                {t('common.download')} ({selectedDocIds.length})
              </Button>
            )}
          </Space>
        }
      >
        {(() => {
          const providerConfig = app.loan_providers?.required_documents_config;
          const empConfig = providerConfig?.[app.applicant_employment_type];
          const requiredDocTypes = empConfig?.documents || [];
          const docTypes = requiredDocTypes.length > 0 ? requiredDocTypes : [...new Set((app.documents || []).map(d => d.document_type))];

          if (docTypes.length === 0) {
            return <Text type="secondary">{t('loans.noDocsAvailable')}</Text>;
          }

          return (
            <div style={{ border: '1px solid #f0f0f0', borderRadius: 6, overflow: 'hidden' }}>
              {docTypes.map((docType, idx) => {
                const label = getDocumentTypeLabel(t, docType);
                const existing = (app.documents || []).find(d => d.document_type === docType);

                return (
                  <div
                    key={docType}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px',
                      borderBottom: idx < docTypes.length - 1 ? '1px solid #f0f0f0' : 'none',
                      background: existing ? '#fff' : '#fafafa',
                    }}
                  >
                    {existing ? (
                      <Checkbox
                        checked={selectedDocIds.includes(existing.id)}
                        onChange={() => toggleDocSelection(existing.id)}
                      />
                    ) : (
                      <div style={{ width: 16 }} />
                    )}

                    <div style={{ width: 140, flexShrink: 0 }}>
                      <Text strong style={{ fontSize: 13 }}>{label}</Text>
                    </div>

                    <div style={{ flex: 1, overflow: 'hidden' }}>
                      {existing ? (
                        <a href={existing.file_url} target="_blank" rel="noreferrer" style={{ fontSize: 12, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', display: 'block' }}>
                          {existing.file_name}
                        </a>
                      ) : (
                        <Text type="secondary" style={{ fontSize: 12 }}>—</Text>
                      )}
                    </div>

                    <div style={{ flexShrink: 0 }}>
                      {existing ? (
                        <Tag color="green" style={{ margin: 0 }}>{t('loans.uploaded')}</Tag>
                      ) : isEditable ? (
                        <Upload
                          showUploadList={false}
                          accept=".jpg,.jpeg,.png,.webp,.pdf"
                          beforeUpload={(file) => handleUploadDoc(file, docType)}
                          disabled={uploadingDoc === docType}
                        >
                          <Button size="small" icon={<UploadOutlined />} loading={uploadingDoc === docType}>
                            {t('common.upload')}
                          </Button>
                        </Upload>
                      ) : (
                        <Tag style={{ margin: 0 }}>{t('loans.missing')}</Tag>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          );
        })()}
      </Card>

      {/* References */}
      {app.references?.length > 0 && (
        <Card title={`${t('loans.referenceContacts')} (${app.references.length})`} size="small" style={{ marginBottom: 16 }}>
          <List
            size="small"
            dataSource={app.references}
            renderItem={(ref) => (
              <List.Item>
                <Space>
                  <Text strong>{ref.reference_name}</Text>
                  <Text type="secondary">{ref.reference_phone}</Text>
                  {ref.reference_relationship && <Tag>{ref.reference_relationship}</Tag>}
                </Space>
              </List.Item>
            )}
          />
        </Card>
      )}

    </div>
  );
}
