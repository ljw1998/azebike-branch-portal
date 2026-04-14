import { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Card, Form, Input, Select, Switch, Button, Space, Typography, Row, Col, DatePicker,
  InputNumber, Tag, Spin, Upload, Image, message,
} from 'antd';
import {
  ArrowLeftOutlined, SearchOutlined, EnvironmentOutlined, PlusOutlined,
} from '@ant-design/icons';
import { MapContainer, TileLayer, Marker, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { repairOrdersApi } from '../api/repairOrders';
import { branchesApi } from '../api/branches';
import { searchPlaces, getPlaceDetails } from '../api/places';
import AddressPicker from '../components/common/AddressPicker';
import { MALAYSIAN_STATES, normalizeMalaysianState } from '../constants/malaysianStates';
import { useTranslation } from 'react-i18next';
import { getErrorMessage } from '../utils/apiHelpers';
import PageHeader from '../components/common/PageHeader';
import dayjs from 'dayjs';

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

const { Text, Title } = Typography;
const { TextArea } = Input;

const CUSTOMER_PAGE_SIZE = 20;

const TIME_SLOTS = [
  { value: '09:00-11:00', label: '09:00 - 11:00' },
  { value: '11:00-13:00', label: '11:00 - 13:00' },
  { value: '13:00-15:00', label: '13:00 - 15:00' },
  { value: '15:00-17:00', label: '15:00 - 17:00' },
  { value: '17:00-19:00', label: '17:00 - 19:00' },
];

const LOCATION_TYPES = [
  { value: 'branch', label: 'Branch (unit is at branch)' },
  { value: 'customer_address', label: 'Customer Address' },
  { value: 'other', label: 'Other Location' },
];

const labelStyle = { color: '#8c8c8c', fontSize: 12, marginBottom: 2, textTransform: 'uppercase', letterSpacing: '0.5px' };
const requiredMark = <span style={{ color: '#ff4d4f', marginLeft: 2 }}>*</span>;

export default function RepairOrderFormPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { id } = useParams();
  const isEditMode = !!id;
  const [form] = Form.useForm();
  const [submitting, setSubmitting] = useState(false);
  const [initialLoading, setInitialLoading] = useState(isEditMode);

  // Data sources
  const [branches, setBranches] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [customerPage, setCustomerPage] = useState(1);
  const [customerHasMore, setCustomerHasMore] = useState(true);
  const [customerLoading, setCustomerLoading] = useState(false);
  const [drivers, setDrivers] = useState([]);

  // Selected state
  const [selectedBranchId, setSelectedBranchId] = useState(null);
  const [loadedRepair, setLoadedRepair] = useState(null);
  const [selectedBranchData, setSelectedBranchData] = useState(null);
  const [selectedCustomerData, setSelectedCustomerData] = useState(null);
  const [locationType, setLocationType] = useState(null);

  // Location GPS
  const [locationLat, setLocationLat] = useState(null);
  const [locationLng, setLocationLng] = useState(null);

  // Return required (only for HQ repair path)
  const [returnRequired, setReturnRequired] = useState(false);

  // Photos — unified file list (existing URLs + new local files)
  const [imageFileList, setImageFileList] = useState([]);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewImage, setPreviewImage] = useState('');

  // Google Places
  const [placeOptions, setPlaceOptions] = useState([]);
  const [placeSearching, setPlaceSearching] = useState(false);

  // ── Fetch data ──────────────────────────────────────────────────────────────

  const fetchBranches = useCallback(async () => {
    try {
      const res = await branchesApi.getBranches({ limit: 100 });
      setBranches(res.data || []);
    } catch { /* silent */ }
  }, []);

  const fetchCustomers = useCallback(async ({ branchId, search = '', page = 1, reset = false } = {}) => {
    if (!branchId) {
      setCustomers([]);
      return;
    }
    setCustomerLoading(true);
    try {
      const { default: apiClient } = await import('../api/client');
      const res = await apiClient.get('/customers', {
        params: { search, page, limit: CUSTOMER_PAGE_SIZE },
      });
      const newData = res.data || [];
      if (reset || page === 1) {
        setCustomers(newData);
      } else {
        setCustomers(prev => [...prev, ...newData]);
      }
      setCustomerPage(page);
      setCustomerHasMore(newData.length >= CUSTOMER_PAGE_SIZE);
    } catch { /* silent */ } finally {
      setCustomerLoading(false);
    }
  }, []);

  // Branch portal doesn't assign drivers — HQ admin does
  const fetchDrivers = useCallback(async () => {}, []);

  // ── Google Places ───────────────────────────────────────────────────────────

  const placeSearchTimer = useRef(null);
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
        repair_location_address: place.address,
        repair_location_gps_lat: place.latitude,
        repair_location_gps_lng: place.longitude,
      });
      setLocationLat(place.latitude);
      setLocationLng(place.longitude);
      setPlaceOptions([]);
    } catch (error) {
      message.error(getErrorMessage(error, t('customers.placeDetailsFailed')));
    }
  };

  // ── Load edit data ──────────────────────────────────────────────────────────

  useEffect(() => {
    const init = async () => {
      await fetchBranches();
      fetchDrivers();
      // Auto-set branch on create mode — after branches are loaded
      if (!isEditMode) {
        const branchId = localStorage.getItem('az_branch_selected_branch_id');
        if (branchId) {
          form.setFieldsValue({ branch_id: branchId });
          setSelectedBranchId(branchId);
          // handleBranchChange needs branches state — use branchesApi directly
          const branchRes = await branchesApi.getBranch(branchId);
          const branch = branchRes.data;
          setSelectedBranchData(branch || null);
          if (branchId) {
            fetchCustomers({ branchId, reset: true });
          }
        }
      }
    };
    init();
  }, []);

  useEffect(() => {
    if (!isEditMode || branches.length === 0) return;

    const loadEditData = async () => {
      try {
        const res = await repairOrdersApi.getRepairOrder(id);
        const data = res.data;

        // Branch users can only edit a repair order while it's still in `new_request`.
        // Once a driver/quotation/repair is in motion, the form is locked. Bounce back
        // to the detail page so the URL can't be used to bypass the gate.
        if (data.status !== 'new_request') {
          message.error('This repair order can no longer be edited');
          navigate(`/repairs/${id}`);
          return;
        }

        setLoadedRepair(data);

        setSelectedBranchId(data.branch_id);
        setLocationType(data.repair_location_type);
        setImageFileList(
          (data.photos || []).map((url, i) => ({
            uid: `existing-${i}`,
            name: url.split('/').pop(),
            status: 'done',
            url,
          }))
        );
        setLocationLat(data.repair_location_gps_lat);
        setLocationLng(data.repair_location_gps_lng);

        const branch = branches.find(b => b.id === data.branch_id);
        setSelectedBranchData(branch || null);

        form.setFieldsValue({
          branch_id: data.branch_id,
          customer_id: data.customer_id,
          repair_location_type: data.repair_location_type,
          repair_location_address: data.repair_location_address,
          repair_location_postcode: data.repair_location_postcode || '',
          repair_location_city: data.repair_location_city || '',
          repair_location_state: data.repair_location_state || undefined,
          repair_location_gps_lat: data.repair_location_gps_lat,
          repair_location_gps_lng: data.repair_location_gps_lng,
          issue_description: data.issue_description,
          suggested_appointment_date: data.suggested_appointment_date ? dayjs(data.suggested_appointment_date) : null,
          suggested_appointment_time_slot: data.suggested_appointment_time_slot,
          assigned_driver_id: data.assigned_driver_id,
          confirmed_appointment_date: data.confirmed_appointment_date ? dayjs(data.confirmed_appointment_date) : null,
          confirmed_appointment_time_slot: data.confirmed_appointment_time_slot,
        });
        setReturnRequired(!!data.return_required);

        fetchCustomers({ branchId: data.branch_id, reset: true });
      } catch (error) {
        message.error(getErrorMessage(error, t('repairs.loadOneFailed')));
        navigate('/repairs');
      } finally {
        setInitialLoading(false);
      }
    };

    loadEditData();
  }, [isEditMode, id, branches]);

  // ── Handlers ────────────────────────────────────────────────────────────────

  const handleBranchChange = (branchId) => {
    setSelectedBranchId(branchId);
    form.setFieldValue('customer_id', undefined);
    setCustomers([]);

    const branch = branches.find(b => b.id === branchId);
    setSelectedBranchData(branch || null);

    if (branchId) {
      fetchCustomers({ branchId, reset: true });
    }

    // Auto-populate address if location type is branch
    if (locationType === 'branch' && branch) {
      form.setFieldsValue({
        repair_location_address: branch.address || '',
        repair_location_postcode: branch.postcode || '',
        repair_location_city: branch.city || '',
        repair_location_state: normalizeMalaysianState(branch.state) || undefined,
        repair_location_gps_lat: branch.gps_lat || null,
        repair_location_gps_lng: branch.gps_lng || null,
      });
      setLocationLat(branch.gps_lat);
      setLocationLng(branch.gps_lng);
    }
  };

  const handleLocationTypeChange = (type) => {
    setLocationType(type);

    if (type === 'branch' && selectedBranchData) {
      form.setFieldsValue({
        repair_location_address: selectedBranchData.address || '',
        repair_location_postcode: selectedBranchData.postcode || '',
        repair_location_city: selectedBranchData.city || '',
        repair_location_state: normalizeMalaysianState(selectedBranchData.state) || undefined,
        repair_location_gps_lat: selectedBranchData.gps_lat || null,
        repair_location_gps_lng: selectedBranchData.gps_lng || null,
      });
      setLocationLat(selectedBranchData.gps_lat);
      setLocationLng(selectedBranchData.gps_lng);
    } else if (type === 'customer_address' && selectedCustomerData) {
      form.setFieldsValue({
        repair_location_address: selectedCustomerData.address || '',
        repair_location_postcode: selectedCustomerData.address_postcode || '',
        repair_location_city: selectedCustomerData.address_city || '',
        repair_location_state: normalizeMalaysianState(selectedCustomerData.address_state) || undefined,
        repair_location_gps_lat: selectedCustomerData.address_gps_lat || null,
        repair_location_gps_lng: selectedCustomerData.address_gps_lng || null,
      });
      setLocationLat(selectedCustomerData.address_gps_lat);
      setLocationLng(selectedCustomerData.address_gps_lng);
    } else {
      form.setFieldsValue({
        repair_location_address: '',
        repair_location_postcode: '',
        repair_location_city: '',
        repair_location_state: undefined,
        repair_location_gps_lat: null,
        repair_location_gps_lng: null,
      });
      setLocationLat(null);
      setLocationLng(null);
    }
  };

  const handleCustomerChange = (customerId) => {
    if (!customerId) {
      setSelectedCustomerData(null);
      return;
    }
    const found = customers.find(c => c.id === customerId);
    setSelectedCustomerData(found || null);

    // If location type is customer_address, auto-populate
    if (locationType === 'customer_address' && found) {
      form.setFieldsValue({
        repair_location_address: found.address || '',
        repair_location_postcode: found.address_postcode || '',
        repair_location_city: found.address_city || '',
        repair_location_state: normalizeMalaysianState(found.address_state) || undefined,
        repair_location_gps_lat: found.address_gps_lat || null,
        repair_location_gps_lng: found.address_gps_lng || null,
      });
      setLocationLat(found.address_gps_lat);
      setLocationLng(found.address_gps_lng);
    }
  };

  const customerSearchTimer = useRef(null);
  const handleCustomerSearch = (value) => {
    if (customerSearchTimer.current) clearTimeout(customerSearchTimer.current);
    customerSearchTimer.current = setTimeout(() => {
      fetchCustomers({ branchId: selectedBranchId, search: value, page: 1, reset: true });
    }, 300);
  };

  const handleCustomerScroll = (e) => {
    const { scrollTop, scrollHeight, clientHeight } = e.target;
    if (scrollTop + clientHeight >= scrollHeight - 20 && !customerLoading && customerHasMore) {
      fetchCustomers({ branchId: selectedBranchId, page: customerPage + 1 });
    }
  };

  const handleSubmit = async () => {
    try {
      const values = await form.validateFields();

      if (!values.issue_description || !values.issue_description.trim()) {
        message.error('Issue description is required');
        return;
      }

      setSubmitting(true);

      // Separate new files from existing URLs
      const newFiles = imageFileList.filter(f => f.originFileObj).map(f => f.originFileObj);
      const existingUrls = imageFileList.filter(f => !f.originFileObj).map(f => f.url);

      const payload = {
        branch_id: values.branch_id,
        customer_id: values.customer_id || null,
        repair_location_type: values.repair_location_type || null,
        repair_location_address: values.repair_location_address || null,
        repair_location_postcode: values.repair_location_postcode || null,
        repair_location_city: values.repair_location_city || null,
        repair_location_state: values.repair_location_state || null,
        repair_location_gps_lat: values.repair_location_gps_lat ? parseFloat(values.repair_location_gps_lat) : null,
        repair_location_gps_lng: values.repair_location_gps_lng ? parseFloat(values.repair_location_gps_lng) : null,
        issue_description: values.issue_description.trim(),
        return_required: returnRequired,
        suggested_appointment_date: values.suggested_appointment_date ? values.suggested_appointment_date.format('YYYY-MM-DD') : null,
        suggested_appointment_time_slot: values.suggested_appointment_time_slot || null,
        assigned_driver_id: values.assigned_driver_id || null,
        confirmed_appointment_date: values.confirmed_appointment_date ? values.confirmed_appointment_date.format('YYYY-MM-DD') : null,
        confirmed_appointment_time_slot: values.confirmed_appointment_time_slot || null,
      };

      if (isEditMode) {
        payload.existing_photos = existingUrls;
        await repairOrdersApi.updateRepairOrder(id, payload, newFiles);
        message.success(t('repairs.updateSuccess'));
        navigate(`/repairs/${id}`);
      } else {
        const res = await repairOrdersApi.createRepairOrder(payload, newFiles);
        message.success(t('repairs.createSuccess'));
        navigate(`/repairs/${res.data.id}`);
      }
    } catch (error) {
      if (error.errorFields) return;
      message.error(getErrorMessage(error, t('errors.generic')));
    } finally {
      setSubmitting(false);
    }
  };

  // Keep map state in sync when AddressPicker sets GPS via form.setFieldsValue
  const watchedLocationLat = Form.useWatch('repair_location_gps_lat', form);
  const watchedLocationLng = Form.useWatch('repair_location_gps_lng', form);
  useEffect(() => {
    if (watchedLocationLat && watchedLocationLng) {
      setLocationLat(parseFloat(watchedLocationLat));
      setLocationLng(parseFloat(watchedLocationLng));
    }
  }, [watchedLocationLat, watchedLocationLng]);

  // ── Render ──────────────────────────────────────────────────────────────────

  if (initialLoading) {
    return <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: 400 }}><Spin size="large" /></div>;
  }

  const locationEnabled = !!selectedBranchId;

  return (
    <div>
      <PageHeader
        title={
          <Space>
            <ArrowLeftOutlined onClick={() => navigate(isEditMode ? `/repairs/${id}` : '/repairs')} style={{ cursor: 'pointer' }} />
            <span>{isEditMode ? t('repairs.editRepair') : t('repairs.createRepair')}</span>
          </Space>
        }
        extra={
          <Button type="primary" onClick={handleSubmit} loading={submitting}>
            {isEditMode ? t('common.save') : t('repairs.createRepair')}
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
            <Title level={3} style={{ margin: 0, letterSpacing: 1, color: '#bfbfbf' }}>
              {(isEditMode ? t('repairs.editRepair') : t('repairs.createRepair')).toUpperCase()}
            </Title>
          </Col>
        </Row>

        <div style={{ borderBottom: '1px solid #f0f0f0', marginBottom: 24 }} />

        <Form form={form} layout="vertical" requiredMark={false}>
          {/* Branch & Customer */}
          <Row gutter={24} style={{ marginBottom: 8 }}>
            <Col xs={24} sm={12}>
              <Form.Item name="branch_id" hidden><Input /></Form.Item>
              <Form.Item label={<span style={labelStyle}>{t('common.branch').toUpperCase()}</span>}>
                <Input
                  value={isEditMode ? (loadedRepair?.branches?.name || '') : (selectedBranchData?.name || '')}
                  disabled
                />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item name="customer_id" label={<span style={labelStyle}>{t('common.customer').toUpperCase()}</span>}>
                <Select
                  placeholder={t('common.search')}
                  showSearch
                  allowClear
                  filterOption={false}
                  disabled={!selectedBranchId}
                  onSearch={handleCustomerSearch}
                  onPopupScroll={handleCustomerScroll}
                  onChange={handleCustomerChange}
                  loading={customerLoading}
                  notFoundContent={customerLoading ? <Spin size="small" /> : 'No customers found'}
                  options={customers.map(c => ({
                    label: `${c.name}${c.phone ? ` (${c.phone})` : ''}`,
                    value: c.id,
                  }))}
                />
              </Form.Item>
            </Col>
          </Row>

          {/* Repair Location Section — styled like delivery section */}
          <div style={{
            background: locationEnabled ? '#fafafa' : '#f5f5f5',
            borderRadius: 6,
            padding: '16px 20px',
            marginBottom: 24,
            opacity: locationEnabled ? 1 : 0.5,
            pointerEvents: locationEnabled ? 'auto' : 'none',
            position: 'relative',
          }}>
            {!locationEnabled && (
              <div style={{
                position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
                zIndex: 1, cursor: 'not-allowed', borderRadius: 6,
              }} />
            )}

            <Row align="middle" style={{ marginBottom: 16 }}>
              <Col>
                <span style={labelStyle}>REPAIR LOCATION</span>
              </Col>
              {!locationEnabled && (
                <Col style={{ marginLeft: 12 }}>
                  <Text type="secondary" style={{ fontSize: 12 }}>Select branch first</Text>
                </Col>
              )}
            </Row>

            {/* Location Type */}
            <Row gutter={16} style={{ marginBottom: 12 }}>
              <Col xs={24} sm={8}>
                <Form.Item name="repair_location_type" label={<span style={labelStyle}>LOCATION TYPE</span>} style={{ marginBottom: 12 }}>
                  <Select
                    placeholder="Select"
                    allowClear
                    onChange={handleLocationTypeChange}
                    options={LOCATION_TYPES}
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
                    address: 'repair_location_address',
                    postcode: 'repair_location_postcode',
                    city: 'repair_location_city',
                    state: 'repair_location_state',
                    gps_lat: 'repair_location_gps_lat',
                    gps_lng: 'repair_location_gps_lng',
                  }}
                  required={false}
                  disabled={locationType === 'branch'}
                  label="Repair Location"
                />
              </Col>
              <Col xs={24} sm={10}>
                <div style={{ marginBottom: 12 }}>
                  <div style={{ ...labelStyle, marginBottom: 6 }}>MAP PREVIEW</div>
                  <div style={{ height: 200, borderRadius: 6, overflow: 'hidden', border: '1px solid #d9d9d9', position: 'relative', zIndex: 0 }}>
                    <MapContainer
                      center={locationLat && locationLng ? [locationLat, locationLng] : DEFAULT_CENTER}
                      zoom={locationLat && locationLng ? 16 : DEFAULT_ZOOM}
                      style={{ height: '100%', width: '100%' }}
                      scrollWheelZoom={false}
                    >
                      <TileLayer
                        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                      />
                      {locationLat && locationLng && (
                        <Marker position={[locationLat, locationLng]} />
                      )}
                      <MapRecenter lat={locationLat} lng={locationLng} />
                    </MapContainer>
                  </div>
                  {locationLat && locationLng && (
                    <div style={{ marginTop: 4 }}>
                      <Tag icon={<EnvironmentOutlined />} color="blue" style={{ fontSize: 11 }}>
                        {Number(locationLat).toFixed(5)}, {Number(locationLng).toFixed(5)}
                      </Tag>
                    </div>
                  )}
                  {!locationLat && !locationLng && (
                    <div style={{ marginTop: 4 }}>
                      <Text type="secondary" style={{ fontSize: 11 }}>Search an address or select location type to pin location</Text>
                    </div>
                  )}
                </div>
              </Col>
            </Row>
          </div>

          {/* Issue Details Section */}
          <div style={{ marginBottom: 28 }}>
            <div style={{ fontSize: 15, fontWeight: 600, color: '#141414', marginBottom: 16 }}>Issue Details</div>

            <Form.Item
              name="issue_description"
              label={<span style={labelStyle}>DESCRIPTION{requiredMark}</span>}
              rules={[{ required: true, message: 'Issue description is required' }]}
              style={{ marginBottom: 16 }}
            >
              <TextArea rows={4} placeholder="Describe the issue with the e-bike..." />
            </Form.Item>

            <div>
              <div style={{ ...labelStyle, marginBottom: 8 }}>PHOTOS</div>
              <Upload
                listType="picture-card"
                fileList={imageFileList}
                onPreview={(file) => {
                  setPreviewImage(file.url || file.thumbUrl);
                  setPreviewOpen(true);
                }}
                onRemove={(file) => {
                  setImageFileList(prev => prev.filter(f => f.uid !== file.uid));
                  return true;
                }}
                beforeUpload={(file) => {
                  const MAX_SIZE = 5 * 1024 * 1024;
                  if (file.size > MAX_SIZE) {
                    const sizeMB = (file.size / (1024 * 1024)).toFixed(1);
                    message.error(`"${file.name}" is ${sizeMB}MB — exceeds the 5MB limit.`);
                    return false;
                  }
                  setImageFileList(prev => [
                    ...prev,
                    {
                      uid: file.uid,
                      name: file.name,
                      status: 'done',
                      originFileObj: file,
                      thumbUrl: URL.createObjectURL(file),
                    },
                  ]);
                  return false;
                }}
                accept=".jpg,.jpeg,.png,.webp"
                multiple
              >
                {imageFileList.length >= 10 ? null : (
                  <div>
                    <PlusOutlined />
                    <div style={{ marginTop: 8 }}>Upload</div>
                  </div>
                )}
              </Upload>
              <div style={{ color: '#999', fontSize: 12, marginTop: 4 }}>
                Max 10 photos. JPG, PNG, WebP. Max 5MB each. Photos upload when you save.
              </div>
              {previewImage && (
                <Image
                  wrapperStyle={{ display: 'none' }}
                  preview={{
                    visible: previewOpen,
                    onVisibleChange: (visible) => setPreviewOpen(visible),
                    afterOpenChange: (visible) => { if (!visible) setPreviewImage(''); },
                  }}
                  src={previewImage}
                />
              )}
            </div>
          </div>

          {/* Return Required */}
          <div style={{ marginBottom: 28 }}>
            <Row align="middle">
              <Col>
                <span style={labelStyle}>RETURN REQUIRED</span>
              </Col>
              <Col style={{ marginLeft: 16 }}>
                <Switch
                  checked={returnRequired}
                  onChange={setReturnRequired}
                  size="small"
                />
              </Col>
              <Col style={{ marginLeft: 12 }}>
                <Text type="secondary" style={{ fontSize: 12 }}>
                  Unit needs to be returned to branch after repair
                </Text>
              </Col>
            </Row>
          </div>

          {/* Appointment Section */}
          <div style={{ marginBottom: 28 }}>
            <div style={{ fontSize: 15, fontWeight: 600, color: '#141414', marginBottom: 16 }}>Appointment</div>

            <Row gutter={16}>
              <Col xs={24} sm={8}>
                <Form.Item name="suggested_appointment_date" label={<span style={labelStyle}>SUGGESTED DATE</span>} style={{ marginBottom: 0 }}>
                  <DatePicker style={{ width: '100%' }} />
                </Form.Item>
              </Col>
              <Col xs={24} sm={8}>
                <Form.Item name="suggested_appointment_time_slot" label={<span style={labelStyle}>SUGGESTED TIME SLOT</span>} style={{ marginBottom: 0 }}>
                  <Select placeholder="Select time slot" allowClear options={TIME_SLOTS} />
                </Form.Item>
              </Col>
            </Row>
          </div>

          {/* Driver Assignment Section */}
          <div style={{ marginBottom: 28 }}>
          </div>

        </Form>
      </Card>
    </div>
  );
}
