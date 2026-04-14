import { useState, useEffect, useCallback } from 'react';
import { Layout, Space, Avatar, Dropdown, Typography, Button, Select, Badge, Modal, Radio, message } from 'antd';
import {
  UserOutlined,
  LogoutOutlined,
  MenuOutlined,
  ShopOutlined,
  BellOutlined,
  GlobalOutlined,
  CheckCircleFilled,
} from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../context/AuthContext';
import { useApp } from '../../context/AppContext';
import { useBranch } from '../../context/BranchContext';
import { getUnreadCount } from '../../api/notifications';
import { LANGUAGE_STORAGE_KEY } from '../../i18n';
import { LAYOUT_CONFIG } from '../../utils/constants';
import logo from '../../assets/az-ebike-word-logo.png';

const { Header } = Layout;
const { Text } = Typography;

const LANGUAGE_OPTIONS = [
  { value: 'en', label: 'English' },
  { value: 'zh-CN', label: '中文' },
  { value: 'ms-MY', label: 'Bahasa Melayu' },
];

export default function AppHeader() {
  const { t } = useTranslation();
  const { user, logout, updateLanguage } = useAuth();
  const { isMobile, toggleMobileDrawer } = useApp();
  const { selectedBranchId, switchBranch } = useBranch();
  const navigate = useNavigate();

  const displayName = user?.fullName || user?.email || 'User';
  const [unreadCount, setUnreadCount] = useState(0);

  // Language picker state
  const currentLanguage =
    localStorage.getItem(LANGUAGE_STORAGE_KEY) || user?.languagePref || 'en';
  const [langModalOpen, setLangModalOpen] = useState(false);
  const [pendingLanguage, setPendingLanguage] = useState(currentLanguage);
  const [savingLanguage, setSavingLanguage] = useState(false);

  const openLanguageModal = () => {
    setPendingLanguage(currentLanguage);
    setLangModalOpen(true);
  };

  const handleConfirmLanguage = async () => {
    if (pendingLanguage === currentLanguage) {
      setLangModalOpen(false);
      return;
    }
    setSavingLanguage(true);
    const result = await updateLanguage(pendingLanguage);
    setSavingLanguage(false);

    if (result.success) {
      localStorage.setItem(LANGUAGE_STORAGE_KEY, pendingLanguage);
      message.success(t('language.updated'));
      setTimeout(() => window.location.reload(), 400);
    } else {
      message.error(result.error || t('language.updateFailed'));
    }
  };

  const fetchUnreadCount = useCallback(async () => {
    try {
      const res = await getUnreadCount();
      setUnreadCount(res.data?.count || 0);
    } catch { /* ignore */ }
  }, []);

  useEffect(() => {
    if (user) {
      fetchUnreadCount();
      const interval = setInterval(fetchUnreadCount, 60000);
      return () => clearInterval(interval);
    }
  }, [user, fetchUnreadCount]);
  const branches = user?.branches || [];
  const hasMultipleBranches = branches.length > 1;

  const userMenuItems = [
    {
      key: 'profile',
      icon: <UserOutlined />,
      label: t('header.profile'),
    },
    { type: 'divider' },
    {
      key: 'logout',
      icon: <LogoutOutlined />,
      label: t('header.logout'),
      danger: true,
    },
  ];

  const handleUserMenuClick = async ({ key }) => {
    if (key === 'logout') {
      await logout();
      navigate('/login', { replace: true });
    } else if (key === 'profile') {
      navigate('/profile');
    } else if (key === 'language') {
      openLanguageModal();
    }
  };

  return (
    <Header
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        zIndex: 10,
        height: LAYOUT_CONFIG.HEADER_HEIGHT,
        lineHeight: `${LAYOUT_CONFIG.HEADER_HEIGHT}px`,
        background: '#1d1d1d',
        borderBottom: 'none',
        padding: '0 16px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
      }}
    >
      {/* Left: hamburger + logo + branch */}
      <Space size="middle" align="center">
        {isMobile && (
          <Button
            type="text"
            icon={<MenuOutlined style={{ color: '#fff' }} />}
            onClick={toggleMobileDrawer}
            style={{ fontSize: 18, color: '#fff' }}
          />
        )}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            lineHeight: 1,
          }}
          onClick={() => navigate('/dashboard')}
        >
          <img
            src={logo}
            alt="AZ E-Bike"
            style={{ height: 26, filter: 'brightness(0) invert(1)', objectFit: 'contain', display: 'block' }}
          />
          <span
            style={{
              marginTop: 4,
              fontSize: 9,
              fontWeight: 600,
              color: '#85c4bd',
              letterSpacing: '1.5px',
              textTransform: 'uppercase',
              lineHeight: 1,
              textAlign: 'center',
            }}
          >
            Branch Portal
          </span>
        </div>
        <div style={{ borderLeft: '1px solid rgba(255,255,255,0.15)', height: 24 }} className="hide-on-mobile" />
        <Select
          value={selectedBranchId}
          size="small"
          style={{ minWidth: 180 }}
          options={branches.map((b) => ({ value: b.id, label: b.name }))}
          onChange={hasMultipleBranches ? switchBranch : undefined}
          open={hasMultipleBranches ? undefined : false}
          showSearch={false}
          className="hide-on-mobile branch-selector-dark"
          popupClassName="branch-selector-dark-dropdown"
          suffixIcon={<ShopOutlined style={{ color: '#ffffff' }} />}
        />
      </Space>

      {/* Right: notifications + user dropdown */}
      <Space size="middle" align="center">
        <Badge count={unreadCount} size="small" offset={[-2, 2]}>
          <Button
            type="text"
            icon={<BellOutlined style={{ fontSize: 18, color: '#fff' }} />}
            onClick={() => navigate('/notifications')}
          />
        </Badge>
        <Dropdown menu={{ items: userMenuItems, onClick: handleUserMenuClick }} trigger={['click']} placement="bottomRight">
          <div style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 8 }}>
            <Avatar
              size={32}
              icon={<UserOutlined />}
              style={{ backgroundColor: '#85c4bd', flexShrink: 0 }}
            />
            {!isMobile && (
              <Text strong style={{ maxWidth: 120, color: '#fff', lineHeight: '32px' }} ellipsis>
                {displayName}
              </Text>
            )}
          </div>
        </Dropdown>
      </Space>

      <Modal
        title={<span><GlobalOutlined style={{ marginRight: 8 }} />{t('language.title')}</span>}
        open={langModalOpen}
        onCancel={() => setLangModalOpen(false)}
        onOk={handleConfirmLanguage}
        okText={t('language.confirm')}
        cancelText={t('common.cancel')}
        confirmLoading={savingLanguage}
        destroyOnClose
      >
        <Text type="secondary" style={{ display: 'block', marginBottom: 16 }}>
          {t('language.description')}
        </Text>
        <Radio.Group
          value={pendingLanguage}
          onChange={(e) => setPendingLanguage(e.target.value)}
          style={{ width: '100%' }}
        >
          <Space direction="vertical" style={{ width: '100%' }} size={8}>
            {LANGUAGE_OPTIONS.map((opt) => {
              const selected = pendingLanguage === opt.value;
              return (
                <div
                  key={opt.value}
                  onClick={() => setPendingLanguage(opt.value)}
                  style={{
                    border: `1px solid ${selected ? '#1d1d1d' : '#E0E0E0'}`,
                    borderRadius: 8,
                    padding: '12px 16px',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    background: selected ? '#FAFAFA' : '#FFFFFF',
                    transition: 'all 0.15s',
                  }}
                >
                  <Radio value={opt.value} style={{ fontWeight: 500, fontSize: 14 }}>
                    {opt.label}
                  </Radio>
                  {selected && <CheckCircleFilled style={{ color: '#1d1d1d', fontSize: 18 }} />}
                </div>
              );
            })}
          </Space>
        </Radio.Group>
      </Modal>
    </Header>
  );
}
