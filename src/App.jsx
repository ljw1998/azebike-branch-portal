import { BrowserRouter as Router, Routes, Route, Navigate, useNavigate } from 'react-router-dom';
import { Result, Button } from 'antd';
import { useTranslation } from 'react-i18next';
import { AuthProvider } from './context/AuthContext';
import { AppProvider } from './context/AppContext';
import { BranchProvider } from './context/BranchContext';
import { NavigationGuardProvider } from './context/NavigationGuardContext';
import ProtectedRoute from './components/auth/ProtectedRoute';
import AppLayout from './components/layout/AppLayout';
import LoginPage from './pages/LoginPage';
import ForgotPasswordPage from './pages/ForgotPasswordPage';
import ResetPasswordPage from './pages/ResetPasswordPage';
import ChangePasswordPage from './pages/ChangePasswordPage';
import DashboardPage from './pages/DashboardPage';
import CataloguePage from './pages/CataloguePage';
import CustomersPage from './pages/CustomersPage';
import OrdersPage from './pages/OrdersPage';
import OrderWizard from './pages/order-wizard/OrderWizard';
import OrderDetailPage from './pages/OrderDetailPage';
import ProductDetailPage from './pages/ProductDetailPage';
import WalkinsPage from './pages/WalkinsPage';
import CrmDashboardPage from './pages/CrmDashboardPage';
import ChecklistCompliancePage from './pages/ChecklistCompliancePage';
import RepairsPage from './pages/RepairsPage';
import RepairDetailPage from './pages/RepairDetailPage';
import RepairWizard from './pages/order-wizard/RepairWizard';
import LoanApplicationsPage from './pages/LoanApplicationsPage';
import LoanApplicationFormPage from './pages/LoanApplicationFormPage';
import LoanApplicationDetailPage from './pages/LoanApplicationDetailPage';
import InvoicesPage from './pages/InvoicesPage';
import InvoiceDetailPage from './pages/InvoiceDetailPage';
import QuotationsPage from './pages/QuotationsPage';
import QuotationDetailPage from './pages/QuotationDetailPage';
import NotificationsPage from './pages/NotificationsPage';
import BranchUsersPage from './pages/BranchUsersPage';
import ProfilePage from './pages/ProfilePage';

function ComingSoon() {
  const navigate = useNavigate();
  const { t } = useTranslation();
  return (
    <Result
      status="info"
      title={t('common.comingSoon')}
      subTitle={t('common.moduleUnderDevelopment')}
      extra={<Button type="primary" onClick={() => navigate('/dashboard')}>{t('common.backToDashboard')}</Button>}
    />
  );
}

export default function App() {
  return (
    <Router>
      <AuthProvider>
        <BranchProvider>
        <AppProvider>
        <NavigationGuardProvider>
          <Routes>
            {/* Public routes */}
            <Route path="/login" element={<LoginPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />

            {/* Protected: force change password */}
            <Route
              path="/change-password"
              element={
                <ProtectedRoute>
                  <ChangePasswordPage />
                </ProtectedRoute>
              }
            />

            {/* Protected app routes */}
            <Route
              element={
                <ProtectedRoute requirePasswordChanged>
                  <AppLayout />
                </ProtectedRoute>
              }
            >
              <Route path="/" element={<Navigate to="/dashboard" replace />} />
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="/catalogue" element={<CataloguePage />} />
              <Route path="/customers" element={<CustomersPage />} />
              <Route path="/orders" element={<OrdersPage />} />
              <Route path="/orders/new" element={<OrderWizard />} />
              <Route path="/orders/:id/edit" element={<OrderWizard />} />
              <Route path="/orders/:id" element={<OrderDetailPage />} />
              <Route path="/catalogue/:id" element={<ProductDetailPage />} />
              <Route path="/crm" element={<CrmDashboardPage />} />
              <Route path="/walkins" element={<WalkinsPage />} />
              <Route path="/checklists" element={<ChecklistCompliancePage />} />
              <Route path="/repairs" element={<RepairsPage />} />
              <Route path="/repairs/new" element={<RepairWizard />} />
              <Route path="/repairs/:id/edit" element={<RepairWizard />} />
              <Route path="/repairs/:id" element={<RepairDetailPage />} />
              <Route path="/loan-applications" element={<LoanApplicationsPage />} />
              <Route path="/loan-applications/new" element={<LoanApplicationFormPage />} />
              <Route path="/loan-applications/:id/edit" element={<LoanApplicationFormPage />} />
              <Route path="/loan-applications/:id" element={<LoanApplicationDetailPage />} />
              <Route path="/invoices" element={<InvoicesPage />} />
              <Route path="/invoices/:id" element={<InvoiceDetailPage />} />
              <Route path="/quotations" element={<QuotationsPage />} />
              <Route path="/quotations/:id" element={<QuotationDetailPage />} />
              <Route path="/notifications" element={<NotificationsPage />} />
              <Route path="/users" element={<BranchUsersPage />} />
              <Route path="/profile" element={<ProfilePage />} />
              <Route path="*" element={<ComingSoon />} />
            </Route>
          </Routes>
        </NavigationGuardProvider>
        </AppProvider>
        </BranchProvider>
      </AuthProvider>
    </Router>
  );
}
