import React from 'react';
import ReactDOM from 'react-dom/client';
import { ConfigProvider } from 'antd';
import enUS from 'antd/locale/en_US';
import zhCN from 'antd/locale/zh_CN';
import msMY from 'antd/locale/ms_MY';
import App from './App';
import './styles/index.css';
import './i18n';
import i18n from './i18n';

const ANTD_LOCALES = {
  en: enUS,
  'zh-CN': zhCN,
  'ms-MY': msMY,
};

// AZ E-Bike Brand Theme — shared with admin portal
// Primary: Dark/Black (#1d1d1d) from brand
// Accent: Teal (#85c4bd) for highlights
const primaryColor = '#1d1d1d';

const theme = {
  token: {
    fontFamily: "'Poppins', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
    fontSize: 14,

    colorPrimary: primaryColor,
    colorPrimaryHover: '#333333',
    colorPrimaryActive: '#000000',
    colorPrimaryBg: 'rgba(29, 29, 29, 0.06)',
    colorPrimaryBgHover: 'rgba(29, 29, 29, 0.1)',
    colorPrimaryBorder: primaryColor,
    colorPrimaryBorderHover: '#333333',
    colorPrimaryText: primaryColor,
    colorPrimaryTextHover: '#333333',
    colorPrimaryTextActive: '#000000',

    colorLink: primaryColor,
    colorLinkHover: '#333333',
    colorLinkActive: '#000000',

    colorSuccess: '#52C41A',
    colorError: '#FF4D4F',
    colorWarning: '#FAAD14',
    colorInfo: '#1890FF',

    colorText: 'rgba(0, 0, 0, 0.85)',
    colorTextSecondary: 'rgba(0, 0, 0, 0.45)',
    colorTextTertiary: 'rgba(0, 0, 0, 0.35)',
    colorTextQuaternary: 'rgba(0, 0, 0, 0.25)',

    colorBgContainer: '#FFFFFF',
    colorBgElevated: '#FFFFFF',
    colorBgLayout: '#F5F5F5',

    colorBorder: '#E8E8E8',
    colorBorderSecondary: '#F0F0F0',
    borderRadius: 6,
    borderRadiusLG: 8,
    borderRadiusSM: 4,

    controlHeight: 36,
    controlHeightLG: 44,
    controlHeightSM: 28,
  },
  components: {
    Button: {
      controlHeight: 36,
      controlHeightLG: 44,
      borderRadius: 6,
      primaryShadow: 'none',
      defaultShadow: 'none',
      fontWeight: 500,
    },
    Input: {
      controlHeight: 36,
      controlHeightLG: 44,
      borderRadius: 6,
    },
    Select: {
      controlHeight: 36,
      controlHeightLG: 44,
      borderRadius: 6,
      optionSelectedBg: 'rgba(29, 29, 29, 0.08)',
    },
    Menu: {
      itemBg: 'transparent',
      itemSelectedBg: 'rgba(133, 196, 189, 0.15)',
      itemSelectedColor: '#85c4bd',
      itemHoverBg: 'rgba(255, 255, 255, 0.08)',
      itemColor: 'rgba(255, 255, 255, 0.65)',
      darkItemBg: '#1d1d1d',
      darkItemSelectedBg: 'rgba(133, 196, 189, 0.15)',
      darkItemSelectedColor: '#85c4bd',
      darkItemHoverBg: 'rgba(255, 255, 255, 0.08)',
      darkItemColor: 'rgba(255, 255, 255, 0.65)',
      darkSubMenuItemBg: '#141414',
    },
    Card: {
      borderRadiusLG: 8,
    },
    Table: {
      headerBg: '#FAFAFA',
      headerColor: 'rgba(0, 0, 0, 0.85)',
      rowHoverBg: '#FAFAFA',
    },
    Tabs: {
      itemSelectedColor: primaryColor,
      itemHoverColor: '#333333',
      inkBarColor: primaryColor,
    },
    Modal: {
      contentBg: '#FFFFFF',
      headerBg: '#FFFFFF',
    },
    Tag: {
      defaultBg: '#F5F5F5',
    },
  },
};

ReactDOM.createRoot(document.getElementById('root')).render(
  <ConfigProvider theme={theme} locale={ANTD_LOCALES[i18n.language] || enUS}>
    <App />
  </ConfigProvider>
);
