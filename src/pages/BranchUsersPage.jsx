import { useState, useEffect, useCallback } from 'react';
import {
  Table, Button, Input, Select, Tag, Space, Modal, Form, message,
  Popconfirm, Tooltip, Typography,
} from 'antd';
import {
  PlusOutlined, EditOutlined, KeyOutlined, SearchOutlined,
} from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import {
  getUsers, createUser, updateUser, resetPassword,
} from '../api/branchUsers';
import { getRoles } from '../api/roles';
import { getErrorMessage } from '../utils/apiHelpers';
import { PAGINATION_CONFIG } from '../utils/constants';
import { useAuth } from '../context/AuthContext';
import { useBranch } from '../context/BranchContext';

const { Text } = Typography;

export default function BranchUsersPage() {
  const { t } = useTranslation();
  const { user: currentUser } = useAuth();
  const { selectedBranch } = useBranch();
  const [data, setData] = useState([]);
  const [roles, setRoles] = useState([]);
  const [loading, setLoading] = useState(false);
  const [pagination, setPagination] = useState({
    current: PAGINATION_CONFIG.DEFAULT_PAGE,
    pageSize: PAGINATION_CONFIG.DEFAULT_LIMIT,
    total: 0,
  });
  const [filters, setFilters] = useState({ search: '', status: undefined });
  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [modalLoading, setModalLoading] = useState(false);
  const [form] = Form.useForm();

  // Resolve the branch to display in the read-only Branch Assignments section.
  // Falls back to the user's primary branch name if BranchContext hasn't loaded yet.
  const currentBranchName =
    selectedBranch?.name ||
    currentUser?.primaryBranchName ||
    currentUser?.branches?.find((b) => b.id === currentUser?.primaryBranchId)?.name ||
    '—';

  const fetchUsers = useCallback(async (page, pageSize, currentFilters) => {
    setLoading(true);
    try {
      const params = {
        page: page || pagination.current,
        limit: pageSize || pagination.pageSize,
      };
      const f = currentFilters || filters;
      if (f.search) params.search = f.search;
      if (f.status) params.status = f.status;

      const res = await getUsers(params);
      setData(res.data || []);
      setPagination((prev) => ({
        ...prev,
        current: res.pagination?.page || 1,
        total: res.pagination?.totalItems || 0,
      }));
    } catch (error) {
      message.error(getErrorMessage(error, t('branchUsers.loadFailed')));
    } finally {
      setLoading(false);
    }
  }, [filters, pagination.current, pagination.pageSize, t]);

  const fetchRoles = useCallback(async () => {
    try {
      const res = await getRoles({ limit: 100 });
      // Server returns all branch-type roles. Defensively keep only branch roles
      // in case any other role_type slips through.
      const branchRoles = (res.data || []).filter((r) => r.role_type === 'branch');
      setRoles(branchRoles);
    } catch (error) {
      message.error(getErrorMessage(error, t('branchUsers.loadRolesFailed')));
    }
  }, [t]);

  useEffect(() => {
    fetchUsers(PAGINATION_CONFIG.DEFAULT_PAGE, PAGINATION_CONFIG.DEFAULT_LIMIT, filters);
    fetchRoles();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleTableChange = (pag) => {
    fetchUsers(pag.current, pag.pageSize, filters);
  };

  const handleSearch = (value) => {
    const newFilters = { ...filters, search: value };
    setFilters(newFilters);
    fetchUsers(1, pagination.pageSize, newFilters);
  };

  const handleFilterChange = (key, value) => {
    const newFilters = { ...filters, [key]: value };
    setFilters(newFilters);
    fetchUsers(1, pagination.pageSize, newFilters);
  };

  const openCreateModal = () => {
    setEditingUser(null);
    form.resetFields();
    setModalOpen(true);
  };

  const openEditModal = (record) => {
    setEditingUser(record);
    form.setFieldsValue({
      email: record.email,
      full_name: record.full_name,
      phone: record.phone,
      role_id: record.roles?.id || record.role_id,
    });
    setModalOpen(true);
  };

  const handleModalSubmit = async () => {
    try {
      const values = await form.validateFields();
      setModalLoading(true);

      if (editingUser) {
        await updateUser(editingUser.id, {
          full_name: values.full_name,
          phone: values.phone,
          role_id: values.role_id,
        });
        message.success(t('branchUsers.updateSuccess'));
      } else {
        await createUser({
          email: values.email,
          full_name: values.full_name,
          phone: values.phone,
          role_id: values.role_id,
        });
        message.success(t('branchUsers.createSuccess'));
      }
      setModalOpen(false);
      fetchUsers(pagination.current, pagination.pageSize, filters);
    } catch (error) {
      if (error.errorFields) return;
      message.error(getErrorMessage(error, t('branchUsers.saveFailed')));
    } finally {
      setModalLoading(false);
    }
  };

  const handleResetPassword = async (record) => {
    try {
      await resetPassword(record.id);
      message.success(t('branchUsers.resetPasswordSuccess'));
    } catch (error) {
      message.error(getErrorMessage(error, t('branchUsers.resetPasswordFailed')));
    }
  };

  const columns = [
    {
      title: t('branchUsers.fullName'),
      dataIndex: 'full_name',
      key: 'full_name',
    },
    {
      title: t('common.email'),
      dataIndex: 'email',
      key: 'email',
    },
    {
      title: t('common.phone'),
      dataIndex: 'phone',
      key: 'phone',
      render: (val) => val || '-',
    },
    {
      title: t('branchUsers.role'),
      key: 'role',
      render: (_, record) => record.roles?.name || '-',
    },
    {
      title: t('common.status'),
      dataIndex: 'status',
      key: 'status',
      render: (status) => (
        <Tag color={status === 'active' ? 'green' : 'red'}>
          {status === 'active' ? t('common.active') : t('common.inactive')}
        </Tag>
      ),
    },
    {
      title: t('common.actions'),
      key: 'actions',
      width: 100,
      render: (_, record) => (
        <Space size="small">
          <Tooltip title={t('common.edit')}>
            <Button type="text" icon={<EditOutlined />} onClick={() => openEditModal(record)} />
          </Tooltip>
          <Popconfirm title={t('branchUsers.resetPasswordConfirm')} onConfirm={() => handleResetPassword(record)}>
            <Tooltip title={t('auth.resetPassword')}>
              <Button type="text" icon={<KeyOutlined />} />
            </Tooltip>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <h2 style={{ margin: 0 }}>{t('branchUsers.title')}</h2>
        <Button type="primary" icon={<PlusOutlined />} onClick={openCreateModal}>
          {t('branchUsers.createUser')}
        </Button>
      </div>

      <Space style={{ marginBottom: 16 }} wrap>
        <Input.Search
          placeholder={t('common.search')}
          allowClear
          onSearch={handleSearch}
          style={{ width: 250 }}
          prefix={<SearchOutlined />}
        />
        <Select
          placeholder={t('common.status')}
          allowClear
          style={{ width: 120 }}
          onChange={(val) => handleFilterChange('status', val)}
          options={[
            { label: t('common.active'), value: 'active' },
            { label: t('common.inactive'), value: 'inactive' },
          ]}
        />
      </Space>

      <Table
        rowKey="id"
        columns={columns}
        dataSource={data}
        loading={loading}
        pagination={{
          current: pagination.current,
          pageSize: pagination.pageSize,
          total: pagination.total,
          showSizeChanger: true,
          pageSizeOptions: PAGINATION_CONFIG.PAGE_SIZE_OPTIONS,
          showTotal: (total) => t('common.totalItems', { count: total }),
        }}
        onChange={handleTableChange}
        scroll={{ x: 800 }}
      />

      {/* Create / Edit Modal */}
      <Modal
        title={editingUser ? t('branchUsers.editUser') : t('branchUsers.createUser')}
        open={modalOpen}
        onOk={handleModalSubmit}
        onCancel={() => { setModalOpen(false); }}
        confirmLoading={modalLoading}
        destroyOnClose
        width={560}
      >
        <Form form={form} layout="vertical">
          {/* Basic Info */}
          <Form.Item
            name="email"
            label={t('common.email')}
            rules={[
              { required: true, message: t('branchUsers.emailRequired') },
              { type: 'email', message: t('branchUsers.emailInvalid') },
            ]}
          >
            <Input placeholder="user@example.com" disabled={!!editingUser} />
          </Form.Item>
          <Form.Item
            name="full_name"
            label={t('branchUsers.fullName')}
            rules={[{ required: true, message: t('branchUsers.fullNameRequired') }]}
          >
            <Input placeholder={t('branchUsers.fullNamePlaceholder')} />
          </Form.Item>
          <Form.Item name="phone" label={t('common.phone')}>
            <Input placeholder={t('branchUsers.phonePlaceholder')} />
          </Form.Item>

          {/* Role — role_type is fixed to branch staff */}
          <Text strong style={{ display: 'block', margin: '16px 0 8px' }}>{t('branchUsers.roleConfiguration')}</Text>

          <Form.Item label={t('branchUsers.roleType')}>
            <Tag color="green" style={{ fontSize: 13, padding: '4px 10px' }}>BRANCH STAFF</Tag>
            <Text type="secondary" style={{ fontSize: 12, marginLeft: 8 }}>
              {t('branchUsers.branchStaffNote')}
            </Text>
          </Form.Item>

          <Form.Item
            name="role_id"
            label={t('branchUsers.role')}
            rules={[{ required: true, message: t('branchUsers.roleRequired') }]}
          >
            <Select placeholder={t('branchUsers.selectRole')} showSearch optionFilterProp="label">
              {roles.map((role) => (
                <Select.Option key={role.id} value={role.id} label={role.name}>
                  {role.name}
                </Select.Option>
              ))}
            </Select>
          </Form.Item>

          {/* Branch Assignment — read-only, locked to current branch */}
          <Text strong style={{ display: 'block', margin: '16px 0 8px' }}>{t('branchUsers.branchAssignment')}</Text>
          <div style={{
            border: '1px solid #f0f0f0',
            borderRadius: 6,
            padding: '10px 14px',
            background: '#fafafa',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}>
            <div>
              <Text strong>{currentBranchName}</Text>
              <Tag color="blue" style={{ marginLeft: 8 }}>{t('branchUsers.primary')}</Tag>
            </div>
            <Text type="secondary" style={{ fontSize: 12 }}>
              {t('branchUsers.autoAssignedReadOnly')}
            </Text>
          </div>
          <Text type="secondary" style={{ fontSize: 12, display: 'block', marginTop: 6 }}>
            {t('branchUsers.branchAssignmentNote')}
          </Text>
        </Form>
      </Modal>
    </div>
  );
}
