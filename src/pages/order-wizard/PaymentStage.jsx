import { useState, useEffect, useMemo } from 'react';
import {
  Form, Input, InputNumber, Select, Switch, Button, Space, Typography,
  Row, Col, Divider, DatePicker, Table, Tag, Image, Card,
} from 'antd';
import {
  ArrowLeftOutlined, ShoppingOutlined, ShoppingCartOutlined,
  EnvironmentOutlined, DollarOutlined, CalendarOutlined,
  InfoCircleOutlined, CreditCardOutlined, FileProtectOutlined,
} from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { CURRENCY } from '../../utils/constants';
import AddressPicker from '../../components/common/AddressPicker';

const { Text } = Typography;
const fmt = (v) => `${CURRENCY.SYMBOL} ${Number(v || 0).toLocaleString('en-MY', { minimumFractionDigits: 2 })}`;

export default function PaymentStage({
  form, cart = new Map(), products = [], isBranchPurchase = false,
  selectedBranchData, selectedCustomerData,
  onBack, onSubmit, submitting,
}) {
  const { t } = useTranslation();
  const [isSelfPickup, setIsSelfPickup] = useState(form.getFieldValue('is_self_pickup') || false);
  const [isCod, setIsCod] = useState(form.getFieldValue('is_cod') || false);
  const [requiresLoan, setRequiresLoan] = useState(form.getFieldValue('requires_loan_application') || false);
  const watchedDeliverTo = Form.useWatch('delivery_to', form);

  // Build variant lookup
  const variantMap = useMemo(() => {
    const map = new Map();
    for (const p of products) {
      for (const v of (p.variants || [])) {
        map.set(v.id, { ...v, productName: p.name, productImage: p.images?.[0] || null });
      }
    }
    return map;
  }, [products]);

  // Build line items from cart
  const lineItems = useMemo(() => {
    const items = [];
    for (const [variantId, cartItem] of cart.entries()) {
      if (cartItem.quantity <= 0) continue;
      const variant = variantMap.get(variantId);
      if (!variant) continue;
      const unitPrice = cartItem.isFreeGift ? 0 : (isBranchPurchase ? variant.sellingPrice : variant.defaultPrice);
      items.push({
        variantId, productName: variant.productName, variantName: variant.variantName,
        skuCode: variant.skuCode, image: variant.productImage,
        quantity: cartItem.quantity, isFreeGift: cartItem.isFreeGift,
        unitPrice, lineTotal: cartItem.isFreeGift ? 0 : unitPrice * cartItem.quantity,
      });
    }
    return items;
  }, [cart, variantMap, isBranchPurchase]);

  const grandTotal = useMemo(() => lineItems.reduce((s, i) => s + i.lineTotal, 0), [lineItems]);

  // Auto-populate delivery from branch on mount
  useEffect(() => {
    const currentAddr = form.getFieldValue('delivery_address');
    if (!currentAddr && selectedBranchData) {
      form.setFieldsValue({
        delivery_to: 'branch_address',
        delivery_address: selectedBranchData.address || '',
        delivery_postcode: selectedBranchData.postcode || '',
        delivery_city: selectedBranchData.city || '',
        delivery_state: selectedBranchData.state || null,
        delivery_latitude: selectedBranchData.gps_lat || null,
        delivery_longitude: selectedBranchData.gps_lng || null,
      });
    }
  }, [selectedBranchData, form]);

  const handleDeliverToChange = (val) => {
    if (val === 'branch_address' && selectedBranchData) {
      form.setFieldsValue({
        delivery_address: selectedBranchData.address || '',
        delivery_postcode: selectedBranchData.postcode || '',
        delivery_city: selectedBranchData.city || '',
        delivery_state: selectedBranchData.state || null,
        delivery_latitude: selectedBranchData.gps_lat || null,
        delivery_longitude: selectedBranchData.gps_lng || null,
      });
    } else if (val === 'customer_address' && selectedCustomerData) {
      form.setFieldsValue({
        delivery_address: selectedCustomerData.address || '',
        delivery_postcode: selectedCustomerData.address_postcode || '',
        delivery_city: selectedCustomerData.address_city || '',
        delivery_state: selectedCustomerData.address_state || null,
        delivery_latitude: selectedCustomerData.address_gps_lat || null,
        delivery_longitude: selectedCustomerData.address_gps_lng || null,
      });
    } else {
      form.setFieldsValue({
        delivery_address: '', delivery_postcode: '', delivery_city: '', delivery_state: null,
        delivery_latitude: null, delivery_longitude: null,
      });
    }
  };

  const reviewColumns = [
    {
      title: '', key: 'image', width: 44,
      render: (_, r) => r.image
        ? <Image src={r.image} width={36} height={36} style={{ objectFit: 'cover', borderRadius: 4 }} preview={false} />
        : <div style={{ width: 36, height: 36, background: '#f5f5f5', borderRadius: 4, display: 'flex', alignItems: 'center', justifyContent: 'center' }}><ShoppingOutlined style={{ color: '#ccc' }} /></div>,
    },
    {
      title: t('common.product'), key: 'product',
      render: (_, r) => (
        <div><Text strong style={{ fontSize: 12 }}>{r.productName}</Text>
          <div><Text type="secondary" style={{ fontSize: 11 }}>{r.variantName}</Text></div></div>
      ),
    },
    { title: t('common.qty'), dataIndex: 'quantity', key: 'qty', width: 50, align: 'center' },
    {
      title: t('common.unitPrice'), key: 'price', width: 100, align: 'right',
      render: (_, r) => r.isFreeGift ? <Tag color="green" style={{ fontSize: 10 }}>{t('orders.freeGift')}</Tag> : <Text style={{ fontSize: 12 }}>{fmt(r.unitPrice)}</Text>,
    },
    {
      title: t('common.amount'), key: 'total', width: 100, align: 'right',
      render: (_, r) => <Text strong style={{ fontSize: 12 }}>{fmt(r.lineTotal)}</Text>,
    },
  ];

  return (
    <Row gutter={24}>
      {/* LEFT COLUMN — Items Review + Payment */}
      <Col xs={24} lg={14}>
        <Card title={<Space><ShoppingCartOutlined style={{ color: '#85c4bd' }} />{`${t('orders.selectedItems')} (${lineItems.length})`}</Space>} size="small" style={{ marginBottom: 16 }}>
          <Table rowKey="variantId" columns={reviewColumns} dataSource={lineItems} pagination={false} size="small" />
          <div style={{ textAlign: 'right', padding: '12px 0', borderTop: '2px solid #1d1d1d', marginTop: 8 }}>
            <Text style={{ fontSize: 13, marginRight: 16 }}>{t('common.total').toUpperCase()}</Text>
            <Text strong style={{ fontSize: 20 }}>{fmt(grandTotal)}</Text>
          </div>
        </Card>

        {!isBranchPurchase && (
          <Card title={<Space><DollarOutlined style={{ color: '#85c4bd' }} />{t('orders.paymentStage')}</Space>} size="small" style={{ marginBottom: 16 }}>
            <Text type="secondary" style={{ display: 'block', marginBottom: 12, fontSize: 12 }}>
              <InfoCircleOutlined style={{ marginRight: 4 }} />
              Configure discounts, COD collection, and loan requirements for this order.
            </Text>
            <Form.Item name="discount_voucher_amount" label={<Space size={4}><CreditCardOutlined />{t('orders.discountVoucher')}</Space>}>
              <InputNumber style={{ width: '100%' }} min={0} prefix={CURRENCY.SYMBOL} placeholder="0.00" />
            </Form.Item>

            <Row gutter={16} align="middle" style={{ marginBottom: 16 }}>
              <Col><Text><DollarOutlined style={{ marginRight: 4 }} />COD (Cash on Delivery)</Text></Col>
              <Col>
                <Switch checked={isCod} onChange={(v) => {
                  setIsCod(v); form.setFieldsValue({ is_cod: v });
                  if (!v) form.setFieldsValue({ cod_amount: null });
                }} />
              </Col>
            </Row>
            {isCod && (
              <Form.Item name="cod_amount" label="COD Amount" rules={[{ required: true, message: 'Required' }]}>
                <InputNumber style={{ width: '100%' }} min={0.01} prefix={CURRENCY.SYMBOL} placeholder="0.00" />
              </Form.Item>
            )}

            <Divider style={{ margin: '12px 0' }} />

            <Row gutter={16} align="middle" style={{ marginBottom: 16 }}>
              <Col><Text><FileProtectOutlined style={{ marginRight: 4 }} />{t('orders.requiresLoan')}</Text></Col>
              <Col>
                <Switch checked={requiresLoan} onChange={(v) => {
                  setRequiresLoan(v); form.setFieldsValue({ requires_loan_application: v });
                  if (!v) form.setFieldsValue({ customer_deposit_amount: null, deposit_handling: undefined });
                }} />
              </Col>
            </Row>
            {requiresLoan && (
              <>
                <Form.Item name="customer_deposit_amount" label={t('orders.customerDeposit')}>
                  <InputNumber style={{ width: '100%' }} min={0} prefix={CURRENCY.SYMBOL} placeholder="0.00" />
                </Form.Item>
                <Form.Item name="deposit_handling" label={t('orders.depositHandling')}>
                  <Select allowClear placeholder={t('common.selectPlaceholder')} options={[
                    { value: 'deduct_from_loan', label: 'Deduct from Loan' },
                    { value: 'refund_to_customer', label: 'Refund to Customer' },
                  ]} />
                </Form.Item>
              </>
            )}
          </Card>
        )}

        <Form.Item name="notes" label={<Space size={4}><InfoCircleOutlined />{t('common.notes')}</Space>}>
          <Input.TextArea rows={3} />
        </Form.Item>
      </Col>

      {/* RIGHT COLUMN — Delivery */}
      <Col xs={24} lg={10}>
        <Card title={<Space><EnvironmentOutlined style={{ color: '#85c4bd' }} />{t('orders.deliveryTo')}</Space>} size="small" style={{ marginBottom: 16 }}>
          <Text type="secondary" style={{ display: 'block', marginBottom: 12, fontSize: 12 }}>
            <InfoCircleOutlined style={{ marginRight: 4 }} />
            Choose delivery method — self collect from HQ warehouse or deliver to an address.
          </Text>
          <Space style={{ marginBottom: 16 }}>
            <Switch checked={isSelfPickup} onChange={(v) => { setIsSelfPickup(v); form.setFieldsValue({ is_self_pickup: v }); }} />
            <Text>{t('orders.pickupFromHq')}</Text>
          </Space>

          {!isSelfPickup && (
            <>
              <Form.Item name="delivery_to" label={<Space size={4}><EnvironmentOutlined />{t('orders.deliveryTo')}</Space>} initialValue="branch_address">
                <Select onChange={handleDeliverToChange}>
                  <Select.Option value="branch_address">{t('orders.branchAddress')}</Select.Option>
                  {!isBranchPurchase && (
                    <Select.Option value="customer_address">{t('orders.customerAddress')}</Select.Option>
                  )}
                </Select>
              </Form.Item>

              {watchedDeliverTo !== 'branch_address' && (
                <AddressPicker form={form}
                  fieldNames={{
                    address: 'delivery_address', postcode: 'delivery_postcode', city: 'delivery_city',
                    state: 'delivery_state', gps_lat: 'delivery_latitude', gps_lng: 'delivery_longitude',
                  }}
                  required label={t('orders.deliveryAddress')}
                />
              )}

              <Row gutter={12}>
                <Col span={12}>
                  <Form.Item name="preferred_delivery_date" label={<Space size={4}><CalendarOutlined />{t('orders.deliveryDate')}</Space>}>
                    <DatePicker style={{ width: '100%' }} />
                  </Form.Item>
                </Col>
                <Col span={12}>
                  <Form.Item name="preferred_delivery_time_slot" label={t('orders.deliveryTime')}>
                    <Select allowClear placeholder={t('orders.deliveryTime')} options={[
                      { value: 'morning', label: 'Morning (9am-12pm)' },
                      { value: 'afternoon', label: 'Afternoon (12pm-3pm)' },
                      { value: 'evening', label: 'Evening (3pm-6pm)' },
                    ]} />
                  </Form.Item>
                </Col>
              </Row>

              <Form.Item name="delivery_remarks" label={t('orders.deliveryRemarks')}>
                <Input.TextArea rows={2} />
              </Form.Item>
            </>
          )}
        </Card>
      </Col>

      {/* BOTTOM — Navigation */}
      <Col span={24}>
        <div style={{ display: 'flex', justifyContent: 'flex-end', paddingTop: 16, borderTop: '1px solid #f0f0f0' }}>
          <Button type="primary" size="large" loading={submitting} onClick={onSubmit}>{t('orders.confirmOrder')}</Button>
        </div>
      </Col>
    </Row>
  );
}
