import { Layout } from 'antd';
import { Outlet } from 'react-router-dom';
import AppHeader from './AppHeader';
import MainSidebar from './MainSidebar';
import { useApp } from '../../context/AppContext';
import { LAYOUT_CONFIG, SIDEBAR_CONFIG } from '../../utils/constants';

const { Content } = Layout;

export default function AppLayout() {
  const { isMobile, sidebarCollapsed } = useApp();

  const sidebarWidth = isMobile
    ? 0
    : sidebarCollapsed
      ? SIDEBAR_CONFIG.COLLAPSED_WIDTH
      : SIDEBAR_CONFIG.WIDTH;

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <AppHeader />
      <Layout style={{ marginTop: LAYOUT_CONFIG.HEADER_HEIGHT }}>
        <MainSidebar />
        <Layout
          style={{
            marginLeft: sidebarWidth,
            transition: 'margin-left 0.2s',
          }}
        >
          <Content
            style={{
              padding: LAYOUT_CONFIG.CONTENT_PADDING,
              background: LAYOUT_CONFIG.CONTENT_BG,
              minHeight: `calc(100vh - ${LAYOUT_CONFIG.HEADER_HEIGHT}px)`,
            }}
          >
            <Outlet />
          </Content>
        </Layout>
      </Layout>
    </Layout>
  );
}
