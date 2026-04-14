import { useState, useEffect, useCallback, useMemo } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Card, Form, Input, Select, InputNumber, Button, Space, Upload, Tag, Row, Col,
  message, Spin, Modal, Descriptions, Typography, Alert, Statistic,
} from 'antd';
import {
  ArrowLeftOutlined, PlusOutlined, UploadOutlined, DeleteOutlined,
  MinusCircleOutlined,
} from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { loanApplicationsApi } from '../api/loanApplications';
import { loanProvidersApi } from '../api/loanProviders';
import { salesOrdersApi } from '../api/salesOrders';
import { getErrorMessage } from '../utils/apiHelpers';
import { CURRENCY } from '../utils/constants';
import PageHeader from '../components/common/PageHeader';

const { Text } = Typography;

const EMPLOYMENT_TYPE_VALUES = ['employed', 'self_employed', 'retiree'];

const DOCUMENT_TYPE_FALLBACK = {
  ic_front: 'IC Front',
  ic_back: 'IC Back',
  payslip: 'Payslip',
  ssm: 'SSM',
  bank_statement: 'Bank Statement',
  bank_statement_3months: 'Bank Statement (3 months)',
  pension_statement: 'Pension Statement',
  reference_contacts: 'Reference Contacts',
  other: 'Other',
};

const getDocTypeLabel = (t, docType) =>
  t(`loans.documentTypes.${docType}`, { defaultValue: DOCUMENT_TYPE_FALLBACK[docType] || docType.replace(/_/g, ' ') });

const getEmploymentTypeLabel = (t, value) =>
  t(`loans.employmentTypeLabel.${value}`, { defaultValue: value.replace(/_/g, ' ') });

const fmt = (v) => `${CURRENCY.SYMBOL} ${Number(v || 0).toFixed(2)}`;

