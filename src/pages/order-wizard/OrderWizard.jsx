import { useState, useEffect, useCallback } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Form, Steps, Button, Space, Modal, Card, message, Spin, Typography } from 'antd';
import {
  ArrowLeftOutlined, UserOutlined, ShoppingCartOutlined, CreditCardOutlined, EnvironmentOutlined,
} from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { salesOrdersApi } from '../../api/salesOrders';
import { branchesApi } from '../../api/branches';
import { getErrorMessage } from '../../utils/apiHelpers';
import { CURRENCY } from '../../utils/constants';
import { useAuth } from '../../context/AuthContext';
import { hasPermission } from '../../utils/permissions';
import { useNavigationGuard } from '../../context/NavigationGuardContext';
import PageHeader from '../../components/common/PageHeader';
import ProductCatalogueStage from '../../components/order/ProductCatalogueStage';
import CustomerStage from './CustomerStage';
import PaymentStage from './PaymentStage';
import dayjs from 'dayjs';

const { Title } = Typography;

/**
 * OrderWizard — multi-stage purchase order creation / editing.
 *
 * Stage 0: Customer & Delivery
 * Stage 1: Product Catalogue (pick items)
 * Stage 2: Payment & Discounts (customer_purchase only, skipped for branch_purchase)
 */
