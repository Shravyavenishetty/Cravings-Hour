import { Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { ProtectedRoute } from './components/ProtectedRoute';
import { AdvancesPage } from './pages/AdvancesPage';
import { AuditPage } from './pages/AuditPage';
import { CashBankPage } from './pages/CashBankPage';
import { DailyClosingPage } from './pages/DailyClosingPage';
import { DashboardPage } from './pages/DashboardPage';
import { DistributionsPage } from './pages/DistributionsPage';
import { LoginPage } from './pages/LoginPage';
import { MenuPage } from './pages/MenuPage';
import { OrdersPage } from './pages/OrdersPage';
import { OwnershipPage } from './pages/OwnershipPage';
import { PartnerDetailPage } from './pages/PartnerDetailPage';
import { PartnersPage } from './pages/PartnersPage';
import { ProfitLossPage } from './pages/ProfitLossPage';
import { ReportsPage } from './pages/ReportsPage';
import { SettingsPage } from './pages/SettingsPage';
import { SharingPage } from './pages/SharingPage';
import { TransactionsPage } from './pages/TransactionsPage';

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />

      <Route element={<ProtectedRoute />}>
        <Route element={<Layout />}>
          <Route index element={<DashboardPage />} />
          <Route path="orders" element={<OrdersPage />} />
          <Route path="menu" element={<MenuPage />} />
          <Route path="partners" element={<PartnersPage />} />
          <Route path="partners/:id" element={<PartnerDetailPage />} />
          <Route path="ownership" element={<OwnershipPage />} />
          <Route path="sales" element={<TransactionsPage type="sale" title="Sales" subtitle="Record cash, UPI and split sales, then review the daily ledger." />} />
          <Route path="purchases" element={<TransactionsPage type="purchase" title="Purchases" subtitle="Track inventory purchases with supplier and category details." />} />
          <Route path="expenses" element={<TransactionsPage type="expense" title="Expenses" subtitle="Capture operating expenses with a cash and UPI split." />} />
          <Route path="cash-bank" element={<CashBankPage />} />
          <Route path="daily-closing" element={<DailyClosingPage />} />
          <Route path="sharing" element={<SharingPage />} />
          <Route path="advances" element={<AdvancesPage />} />
          <Route path="distributions" element={<DistributionsPage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="audit" element={<AuditPage />} />
          <Route path="reports" element={<ReportsPage />} />
          <Route path="profit-loss" element={<ProfitLossPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Route>
    </Routes>
  );
}