export default function LoanApplicationFormPage() {
  const { t } = useTranslation();
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const isEditMode = !!id;
  const navigate = useNavigate();
  const [form] = Form.useForm();

  const EMPLOYMENT_TYPE_OPTIONS = EMPLOYMENT_TYPE_VALUES.map((v) => ({
    value: v,
    label: getEmploymentTypeLabel(t, v),
  }));

  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [providers, setProviders] = useState([]);
  const [salesOrders, setSalesOrders] = useState([]);
  const [soLoading, setSoLoading] = useState(false);
  const [selectedSO, setSelectedSO] = useState(null);
  const [selectedProvider, setSelectedProvider] = useState(null);
  const [selectedEmploymentType, setSelectedEmploymentType] = useState(null);

  // Loan allocation tracking
  const [totalLoanNeeded, setTotalLoanNeeded] = useState(0);
  const [existingAppsTotal, setExistingAppsTotal] = useState(0); // sum of other apps' applied_amount
  const [existingApps, setExistingApps] = useState([]);

  // Document upload — keyed by document type: { ic_front: File|null, ... }
  const [docFiles, setDocFiles] = useState({});
  const [existingDocs, setExistingDocs] = useState([]);
  const [deletingDocId, setDeletingDocId] = useState(null);

  const fetchProviders = useCallback(async () => {
    try {
      const res = await loanProvidersApi.getLoanProviders();
      setProviders(res.data || []);
    } catch { /* ignore */ }
  }, []);

  const fetchSalesOrders = useCallback(async (search = '') => {
    setSoLoading(true);
    try {
      const params = { limit: 50, requires_loan: 'true' };
      if (search) params.search = search;
      const res = await salesOrdersApi.getSalesOrders(params);
      setSalesOrders(res.data || []);
    } catch { /* ignore */ }
    finally { setSoLoading(false); }
  }, []);

  // Provider config derived from provider + employment type
  const providerConfig = useMemo(() => {
    if (!selectedProvider || !selectedEmploymentType) return null;
    const provider = providers.find(p => p.id === selectedProvider);
    if (!provider?.required_documents_config) return null;
    return provider.required_documents_config[selectedEmploymentType] || null;
  }, [selectedProvider, selectedEmploymentType, providers]);

  const requiredDocs = providerConfig?.documents || [];
  const requiredRefCount = providerConfig?.required_references || 0;
  const requireOfficeAddress = providerConfig?.require_office_address || false;

  const remainingAmount = Math.max(0, totalLoanNeeded - existingAppsTotal);

  // Fetch full SO details + existing loan apps when SO is selected
  const handleSOSelect = useCallback(async (soId) => {
    try {
      const [soRes, appsRes] = await Promise.all([
        salesOrdersApi.getSalesOrder(soId),
        loanApplicationsApi.getByOrder(soId),
      ]);

      const so = soRes.data;
      setSelectedSO(so);

      // Compute total loan needed
      const itemsTotal = (so.items || []).reduce((sum, item) => {
        const price = Number(item.unit_price) || 0;
        const qty = Number(item.quantity) || 0;
        const hqDiscount = Number(item.hq_mandated_discount_amount) || 0;
        return sum + (price * qty) - (hqDiscount * qty);
      }, 0);

      const discountVoucher = Number(so.discount_voucher_amount) || 0;
      const depositAmount = Number(so.customer_deposit_amount) || 0;
      const depositHandling = so.deposit_handling || null;
      const depositDeduction = depositHandling === 'deduct_from_loan' ? depositAmount : 0;
      const loanNeeded = Math.max(0, itemsTotal - discountVoucher - depositDeduction);
      setTotalLoanNeeded(Number(loanNeeded.toFixed(2)));

      // Compute already applied total (exclude current app in edit mode, exclude cancelled/rejected)
      const apps = (appsRes.data || []).filter(a =>
        !['cancelled', 'rejected'].includes(a.status) &&
        a.id !== id // exclude current app being edited
      );
      setExistingApps(apps);
      const alreadyApplied = apps.reduce((sum, a) => sum + Number(a.applied_amount || 0), 0);
      setExistingAppsTotal(Number(alreadyApplied.toFixed(2)));

      // Default the applied amount to remaining
      const remaining = Math.max(0, loanNeeded - alreadyApplied);
      form.setFieldsValue({
        applied_amount: Number(remaining.toFixed(2)),
      });
    } catch (error) {
      message.error(getErrorMessage(error, t('loans.loadSalesOrderFailed')));
    }
  }, [form, id, t]);

  // Sync reference slots
  const syncReferenceSlots = useCallback((refCount) => {
    const currentRefs = form.getFieldValue('references') || [];
    if (currentRefs.length < refCount) {
      const newRefs = [...currentRefs];
      while (newRefs.length < refCount) {
        newRefs.push({ reference_name: '', reference_phone: '', reference_relationship: '' });
      }
      form.setFieldsValue({ references: newRefs });
    }
  }, [form]);

  const handleProviderChange = (providerId) => {
    setSelectedProvider(providerId);

    const empType = form.getFieldValue('applicant_employment_type') || selectedEmploymentType;
    if (empType) {
      const provider = providers.find(p => p.id === providerId);
      const config = provider?.required_documents_config?.[empType];
      syncReferenceSlots(config?.required_references || 0);
    }
  };

  const handleEmploymentTypeChange = (empType) => {
    setSelectedEmploymentType(empType);

    if (selectedProvider) {
      const provider = providers.find(p => p.id === selectedProvider);
      const config = provider?.required_documents_config?.[empType];
      syncReferenceSlots(config?.required_references || 0);
    }
  };

  // Load existing application in edit mode
  useEffect(() => {
    if (isEditMode) {
      setLoading(true);
      loanApplicationsApi.getLoanApplication(id)
        .then(async (res) => {
          const app = res.data;
          setSelectedProvider(app.loan_provider_id);
          setSelectedEmploymentType(app.applicant_employment_type);
          setExistingDocs(app.documents || []);

          if (app.sales_orders) {
            setSelectedSO({ ...app.sales_orders, id: app.sales_order_id });
            setSalesOrders([{
              id: app.sales_order_id,
              order_ref: app.sales_orders.order_ref,
              branches: app.sales_orders.branches || null,
            }]);
            // Load SO details + other apps for allocation tracking
            try {
              await handleSOSelect(app.sales_order_id);
            } catch { /* ignore, non-critical */ }
          }

          form.setFieldsValue({
            sales_order_id: app.sales_order_id,
            loan_provider_id: app.loan_provider_id,
            applicant_name: app.applicant_name,
            applicant_ic_number: app.applicant_ic_number,
            applicant_employment_type: app.applicant_employment_type,
            applied_amount: Number(app.applied_amount),
            applicant_office_address: app.applicant_office_address || '',
            notes: app.notes,
            references: (app.references || []).map(r => ({
              reference_name: r.reference_name,
              reference_phone: r.reference_phone,
              reference_relationship: r.reference_relationship,
            })),
          });
        })
        .catch((error) => {
          message.error(getErrorMessage(error, t('loans.loadOneFailed')));
          navigate('/loan-applications');
        })
        .finally(() => setLoading(false));
    }
  }, [id, isEditMode, form, navigate, handleSOSelect]);

  useEffect(() => {
    fetchProviders();
    if (!isEditMode) fetchSalesOrders();
  }, [fetchProviders, fetchSalesOrders, isEditMode]);

  // Pre-select sales order from URL query param
  useEffect(() => {
    if (isEditMode) return;
    const soId = searchParams.get('sales_order_id');
    if (soId) {
      form.setFieldsValue({ sales_order_id: soId });
      handleSOSelect(soId);
    }
  }, [isEditMode, searchParams, form, handleSOSelect]);

  // Submit
  const handleSubmit = async () => {
    try {
      const values = await form.validateFields();
      setSubmitting(true);

      const payload = {
        sales_order_id: values.sales_order_id,
        loan_provider_id: values.loan_provider_id,
        applicant_name: values.applicant_name,
        applicant_ic_number: values.applicant_ic_number,
        applicant_employment_type: values.applicant_employment_type,
        applied_amount: values.applied_amount.toString(),
        applicant_office_address: values.applicant_office_address || null,
        notes: values.notes || null,
        references: values.references || [],
      };

      let appId;
      if (isEditMode) {
        await loanApplicationsApi.update(id, payload);
        appId = id;
        message.success(t('loans.loanApplicationUpdated'));
      } else {
        const res = await loanApplicationsApi.create(payload);
        appId = res.data.id;
        message.success(t('loans.loanApplicationCreated'));
      }

      const pendingFiles = Object.entries(docFiles).filter(([, file]) => file !== null);
      if (pendingFiles.length > 0) {
        try {
          const files = pendingFiles.map(([, file]) => file);
          const types = pendingFiles.map(([type]) => type);
          await loanApplicationsApi.uploadDocuments(appId, files, types);
        } catch {
          message.warning(t('loans.someDocsFailedUpload'));
        }
      }

      navigate(`/loan-applications/${appId}`);
    } catch (error) {
      if (error.errorFields) return;
      message.error(getErrorMessage(error, t('loans.saveLoanFailed')));
    } finally {
      setSubmitting(false);
    }
  };

  const removeDocFile = (docType) => {
    setDocFiles(prev => {
      const next = { ...prev };
      delete next[docType];
      return next;
    });
  };

  const handleDeleteExistingDoc = (docId) => {
    Modal.confirm({
      title: t('loans.deleteDocumentTitle'),
      content: t('loans.deleteDocumentContent'),
      okText: t('common.delete'),
      cancelText: t('common.cancel'),
      okType: 'danger',
      onOk: async () => {
        setDeletingDocId(docId);
        try {
          await loanApplicationsApi.deleteDocument(id, docId);
          setExistingDocs(prev => prev.filter(d => d.id !== docId));
          message.success(t('loans.documentDeleted'));
        } catch (error) {
          message.error(getErrorMessage(error, t('loans.deleteDocFailed')));
        } finally {
          setDeletingDocId(null);
        }
      },
    });
  };

  if (loading) {
    return <div style={{ textAlign: 'center', padding: 80 }}><Spin size="large" /></div>;
  }

  return (
    <div>
      <PageHeader
        title={
          <Space>
            <ArrowLeftOutlined onClick={() => navigate('/loan-applications')} style={{ cursor: 'pointer' }} />
            <span>{isEditMode ? t('loans.editLoan') : t('loans.createLoan')}</span>
          </Space>
        }
        extra={
          <Space>
            <Button onClick={() => navigate('/loan-applications')}>{t('common.cancel')}</Button>
            <Button type="primary" loading={submitting} onClick={handleSubmit}>
              {isEditMode ? t('common.saveChanges') : t('loans.createLoan')}
            </Button>
          </Space>
        }
      />

      <Form form={form} layout="vertical">
        <Row gutter={16}>
          {/* Left Column */}
          <Col xs={24} lg={12}>
            {/* Sales Order */}
            <Card title={t('loans.salesOrder')} size="small" style={{ marginBottom: 16 }}>
              <Form.Item
                name="sales_order_id"
                rules={[{ required: true, message: t('loans.selectSalesOrder') }]}
                style={{ marginBottom: selectedSO ? 12 : 0 }}
              >
                <Select
                  placeholder={t('loans.searchSalesOrder')}
                  showSearch
                  filterOption={false}
                  onSearch={(v) => fetchSalesOrders(v)}
                  onFocus={() => { if (!isEditMode) fetchSalesOrders(); }}
                  loading={soLoading}
                  disabled={isEditMode}
                  onChange={handleSOSelect}
                  options={salesOrders.map(so => ({
                    label: so.order_ref,
                    value: so.id,
                  }))}
                />
              </Form.Item>

              {selectedSO && (
                <>
                  <Descriptions size="small" column={2} bordered>
                    <Descriptions.Item label={t('loans.orderRef')}>{selectedSO.order_ref}</Descriptions.Item>
                    {selectedSO.customers && (
                      <Descriptions.Item label={t('loans.customerLabel')}>{selectedSO.customers?.name || '-'}</Descriptions.Item>
                    )}
                    {selectedSO.customer_deposit_amount > 0 && (
                      <Descriptions.Item label={t('loans.deposit')}>
                        {fmt(selectedSO.customer_deposit_amount)}
                        {selectedSO.deposit_handling && (
                          <Tag style={{ marginLeft: 4 }}>{selectedSO.deposit_handling.replace(/_/g, ' ')}</Tag>
                        )}
                      </Descriptions.Item>
                    )}
                    {selectedSO.discount_voucher_amount > 0 && (
                      <Descriptions.Item label={t('loans.voucherDiscount')}>
                        {fmt(selectedSO.discount_voucher_amount)}
                      </Descriptions.Item>
                    )}
                  </Descriptions>

                  {/* Loan Allocation Summary */}
                  <Card size="small" style={{ marginTop: 12, background: '#fafafa' }} bodyStyle={{ padding: '12px 16px' }}>
                    <Row gutter={16}>
                      <Col span={8}>
                        <Statistic title={t('loans.totalLoanNeeded')} value={totalLoanNeeded} prefix={CURRENCY.SYMBOL} precision={2} valueStyle={{ fontSize: 16 }} />
                      </Col>
                      <Col span={8}>
                        <Statistic title={t('loans.alreadyApplied')} value={existingAppsTotal} prefix={CURRENCY.SYMBOL} precision={2} valueStyle={{ fontSize: 16, color: existingAppsTotal > 0 ? '#1890ff' : undefined }} />
                      </Col>
                      <Col span={8}>
                        <Statistic title={t('loans.remaining')} value={remainingAmount} prefix={CURRENCY.SYMBOL} precision={2} valueStyle={{ fontSize: 16, color: remainingAmount > 0 ? '#faad14' : '#52c41a' }} />
                      </Col>
                    </Row>

                    {existingApps.length > 0 && (
                      <div style={{ marginTop: 8, borderTop: '1px solid #f0f0f0', paddingTop: 8 }}>
                        <Text type="secondary" style={{ fontSize: 12 }}>{t('loans.otherApplications')}</Text>
                        {existingApps.map((a) => (
                          <div key={a.id} style={{ fontSize: 12, display: 'flex', justifyContent: 'space-between', marginTop: 2 }}>
                            <span>{a.applicant_name} — {a.loan_providers?.name || 'N/A'}</span>
                            <span>
                              {fmt(a.applied_amount)}
                              <Tag color={a.status === 'approved' || a.status === 'disbursed' ? 'green' : 'default'} style={{ marginLeft: 4, fontSize: 11 }}>
                                {t(`loans.status.${a.status}`, { defaultValue: a.status })}
                              </Tag>
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </Card>
                </>
              )}
            </Card>

            {/* Applicant Info */}
            <Card title={t('loans.applicantInformation')} size="small" style={{ marginBottom: 16 }}>
              <Row gutter={12}>
                <Col span={16}>
                  <Form.Item
                    name="applicant_name"
                    label={t('loans.fullNameAsIc')}
                    rules={[{ required: true, message: t('loans.enterApplicantName') }]}
                  >
                    <Input placeholder={t('loans.fullNamePlaceholder')} />
                  </Form.Item>
                </Col>
                <Col span={8}>
                  <Form.Item
                    name="applicant_ic_number"
                    label={t('loans.icNumber')}
                    rules={[{ required: true, message: t('loans.enterIcNumber') }]}
                  >
                    <Input placeholder={t('loans.icNumberPlaceholder')} />
                  </Form.Item>
                </Col>
              </Row>

              <Row gutter={12}>
                <Col span={12}>
                  <Form.Item
                    name="loan_provider_id"
                    label={t('loans.loanProvider')}
                    rules={[{ required: true, message: t('loans.selectProviderRule') }]}
                  >
                    <Select
                      placeholder={t('loans.selectProvider')}
                      onChange={handleProviderChange}
                      options={providers.filter(p => p.is_active !== false).map(p => ({ label: p.name, value: p.id }))}
                    />
                  </Form.Item>
                </Col>
                <Col span={12}>
                  <Form.Item
                    name="applicant_employment_type"
                    label={t('loans.employmentType')}
                    rules={[{ required: true, message: t('loans.selectEmploymentTypeRule') }]}
                  >
                    <Select
                      placeholder={t('loans.selectEmploymentType')}
                      options={EMPLOYMENT_TYPE_OPTIONS}
                      onChange={handleEmploymentTypeChange}
                    />
                  </Form.Item>
                </Col>
              </Row>

              {requireOfficeAddress && (
                <Form.Item
                  name="applicant_office_address"
                  label={t('loans.officeAddress')}
                  rules={[{ required: true, message: t('loans.officeAddressRequiredByProvider') }]}
                >
                  <Input.TextArea rows={2} placeholder={t('loans.officeAddressPlaceholder')} />
                </Form.Item>
              )}
            </Card>

            {/* Applied Amount */}
            <Card title={t('loans.loanAmount')} size="small" style={{ marginBottom: 16 }}>
              <Form.Item
                name="applied_amount"
                label={t('loans.appliedAmountLabel')}
                rules={[
                  { required: true, message: t('loans.enterAppliedAmount') },
                  {
                    validator(_, value) {
                      if (value && remainingAmount > 0 && value > remainingAmount) {
                        return Promise.reject(t('loans.cannotExceedRemaining', { amount: fmt(remainingAmount) }));
                      }
                      return Promise.resolve();
                    },
                  },
                ]}
                extra={selectedSO && remainingAmount > 0 ? t('loans.maximumRemaining', { amount: fmt(remainingAmount) }) : null}
              >
                <InputNumber
                  style={{ width: '100%' }}
                  min={0.01}
                  max={remainingAmount > 0 ? remainingAmount : undefined}
                  precision={2}
                  placeholder="0.00"
                />
              </Form.Item>

              <Form.Item name="notes" label={t('loans.notesLabel')} style={{ marginBottom: 0 }}>
                <Input.TextArea rows={2} placeholder={t('loans.optionalNotesPlaceholder')} />
              </Form.Item>
            </Card>
          </Col>

          {/* Right Column */}
          <Col xs={24} lg={12}>
            {/* Provider Requirements Summary */}
            {providerConfig && (
              <Alert
                type="info"
                showIcon
                style={{ marginBottom: 16 }}
                message={
                  <span>
                    <strong>{providers.find(p => p.id === selectedProvider)?.name}</strong>
                    {' — '}
                    {selectedEmploymentType ? getEmploymentTypeLabel(t, selectedEmploymentType) : ''}
                  </span>
                }
                description={
                  <Space direction="vertical" size={4} style={{ width: '100%' }}>
                    <div>
                      <Text type="secondary">{t('loans.documentsColon')} </Text>
                      {requiredDocs.map(d => (
                        <Tag key={d} color="blue" style={{ marginBottom: 2 }}>
                          {getDocTypeLabel(t, d)}
                        </Tag>
                      ))}
                    </div>
                    <div>
                      <Text type="secondary">{t('loans.referencesColon')} </Text>
                      <Text>{requiredRefCount > 0 ? t('loans.referencesNRequired', { n: requiredRefCount }) : t('loans.referencesNoneRequired')}</Text>
                    </div>
                    {requireOfficeAddress && (
                      <div>
                        <Text type="secondary">{t('loans.officeAddressColon')} </Text>
                        <Tag color="orange">{t('loans.requiredTag')}</Tag>
                      </div>
                    )}
                  </Space>
                }
              />
            )}

            {/* Reference Contacts */}
            <Card
              title={
                <Space>
                  <span>{t('loans.referenceContactsTitle')}</span>
                  {requiredRefCount > 0 && <Tag color="orange">{t('loans.minN', { n: requiredRefCount })}</Tag>}
                </Space>
              }
              size="small"
              style={{ marginBottom: 16 }}
            >
              {!selectedProvider || !selectedEmploymentType ? (
                <Text type="secondary">{t('loans.selectProviderEmpFirst')}</Text>
              ) : requiredRefCount === 0 ? (
                <Text type="secondary">{t('loans.noRefsRequired')}</Text>
              ) : (
                <Form.List name="references">
                  {(fields, { add, remove }) => (
                    <>
                      {fields.map(({ key, name, ...restField }, index) => (
                        <div key={key} style={{ display: 'flex', gap: 8, marginBottom: 8, alignItems: 'flex-start' }}>
                          <Text type="secondary" style={{ marginTop: 6, minWidth: 20 }}>{index + 1}.</Text>
                          <Form.Item
                            {...restField}
                            name={[name, 'reference_name']}
                            rules={[{ required: true, message: t('loans.referenceNameRequired') }]}
                            style={{ flex: 2, marginBottom: 0 }}
                          >
                            <Input placeholder={t('loans.referenceNamePlaceholder')} />
                          </Form.Item>
                          <Form.Item
                            {...restField}
                            name={[name, 'reference_phone']}
                            rules={[{ required: true, message: t('loans.referencePhoneRequired') }]}
                            style={{ flex: 1.5, marginBottom: 0 }}
                          >
                            <Input placeholder={t('loans.referencePhonePlaceholder')} />
                          </Form.Item>
                          <Form.Item
                            {...restField}
                            name={[name, 'reference_relationship']}
                            style={{ flex: 1.5, marginBottom: 0 }}
                          >
                            <Input placeholder={t('loans.referenceRelationshipPlaceholder')} />
                          </Form.Item>
                          {fields.length > requiredRefCount && (
                            <MinusCircleOutlined
                              onClick={() => remove(name)}
                              style={{ marginTop: 8, color: '#ff4d4f' }}
                            />
                          )}
                        </div>
                      ))}
                      <Button type="dashed" onClick={() => add()} block icon={<PlusOutlined />} size="small">
                        {t('loans.addReference')}
                      </Button>
                    </>
                  )}
                </Form.List>
              )}
            </Card>

            {/* Documents */}
            <Card
              title={
                <Space>
                  <span>{t('loans.documentsTitle')}</span>
                  {requiredDocs.length > 0 && <Tag color="blue">{t('loans.nRequired', { n: requiredDocs.length })}</Tag>}
                </Space>
              }
              size="small"
              style={{ marginBottom: 16 }}
            >
              {!selectedProvider || !selectedEmploymentType ? (
                <Text type="secondary">{t('loans.selectProviderEmpFirstDocs')}</Text>
              ) : requiredDocs.length === 0 ? (
                <Text type="secondary">{t('loans.noDocsRequired')}</Text>
              ) : (
                <Space direction="vertical" size={12} style={{ width: '100%' }}>
                  {requiredDocs.map((docType) => {
                    const label = getDocTypeLabel(t, docType);
                    const existing = existingDocs.find(d => d.document_type === docType);
                    const pending = docFiles[docType] || null;

                    return (
                      <div key={docType} style={{ border: '1px solid #f0f0f0', borderRadius: 6, padding: '8px 12px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: existing || pending ? 6 : 0 }}>
                          <Text strong style={{ fontSize: 13 }}>{label}</Text>
                          {existing && <Tag color="green">{t('loans.uploadedTag')}</Tag>}
                          {!existing && pending && <Tag color="blue">{t('loans.readyTag')}</Tag>}
                          {!existing && !pending && <Tag>{t('loans.missingTag')}</Tag>}
                        </div>

                        {existing && (
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <a href={existing.file_url} target="_blank" rel="noreferrer" style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: 12 }}>
                              {existing.file_name}
                            </a>
                            <Button size="small" danger icon={<DeleteOutlined />} loading={deletingDocId === existing.id} onClick={() => handleDeleteExistingDoc(existing.id)} />
                          </div>
                        )}

                        {!existing && pending && (
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <Text ellipsis style={{ flex: 1, fontSize: 12 }}>{pending.name}</Text>
                            <Button size="small" danger icon={<DeleteOutlined />} onClick={() => removeDocFile(docType)} />
                          </div>
                        )}

                        {!existing && !pending && (
                          <Upload
                            showUploadList={false}
                            accept=".jpg,.jpeg,.png,.webp,.pdf"
                            beforeUpload={(file) => {
                              setDocFiles(prev => ({ ...prev, [docType]: file }));
                              return false;
                            }}
                          >
                            <Button size="small" icon={<UploadOutlined />}>{t('common.upload')}</Button>
                          </Upload>
                        )}
                      </div>
                    );
                  })}
                </Space>
              )}
            </Card>
          </Col>
        </Row>
      </Form>
    </div>
  );
}
