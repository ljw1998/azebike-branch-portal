import { useMemo } from 'react';
import { Layout, Menu, Drawer } from 'antd';
import {
  DashboardOutlined,
  ShoppingCartOutlined,
  AppstoreOutlined,
  TeamOutlined,
  PhoneOutlined,
  ToolOutlined,
  FileTextOutlined,
  DollarOutlined,
  BankOutlined,
  CheckSquareOutlined,
  UserOutlined,
  SolutionOutlined,
  FileProtectOutlined,
} from '@ant-design/icons';
import { useNavigate, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../context/AuthContext';
import { useApp } from '../../context/AppContext';
import { useNavigationGuard } from '../../context/NavigationGuardContext';
import { hasAnyPermission } from '../../utils/permissions';
import { MODULES, MODULE_PERMISSIONS, SIDEBAR_CONFIG, LAYOUT_CONFIG } from '../../utils/constants';

const { Sider } = Layout;

const buildMenuItems = (t) => [
  {
    type: 'group',
    label: t('nav.groupMain'),
    children: [
      { key: '/dashboard', icon: <DashboardOutlined />, label: t('nav.dashboard'), module: MODULES.DASHBOARD },
      { key: '/crm', icon: <DashboardOutlined />, label: 'CRM Dashboard', module: 'CRM_DASHBOARD' },
    ],
  },
  {
    type: 'group',
    label: t('nav.groupOrderPipeline'),
    children: [
      { key: '/customers', icon: <TeamOutlined />, label: t('nav.customers'), module: MODULES.CUSTOMERS },
      { key: '/orders', icon: <ShoppingCartOutlined />, label: t('nav.salesOrders'), module: MODULES.ORDERS },
      { key: '/loan-applications', icon: <FileProtectOutlined />, label: t('nav.loanApplications'), module: MODULES.LOANS },
    ],
  },
  {
    type: 'group',
    label: t('nav.groupRepairPipeline'),
    children: [
      { key: '/repairs', icon: <ToolOutlined />, label: t('nav.repairOrders'), module: MODULES.REPAIRS },
      { key: '/quotations', icon: <SolutionOutlined />, label: t('nav.quotations'), module: MODULES.QUOTATIONS },
    ],
  },
  {
    type: 'group',
    label: t('nav.groupFinance'),
    children: [
      { key: '/invoices', icon: <DollarOutlined />, label: t('nav.invoices'), module: MODULES.INVOICES },
    ],
  },
  {
    type: 'group',
    label: t('nav.groupCRM'),
    children: [
      { key: '/walkins', icon: <PhoneOutlined />, label: t('nav.walkins'), module: MODULES.WALKINS },
    ],
  },
  {
    type: 'group',
    label: t('nav.groupOperations'),
    children: [
      { key: '/checklists', icon: <CheckSquareOutlined />, label: t('nav.checklists'), module: MODULES.CHECKLISTS },
    ],
  },
  {
    type: 'group',
    label: t('nav.groupManagement'),
    children: [
      { key: '/users', icon: <UserOutlined />, label: t('nav.branchUsers'), module: MODULES.USERS },
    ],
  },
];

export default function MainSidebar() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { t } = useTranslation();
  const { user } = useAuth();
  const { sidebarCollapsed, isMobile, mobileDrawerOpen, setMobileDrawerOpen } = useApp();
  const { confirmNavigation } = useNavigationGuard();

  const rawMenuItems = useMemo(() => buildMenuItems(t), [t]);

  const menuItems = useMemo(() => {
    return rawMenuItems.map((group) => {
      const filteredChildren = group.children.filter((item) => {
        const perms = MODULE_PERMISSIONS[item.module];
        if (!perms || perms.length === 0) return true;
        return hasAnyPermission(user, perms);
      });
      if (filteredChildren.length === 0) return null;
      return {
        type: 'group',
        label: group.label,
        children: filteredChildren.map(({ module, ...rest }) => rest),
      };
    }).filter(Boolean);
  }, [user, rawMenuItems]);

  const selectedKey = useMemo(() => {
    const allKeys = rawMenuItems.flatMap(g => g.children.map(c => c.key));
    return allKeys
      .sort((a, b) => b.length - a.length)
      .find((key) => pathname === key || pathname.startsWith(key + '/')) || '/dashboard';
  }, [pathname, rawMenuItems]);

  const handleMenuClick = async ({ key }) => {
    const canNavigate = await confirmNavigation(key);
    if (!canNavigate) return;
    navigate(key);
    if (isMobile) setMobileDrawerOpen(false);
  };

  const menuContent = (
    <Menu
      mode="inline"
      theme="dark"
      selectedKeys={[selectedKey]}
      items={menuItems}
      onClick={handleMenuClick}
      style={{ background: SIDEBAR_CONFIG.BG_COLOR, borderRight: 0 }}
    />
  );

  if (isMobile) {
    return (
      <Drawer
        placement="left"
        open={mobileDrawerOpen}
        onClose={() => setMobileDrawerOpen(false)}
        width={SIDEBAR_CONFIG.DRAWER_WIDTH}
        styles={{
          body: { padding: 0, background: SIDEBAR_CONFIG.BG_COLOR },
          header: { background: SIDEBAR_CONFIG.BG_COLOR, borderBottom: '1px solid rgba(255,255,255,0.1)' },
        }}
        closable={false}
      >
        {menuContent}
      </Drawer>
    );
  }

  return (
    <Sider
      collapsed={sidebarCollapsed}
      collapsedWidth={SIDEBAR_CONFIG.COLLAPSED_WIDTH}
      width={SIDEBAR_CONFIG.WIDTH}
      style={{
        background: SIDEBAR_CONFIG.BG_COLOR,
        position: 'fixed',
        top: LAYOUT_CONFIG.HEADER_HEIGHT,
        left: 0,
        bottom: 0,
        height: `calc(100vh - ${LAYOUT_CONFIG.HEADER_HEIGHT}px)`,
        overflow: 'auto',
        zIndex: 9,
      }}
      trigger={null}
    >
      {menuContent}
    </Sider>
  );
}
