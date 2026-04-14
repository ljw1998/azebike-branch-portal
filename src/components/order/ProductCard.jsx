import { Card, Tag, InputNumber, Button, Typography, Space, Checkbox, Tooltip } from 'antd';
import { PlusOutlined, MinusOutlined, ShoppingOutlined } from '@ant-design/icons';
import { CURRENCY } from '../../utils/constants';

const { Text } = Typography;

const fmt = (v) => `${CURRENCY.SYMBOL} ${Number(v || 0).toLocaleString('en-MY', { minimumFractionDigits: 2 })}`;

/**
 * ProductCard — displays a catalogue product with its variants for item selection.
 *
 * Props:
 *   product          — catalogue product object (name, images, category, variants[], isRepairItem)
 *   cart              — Map<variantId, { quantity, isFreeGift }>
 *   onQuantityChange  — (variantId, quantity) => void
 *   onFreeGiftToggle  — (variantId, isFreeGift) => void
 *   showBranchPricing — whether to display branch tier pricing alongside customer price
 *   isBranchPurchase  — if true, highlight branch tier price as the primary price
 *   t                 — i18n translate function
 */
export default function ProductCard({
  product,
  cart,
  onQuantityChange,
  onFreeGiftToggle,
  showBranchPricing = false,
  isBranchPurchase = false,
  t,
}) {
  const image = product.images?.[0] || null;
  const variants = product.variants || [];

  // Check if any variant is in the cart
  const hasCartItems = variants.some((v) => (cart.get(v.id)?.quantity || 0) > 0);

  return (
    <Card
      hoverable={false}
      style={{
        height: '100%',
        border: hasCartItems ? '2px solid #85c4bd' : '1px solid #f0f0f0',
        transition: 'border-color 0.2s',
      }}
      styles={{ body: { padding: 0 } }}
    >
      {/* Product header — image + name + tags */}
      <div style={{ display: 'flex', gap: 12, padding: '12px 16px', borderBottom: '1px solid #f0f0f0' }}>
        <div
          style={{
            width: 64, height: 64, minWidth: 64, borderRadius: 6,
            background: '#f5f5f5', display: 'flex', alignItems: 'center', justifyContent: 'center',
            overflow: 'hidden',
          }}
        >
          {image ? (
            <img src={image} alt={product.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
          ) : (
            <ShoppingOutlined style={{ fontSize: 24, color: '#bfbfbf' }} />
          )}
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <Text strong style={{ fontSize: 14, display: 'block', lineHeight: 1.3 }} ellipsis>
            {product.name}
          </Text>
          <Space size={4} wrap style={{ marginTop: 4 }}>
            {product.category && <Tag style={{ fontSize: 11 }}>{product.category.name}</Tag>}
            {product.isRepairItem && <Tag color="volcano" style={{ fontSize: 11 }}>{t('catalogue.repairPart')}</Tag>}
            {product.stockType === 'non_stock' && <Tag style={{ fontSize: 11 }}>Non-stock</Tag>}
          </Space>
        </div>
      </div>

      {/* Variants list */}
      <div>
        {variants.map((variant, idx) => {
          const cartItem = cart.get(variant.id) || { quantity: 0, isFreeGift: false };
          const qty = cartItem.quantity;
          const isFreeGift = cartItem.isFreeGift;
          const inCart = qty > 0;

          // Stock info
          const stockOnHand = variant.inventory?.stockOnHand || 0;
          const isInStock = product.stockType === 'non_stock' || stockOnHand > 0;

          // Pricing
          const customerPrice = variant.defaultPrice;
          const branchPrice = variant.sellingPrice;
          const rrp = variant.rrp;
          const hasDiscount = variant.discount?.amount > 0;

          return (
            <div
              key={variant.id}
              style={{
                padding: '10px 16px',
                borderBottom: idx < variants.length - 1 ? '1px solid #f0f0f0' : 'none',
                background: inCart ? '#f0fdfb' : 'transparent',
                transition: 'background 0.15s',
              }}
            >
              {/* Variant name + stock */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <Text style={{ fontSize: 13, fontWeight: 500 }} ellipsis>{variant.variantName}</Text>
                  {variant.skuCode && <Text type="secondary" style={{ fontSize: 11, marginLeft: 6 }}>{variant.skuCode}</Text>}
                </div>
                <div>
                  {isInStock ? (
                    <Tag color="green" style={{ fontSize: 10, margin: 0 }}>
                      {product.stockType === 'non_stock' ? 'Non-stock' : `${stockOnHand} in stock`}
                    </Tag>
                  ) : (
                    <Tag color="red" style={{ fontSize: 10, margin: 0 }}>Out of stock</Tag>
                  )}
                </div>
              </div>

              {/* Pricing row */}
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginBottom: 8, flexWrap: 'wrap' }}>
                {isBranchPurchase ? (
                  // Branch purchase: branch tier price is primary
                  <>
                    <Text strong style={{ fontSize: 15, color: '#0B3D91' }}>{fmt(branchPrice)}</Text>
                    {hasDiscount && <Tag color="geekblue" style={{ fontSize: 10 }}>Promo</Tag>}
                  </>
                ) : (
                  // Customer purchase: customer price primary
                  <>
                    <Text strong style={{ fontSize: 15, color: '#0F766E' }}>{fmt(customerPrice)}</Text>
                    {rrp != null && rrp > customerPrice && (
                      <Text delete type="secondary" style={{ fontSize: 11 }}>{fmt(rrp)}</Text>
                    )}
                    {showBranchPricing && (
                      <Tooltip title="Branch tier price">
                        <Text style={{ fontSize: 11, color: '#0B3D91' }}>({fmt(branchPrice)})</Text>
                      </Tooltip>
                    )}
                  </>
                )}
              </div>

              {/* Quantity control + free gift */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <div style={{
                  display: 'flex', alignItems: 'center', gap: 0,
                  border: '1px solid #d9d9d9', borderRadius: 6, overflow: 'hidden',
                }}>
                  <Button
                    size="small"
                    icon={<MinusOutlined />}
                    disabled={qty <= 0}
                    onClick={() => onQuantityChange(variant.id, Math.max(0, qty - 1))}
                    style={{ border: 'none', borderRadius: 0, width: 32, height: 32 }}
                  />
                  <InputNumber
                    size="small"
                    min={0}
                    value={qty}
                    onChange={(val) => onQuantityChange(variant.id, val || 0)}
                    controls={false}
                    style={{ width: 50, textAlign: 'center', border: 'none', borderLeft: '1px solid #d9d9d9', borderRight: '1px solid #d9d9d9', borderRadius: 0 }}
                  />
                  <Button
                    size="small"
                    icon={<PlusOutlined />}
                    onClick={() => onQuantityChange(variant.id, qty + 1)}
                    style={{ border: 'none', borderRadius: 0, width: 32, height: 32 }}
                    type={qty === 0 ? 'primary' : 'default'}
                  />
                </div>
                {inCart && (
                  <Checkbox
                    checked={isFreeGift}
                    onChange={(e) => onFreeGiftToggle(variant.id, e.target.checked)}
                    style={{ fontSize: 12 }}
                  >
                    {t('orders.freeGift')}
                  </Checkbox>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </Card>
  );
}
