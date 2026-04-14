import { useState } from 'react';
import {
  Drawer, Button, Table, InputNumber, Checkbox, Typography, Tag, Space, Divider, Empty, Badge,
} from 'antd';
import { ShoppingCartOutlined, DeleteOutlined } from '@ant-design/icons';
import { CURRENCY } from '../../utils/constants';

const { Text } = Typography;

const fmt = (v) => `${CURRENCY.SYMBOL} ${Number(v || 0).toLocaleString('en-MY', { minimumFractionDigits: 2 })}`;

/**
 * CartSidePanel — collapsible right-side drawer showing the selected items as a table.
 *
 * Props:
 *   cart              — Map<variantId, { quantity, isFreeGift }>
 *   products          — full catalogue products array (to resolve variant names/prices)
 *   onQuantityChange  — (variantId, qty) => void
 *   onFreeGiftToggle  — (variantId, isFreeGift) => void
 *   onRemove          — (variantId) => void
 *   onConfirm         — () => void   (confirm button handler)
 *   confirmLabel      — button text (e.g., "Create Order" / "Next: Payment")
 *   confirmLoading    — boolean
 *   isBranchPurchase  — boolean
 *   t                 — i18n translate function
 */
export default function CartSidePanel({
  cart,
  products,
  onQuantityChange,
  onFreeGiftToggle,
  onRemove,
  onConfirm,
  confirmLabel,
  confirmLoading = false,
  isBranchPurchase = false,
  t,
}) {
  const [open, setOpen] = useState(false);

  // Build flat line items from cart + products
  const lineItems = [];
  const variantMap = new Map();
  for (const product of products) {
    for (const v of (product.variants || [])) {
      variantMap.set(v.id, { ...v, productName: product.name, productImage: product.images?.[0] || null });
    }
  }

  for (const [variantId, cartItem] of cart.entries()) {
    if (cartItem.quantity <= 0) continue;
    const variant = variantMap.get(variantId);
    if (!variant) continue;

    const unitPrice = cartItem.isFreeGift ? 0 : (isBranchPurchase ? variant.sellingPrice : variant.defaultPrice);
    const discountAmount = variant.discount?.amount || 0;
    const lineTotal = cartItem.isFreeGift ? 0 : (unitPrice * cartItem.quantity);
    const hqDiscount = cartItem.isFreeGift ? 0 : (discountAmount * cartItem.quantity);

    lineItems.push({
      variantId,
      productName: variant.productName,
      variantName: variant.variantName,
      skuCode: variant.skuCode,
      image: variant.productImage,
      quantity: cartItem.quantity,
      isFreeGift: cartItem.isFreeGift,
      unitPrice,
      discountAmount,
      hqDiscount,
      lineTotal,
    });
  }

  const totalItems = lineItems.reduce((s, i) => s + i.quantity, 0);
  const subtotal = lineItems.reduce((s, i) => s + i.lineTotal, 0);
  const totalHqDiscount = lineItems.reduce((s, i) => s + i.hqDiscount, 0);
  const grandTotal = subtotal;

  const columns = [
    {
      title: '', key: 'image', width: 44,
      render: (_, r) => r.image
        ? <img src={r.image} alt="" style={{ width: 36, height: 36, objectFit: 'cover', borderRadius: 4 }} />
        : <div style={{ width: 36, height: 36, background: '#f5f5f5', borderRadius: 4, display: 'flex', alignItems: 'center', justifyContent: 'center' }}><ShoppingCartOutlined style={{ color: '#ccc', fontSize: 14 }} /></div>,
    },
    {
      title: t('common.product'),
      key: 'product',
      render: (_, r) => (
        <div>
          <Text strong style={{ fontSize: 12 }}>{r.productName}</Text>
          <div><Text type="secondary" style={{ fontSize: 11 }}>{r.variantName}</Text></div>
        </div>
      ),
    },
    {
      title: t('common.qty'),
      key: 'qty',
      width: 70,
      render: (_, r) => (
        <InputNumber
          size="small"
          min={1}
          value={r.quantity}
          onChange={(val) => onQuantityChange(r.variantId, val || 1)}
          style={{ width: 56 }}
        />
      ),
    },
    {
      title: t('orders.freeGift'),
      key: 'gift',
      width: 70,
      align: 'center',
      render: (_, r) => (
        <Checkbox
          checked={r.isFreeGift}
          onChange={(e) => onFreeGiftToggle(r.variantId, e.target.checked)}
        />
      ),
    },
    {
      title: t('common.unitPrice'),
      key: 'unitPrice',
      width: 100,
      align: 'right',
      render: (_, r) => r.isFreeGift ? <Tag color="green" style={{ fontSize: 10 }}>{t('orders.freeGift')}</Tag> : <Text style={{ fontSize: 12 }}>{fmt(r.unitPrice)}</Text>,
    },
    {
      title: t('common.amount'),
      key: 'amount',
      width: 100,
      align: 'right',
      render: (_, r) => <Text strong style={{ fontSize: 12 }}>{fmt(r.lineTotal)}</Text>,
    },
    {
      title: '',
      key: 'actions',
      width: 40,
      render: (_, r) => (
        <Button
          type="text"
          size="small"
          danger
          icon={<DeleteOutlined />}
          onClick={() => onRemove(r.variantId)}
        />
      ),
    },
  ];

  return (
    <>
      {/* Floating cart button */}
      <div
        style={{
          position: 'fixed',
          bottom: 24,
          right: 24,
          zIndex: 100,
        }}
      >
        <Badge count={totalItems} overflowCount={99} offset={[-4, 4]}>
          <Button
            type="primary"
            size="large"
            icon={<ShoppingCartOutlined />}
            onClick={() => setOpen(true)}
            style={{
              height: 52,
              paddingLeft: 20,
              paddingRight: 20,
              borderRadius: 26,
              boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
              fontSize: 15,
              fontWeight: 600,
            }}
          >
            {t('orders.cart')} {totalItems > 0 && `(${totalItems})`}
          </Button>
        </Badge>
      </div>

      {/* Side panel drawer */}
      <Drawer
        title={`${t('orders.selectedItems')} (${lineItems.length})`}
        open={open}
        onClose={() => setOpen(false)}
        width={680}
        styles={{ body: { padding: '16px', display: 'flex', flexDirection: 'column' } }}
        extra={
          <Text type="secondary" style={{ fontSize: 13 }}>
            {totalItems} {t('common.qty').toLowerCase()}
          </Text>
        }
      >
        {lineItems.length === 0 ? (
          <Empty description={t('orders.noItemsAdded')} style={{ padding: '60px 0' }} />
        ) : (
          <div style={{ flex: 1, overflow: 'auto' }}>
            <Table
              rowKey="variantId"
              columns={columns}
              dataSource={lineItems}
              pagination={false}
              size="small"
              scroll={{ x: 480 }}
            />

            {/* Totals */}
            <div style={{ marginTop: 16, padding: '0 8px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 0' }}>
                <Text>{t('common.subtotal')} ({lineItems.length} {lineItems.length === 1 ? 'item' : 'items'})</Text>
                <Text>{fmt(subtotal)}</Text>
              </div>
              {totalHqDiscount > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 0' }}>
                  <Text>HQ Discount</Text>
                  <Text type="danger">-{fmt(totalHqDiscount)}</Text>
                </div>
              )}
              <Divider style={{ margin: '8px 0' }} />
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0' }}>
                <Text strong style={{ fontSize: 16 }}>{t('common.total').toUpperCase()}</Text>
                <Text strong style={{ fontSize: 16 }}>{fmt(grandTotal)}</Text>
              </div>
            </div>
          </div>
        )}

        {/* Confirm button pinned at bottom */}
        <div style={{ marginTop: 'auto', paddingTop: 16 }}>
          <Button
            type="primary"
            size="large"
            block
            disabled={lineItems.length === 0}
            loading={confirmLoading}
            onClick={onConfirm}
            style={{ height: 48, fontSize: 15, fontWeight: 600 }}
          >
            {confirmLabel || t('common.confirm')}
          </Button>
        </div>
      </Drawer>
    </>
  );
}
