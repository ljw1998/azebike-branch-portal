import { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Card, Tag, Button, Space, Spin, message, Typography, Row, Col, Divider,
} from 'antd';
import {
  ArrowLeftOutlined, LinkOutlined,
} from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { invoicesApi } from '../api/invoices';
import { getErrorMessage } from '../utils/apiHelpers';
import { CURRENCY } from '../utils/constants';
import PageHeader from '../components/common/PageHeader';
import dayjs from 'dayjs';

const { Text } = Typography;

const STATUS_COLORS = {
  draft: 'default', issued: 'blue', partially_paid: 'orange',
  paid: 'green', overdue: 'red', cancelled: 'default',
};

const fmt = (v) => `${CURRENCY.SYMBOL} ${Number(v || 0).toLocaleString('en-MY', { minimumFractionDigits: 2 })}`;
const labelStyle = { color: '#8c8c8c', fontSize: 12, marginBottom: 2, textTransform: 'uppercase', letterSpacing: '0.5px' };

export default function InvoiceDetailPage() {
  const { t } = useTranslation();
  const { id } = useParams();
  const navigate = useNavigate();
  const [invoice, setInvoice] = useState(null);
  const [loading, setLoading] = useState(true);

  const fetchInvoice = useCallback(async () => {
    setLoading(true);
    try {
      const res = await invoicesApi.getInvoice(id);
      setInvoice(res.data);
    } catch (error) {
      message.error(getErrorMessage(error, t('invoices.loadFailed')));
    } finally {
      setLoading(false);
    }
  }, [id, t]);

  useEffect(() => { fetchInvoice(); }, [fetchInvoice]);

  if (loading) return <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: 400 }}><Spin size="large" /></div>;
  if (!invoice) return <div>{t('errors.notFound')}</div>;

  return (
    <div>
      <PageHeader
        title={
          <Space>
            <ArrowLeftOutlined onClick={() => navigate('/invoices')} style={{ cursor: 'pointer' }} />
            <span>{t('invoices.invoiceDetail')}</span>
          </Space>
        }
        extra={null}
      />

      {/* Invoice Header */}
      <Card style={{ marginTop: 16 }}>
        <Row gutter={[24, 16]}>
          <Col xs={24} md={12}>
            <h2 style={{ margin: 0 }}>{t('nav.invoices').toUpperCase()}</h2>
            <Tag color={STATUS_COLORS[invoice.status]} style={{ marginTop: 8 }}>
              {t(`invoices.status.${invoice.status}`, { defaultValue: invoice.status })}
            </Tag>
          </Col>
          <Col xs={24} md={12} style={{ textAlign: 'right' }}>
            <h2 style={{ margin: 0 }}>{invoice.invoice_ref}</h2>
            <div style={{ ...labelStyle, marginTop: 8 }}>{t('common.date').toUpperCase()}</div>
            <div>{dayjs(invoice.created_at).format('YYYY-MM-DD')}</div>
            {invoice.due_date && (
              <>
                <div style={labelStyle}>{t('invoices.dueDate').toUpperCase()}</div>
                <div>{invoice.due_date}</div>
              </>
            )}
          </Col>
        </Row>

        <Divider />

        <Row gutter={[24, 16]}>
          <Col xs={24} sm={6}>
            <div style={labelStyle}>{t('common.branch').toUpperCase()}</div>
            <div>{invoice.branches?.name || '-'}</div>
          </Col>
          <Col xs={24} sm={6}>
            <div style={labelStyle}>{t('common.customer').toUpperCase()}</div>
            <div>{invoice.customers?.name || '-'}</div>
            {invoice.customers?.phone && <Text type="secondary">{invoice.customers.phone}</Text>}
          </Col>
          <Col xs={24} sm={6}>
            <div style={labelStyle}>{t('invoices.source').toUpperCase()}</div>
            {invoice.source_type === 'sales_order' && invoice.source_id ? (
              <Button type="link" icon={<LinkOutlined />} style={{ padding: 0 }} onClick={() => navigate(`/orders/${invoice.source_id}`)}>
                {invoice.source_ref || t('invoices.viewSalesOrder')}
              </Button>
            ) : invoice.source_type === 'repair_quotation' && invoice.source_id ? (
              <Text>{t('repairs.title')}</Text>
            ) : (
              <Text type="secondary">—</Text>
            )}
          </Col>
        </Row>

        {invoice.notes && (
          <>
            <Divider />
            <div style={labelStyle}>{t('common.notes').toUpperCase()}</div>
            <div>{invoice.notes}</div>
          </>
        )}

        <Divider />

        {/* Items Table */}
        <div style={{ border: '1px solid #f0f0f0', borderRadius: 6, overflow: 'hidden' }}>
          <div style={{ display: 'flex', padding: '10px 16px', background: '#fafafa', borderBottom: '1px solid #f0f0f0', fontSize: 13, color: '#8c8c8c', fontWeight: 500 }}>
            <div style={{ width: 40 }}>#</div>
            <div style={{ flex: 1 }}>{t('common.product')}</div>
            <div style={{ width: 60, textAlign: 'center' }}>{t('common.qty')}</div>
            <div style={{ width: 120, textAlign: 'right' }}>{t('common.unitPrice')}</div>
            <div style={{ width: 120, textAlign: 'right' }}>{t('common.discount')}</div>
            <div style={{ width: 140, textAlign: 'right' }}>{t('common.amount')}</div>
          </div>
          {(invoice.items || []).map((item, idx) => (
            <div key={item.id} style={{ display: 'flex', padding: '12px 16px', borderBottom: idx < invoice.items.length - 1 ? '1px solid #f0f0f0' : 'none' }}>
              <div style={{ width: 40, color: '#8c8c8c' }}>{idx + 1}</div>
              <div style={{ flex: 1 }}><Text strong>{item.product_name}</Text></div>
              <div style={{ width: 60, textAlign: 'center' }}>{item.quantity}</div>
              <div style={{ width: 120, textAlign: 'right' }}>{fmt(item.unit_price)}</div>
              <div style={{ width: 120, textAlign: 'right' }}>{Number(item.discount_amount) > 0 ? <Text type="danger">-{fmt(item.discount_amount)}</Text> : '-'}</div>
              <div style={{ width: 140, textAlign: 'right' }}><Text strong>{fmt(item.line_total)}</Text></div>
            </div>
          ))}
        </div>

        {/* Totals */}
        <div style={{ maxWidth: 400, marginLeft: 'auto', marginTop: 16 }}>
          <Row justify="end" style={{ padding: '4px 0' }}>
            <Col span={12}>{t('common.subtotal')}</Col>
            <Col span={12} style={{ textAlign: 'right' }}>{fmt(invoice.subtotal)}</Col>
          </Row>
          {Number(invoice.discount_amount) > 0 && (
            <Row justify="end" style={{ padding: '4px 0' }}>
              <Col span={12}>{t('common.discount')}</Col>
              <Col span={12} style={{ textAlign: 'right', color: '#ff4d4f' }}>-{fmt(invoice.discount_amount)}</Col>
            </Row>
          )}
          <Divider style={{ margin: '8px 0' }} />
          <Row justify="end" style={{ padding: '8px 0', background: '#fafafa', borderRadius: 4, paddingLeft: 12, paddingRight: 12 }}>
            <Col span={12}><Text strong style={{ fontSize: 16 }}>{t('common.balance').toUpperCase()}</Text></Col>
            <Col span={12} style={{ textAlign: 'right' }}><Text strong style={{ fontSize: 16 }}>{fmt(invoice.balance)}</Text></Col>
          </Row>
        </div>
      </Card>

      {/* Payment Tracking — verified receipt vouchers only */}
      <Card title={t('invoices.paymentTracking')} style={{ marginTop: 16 }}>
        {(() => {
          const verifiedPayments = (invoice.receipt_vouchers || []).filter(rv => rv.status === 'verified');
          if (verifiedPayments.length === 0) {
            return <Text type="secondary">{t('invoices.noVerifiedPayments')}</Text>;
          }
          const totalPaid = verifiedPayments.reduce((sum, rv) => sum + Number(rv.amount || 0), 0);
          return (
            <>
              <div style={{ border: '1px solid #f0f0f0', borderRadius: 6, overflow: 'hidden' }}>
                <div style={{ display: 'flex', padding: '10px 16px', background: '#fafafa', borderBottom: '1px solid #f0f0f0', fontSize: 13, color: '#8c8c8c', fontWeight: 500 }}>
                  <div style={{ width: 140 }}>{t('invoices.paymentDate')}</div>
                  <div style={{ flex: 1 }}>{t('invoices.paymentMethod')}</div>
                  <div style={{ flex: 1 }}>{t('invoices.paymentReference')}</div>
                  <div style={{ width: 180 }}>{t('invoices.verifiedAt')}</div>
                  <div style={{ width: 140, textAlign: 'right' }}>{t('invoices.paymentAmount')}</div>
                </div>
                {verifiedPayments.map((rv, idx) => (
                  <div key={rv.id} style={{ display: 'flex', padding: '12px 16px', borderBottom: idx < verifiedPayments.length - 1 ? '1px solid #f0f0f0' : 'none' }}>
                    <div style={{ width: 140 }}>{rv.payment_date ? dayjs(rv.payment_date).format('YYYY-MM-DD') : '-'}</div>
                    <div style={{ flex: 1 }}>
                      <Tag>{(rv.payment_method || '').replace(/_/g, ' ').toUpperCase()}</Tag>
                    </div>
                    <div style={{ flex: 1 }}>
                      <Text type={rv.reference_number ? undefined : 'secondary'}>{rv.reference_number || '-'}</Text>
                    </div>
                    <div style={{ width: 180 }}>
                      <Text type="secondary" style={{ fontSize: 12 }}>
                        {rv.verified_at ? dayjs(rv.verified_at).format('YYYY-MM-DD HH:mm') : '-'}
                      </Text>
                    </div>
                    <div style={{ width: 140, textAlign: 'right' }}><Text strong>{fmt(rv.amount)}</Text></div>
                  </div>
                ))}
              </div>
              <div style={{ maxWidth: 400, marginLeft: 'auto', marginTop: 16 }}>
                <Row justify="end" style={{ padding: '8px 12px', background: '#f6ffed', borderRadius: 4, border: '1px solid #b7eb8f' }}>
                  <Col span={12}><Text strong>{t('invoices.totalVerifiedPaid')}</Text></Col>
                  <Col span={12} style={{ textAlign: 'right' }}><Text strong style={{ color: '#52c41a' }}>{fmt(totalPaid)}</Text></Col>
                </Row>
              </div>
            </>
          );
        })()}
      </Card>
    </div>
  );
}