export default function OrderWizard() {
  const { t } = useTranslation();
  const { id: orderId } = useParams();
  const [searchParams] = useSearchParams();
  const isEditMode = !!orderId;
  const navigate = useNavigate();
  const { user } = useAuth();
  const canViewBranchPricing = hasPermission(user, 'orders.branch_pricing');

  const [form] = Form.useForm();
  const [stage, setStage] = useState(0);
  const [cart, setCart] = useState(new Map());
  const [submitting, setSubmitting] = useState(false);
  const [initialLoading, setInitialLoading] = useState(false);
  const [loadedOrder, setLoadedOrder] = useState(null);
  const [isDirty, setIsDirty] = useState(false);
  const [walkinPrefill, setWalkinPrefill] = useState(null);
  const [branchData, setBranchData] = useState(null);
  const [catalogueProducts, setCatalogueProducts] = useState([]);
  const [selectedCustomerData, setSelectedCustomerData] = useState(null);

  const watchedOrderType = Form.useWatch('order_type', form);
  const isBranchPurchase = watchedOrderType === 'branch_purchase';

  // Track dirty state
  const markDirty = () => { if (!isDirty) setIsDirty(true); };

  // Navigation guard — browser tab close/refresh
  useEffect(() => {
    const handleBeforeUnload = (e) => {
      if (isDirty) { e.preventDefault(); e.returnValue = ''; }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDirty]);

  // Navigation guard — in-app navigation (sidebar clicks etc.)
  const { setGuard, clearGuard } = useNavigationGuard();

  useEffect(() => {
    if (isDirty) {
      setGuard(() => new Promise((resolve) => {
        Modal.confirm({
          title: t('orders.unsavedChangesTitle'),
          content: t('orders.unsavedChangesContent'),
          okText: t('common.yes'),
          cancelText: t('common.cancel'),
          onOk: () => resolve(true),
          onCancel: () => resolve(false),
        });
      }));
    } else {
      clearGuard();
    }
    return () => clearGuard();
  }, [isDirty, setGuard, clearGuard, t]);

  const handleNavigateAway = useCallback(() => {
    if (isDirty) {
      Modal.confirm({
        title: t('orders.unsavedChangesTitle'),
        content: t('orders.unsavedChangesContent'),
        okText: t('common.yes'),
        cancelText: t('common.cancel'),
        onOk: () => navigate('/orders'),
      });
    } else {
      navigate('/orders');
    }
  }, [isDirty, navigate, t]);

  // Load branch data for delivery auto-fill
  useEffect(() => {
    const branchId = localStorage.getItem('az_branch_selected_branch_id');
    if (branchId) {
      branchesApi.getBranch(branchId).then((res) => {
        setBranchData(res.data || res);
      }).catch(() => {});
    }
  }, []);

  // Check for walk-in prefill data (from walkin modal → "+ Create new purchase order")
  useEffect(() => {
    if (isEditMode) return;
    const walkinParam = searchParams.get('walkin');
    if (walkinParam === 'true') {
      try {
        const raw = sessionStorage.getItem('walkin_prefill');
        if (raw) {
          const walkinData = JSON.parse(raw);
          sessionStorage.removeItem('walkin_prefill');
          // Pre-fill walk-in section and open it, pre-fill customer create section
          form.setFieldsValue({
            walkin_sales_channel_id: walkinData.sales_channel_id,
            walkin_salesman_id: walkinData.salesman_id,
            walkin_test_drive_product_id: walkinData.test_drive_product_id,
            walkin_notes: walkinData.notes,
          });
          // Pass to CustomerStage via state prop
          setWalkinPrefill(walkinData);
        }
      } catch { /* ignore */ }
    }
  }, [isEditMode, searchParams, form]);

  // Load existing order for edit mode
  useEffect(() => {
    if (!isEditMode) return;
    const load = async () => {
      setInitialLoading(true);
      try {
        const res = await salesOrdersApi.getSalesOrder(orderId);
        const order = res.data;
        setLoadedOrder(order);

        // Populate form
        form.setFieldsValue({
          order_type: order.order_type,
          customer_id: order.customer_id,
          is_self_pickup: order.is_self_pickup,
          delivery_to: order.delivery_to || 'branch_address',
          delivery_address: order.delivery_address,
          delivery_postcode: order.delivery_postcode,
          delivery_city: order.delivery_city,
          delivery_state: order.delivery_state,
          delivery_latitude: order.delivery_gps_lat,
          delivery_longitude: order.delivery_gps_lng,
          preferred_delivery_date: order.preferred_delivery_date ? dayjs(order.preferred_delivery_date) : null,
          preferred_delivery_time_slot: order.preferred_delivery_time_slot,
          delivery_remarks: order.delivery_remarks,
          is_cod: order.is_cod,
          cod_amount: order.cod_amount,
          requires_loan_application: order.requires_loan_application,
          discount_voucher_amount: order.discount_voucher_amount,
          customer_deposit_amount: order.customer_deposit_amount,
          deposit_handling: order.deposit_handling,
          notes: order.notes,
        });

        // Populate cart from existing items
        const cartMap = new Map();
        for (const item of (order.items || [])) {
          cartMap.set(item.product_variant_id, {
            quantity: item.quantity,
            isFreeGift: item.is_free_gift || false,
          });
        }
        setCart(cartMap);
      } catch (err) {
        message.error(getErrorMessage(err, t('orders.loadOneFailed')));
        navigate('/orders');
      } finally {
        setInitialLoading(false);
      }
    };
    load();
  }, [orderId, isEditMode, form, navigate, t]);

  // Calculate grand total from cart
  const calcGrandTotal = useCallback(() => {
    // This is a rough client-side estimate; actual total is calculated server-side
    // For now just sum quantities * prices — the product data is in the catalogue component
    return 0; // Will be calculated from CartSidePanel's internal state
  }, []);

  // Submit handler
  const handleSubmit = async () => {
    try {
      const values = form.getFieldsValue(true);

      // Build items from cart
      const items = [];
      for (const [variantId, cartItem] of cart.entries()) {
        if (cartItem.quantity <= 0) continue;
        items.push({
          product_variant_id: variantId,
          quantity: cartItem.quantity,
          is_free_gift: cartItem.isFreeGift || false,
        });
      }

      if (items.length === 0) {
        message.error(t('orders.noItemsAdded'));
        setStage(1);
        return;
      }

      // Validate delivery for non-self-pickup
      if (!values.is_self_pickup) {
        if (!values.delivery_address) {
          message.error(t('orders.deliveryAddress') + ' is required');
          setStage(0);
          return;
        }
      }

      // COD validation
      if (values.is_cod && (!values.cod_amount || values.cod_amount <= 0)) {
        message.error('COD amount is required');
        return;
      }

      const payload = {
        order_type: values.order_type,
        customer_id: values.customer_id,
        is_self_pickup: values.is_self_pickup || false,
        delivery_address: values.delivery_address || null,
        delivery_gps_lat: values.delivery_latitude ? Number(values.delivery_latitude) : null,
        delivery_gps_lng: values.delivery_longitude ? Number(values.delivery_longitude) : null,
        delivery_postcode: values.delivery_postcode || null,
        delivery_city: values.delivery_city || null,
        delivery_state: values.delivery_state || null,
        delivery_to: values.delivery_to || null,
        preferred_delivery_date: values.preferred_delivery_date ? values.preferred_delivery_date.format('YYYY-MM-DD') : null,
        preferred_delivery_time_slot: values.preferred_delivery_time_slot || null,
        delivery_remarks: values.delivery_remarks || null,
        is_cod: isBranchPurchase ? false : (values.is_cod || false),
        cod_amount: (!isBranchPurchase && values.is_cod) ? values.cod_amount : null,
        requires_loan_application: isBranchPurchase ? false : (values.requires_loan_application || false),
        discount_voucher_amount: values.discount_voucher_amount || null,
        customer_deposit_amount: values.customer_deposit_amount || null,
        deposit_handling: values.deposit_handling || null,
        notes: values.notes || null,
        items,
      };

      setSubmitting(true);
      if (isEditMode) {
        await salesOrdersApi.updateSalesOrder(orderId, payload);
        message.success(t('orders.updateSuccess'));
      } else {
        await salesOrdersApi.createSalesOrder(payload);
        message.success(t('orders.createSuccess'));
      }
      setIsDirty(false);
      navigate('/orders');
    } catch (err) {
      message.error(getErrorMessage(err, t('orders.createFailed')));
    } finally {
      setSubmitting(false);
    }
  };

  // Stage navigation
  const goToStage = (s) => {
    markDirty();
    setStage(s);
  };

  // Always 3 stages: Customer → Items → Delivery (& Payment for customer_purchase)
  const stageItems = [
    { title: t('orders.selectCustomerStage'), icon: <UserOutlined /> },
    { title: t('orders.selectItemsStage'), icon: <ShoppingCartOutlined /> },
    { title: isBranchPurchase ? t('orders.deliveryTo') : t('orders.paymentStage'), icon: isBranchPurchase ? <EnvironmentOutlined /> : <CreditCardOutlined /> },
  ];

  // Cart panel always goes to stage 3
  const cartConfirmLabel = `${isBranchPurchase ? t('orders.deliveryTo') : t('orders.paymentStage')} →`;

  const handleCartConfirm = () => {
    if (cart.size === 0) {
      message.error(t('orders.noItemsAdded'));
      return;
    }
    goToStage(2);
  };

  if (initialLoading) {
    return <div style={{ textAlign: 'center', padding: 80 }}><Spin size="large" /></div>;
  }

  return (
    <div>
      <PageHeader
        title={
          <Space>
            <ArrowLeftOutlined onClick={handleNavigateAway} style={{ cursor: 'pointer' }} />
            <span>{isEditMode ? t('orders.editOrder') : t('orders.createPurchaseOrder')}</span>
          </Space>
        }
      />

      {/* Stage stepper */}
      <Card style={{ marginBottom: 16 }}>
        <Steps
          current={stage}
          items={stageItems.map((item, idx) => ({
            ...item,
            status: idx < stage ? 'finish' : idx === stage ? 'process' : 'wait',
            disabled: idx > stage,
          }))}
          size="small"
          onChange={(s) => {
            if (s < stage) goToStage(s);
          }}
        />
      </Card>

      <Form form={form} layout="vertical" onValuesChange={markDirty}>
        {/* Stage 0: Customer & Delivery */}
        {stage === 0 && (
          <div>
            <CustomerStage
              form={form}
              user={user}
              isEditMode={isEditMode}
              initialData={loadedOrder}
              walkinPrefill={walkinPrefill}
              onCustomerChange={setSelectedCustomerData}
              onNext={() => goToStage(1)}
            />
          </div>
        )}

        {/* Stage 1: Product Catalogue */}
        {stage === 1 && (
          <div>
            <div style={{ marginBottom: 12 }}>
              <Button icon={<ArrowLeftOutlined />} onClick={() => goToStage(0)}>
                {t('common.back')}
              </Button>
            </div>
            <ProductCatalogueStage
              cart={cart}
              onCartChange={(newCart) => { setCart(newCart); markDirty(); }}
              onProductsLoaded={setCatalogueProducts}
              showBranchPricing={canViewBranchPricing}
              isBranchPurchase={isBranchPurchase}
              repairItemsOnly={false}
              confirmLabel={cartConfirmLabel}
              confirmLoading={submitting}
              onConfirm={handleCartConfirm}
            />
          </div>
        )}

        {/* Stage 2: Delivery + Payment */}
        {stage === 2 && (
          <PaymentStage
            form={form}
            cart={cart}
            products={catalogueProducts}
            isBranchPurchase={isBranchPurchase}
            selectedBranchData={branchData}
            selectedCustomerData={selectedCustomerData}
            onBack={() => goToStage(1)}
            onSubmit={handleSubmit}
            submitting={submitting}
          />
        )}
      </Form>
    </div>
  );
}
