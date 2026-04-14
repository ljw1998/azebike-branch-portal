export const API_CONFIG = {
  BASE_URL: import.meta.env.VITE_API_BASE_URL || 'http://localhost:5002/api/v1',
  DEV_TOKEN: import.meta.env.VITE_DEV_TOKEN || '',
  TIMEOUT: 10000,
};

export const MODULES = {
  DASHBOARD: 'dashboard',
  ORDERS: 'orders',
  CATALOGUE: 'catalogue',
  CUSTOMERS: 'customers',
  WALKINS: 'walkins',
  REPAIRS: 'repairs',
  QUOTATIONS: 'quotations',
  INVOICES: 'invoices',
  LOANS: 'loans',
  CHECKLISTS: 'checklists',
  USERS: 'users',
  SETTINGS: 'settings',
};

export const MODULE_PERMISSIONS = {
  [MODULES.DASHBOARD]: [],
  [MODULES.ORDERS]: ['orders.create', 'orders.view', 'orders.approve_branch'],
  [MODULES.CATALOGUE]: ['catalogue.view'],
  [MODULES.CUSTOMERS]: ['customers.manage'],
  [MODULES.WALKINS]: ['walkins.create', 'walkins.view'],
  CRM_DASHBOARD: ['walkins.view'],
  [MODULES.REPAIRS]: ['repair_orders.create'],
  [MODULES.QUOTATIONS]: ['quotations.approve', 'quotations.view'],
  [MODULES.INVOICES]: ['invoices.view'],
  [MODULES.LOANS]: ['loan_applications.create'],
  [MODULES.CHECKLISTS]: ['checklists.complete'],
  [MODULES.USERS]: ['branch_users.manage'],
  [MODULES.SETTINGS]: [],
};

export const SIDEBAR_CONFIG = {
  WIDTH: 220,
  COLLAPSED_WIDTH: 64,
  DRAWER_WIDTH: 260,
  BG_COLOR: '#1d1d1d',
  ACCENT_COLOR: '#85c4bd',
};

export const LAYOUT_CONFIG = {
  HEADER_HEIGHT: 64,
  CONTENT_BG: '#F5F5F5',
  CONTENT_PADDING: 24,
};

export const CURRENCY = {
  CODE: 'MYR',
  SYMBOL: 'RM',
  LOCALE: 'en-MY',
};

export const PAGINATION_CONFIG = { DEFAULT_PAGE: 1, DEFAULT_LIMIT: 20, PAGE_SIZE_OPTIONS: [10, 20, 50, 100] };
