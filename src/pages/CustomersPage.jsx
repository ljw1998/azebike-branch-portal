import { useState, useEffect, useCallback } from 'react';
import {
  Typography, Table, Input, Button, Space, Modal, Form, Select, message, Tag,
} from 'antd';
import { PlusOutlined, SearchOutlined, EditOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { getCustomers, createCustomer, updateCustomer } from '../api/customers';
import { getErrorMessage } from '../utils/apiHelpers';
import AddressPicker from '../components/common/AddressPicker';

const { Title } = Typography;

const ID_TYPE_OPTIONS = [
  { value: 'ic', label: 'IC (MyKad)' },
  { value: 'passport', label: 'Passport' },
  { value: 'business_reg', label: 'Business Registration' },
];

function CustomerFormModal({ open, customer, onClose, onSuccess }) {
  const { t } = useTranslation();
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);
  const isEdit = !!customer;

  useEffect(() => {
    if (open) {
      form.setFieldsValue(
        customer || {
          name: '', phone: '', email: '',
          address: '', address_gps_lat: undefined, address_gps_lng: undefined,
          address_postcode: '', address_city: '', address_state: null,
          id_number: '', id_type: undefined,
        }
      );
    }
  }, [open, customer, form]);

  const handleSubmit = async (values) => {
    setLoading(true);
    try {
      if (isEdit) {
        await updateCustomer(customer.id, values);
        message.success(t('customers.updateSuccess'));
      } else {
        await createCustomer(values);
        message.success(t('customers.createSuccess'));
      }
      onSuccess();
      onClose();
    } catch (err) {
      message.error(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      title={isEdit ? t('customers.editCustomer') : t('customers.createCustomer')}
      open={open}
      onCancel={onClose}
      footer={null}
      destroyOnClose
      width={600}
    >
      <Form form={form} layout="vertical" onFinish={handleSubmit}>
        <Form.Item name="name" label={t('customers.customerName')} rules={[{ required: true, message: t('customers.customerNameRequired') }]}>
          <Input placeholder={t('customers.customerNamePlaceholder')} />
        </Form.Item>
        <Form.Item name="phone" label={t('common.phone')} rules={[{ required: true, message: t('customers.phoneRequired') }]}>
          <Input placeholder={t('customers.phonePlaceholder')} />
        </Form.Item>
        <Form.Item name="email" label={t('common.email')} rules={[{ type: 'email', message: t('branchUsers.emailInvalid') }]}>
          <Input placeholder={t('customers.emailPlaceholder')} />
        </Form.Item>

        <AddressPicker
          form={form}
          fieldNames={{
            address: 'address',
            postcode: 'address_postcode',
            city: 'address_city',
            state: 'address_state',
            gps_lat: 'address_gps_lat',
            gps_lng: 'address_gps_lng',
          }}
          label={t('common.address')}
        />

        <Space style={{ width: '100%' }}>
          <Form.Item name="id_type" label={t('customers.idType')} style={{ width: 200 }}>
            <Select allowClear placeholder={t('customers.selectIdType')} options={ID_TYPE_OPTIONS} />
          </Form.Item>
          <Form.Item name="id_number" label={t('customers.idNumber')} style={{ flex: 1 }}>
            <Input placeholder={t('customers.idNumberPlaceholder')} />
          </Form.Item>
        </Space>

        <Form.Item style={{ marginBottom: 0, textAlign: 'right' }}>
          <Space>
            <Button onClick={onClose}>{t('common.cancel')}</Button>
            <Button type="primary" htmlType="submit" loading={loading}>
              {isEdit ? t('common.update') : t('common.create')}
            </Button>
          </Space>
        </Form.Item>
      </Form>
    </Modal>
  );
}

export default function CustomersPage() {
  const { t } = useTranslation();
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [pagination, setPagination] = useState({ page: 1, limit: 20, totalItems: 0 });
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState(null);

  const fetchCustomers = useCallback(async (params = {}) => {
    setLoading(true);
    try {
      const result = await getCustomers({
        search: params.search ?? search,
        page: params.page ?? pagination.page,
        limit: pagination.limit,
      });
      setCustomers(result.customers || []);
      if (result.pagination) setPagination((prev) => ({ ...prev, ...result.pagination }));
    } catch (err) {
      message.error(getErrorMessage(err, t('customers.loadFailed')));
    } finally {
      setLoading(false);
    }
  }, [search, pagination.page, pagination.limit, t]);

  useEffect(() => { fetchCustomers(); }, [fetchCustomers]);

  const columns = [
    { title: t('common.name'), dataIndex: 'name', key: 'name', ellipsis: true },
    { title: t('common.phone'), dataIndex: 'phone', key: 'phone', width: 140 },
    { title: t('common.email'), dataIndex: 'email', key: 'email', ellipsis: true },
    {
      title: t('customers.idNumber'),
      key: 'id_info',
      width: 180,
      render: (_, r) => r.id_number ? (
        <Space size={4}>
          <Tag>{(r.id_type || 'ic').toUpperCase()}</Tag>
          <span>{r.id_number}</span>
        </Space>
      ) : '—',
    },
    {
      title: t('common.actions'),
      key: 'actions',
      width: 100,
      render: (_, record) => (
        <Button
          type="text"
          icon={<EditOutlined />}
          onClick={() => { setEditingCustomer(record); setModalOpen(true); }}
        />
      ),
    },
  ];

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <Title level={3} style={{ margin: 0 }}>{t('customers.title')}</Title>
        <Button type="primary" icon={<PlusOutlined />} onClick={() => { setEditingCustomer(null); setModalOpen(true); }}>
          {t('customers.createCustomer')}
        </Button>
      </div>

      <Input.Search
        placeholder={t('customers.searchPlaceholder')}
        prefix={<SearchOutlined />}
        allowClear
        onSearch={(v) => { setSearch(v); setPagination((p) => ({ ...p, page: 1 })); }}
        onChange={(e) => !e.target.value && setSearch('')}
        style={{ maxWidth: 360, marginBottom: 16 }}
      />

      <Table
        dataSource={customers}
        columns={columns}
        rowKey="id"
        loading={loading}
        pagination={{
          current: pagination.page,
          total: pagination.totalItems,
          pageSize: pagination.limit,
          onChange: (p) => setPagination((prev) => ({ ...prev, page: p })),
          showTotal: (total) => t('common.totalItems', { count: total }),
        }}
        scroll={{ x: 600 }}
        size="middle"
      />

      <CustomerFormModal
        open={modalOpen}
        customer={editingCustomer}
        onClose={() => { setModalOpen(false); setEditingCustomer(null); }}
        onSuccess={fetchCustomers}
      />
    </div>
  );
}
