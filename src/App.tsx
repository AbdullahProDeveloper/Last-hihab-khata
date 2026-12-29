/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// =====================================================================
// Smart Shop Management Pro — মূল অ্যাপ রাউটার ও গ্লোবাল মডাল কন্টেইনার
// লগইন থাকলে Shell লেআউটের ভেতরে নির্বাচিত পেজ দেখায়; নাহলে AuthView।
// =====================================================================
import React from 'react';
import {AuthView} from './components/AuthView';
import {CalculatorModal} from './components/CalculatorModal';
import {ConfirmModal} from './components/ConfirmModal';
import {InstallAppModal} from './components/InstallAppModal';
import {InvoiceModal} from './components/InvoiceModal';
import {QueueModal} from './components/QueueModal';
import {Shell} from './components/Shell';
import {ShopLogo} from './components/ShopLogo';
import {CommandPalette, ShortcutsModal} from './components/ShortcutsModal';
import {ToastBox} from './components/ToastBox';
import {AppProvider, useApp} from './context/AppContext';
import {AdminView} from './views/AdminView';
import {BarcodesView} from './views/BarcodesView';
import {CashboxView} from './views/CashboxView';
import {CustomersDueView} from './views/CustomersDueView';
import {DashboardView} from './views/DashboardView';
import {ExpensesView} from './views/ExpensesView';
import {InventoryView} from './views/InventoryView';
import {InvoicesView} from './views/InvoicesView';
import {POSView} from './views/POSView';
import {PurchasesView} from './views/PurchasesView';
import {ReportsView} from './views/ReportsView';
import {SalesView} from './views/SalesView';
import {SearchView} from './views/SearchView';
import {SettingsView} from './views/SettingsView';
import {SuppliersView} from './views/SuppliersView';

const AppInner: React.FC = () => {
  const {user, loading, view, shopName, t} = useApp();

  if (loading) {
    return (
      <div
        className="min-h-dvh flex flex-col items-center justify-center gap-3"
        style={{backgroundColor: 'var(--bg)'}}
      >
        <ShopLogo size="xl" />
        <div className="font-semibold text-base">{shopName}</div>
        <div className="text-xs app-text-muted">
          {t('লোড হচ্ছে...', 'Loading workspace...')}
        </div>
      </div>
    );
  }

  return (
    <>
      {!user ? (
        <AuthView />
      ) : (
        <Shell>
          {view === 'dashboard' && <DashboardView />}
          {view === 'pos' && <POSView />}
          {view === 'sales' && <SalesView />}
          {view === 'inventory' && <InventoryView />}
          {view === 'purchases' && <PurchasesView />}
          {view === 'expenses' && <ExpensesView />}
          {view === 'due' && <CustomersDueView />}
          {view === 'suppliers' && <SuppliersView />}
          {view === 'cashbox' && <CashboxView />}
          {view === 'invoices' && <InvoicesView />}
          {view === 'barcodes' && <BarcodesView />}
          {view === 'reports' && <ReportsView />}
          {view === 'search' && <SearchView />}
          {view === 'admin' && <AdminView />}
          {view === 'settings' && <SettingsView />}
        </Shell>
      )}

      {/* Global Overlays & Modals */}
      <ToastBox />
      <ConfirmModal />
      <CalculatorModal />
      <InstallAppModal />
      <ShortcutsModal />
      <CommandPalette />
      <QueueModal />
      <InvoiceModal />
    </>
  );
};

export default function App() {
  return (
    <AppProvider>
      <AppInner />
    </AppProvider>
  );
}
