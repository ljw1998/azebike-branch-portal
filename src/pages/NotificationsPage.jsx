import { useState, useEffect, useCallback } from 'react';
import { Table, Button, Tag, Space, message, Tooltip } from 'antd';
import { CheckOutlined, CheckCircleOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { getNotifications, markAsRead, markAllAsRead } from '../api/notifications';
import { getErrorMessage } from '../utils/apiHelpers';
import { PAGINATION_CONFIG } from '../utils/constants';
import dayjs from 'dayjs';

export default function NotificationsPage() {
  const { t } = useTranslation();
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(false);
  const [markAllLoading, setMarkAllLoading] = useState(false);
  const [pagination, setPagination] = useState({
    current: PAGINATION_CONFIG.DEFAULT_PAGE,
    pageSize: PAGINATION_CONFIG.DEFAULT_LIMIT,
    total: 0,
  });

  const fetchNotifications = useCallback(async (page, pageSize) => {
    setLoading(true);
    try {
      const res = await getNotifications({
        page: page || pagination.current,
        limit: pageSize || pagination.pageSize,
      });
      setData(res.data || []);
      setPagination((prev) => ({
        ...prev,
        current: res.pagination?.page || 1,
        total: res.pagination?.totalItems || 0,
      }));
    } catch (error) {
      message.error(getErrorMessage(error, t('notifications.loadFailed')));
    } finally {
      setLoading(false);
    }
  }, [pagination.current, pagination.pageSize, t]);

  useEffect(() => {
    fetchNotifications(PAGINATION_CONFIG.DEFAULT_PAGE, PAGINATION_CONFIG.DEFAULT_LIMIT);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleTableChange = (pag) => {
    fetchNotifications(pag.current, pag.pageSize);
  };

  const handleMarkRead = async (record) => {
    try {
      await markAsRead(record.id);
      fetchNotifications(pagination.current, pagination.pageSize);
    } catch (error) {
      message.error(getErrorMessage(error));
    }
  };

  const handleMarkAllRead = async () => {
    setMarkAllLoading(true);
    try {
      await markAllAsRead();
      message.success(t('notifications.markAllRead'));
      fetchNotifications(pagination.current, pagination.pageSize);
    } catch (error) {
      message.error(getErrorMessage(error));
    } finally {
      setMarkAllLoading(false);
    }
  };

  const columns = [
    {
      title: t('common.type'),
      dataIndex: 'type',
      key: 'type',
      width: 120,
      render: (type) => <Tag>{type?.toUpperCase()}</Tag>,
    },
    {
      title: t('common.name'),
      dataIndex: 'title',
      key: 'title',
    },
    {
      title: t('common.notes'),
      dataIndex: 'message',
      key: 'message',
      ellipsis: true,
    },
    {
      title: t('common.status'),
      dataIndex: 'is_read',
      key: 'is_read',
      width: 80,
      render: (isRead) => (
        <Tag color={isRead ? 'green' : 'orange'}>{isRead ? t('common.yes') : t('common.no')}</Tag>
      ),
    },
    {
      title: t('common.date'),
      dataIndex: 'created_at',
      key: 'created_at',
      width: 160,
      render: (val) => (val ? dayjs(val).format('YYYY-MM-DD HH:mm') : '-'),
    },
    {
      title: t('common.actions'),
      key: 'actions',
      width: 120,
      render: (_, record) => (
        <Space size="small">
          {!record.is_read && (
            <Tooltip title={t('notifications.markAllRead')}>
              <Button type="text" icon={<CheckOutlined />} onClick={() => handleMarkRead(record)} />
            </Tooltip>
          )}
        </Space>
      ),
    },
  ];

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <h2 style={{ margin: 0 }}>{t('notifications.title')}</h2>
        <Button
          icon={<CheckCircleOutlined />}
          onClick={handleMarkAllRead}
          loading={markAllLoading}
        >
          {t('notifications.markAllRead')}
        </Button>
      </div>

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
        rowClassName={(record) => (!record.is_read ? 'ant-table-row-unread' : '')}
        locale={{ emptyText: t('notifications.noNotifications') }}
      />
    </div>
  );
}
