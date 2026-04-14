import { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  Card, Form, Input, Select, Switch, Button, Space, Table, InputNumber,
  DatePicker, message, Divider, Row, Col, Tag, Typography, Spin, Tooltip,
} from 'antd';
import { ArrowLeftOutlined, PlusOutlined, DeleteOutlined, EnvironmentOutlined, SearchOutlined } from '@ant-design/icons';
import { MapContainer, TileLayer, Marker, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { salesOrdersApi } from '../api/salesOrders';
import { customersApi } from '../api/customers_v2';
import { branchesApi } from '../api/branches';
import { productsApi } from '../api/products';
import { pricingApi } from '../api/pricing';
import { loanApplicationsApi } from '../api/loanApplications';
import { searchPlaces, getPlaceDetails } from '../api/places';
import AddressPicker from '../components/common/AddressPicker';
import { MALAYSIAN_STATES, normalizeMalaysianState } from '../constants/malaysianStates';
import { getErrorMessage } from '../utils/apiHelpers';
import PageHeader from '../components/common/PageHeader';
import { CURRENCY } from '../utils/constants';
import { useAuth } from '../context/AuthContext';
import { hasPermission } from '../utils/permissions';
import { useTranslation } from 'react-i18next';
import dayjs from 'dayjs';

const { Text, Title } = Typography;

const fmt = (v) => Number(v || 0).toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const labelStyle = { color: '#8c8c8c', fontSize: 12, marginBottom: 2, textTransform: 'uppercase', letterSpacing: '0.5px' };
const requiredMark = <span style={{ color: '#ff4d4f', marginLeft: 2 }}>*</span>;

const CUSTOMER_PAGE_SIZE = 20;

// Default center: Malaysia
const DEFAULT_CENTER = [3.139, 101.6869];
const DEFAULT_ZOOM = 12;

// Fix leaflet default marker icon
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon-2x.png',
  iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png',
});

// Component to recenter map when coords change
function MapRecenter({ lat, lng }) {
  const map = useMap();
  useEffect(() => {
    if (lat && lng) {
      map.setView([lat, lng], 16);
    }
  }, [lat, lng, map]);
  return null;
}

export default function SalesOrderFormPage() {
  const { t } = useTranslation();
  const { id: orderId } = useParams();
  const [searchParams] = useSearchParams();
  const isEditMode = !!orderId;
  const navigate = useNavigate();
  const { user } = useAuth();
  // Whether the current user is allowed to create branch_purchase orders.
  // Without this permission the order_type is locked to customer_purchase.
  const canCreateBranchPurchase = hasPermission(user, 'orders.create_branch_purchase');
  const [form] = Form.useForm();
  const [submitting, setSubmitting] = useState(false);
  const [initialLoading, setInitialLoading] = useState(false);
  const [orderLoaded, setOrderLoaded] = useState(false);
  const [isInvoiced, setIsInvoiced] = useState(false);
  const [loadedOrder, setLoadedOrder] = useState(null);
  const [branches, setBranches] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [customerPage, setCustomerPage] = useState(1);
  const [customerHasMore, setCustomerHasMore] = useState(true);
  const [customerLoading, setCustomerLoading] = useState(false);
  const [customerSearch, setCustomerSearch] = useState('');
  const customerSearchTimer = useRef(null);
  const [variantOptions, setVariantOptions] = useState([]);
  const [variantMap, setVariantMap] = useState({}); // { [id]: { product_name, variant_name, sku_code, default_price } }
  const variantMapRef = useRef({});
  useEffect(() => { variantMapRef.current = variantMap; }, [variantMap]);
  const [variantLoading, setVariantLoading] = useState(false);
  const [variantHasMore, setVariantHasMore] = useState(true);
  const [variantSearch, setVariantSearch] = useState('');
  const variantPageRef = useRef(1);
  const variantSearchTimer = useRef(null);
  const [items, setItems] = useState([]);
  const [isSelfPickup, setIsSelfPickup] = useState(false);
  const [requiresLoan, setRequiresLoan] = useState(false);
  const [isCod, setIsCod] = useState(false);
  // True while we're waiting for the URL `?variantId=...` to be auto-added (Create-SO-from-product flow)
  const [loadingInitialVariant, setLoadingInitialVariant] = useState(false);

  const [branchCustomerIds, setBranchCustomerIds] = useState(new Set());
  const [itemKeyCounter, setItemKeyCounter] = useState(0);

  // Delivery location state
  const [deliveryLat, setDeliveryLat] = useState(null);
  const [deliveryLng, setDeliveryLng] = useState(null);

  // Places autocomplete state
  const [placeOptions, setPlaceOptions] = useState([]);
  const [placeSearching, setPlaceSearching] = useState(false);
  const placeSearchTimer = useRef(null);

  // Store full customer/branch data for address lookup
  const [selectedBranchData, setSelectedBranchData] = useState(null);
  const [selectedCustomerData, setSelectedCustomerData] = useState(null);

  // Tier pricing: { [variantId]: price } — loaded when customer is selected
  const [tierPriceMap, setTierPriceMap] = useState({});

  // HQ mandated discounts: { [variantId]: { discount_amount, hq_portion, branch_portion } }
  const [hqDiscountMap, setHqDiscountMap] = useState({});

  // Whether loan applications already exist for this order (locks loan fields in edit mode)
  const [hasLoanApps, setHasLoanApps] = useState(false);

  useEffect(() => {
    const init = async () => {
      await fetchBranches();
      fetchVariants({ page: 1, reset: true });
      fetchActiveHqDiscounts();

      // Auto-set branch from selected branch context
      if (!isEditMode) {
        const branchId = localStorage.getItem('az_branch_selected_branch_id');
        // Users without `orders.create_branch_purchase` can only create customer purchase orders.
        // Force the type regardless of any ?type= URL parameter.
        const qType = canCreateBranchPurchase
          ? searchParams.get('type')
          : 'customer_purchase';
        fetchBranchCustomerIds();

        // Set order type and delivery_to FIRST (before handleBranchChange reads them).
        // Default deliver_to is always 'branch_address' — branch staff usually pick up at the branch
        // and only switch to customer_address if the customer requested home delivery.
        if (qType) {
          form.setFieldsValue({ order_type: qType });
        } else if (!canCreateBranchPurchase) {
          form.setFieldsValue({ order_type: 'customer_purchase' });
        }
        form.setFieldsValue({ delivery_to: 'branch_address' });

        if (branchId) {
          form.setFieldsValue({ branch_id: branchId });
          // handleBranchChange will read delivery_to and auto-populate address/GPS
          handleBranchChange(branchId);

          // For branch_purchase, auto-select branch-as-customer after data loads
          if (qType === 'branch_purchase') {
            setTimeout(() => autoSetBranchCustomer(branchId), 500);
          }
        } else {
          fetchCustomers({ page: 1, reset: true });
        }

      // Auto-add variant from URL param (from Product Detail "Create SO" flow)
      const qVariantId = searchParams.get('variantId');
      if (qVariantId) {
        setLoadingInitialVariant(true);
        // Wait for variants to load then add the item
        const waitForVariants = setInterval(() => {
          const meta = variantMapRef.current?.[qVariantId];
          if (meta) {
            clearInterval(waitForVariants);
            const newKey = Date.now();
            setItems(prev => {
              if (prev.some(i => i.product_variant_id === qVariantId)) return prev;
              return [...prev, {
                key: `new-${newKey}`,
                product_variant_id: qVariantId,
                product_name: meta.product_name,
                variant_name: meta.variant_name,
                sku_code: meta.sku_code,
                quantity: 1,
                unit_price: meta.default_price || 0,
                is_free_gift: false,
                hq_mandated_discount_amount: null,
                hq_mandated_discount_hq_portion: null,
                hq_mandated_discount_branch_portion: null,
              }];
            });
            setLoadingInitialVariant(false);
          }
        }, 200);
        // Give up after 5s — also clear the loading state so the user isn't stuck
        setTimeout(() => {
          clearInterval(waitForVariants);
          setLoadingInitialVariant(false);
        }, 5000);
      }
      } else {
        fetchCustomers({ page: 1, reset: true });
        fetchBranchCustomerIds();
      }
    };
    init();
  }, []);

  // Load existing order data in edit mode
  useEffect(() => {
    if (!isEditMode || orderLoaded) return;
    const loadOrder = async () => {
      setInitialLoading(true);
      try {
        const res = await salesOrdersApi.getSalesOrder(orderId);
        const order = res.data;
        setLoadedOrder(order);

        // Allow editing orders that are still in the pre-processing stage:
        // new_order (draft) and pending_branch_approval (awaiting branch approval).
        if (!['new_order', 'pending_branch_approval'].includes(order.status)) {
          message.error(t('orders.noLongerEditable'));
          navigate(`/orders/${orderId}`);
          return;
        }

        // Set form values
        form.setFieldsValue({
          branch_id: order.branch_id,
          order_type: order.order_type,
          customer_id: order.customer_id,
          delivery_to: order.delivery_to || undefined,
          delivery_address: order.delivery_address || '',
          delivery_postcode: order.delivery_postcode || '',
          delivery_city: order.delivery_city || '',
          delivery_state: order.delivery_state || undefined,
          delivery_latitude: order.delivery_gps_lat || null,
          delivery_longitude: order.delivery_gps_lng || null,
          preferred_delivery_date: order.preferred_delivery_date ? dayjs(order.preferred_delivery_date) : null,
          preferred_delivery_time_slot: order.preferred_delivery_time_slot || undefined,
          delivery_remarks: order.delivery_remarks || '',
          discount_voucher_amount: order.discount_voucher_amount || null,
          customer_deposit_amount: order.customer_deposit_amount || null,
          deposit_handling: order.deposit_handling || undefined,
          cod_amount: order.cod_amount || null,
          notes: order.notes || '',
        });

        // Set delivery coordinates
        if (order.delivery_gps_lat && order.delivery_gps_lng) {
          setDeliveryLat(order.delivery_gps_lat);
          setDeliveryLng(order.delivery_gps_lng);
        }

        // Set toggles
        setIsSelfPickup(!!order.is_self_pickup);
        setRequiresLoan(!!order.requires_loan_application);
        setIsInvoiced(!!order.is_invoiced);
        setIsCod(!!order.is_cod);

        // Set branch and customer data
        const branchData = order.branches;
        if (branchData) setSelectedBranchData(branchData);

        const customerData = order.customers;
        if (customerData) {
          setSelectedCustomerData(customerData);
          // Ensure the customer is in the list for the dropdown
          setCustomers(prev => {
            if (prev.find(c => c.id === customerData.id)) return prev;
            return [customerData, ...prev];
          });
          // Load tier pricing
          if (customerData.tier_id) fetchTierPricing(customerData);
        }

        // Load branch customers for filtering
        await fetchCustomers({ branchId: order.branch_id, page: 1, reset: true });

        // Set line items
        const orderItems = (order.items || []).map((item, idx) => {
          const variant = item.product_variants;
          const variantId = item.product_variant_id;

          // Cache variant metadata
          if (variant) {
            setVariantMap(prev => ({
              ...prev,
              [variantId]: {
                product_id: variant.product_id,
                product_name: variant.products?.name || 'Unknown',
                variant_name: variant.variant_name,
                sku_code: variant.sku_code,
                default_price: Number(variant.default_price) || Number(variant.rrp) || 0,
              },
            }));

            // Ensure variant shows up in dropdown
            setVariantOptions(prev => {
              if (prev.find(o => o.value === variantId)) return prev;
              return [...prev, {
                label: `${variant.products?.name || 'Unknown'} — ${variant.variant_name} (${variant.sku_code})`,
                value: variantId,
              }];
            });
          }

          return {
            key: `edit-${idx}`,
            product_variant_id: variantId,
            product_name: variant?.products?.name || '',
            variant_name: variant?.variant_name || '',
            sku_code: variant?.sku_code || '',
            quantity: item.quantity,
            unit_price: Number(item.unit_price),
            is_free_gift: !!item.is_free_gift,
            hq_mandated_discount_amount: item.hq_mandated_discount_amount || null,
            hq_mandated_discount_hq_portion: item.hq_mandated_discount_hq_portion || null,
            hq_mandated_discount_branch_portion: item.hq_mandated_discount_branch_portion || null,
          };
        });
        setItems(orderItems);
        setItemKeyCounter(orderItems.length);
        setOrderLoaded(true);

        // Check if loan applications already exist — if so, lock loan-related fields
        if (order.requires_loan_application) {
          try {
            const loanRes = await loanApplicationsApi.getByOrder(orderId);
            if ((loanRes.data || []).length > 0) {
              setHasLoanApps(true);
            }
          } catch { /* no loan apps or endpoint error — allow editing */ }
        }
      } catch (error) {
        message.error(getErrorMessage(error, t('orders.loadOneFailed')));
        navigate('/orders');
      } finally {
        setInitialLoading(false);
      }
    };
    loadOrder();
  }, [isEditMode, orderId, orderLoaded]);

  const fetchBranchCustomerIds = async () => {
    try {
      const res = await customersApi.getBranchCustomers();
      setBranchCustomerIds(new Set((res.data || []).map(c => c.id)));
    } catch { /* ignore */ }
  };

  // Fetch all currently active HQ-mandated discounts
  const fetchActiveHqDiscounts = async () => {
    try {
      const res = await pricingApi.getProductDiscounts({ status: 'active' });
      const map = {};
      (res.data || []).forEach(d => {
        // Only include if currently within effective date range
        const now = new Date().toISOString().split('T')[0];
        if (d.effective_from <= now && (!d.effective_to || d.effective_to >= now)) {
          map[d.product_variant_id] = {
            discount_amount: Number(d.discount_amount),
            hq_portion: Number(d.hq_portion),
            branch_portion: Number(d.branch_portion),
          };
        }
      });
      setHqDiscountMap(map);
    } catch { /* ignore */ }
  };

  const fetchBranches = async () => {
    try {
      const res = await branchesApi.getBranches({ limit: 100 });
      setBranches(res.data || []);
    } catch { /* ignore */ }
  };

  const fetchCustomers = async ({ branchId, search, page = 1, reset = false } = {}) => {
    try {
      setCustomerLoading(true);
      const params = { page, limit: CUSTOMER_PAGE_SIZE };
      if (search) params.search = search;

      let res;
      if (branchId) {
        res = await customersApi.getCustomersByBranch(branchId, params);
      } else {
        res = await customersApi.getCustomers(params);
      }

      const newData = res.data || [];
      setCustomers(prev => reset ? newData : [...prev, ...newData]);
      setCustomerPage(page);
      setCustomerHasMore(newData.length >= CUSTOMER_PAGE_SIZE);
    } catch { /* ignore */ } finally {
      setCustomerLoading(false);
    }
  };

  const VARIANT_PAGE_SIZE = 20;

  const fetchVariants = async ({ search = '', page = 1, reset = false } = {}) => {
    try {
      setVariantLoading(true);
      const params = { page, limit: VARIANT_PAGE_SIZE, exclude_stock_type: 'non_stock' };
      if (search) params.search = search;

      const res = await productsApi.getVariants(params);
      const data = res.data || [];
      const newOptions = data.map(item => ({
        label: `${item.products?.name || 'Unknown'} — ${item.variant_name} (${item.sku_code})`,
        value: item.id,
      }));

      // Build metadata map. We cache BOTH the customer-facing default_price and the
      // branch-tier selling_price so the SO form can pick the right one based on order_type.
      const meta = {};
      data.forEach(item => {
        meta[item.id] = {
          product_id: item.product_id,
          product_name: item.products?.name || 'Unknown',
          variant_name: item.variant_name,
          sku_code: item.sku_code,
          default_price: Number(item.default_price) || Number(item.rrp) || 0,
          selling_price: Number(item.selling_price) || Number(item.default_price) || Number(item.rrp) || 0,
        };
      });

      if (reset) {
        setVariantOptions(newOptions);
      } else {
        setVariantOptions(prev => {
          const map = new Map(prev.map(o => [o.value, o]));
          newOptions.forEach(o => map.set(o.value, o));
          return Array.from(map.values());
        });
      }
      setVariantMap(prev => ({ ...prev, ...meta }));

      const totalPages = res.pagination?.totalPages || 1;
      setVariantHasMore(page < totalPages);
      variantPageRef.current = page;
    } catch { /* ignore */ } finally {
      setVariantLoading(false);
    }
  };

  const handleVariantSearch = (value) => {
    setVariantSearch(value);
    if (variantSearchTimer.current) clearTimeout(variantSearchTimer.current);
    variantSearchTimer.current = setTimeout(() => {
      fetchVariants({ search: value, page: 1, reset: true });
    }, 300);
  };

  const handleVariantScroll = (e) => {
    const { scrollTop, scrollHeight, clientHeight } = e.target;
    if (scrollTop + clientHeight >= scrollHeight - 20 && !variantLoading && variantHasMore) {
      fetchVariants({ search: variantSearch, page: variantPageRef.current + 1, reset: false });
    }
  };

  // Reset variant list to full when dropdown opens
  const handleVariantDropdownOpen = (open) => {
    if (open && variantSearch) {
      setVariantSearch('');
      fetchVariants({ search: '', page: 1, reset: true });
    }
  };

  const handleBranchChange = async (branchId) => {
    form.setFieldsValue({ customer_id: undefined });
    setCustomerSearch('');
    setSelectedCustomerData(null);
    fetchCustomers({ branchId, page: 1, reset: true });

    // Resolve the branch data freshly — never rely on the closure-stale `selectedBranchData`,
    // because this function is often called BEFORE that state has had time to update.
    let branchData = branches.find(b => b.id === branchId) || null;
    if (!branchData) {
      try {
        const res = await branchesApi.getBranch(branchId);
        branchData = res.data || null;
      } catch { branchData = null; }
    }
    setSelectedBranchData(branchData);

    const orderType = form.getFieldValue('order_type');
    if (orderType === 'branch_purchase') {
      autoSetBranchCustomer(branchId);
    }

    // Auto-populate delivery if deliver_to is already set
    const deliverTo = form.getFieldValue('delivery_to');
    if (deliverTo === 'branch_address' && branchData) {
      autoPopulateAddress('branch_address', branchData, selectedCustomerData);
    }
  };

  const handleCustomerSearch = (value) => {
    setCustomerSearch(value);
    if (customerSearchTimer.current) clearTimeout(customerSearchTimer.current);
    customerSearchTimer.current = setTimeout(() => {
      const branchId = form.getFieldValue('branch_id');
      fetchCustomers({ branchId, search: value, page: 1, reset: true });
    }, 300);
  };

  const handleCustomerScroll = (e) => {
    const { target } = e;
    if (target.scrollTop + target.offsetHeight >= target.scrollHeight - 20) {
      if (!customerLoading && customerHasMore) {
        const branchId = form.getFieldValue('branch_id');
        fetchCustomers({ branchId, search: customerSearch, page: customerPage + 1, reset: false });
      }
    }
  };

  const handleOrderTypeChange = (type) => {
    const branchId = form.getFieldValue('branch_id');
    const currentCustomerId = form.getFieldValue('customer_id');

    if (type === 'branch_purchase') {
      if (currentCustomerId && !branchCustomerIds.has(currentCustomerId)) {
        form.setFieldsValue({ customer_id: undefined });
        setSelectedCustomerData(null);
      }
      if (branchId) autoSetBranchCustomer(branchId);
      // Auto-set deliver_to to branch_address
      form.setFieldsValue({ delivery_to: 'branch_address' });
      if (selectedBranchData) {
        autoPopulateAddress('branch_address', selectedBranchData, selectedCustomerData);
      }
      // Clear loan, voucher, COD, and HQ discounts — not applicable for branch purchase
      setRequiresLoan(false);
      setIsCod(false);
      form.setFieldsValue({ discount_voucher_amount: null, customer_deposit_amount: null, deposit_handling: undefined, cod_amount: null });
      setItems(prev => prev.map(item => ({
        ...item,
        hq_mandated_discount_amount: null,
        hq_mandated_discount_hq_portion: null,
        hq_mandated_discount_branch_portion: null,
      })));
    } else {
      const wasBranchCustomer = currentCustomerId && branchCustomerIds.has(currentCustomerId);
      if (wasBranchCustomer) {
        form.setFieldsValue({ customer_id: undefined });
        setSelectedCustomerData(null);
        // Drop the branch tier pricing cache so subsequent variant adds don't pick up stale tier prices,
        // and reprice all existing line items to their customer-facing default_price.
        // If the user later picks a wholesale customer with a tier, fetchTierPricing will reprice again.
        setTierPriceMap({});
        repriceItems({}, null);
      }
      // Default deliver_to to branch_address for customer purchase — branches typically
      // hand the bike over at the shop unless the customer asked for delivery.
      form.setFieldsValue({ delivery_to: 'branch_address' });
      if (selectedBranchData) {
        autoPopulateAddress('branch_address', selectedBranchData, selectedCustomerData);
      }
      // Re-apply HQ discounts for customer purchase
      setItems(prev => prev.map(item => {
        if (!item.product_variant_id || item.is_free_gift) return item;
        const discount = hqDiscountMap[item.product_variant_id];
        return {
          ...item,
          hq_mandated_discount_amount: discount?.discount_amount || null,
          hq_mandated_discount_hq_portion: discount?.hq_portion || null,
          hq_mandated_discount_branch_portion: discount?.branch_portion || null,
        };
      }));
    }
  };

  // Fetch tier pricing for a customer, cache it, and re-price existing items.
  //
  // The branch portal does not have a dedicated /pricing/tiers endpoint — the catalogue
  // endpoint already resolves each variant's branch-tier `selling_price` because it knows
  // the current branch's tier_id. So when the selected customer has a tier_id (i.e. the
  // branch-as-customer for a branch_purchase order), we just lift `selling_price` straight
  // out of the variant cache instead of making another network call.
  const fetchTierPricing = async (customerData) => {
    const tierId = customerData?.tier_id;
    let newTierMap = {};

    if (tierId) {
      const cache = variantMapRef.current || {};
      Object.entries(cache).forEach(([variantId, meta]) => {
        if (meta?.selling_price != null) {
          newTierMap[variantId] = Number(meta.selling_price);
        }
      });
    }

    setTierPriceMap(newTierMap);
    repriceItems(newTierMap, customerData);
  };

  // Re-price all existing line items based on new tier map
  const repriceItems = async (newTierMap, customerData) => {
    setItems(prev => {
      if (prev.length === 0) return prev;
      return prev.map(item => {
        if (!item.product_variant_id || item.is_free_gift) return item;
        // Use tier price if available
        const tierPrice = newTierMap[item.product_variant_id];
        if (tierPrice !== undefined) {
          return { ...item, unit_price: tierPrice };
        }
        // Use cached default_price (already fetched when variant was first selected)
        const cached = variantMap[item.product_variant_id]?.default_price;
        if (cached) {
          return { ...item, unit_price: cached };
        }
        return item;
      });
    });

    // For any items without cached default_price, fetch individually
    const currentItems = items.filter(i => i.product_variant_id && !i.is_free_gift);
    for (const item of currentItems) {
      if (newTierMap[item.product_variant_id] !== undefined) continue;
      if (variantMap[item.product_variant_id]?.default_price) continue;

      const productId = variantMap[item.product_variant_id]?.product_id;
      if (!productId) continue;
      try {
        const res = await productsApi.getProduct(productId);
        // Branch catalogue returns `variants` (camelCase fields), not `product_variants` (snake_case)
        const variant = (res.data?.variants || res.data?.product_variants || []).find(v => v.id === item.product_variant_id);
        if (variant) {
          const price = Number(variant.defaultPrice) || Number(variant.default_price) || Number(variant.rrp) || 0;
          setVariantMap(pm => ({
            ...pm,
            [item.product_variant_id]: { ...pm[item.product_variant_id], default_price: price },
          }));
          setItems(pi => pi.map(i =>
            i.key === item.key && !i.is_free_gift ? { ...i, unit_price: price } : i
          ));
        }
      } catch { /* ignore */ }
    }
  };

  const handleCustomerChange = async (customerId) => {
    if (!customerId) {
      setSelectedCustomerData(null);
      setTierPriceMap({});
      return;
    }

    const populateForCustomer = (customerData) => {
      const deliverTo = form.getFieldValue('delivery_to');
      if (deliverTo === 'customer_address') {
        autoPopulateAddress('customer_address', selectedBranchData, customerData);
      } else if (!deliverTo) {
        // Default deliver_to is branch_address (pick-up at the shop).
        form.setFieldsValue({ delivery_to: 'branch_address' });
        autoPopulateAddress('branch_address', selectedBranchData, customerData);
      }
    };

    // Find in loaded list first
    const found = customers.find(c => c.id === customerId);
    if (found) {
      setSelectedCustomerData(found);
      populateForCustomer(found);
      fetchTierPricing(found);
      return;
    }
    // Fetch full customer data
    try {
      const res = await customersApi.getCustomer(customerId);
      setSelectedCustomerData(res.data);
      populateForCustomer(res.data);
      fetchTierPricing(res.data);
    } catch {
      setSelectedCustomerData(null);
      setTierPriceMap({});
    }
  };

  const autoSetBranchCustomer = async (branchId) => {
    try {
      const res = await customersApi.getBranchCustomers();
      const branchCustomer = (res.data || []).find(c => c.linked_branch_id === branchId);
      if (branchCustomer) {
        form.setFieldsValue({ customer_id: branchCustomer.id });
        setSelectedCustomerData(branchCustomer);
        setCustomers(prev => {
          if (prev.find(c => c.id === branchCustomer.id)) return prev;
          return [...prev, branchCustomer];
        });
        fetchTierPricing(branchCustomer);
      }
    } catch { /* ignore */ }
  };

  // Auto-populate delivery address from branch or customer
  const autoPopulateAddress = (deliverTo, branchData, customerData) => {
    if (deliverTo === 'branch_address' && branchData) {
      form.setFieldsValue({
        delivery_address: branchData.address || '',
        delivery_postcode: branchData.postcode || '',
        delivery_city: branchData.city || '',
        delivery_state: normalizeMalaysianState(branchData.state) || undefined,
      });
      if (branchData.gps_lat && branchData.gps_lng) {
        setDeliveryLat(branchData.gps_lat);
        setDeliveryLng(branchData.gps_lng);
        form.setFieldsValue({
          delivery_latitude: branchData.gps_lat,
          delivery_longitude: branchData.gps_lng,
        });
      }
    } else if (deliverTo === 'customer_address' && customerData) {
      form.setFieldsValue({
        delivery_address: customerData.address || '',
        delivery_postcode: customerData.address_postcode || '',
        delivery_city: customerData.address_city || '',
        delivery_state: normalizeMalaysianState(customerData.address_state) || undefined,
      });
      if (customerData.address_gps_lat && customerData.address_gps_lng) {
        setDeliveryLat(customerData.address_gps_lat);
        setDeliveryLng(customerData.address_gps_lng);
        form.setFieldsValue({
          delivery_latitude: customerData.address_gps_lat,
          delivery_longitude: customerData.address_gps_lng,
        });
      }
    }
  };

  const handleDeliverToChange = (value) => {
    if (!value) {
      form.setFieldsValue({ delivery_address: '', delivery_postcode: '', delivery_city: '', delivery_state: undefined, delivery_latitude: null, delivery_longitude: null });
      setDeliveryLat(null);
      setDeliveryLng(null);
      return;
    }
    autoPopulateAddress(value, selectedBranchData, selectedCustomerData);
  };

  // Google Places autocomplete
  const handlePlaceSearch = (value) => {
    if (placeSearchTimer.current) clearTimeout(placeSearchTimer.current);
    if (!value || value.length < 2) {
      setPlaceOptions([]);
      return;
    }
    setPlaceSearching(true);
    placeSearchTimer.current = setTimeout(async () => {
      try {
        const res = await searchPlaces(value);
        setPlaceOptions((res.data || []).map(s => ({
          value: s.place_id,
          label: s.description,
        })));
      } catch {
        setPlaceOptions([]);
      } finally {
        setPlaceSearching(false);
      }
    }, 400);
  };

  const handlePlaceSelect = async (placeId) => {
    try {
      const res = await getPlaceDetails(placeId);
      const place = res.data || {};
      form.setFieldsValue({
        delivery_address: place.address,
        delivery_latitude: place.latitude,
        delivery_longitude: place.longitude,
      });
      setDeliveryLat(place.latitude);
      setDeliveryLng(place.longitude);
      setPlaceOptions([]);
    } catch (error) {
      message.error(getErrorMessage(error, t('orders.placeDetailsFailed')));
    }
  };

  const handleAddItem = () => {
    const newKey = itemKeyCounter + 1;
    setItemKeyCounter(newKey);
    setItems(prev => [...prev, {
      key: `new-${newKey}`,
      product_variant_id: null,
      product_name: '',
      variant_name: '',
      sku_code: '',
      quantity: 1,
      unit_price: 0,
      is_free_gift: false,
      hq_mandated_discount_amount: null,
      hq_mandated_discount_hq_portion: null,
      hq_mandated_discount_branch_portion: null,
    }]);
  };

  const handleRemoveItem = (key) => {
    setItems(prev => prev.filter(i => i.key !== key));
  };

  const resolveVariantPrice = async (variantId) => {
    // 1. Tier price from cached tier pricing (populated by fetchTierPricing)
    if (tierPriceMap[variantId] !== undefined) return tierPriceMap[variantId];

    // 2. If the selected customer has a tier_id (e.g. branch_purchase / wholesale customer)
    //    use the cached `selling_price` from the variant catalogue — that field is already
    //    resolved server-side against this branch's tier_id.
    if (selectedCustomerData?.tier_id) {
      const cachedTier = variantMap[variantId]?.selling_price;
      if (cachedTier != null) return Number(cachedTier);
    }

    // 3. Cached default price from variant list (customer-facing default)
    const cached = variantMap[variantId]?.default_price;
    if (cached) return cached;

    // 4. Fetch default_price from the product detail as final fallback
    const productId = variantMap[variantId]?.product_id;
    if (productId) {
      try {
        const res = await productsApi.getProduct(productId);
        const product = res.data;
        // Branch catalogue returns `variants` with camelCase fields
        const variant = (product?.variants || product?.product_variants || []).find(v => v.id === variantId);
        if (variant) {
          const price = Number(variant.defaultPrice) || Number(variant.default_price) || Number(variant.rrp) || 0;
          // Cache it for next time
          setVariantMap(prev => ({
            ...prev,
            [variantId]: { ...prev[variantId], default_price: price },
          }));
          return price;
        }
      } catch { /* ignore */ }
    }

    return 0;
  };

  const updateItem = async (key, field, value) => {
    if (field === 'product_variant_id') {
      const meta = variantMap[value];
      const price = await resolveVariantPrice(value);

      // Snapshot HQ discount (only for customer_purchase)
      const orderType = form.getFieldValue('order_type');
      const discount = (orderType === 'customer_purchase' && value) ? hqDiscountMap[value] : null;

      setItems(prev => prev.map(item => {
        if (item.key !== key) return item;
        return {
          ...item,
          product_variant_id: value,
          product_name: meta?.product_name || '',
          variant_name: meta?.variant_name || '',
          sku_code: meta?.sku_code || '',
          unit_price: item.is_free_gift ? 0 : price,
          hq_mandated_discount_amount: discount?.discount_amount || null,
          hq_mandated_discount_hq_portion: discount?.hq_portion || null,
          hq_mandated_discount_branch_portion: discount?.branch_portion || null,
        };
      }));
      return;
    }

    setItems(prev => prev.map(item => {
      if (item.key !== key) return item;
      const updated = { ...item, [field]: value };

      if (field === 'is_free_gift' && value) {
        updated.unit_price = 0;
      }

      return updated;
    }));
  };

  const handleSubmit = async () => {
    try {
      const values = await form.validateFields();

      // Line items validation
      if (items.length === 0) {
        message.error(t('orders.atLeastOneItem'));
        return;
      }
      const emptyVariants = items.filter(i => !i.product_variant_id);
      if (emptyVariants.length > 0) {
        message.error(t('orders.lineItemVariantMissing', { n: items.indexOf(emptyVariants[0]) + 1 }));
        return;
      }
      const zeroPrice = items.filter(i => !i.is_free_gift && (!i.unit_price || i.unit_price <= 0));
      if (zeroPrice.length > 0) {
        message.error(t('orders.lineItemPriceMissing', { n: items.indexOf(zeroPrice[0]) + 1 }));
        return;
      }

      // Delivery validation (not self pickup)
      if (!isSelfPickup) {
        if (!values.delivery_to) {
          message.error(t('orders.selectDeliveryDestination'));
          return;
        }
        if (!values.delivery_address) {
          message.error(t('orders.enterDeliveryAddress'));
          return;
        }
        if (!values.delivery_latitude || !values.delivery_longitude) {
          message.error(t('orders.deliveryCoordsRequired'));
          return;
        }
        if (values.delivery_postcode && !/^\d{5}$/.test(values.delivery_postcode)) {
          message.error('Delivery postcode must be 5 digits');
          return;
        }
      }

      // COD validation
      if (watchedOrderType !== 'branch_purchase' && isCod) {
        if (!values.cod_amount || values.cod_amount <= 0) {
          message.error('COD amount must be greater than 0');
          return;
        }
      }

      // Loan validation
      if (requiresLoan) {
        if (!values.customer_deposit_amount || values.customer_deposit_amount <= 0) {
          message.error(t('orders.depositAmountRequired'));
          return;
        }
        if (!values.deposit_handling) {
          message.error(t('orders.selectDepositHandling'));
          return;
        }
      }

      setSubmitting(true);
      const { delivery_latitude, delivery_longitude, ...restValues } = values;
      const payload = {
        ...restValues,
        is_self_pickup: isSelfPickup,
        requires_loan_application: watchedOrderType === 'branch_purchase' ? false : requiresLoan,
        delivery_gps_lat: delivery_latitude || null,
        delivery_gps_lng: delivery_longitude || null,
        delivery_postcode: values.delivery_postcode || null,
        delivery_city: values.delivery_city || null,
        delivery_state: values.delivery_state || null,
        is_cod: watchedOrderType === 'branch_purchase' ? false : isCod,
        cod_amount: (watchedOrderType !== 'branch_purchase' && isCod) ? values.cod_amount : null,
        preferred_delivery_date: values.preferred_delivery_date?.format('YYYY-MM-DD') || null,
        items: items.map(({ product_variant_id, quantity, unit_price, is_free_gift,
          hq_mandated_discount_amount, hq_mandated_discount_hq_portion, hq_mandated_discount_branch_portion }) => ({
          product_variant_id, quantity, unit_price, is_free_gift,
          hq_mandated_discount_amount: hq_mandated_discount_amount || null,
          hq_mandated_discount_hq_portion: hq_mandated_discount_hq_portion || null,
          hq_mandated_discount_branch_portion: hq_mandated_discount_branch_portion || null,
        })),
      };

      if (isEditMode) {
        await salesOrdersApi.updateSalesOrder(orderId, payload);
        message.success(t('orders.orderUpdated'));
        navigate(`/orders/${orderId}`);
      } else {
        const res = await salesOrdersApi.createSalesOrder(payload);
        message.success(t('orders.orderCreatedWithRef', { ref: res.data.order_ref }));
        navigate(`/orders/${res.data.id}`);
      }
    } catch (error) {
      if (error.errorFields) {
        const firstField = error.errorFields[0]?.errors?.[0] || t('orders.fillAllRequired');
        message.error(firstField);
        return;
      }
      message.error(getErrorMessage(error, isEditMode ? t('orders.updateFailed') : t('orders.createFailed')));
    } finally {
      setSubmitting(false);
    }
  };

  const voucherDiscount = Form.useWatch('discount_voucher_amount', form) || 0;
  const depositAmount = Form.useWatch('customer_deposit_amount', form) || 0;
  const watchedOrderType = Form.useWatch('order_type', form);
  const watchedBranchId = Form.useWatch('branch_id', form);
  const watchedCustomerId = Form.useWatch('customer_id', form);
  const watchedDeliveryLat = Form.useWatch('delivery_latitude', form);
  const watchedDeliveryLng = Form.useWatch('delivery_longitude', form);

  // Keep map state in sync when AddressPicker sets GPS via form.setFieldsValue
  useEffect(() => {
    if (watchedDeliveryLat && watchedDeliveryLng) {
      setDeliveryLat(parseFloat(watchedDeliveryLat));
      setDeliveryLng(parseFloat(watchedDeliveryLng));
    }
  }, [watchedDeliveryLat, watchedDeliveryLng]);

  const usedVariantIds = items.filter(i => i.product_variant_id).map(i => i.product_variant_id);

  const itemColumns = [
    {
      title: '#',
      key: 'index',
      width: 45,
      align: 'center',
      render: (_, __, i) => <Text type="secondary">{i + 1}</Text>,
    },
    {
      title: t('orders.productVariantCol'),
      key: 'product_variant_id',
      render: (_, r) => {
        // Build options: current selection (always shown) + available from server list
        const opts = new Map();

        // Add current row's selected variant from variantMap if not in server list
        if (r.product_variant_id && variantMap[r.product_variant_id]) {
          const m = variantMap[r.product_variant_id];
          opts.set(r.product_variant_id, {
            label: `${m.product_name} — ${m.variant_name} (${m.sku_code})`,
            value: r.product_variant_id,
          });
        }

        // Add server-loaded options (exclude used by other rows)
        variantOptions.forEach(v => {
          if (v.value === r.product_variant_id || !usedVariantIds.includes(v.value)) {
            opts.set(v.value, v);
          }
        });

        const finalOpts = Array.from(opts.values());
        if (variantLoading && variantOptions.length > 0) {
          finalOpts.push({ label: <Spin size="small" style={{ display: 'block', textAlign: 'center' }} />, value: '__vloading__', disabled: true });
        }

        return (
          <Select
            showSearch
            filterOption={false}
            placeholder={t('orders.searchProductVariant')}
            value={r.product_variant_id}
            onChange={(val) => updateItem(r.key, 'product_variant_id', val)}
            onSearch={handleVariantSearch}
            onPopupScroll={handleVariantScroll}
            onDropdownVisibleChange={handleVariantDropdownOpen}
            notFoundContent={variantLoading ? <Spin size="small" /> : t('orders.noVariantsFound')}
            style={{ width: '100%' }}
            options={finalOpts}
            size="small"
            disabled={isLoanLocked || isFinanceLocked}
          />
        );
      },
    },
    {
      title: t('orders.qtyCol'),
      dataIndex: 'quantity',
      key: 'quantity',
      width: 90,
      align: 'center',
      render: (val, r) => (
        <InputNumber
          min={1}
          value={val}
          onChange={(v) => updateItem(r.key, 'quantity', v || 1)}
          size="small"
          style={{ width: '100%' }}
          disabled={isLoanLocked || isFinanceLocked}
        />
      ),
    },
    {
      title: t('orders.unitPriceCol'),
      dataIndex: 'unit_price',
      key: 'unit_price',
      width: 170,
      align: 'right',
      render: (val, r) => {
        const hasTierPrice = r.product_variant_id && tierPriceMap[r.product_variant_id] !== undefined;
        return (
          <Tooltip title={hasTierPrice ? t('orders.tierPriceApplied', { tier: selectedCustomerData?.price_tiers?.name || t('orders.customerTier') }) : r.product_variant_id ? t('orders.defaultPriceNoTier') : ''}>
            <InputNumber
              min={0}
              precision={2}
              value={val}
              onChange={(v) => updateItem(r.key, 'unit_price', v || 0)}
              prefix={CURRENCY.SYMBOL}
              disabled={r.is_free_gift || isLoanLocked || isFinanceLocked}
              size="small"
              style={{ width: '100%' }}
              status={hasTierPrice ? '' : undefined}
            />
          </Tooltip>
        );
      },
    },
    {
      title: t('orders.giftCol'),
      key: 'is_free_gift',
      width: 60,
      align: 'center',
      render: (_, r) => (
        <Switch
          checked={r.is_free_gift}
          onChange={(v) => updateItem(r.key, 'is_free_gift', v)}
          size="small"
          disabled={isLoanLocked || isFinanceLocked}
        />
      ),
    },
    ...(watchedOrderType === 'customer_purchase' ? [{
      title: t('orders.hqDiscountCol'),
      key: 'hq_discount',
      width: 130,
      align: 'right',
      render: (_, r) => {
        if (!r.hq_mandated_discount_amount) return <Text type="secondary">—</Text>;
        return (
          <Tooltip title={`HQ: ${fmt(r.hq_mandated_discount_hq_portion)} / Branch: ${fmt(r.hq_mandated_discount_branch_portion)}`}>
            <Text type="danger">-{fmt(r.hq_mandated_discount_amount)}</Text>
          </Tooltip>
        );
      },
    }] : []),
    {
      title: t('orders.amountCol'),
      key: 'amount',
      width: 130,
      align: 'right',
      render: (_, r) => {
        const lineTotal = (r.unit_price * r.quantity) - ((r.hq_mandated_discount_amount || 0) * r.quantity);
        return <Text strong>{fmt(lineTotal)}</Text>;
      },
    },
    {
      title: '',
      key: 'action',
      width: 45,
      align: 'center',
      render: (_, r) => (
        <Button
          type="text"
          danger
          size="small"
          icon={<DeleteOutlined />}
          onClick={() => handleRemoveItem(r.key)}
          disabled={isLoanLocked || isFinanceLocked}
        />
      ),
    },
  ];

  const subtotal = items.reduce((sum, item) => sum + (item.unit_price * item.quantity), 0);
  const totalHqDiscount = items.reduce((sum, item) => sum + ((item.hq_mandated_discount_amount || 0) * item.quantity), 0);
  const grandTotal = subtotal - totalHqDiscount - voucherDiscount;

  // Delivery section is only enabled when branch, order type, and customer are all selected
  const deliveryEnabled = !!(watchedBranchId && watchedOrderType && watchedCustomerId) || (isEditMode && orderLoaded);

  // When loan applications exist, lock everything except delivery
  const isLoanLocked = isEditMode && hasLoanApps;
  // When invoice exists, lock financial fields and line items
  const isFinanceLocked = isEditMode && isInvoiced;

  if (initialLoading) {
    return <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: 400 }}><Spin size="large" /></div>;
  }

  return (
    <div>
      <PageHeader
        title={
          <Space>
            <ArrowLeftOutlined onClick={() => navigate(isEditMode ? `/orders/${orderId}` : '/orders')} style={{ cursor: 'pointer' }} />
            <span>{isEditMode ? t('orders.editPurchaseOrder') : t('orders.createPurchaseOrder')}</span>
          </Space>
        }
        extra={
          <Button type="primary" onClick={handleSubmit} loading={submitting}>
            {isEditMode ? t('orders.saveChangesBtn') : t('orders.createOrderBtn')}
          </Button>
        }
      />

      {/* Invoice-style Document */}
      <Card
        style={{ borderRadius: 8 }}
        styles={{ body: { padding: '32px 40px' } }}
      >
        {/* Document Header */}
        <Row justify="space-between" align="top" style={{ marginBottom: 24 }}>
          <Col>
            <Title level={3} style={{ margin: 0, letterSpacing: 1, color: '#bfbfbf' }}>{isEditMode ? t('orders.editPurchaseOrderHeader') : t('orders.newPurchaseOrderHeader')}</Title>
          </Col>
          <Col style={{ textAlign: 'right' }}>
            <div style={{ fontSize: 13, color: '#8c8c8c' }}>{t('orders.orderRefAutoGenerated')}</div>
          </Col>
        </Row>

        <Divider style={{ margin: '0 0 24px 0' }} />

        {isFinanceLocked && (
          <div style={{ marginBottom: 20, padding: '10px 16px', background: '#e6f4ff', border: '1px solid #91caff', borderRadius: 6 }}>
            <Text style={{ fontSize: 13, color: '#0958d9' }}>
              <strong>{t('orders.invoiceIssuedLabel')}</strong> {t('orders.invoiceIssuedNote')}
            </Text>
          </div>
        )}

        {isLoanLocked && !isFinanceLocked && (
          <div style={{ marginBottom: 20, padding: '10px 16px', background: '#fff7e6', border: '1px solid #ffd591', borderRadius: 6 }}>
            <Text type="warning" style={{ fontSize: 13 }}>
              <strong>{t('orders.restrictedEditLabel')}</strong> {t('orders.restrictedEditNote')}
            </Text>
          </div>
        )}

        <Form form={form} layout="vertical" requiredMark={false}>
          {/* Order Identity Section */}
          <Row gutter={24} style={{ marginBottom: 8 }}>
            <Col xs={24} sm={8}>
              <Form.Item name="branch_id" hidden><Input /></Form.Item>
              <Form.Item label={<span style={labelStyle}>{t('orders.branchLabel')}</span>}>
                <Input
                  value={isEditMode
                    ? (loadedOrder?.branches?.name || '')
                    : (selectedBranchData?.name || branches.find(b => b.id === form.getFieldValue('branch_id'))?.name || '')
                  }
                  disabled
                />
              </Form.Item>
            </Col>
            <Col xs={24} sm={8}>
              <Form.Item name="order_type" label={<span style={labelStyle}>{t('orders.orderTypeLabel')}{requiredMark}</span>} rules={[{ required: true, message: t('orders.required') }]}>
                <Select
                  placeholder={t('orders.selectTypePlaceholder')}
                  onChange={handleOrderTypeChange}
                  disabled={isEditMode || !canCreateBranchPurchase}
                  options={[
                    { label: t('orders.customerPurchase'), value: 'customer_purchase' },
                    { label: t('orders.branchPurchase'), value: 'branch_purchase' },
                  ]}
                />
              </Form.Item>
            </Col>
            <Col xs={24} sm={8}>
              <Form.Item name="customer_id" label={<span style={labelStyle}>{t('orders.customerLabel')}{requiredMark}</span>} rules={[{ required: true, message: t('orders.required') }]}>
                <Select
                  placeholder={t('orders.searchCustomerPlaceholder')}
                  showSearch
                  filterOption={false}
                  onSearch={handleCustomerSearch}
                  onPopupScroll={handleCustomerScroll}
                  onChange={handleCustomerChange}
                  disabled={isEditMode}
                  notFoundContent={customerLoading ? <Spin size="small" /> : t('customers.noCustomersFound')}
                  options={[
                    ...customers
                      .filter(c => {
                        const isBranch = branchCustomerIds.has(c.id);
                        if (watchedOrderType === 'branch_purchase') return isBranch;
                        if (watchedOrderType === 'customer_purchase') return !isBranch;
                        return true;
                      })
                      .map(c => {
                        const isBranch = branchCustomerIds.has(c.id);
                        return {
                          label: (
                            <span>
                              {c.name}{c.phone ? ` (${c.phone})` : ''}
                              {isBranch && <Tag color="purple" style={{ marginLeft: 8, fontSize: 11 }}>{t('orders.branchTag')}</Tag>}
                            </span>
                          ),
                          value: c.id,
                        };
                      }),
                    ...(customerLoading && customers.length > 0
                      ? [{ label: <Spin size="small" style={{ display: 'block', textAlign: 'center' }} />, value: '__loading__', disabled: true }]
                      : []),
                  ]}
                />
              </Form.Item>
            </Col>
          </Row>

          {/* Delivery Section */}
          <Tooltip title={!deliveryEnabled ? t('orders.selectBranchOrderCustomerFirstTooltip') : ''}>
            <div style={{
              background: deliveryEnabled ? '#fafafa' : '#f5f5f5',
              borderRadius: 6,
              padding: '16px 20px',
              marginBottom: 24,
              opacity: deliveryEnabled ? 1 : 0.5,
              pointerEvents: deliveryEnabled ? 'auto' : 'none',
              position: 'relative',
            }}>
              {!deliveryEnabled && (
                <div style={{
                  position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
                  zIndex: 1, cursor: 'not-allowed', borderRadius: 6,
                }} />
              )}

              <Row align="middle" style={{ marginBottom: isSelfPickup ? 0 : 16 }}>
                <Col>
                  <span style={labelStyle}>{t('orders.deliveryLabel')}</span>
                </Col>
                <Col style={{ marginLeft: 16 }}>
                  <Switch
                    checked={isSelfPickup}
                    onChange={setIsSelfPickup}
                    checkedChildren={t('orders.selfPickup')}
                    unCheckedChildren={t('orders.delivery')}
                  />
                </Col>
                {!deliveryEnabled && (
                  <Col style={{ marginLeft: 12 }}>
                    <Text type="secondary" style={{ fontSize: 12 }}>{t('orders.selectBranchOrderCustomerFirstInline')}</Text>
                  </Col>
                )}
              </Row>

              {!isSelfPickup && (
                <>
                  {/* Deliver To */}
                  <Row gutter={16} style={{ marginBottom: 12 }}>
                    <Col xs={24} sm={8}>
                      <Form.Item name="delivery_to" label={<span style={labelStyle}>{t('orders.deliverToLabel')}{requiredMark}</span>} style={{ marginBottom: 12 }}
                        rules={[{ required: !isSelfPickup, message: t('orders.required') }]}>
                        <Select
                          placeholder={t('orders.selectPlaceholder')}
                          onChange={handleDeliverToChange}
                          options={[
                            { label: t('orders.customerAddress'), value: 'customer_address' },
                            { label: t('orders.branchAddress'), value: 'branch_address' },
                          ]}
                        />
                      </Form.Item>
                    </Col>
                  </Row>

                  {/* Address (AddressPicker) + Map */}
                  <Row gutter={16}>
                    <Col xs={24} sm={14}>
                      <AddressPicker
                        form={form}
                        fieldNames={{
                          address: 'delivery_address',
                          postcode: 'delivery_postcode',
                          city: 'delivery_city',
                          state: 'delivery_state',
                          gps_lat: 'delivery_latitude',
                          gps_lng: 'delivery_longitude',
                        }}
                        required={!isSelfPickup}
                        label="Delivery Address"
                      />
                    </Col>
                    <Col xs={24} sm={10}>
                      <div style={{ marginBottom: 12 }}>
                        <div style={{ ...labelStyle, marginBottom: 6 }}>{t('orders.mapPreviewLabel')}</div>
                        <div style={{ height: 200, borderRadius: 6, overflow: 'hidden', border: '1px solid #d9d9d9', position: 'relative', zIndex: 0 }}>
                          <MapContainer
                            center={deliveryLat && deliveryLng ? [deliveryLat, deliveryLng] : DEFAULT_CENTER}
                            zoom={deliveryLat && deliveryLng ? 16 : DEFAULT_ZOOM}
                            style={{ height: '100%', width: '100%' }}
                            scrollWheelZoom={false}
                          >
                            <TileLayer
                              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                            />
                            {deliveryLat && deliveryLng && (
                              <Marker position={[deliveryLat, deliveryLng]} />
                            )}
                            <MapRecenter lat={deliveryLat} lng={deliveryLng} />
                          </MapContainer>
                        </div>
                        {deliveryLat && deliveryLng && (
                          <div style={{ marginTop: 4 }}>
                            <Tag icon={<EnvironmentOutlined />} color="blue" style={{ fontSize: 11 }}>
                              {Number(deliveryLat).toFixed(5)}, {Number(deliveryLng).toFixed(5)}
                            </Tag>
                          </div>
                        )}
                        {!deliveryLat && !deliveryLng && (
                          <div style={{ marginTop: 4 }}>
                            <Text type="secondary" style={{ fontSize: 11 }}>{t('orders.searchOrSelectDeliverToHint')}</Text>
                          </div>
                        )}
                      </div>
                    </Col>
                  </Row>

                  {/* Schedule + Remarks */}
                  <Row gutter={16}>
                    <Col xs={24} sm={8}>
                      <Form.Item name="preferred_delivery_date" label={<span style={labelStyle}>{t('orders.preferredDateLabel')}</span>} style={{ marginBottom: 12 }}>
                        <DatePicker style={{ width: '100%' }} />
                      </Form.Item>
                    </Col>
                    <Col xs={24} sm={8}>
                      <Form.Item name="preferred_delivery_time_slot" label={<span style={labelStyle}>{t('orders.timeSlotLabel')}</span>} style={{ marginBottom: 12 }}>
                        <Select placeholder={t('orders.selectTimeSlot')} allowClear options={[
                          { label: '09:00 - 11:00', value: '09:00-11:00' },
                          { label: '11:00 - 13:00', value: '11:00-13:00' },
                          { label: '13:00 - 15:00', value: '13:00-15:00' },
                          { label: '15:00 - 17:00', value: '15:00-17:00' },
                          { label: '17:00 - 19:00', value: '17:00-19:00' },
                        ]} />
                      </Form.Item>
                    </Col>
                    <Col xs={24} sm={8}>
                      <Form.Item name="delivery_remarks" label={<span style={labelStyle}>{t('orders.remarksLabel')}</span>} style={{ marginBottom: 12 }}>
                        <Input placeholder={t('orders.gateCodeInstructionsPlaceholder')} />
                      </Form.Item>
                    </Col>
                  </Row>
                </>
              )}
            </div>
          </Tooltip>

          {/* Line Items Section */}
          <div style={{ marginBottom: 4 }}>
            <div style={{ ...labelStyle, fontSize: 13, marginBottom: 12 }}>{t('orders.lineItemsLabel')}</div>

            <Table
              rowKey="key"
              columns={itemColumns}
              dataSource={items}
              pagination={false}
              size="small"
              loading={loadingInitialVariant ? { tip: t('orders.loadingProduct') } : false}
              locale={{ emptyText: loadingInitialVariant ? ' ' : t('orders.noItemsAdded') }}
              footer={() => (
                <Button
                  type="dashed"
                  icon={<PlusOutlined />}
                  onClick={handleAddItem}
                  style={{ width: '100%' }}
                  disabled={isLoanLocked || isFinanceLocked}
                >
                  {t('orders.addLine')}
                </Button>
              )}
            />
          </div>

          {/* Totals */}
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 2 }}>
            <div style={{ width: 320 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 16px', borderBottom: '1px solid #f0f0f0' }}>
                <Text type="secondary">{items.length === 1 ? t('orders.subtotalCountOne', { n: items.length }) : t('orders.subtotalCountOther', { n: items.length })}</Text>
                <Text>{CURRENCY.SYMBOL} {fmt(subtotal)}</Text>
              </div>

              {totalHqDiscount > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 16px', borderBottom: '1px solid #f0f0f0' }}>
                  <Text type="secondary">{t('orders.hqMandatedDiscountLabel')}</Text>
                  <Text type="danger">({CURRENCY.SYMBOL} {fmt(totalHqDiscount)})</Text>
                </div>
              )}

              {voucherDiscount > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 16px', borderBottom: '1px solid #f0f0f0' }}>
                  <Text type="secondary">{t('orders.voucherDiscountLabel')}</Text>
                  <Text type="danger">({CURRENCY.SYMBOL} {fmt(voucherDiscount)})</Text>
                </div>
              )}

              {depositAmount > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 16px', borderBottom: '1px solid #f0f0f0' }}>
                  <Text type="secondary">{t('orders.depositLabel')}</Text>
                  <Text>{CURRENCY.SYMBOL} {fmt(depositAmount)}</Text>
                </div>
              )}

              <div style={{
                display: 'flex', justifyContent: 'space-between', padding: '14px 16px',
                background: '#f6f6f6', borderRadius: '0 0 6px 6px',
              }}>
                <Text strong style={{ fontSize: 15 }}>{t('orders.totalLabel')}</Text>
                <Text strong style={{ fontSize: 17 }}>{CURRENCY.SYMBOL} {fmt(grandTotal)}</Text>
              </div>
            </div>
          </div>

          <Divider style={{ margin: '28px 0 20px' }} />

          {/* Payment & Discounts Section — only for customer purchase */}
          {watchedOrderType !== 'branch_purchase' && (
            <div style={{ background: '#fafafa', borderRadius: 6, padding: '16px 20px', marginBottom: 24 }}>
              <Row gutter={16} align="middle" style={{ marginBottom: 12 }}>
                <Col>
                  <span style={labelStyle}>{t('orders.paymentDiscountsLabel')}</span>
                </Col>
                <Col style={{ marginLeft: 16 }}>
                  <Space>
                    <Text type="secondary" style={{ fontSize: 12 }}>{t('orders.requiresLoanInline')}</Text>
                    <Tooltip title={hasLoanApps ? t('orders.cannotChangeLoanExists') : isFinanceLocked ? t('orders.cannotChangeInvoiceIssued') : undefined}>
                      <Switch
                        checked={requiresLoan}
                        onChange={setRequiresLoan}
                        size="small"
                        disabled={hasLoanApps || isFinanceLocked}
                      />
                    </Tooltip>
                  </Space>
                </Col>
              </Row>
              <Row gutter={16}>
                <Col xs={24} sm={8}>
                  <Form.Item name="discount_voucher_amount" label={<span style={labelStyle}>{t('orders.voucherDiscountFieldLabel')}</span>} style={{ marginBottom: 8 }}>
                    <InputNumber min={0} precision={2} style={{ width: '100%' }} prefix={CURRENCY.SYMBOL} disabled={isLoanLocked || isFinanceLocked} />
                  </Form.Item>
                </Col>
                {requiresLoan && (
                  <>
                    <Col xs={24} sm={8}>
                      <Form.Item name="customer_deposit_amount" label={<span style={labelStyle}>{t('orders.depositAmountLabel')}{requiredMark}</span>} style={{ marginBottom: 8 }}
                        rules={[{ required: true, message: t('orders.required') }]}>
                        <InputNumber min={0} precision={2} style={{ width: '100%' }} prefix={CURRENCY.SYMBOL} disabled={hasLoanApps || isFinanceLocked} />
                      </Form.Item>
                    </Col>
                    <Col xs={24} sm={8}>
                      <Form.Item name="deposit_handling" label={<span style={labelStyle}>{t('orders.depositHandlingLabel')}{requiredMark}</span>} style={{ marginBottom: 8 }}
                        rules={[{ required: true, message: t('orders.required') }]}>
                        <Select placeholder={t('orders.selectPlaceholder')} disabled={hasLoanApps || isFinanceLocked} options={[
                          { label: t('orders.deductFromLoan'), value: 'deduct_from_loan' },
                          { label: t('orders.refundToCustomer'), value: 'refund_to_customer' },
                        ]} />
                      </Form.Item>
                    </Col>
                  </>
                )}
              </Row>
            </div>
          )}

          {/* COD Section — only for customer purchase */}
          {watchedOrderType !== 'branch_purchase' && (
            <div style={{ background: '#fafafa', borderRadius: 6, padding: '16px 20px', marginBottom: 24 }}>
              <Row gutter={16} align="middle">
                <Col>
                  <span style={labelStyle}>CASH ON DELIVERY (COD)</span>
                </Col>
                <Col style={{ marginLeft: 16 }}>
                  <Switch
                    checked={isCod}
                    onChange={(checked) => {
                      setIsCod(checked);
                      if (!checked) form.setFieldsValue({ cod_amount: null });
                    }}
                    size="small"
                  />
                </Col>
              </Row>
              {isCod && (
                <Row gutter={16} style={{ marginTop: 12 }}>
                  <Col xs={24} sm={8}>
                    <Form.Item name="cod_amount" label={<span style={labelStyle}>COD {t('common.amount')}{requiredMark}</span>} style={{ marginBottom: 8 }}
                      rules={[{ required: true, message: 'COD amount is required' }]}>
                      <InputNumber min={0.01} precision={2} style={{ width: '100%' }} prefix={CURRENCY.SYMBOL} />
                    </Form.Item>
                  </Col>
                </Row>
              )}
            </div>
          )}

          {/* Notes */}
          <Form.Item name="notes" label={<span style={labelStyle}>{t('orders.notesLabel')}</span>}>
            <Input.TextArea rows={2} placeholder={t('orders.orderNotesPlaceholder')} disabled={isLoanLocked} />
          </Form.Item>
        </Form>
      </Card>
    </div>
  );
}
