import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Bell, LogOut, Settings } from 'lucide-react';
import { ClientsView, SettingsView, SuppliersView } from './components/AdminModules';
import { DashboardMenu } from './components/DashboardMenu';
import { ExpiryAlertModal } from './components/ExpiryAlertModal';
import { KardexModule } from './components/KardexModule';
import { LoginScreen } from './components/LoginScreen';
import { MedicinesModule } from './components/MedicinesModule';
import { PosModule } from './components/PosModule';
import { PurchasesModule } from './components/PurchasesModule';
import { ReportsModule } from './components/ReportsModule';
import {
  BoticaState,
  Client,
  Medicine,
  ModuleKey,
  PettyCashExpense,
  Purchase,
  Sale,
  Supplier,
  UserAccount,
} from './types';
import {
  applyPurchaseToState,
  applySaleToState,
  formatDateISO,
  getExpiringLots,
  updatePurchaseInState,
  voidSaleInState,
} from './utils/pharmacyLogic';
import {
  loadActiveUserId,
  loadBoticaState,
  saveActiveUserId,
  saveBoticaState,
} from './utils/storage';

const ADMIN_MODULES: ModuleKey[] = [
  'medicamentos',
  'compras',
  'reporte_compras',
  'reporte_cajas',
  'reporte_ventas',
  'reporte_ventas_usuario',
  'reporte_utilidad',
  'proveedores',
  'configuraciones',
];

const PRIMARY_NAV: { module: ModuleKey; label: string }[] = [
  { module: 'dashboard', label: 'Inicio' },
  { module: 'ventas', label: 'Ventas' },
  { module: 'medicamentos', label: 'Medicamentos' },
  { module: 'compras', label: 'Ingreso de medicamentos' },
  { module: 'kardex', label: 'Stock' },
  { module: 'reporte_utilidad', label: 'Reportes' },
];

type CloudWorkspace = {
  state: BoticaState;
  currentUser: UserAccount;
  run: <T>(action: string, payload?: unknown) => Promise<T>;
  logout: () => void;
  busy: boolean;
  error: string;
  dismissError: () => void;
};

export default function App({ cloud }: { cloud?: CloudWorkspace }) {
  const [localState, setState] = useState<BoticaState>(() => cloud?.state ?? loadBoticaState());
  const [localUser, setCurrentUser] = useState<UserAccount | null>(() => {
    if (cloud) return null;
    const initial = loadBoticaState();
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      return initial.users.find((u) => u.role === 'ADMIN' && u.active) || initial.users[0] || null;
    }
    const savedId = loadActiveUserId();
    if (savedId) {
      return initial.users.find((u) => u.id === savedId && u.active) || null;
    }
    return null;
  });
  const state = cloud?.state ?? localState;
  const currentUser = cloud?.currentUser ?? localUser;

  const [activeModule, setActiveModule] = useState<ModuleKey>('dashboard');
  const [showExpiryModal, setShowExpiryModal] = useState<boolean>(() => {
    const params = new URLSearchParams(window.location.search);
    return Boolean(cloud) || params.get('autostart') === '1';
  });

  // Persist state whenever it updates
  useEffect(() => {
    if (!cloud) saveBoticaState(localState);
  }, [localState, Boolean(cloud)]);

  // Keep document title synced with configured botica name
  useEffect(() => {
    document.title = `${state.config.boticaName} — POS y Gestión Farmacéutica`;
  }, [state.config.boticaName]);

  const expiringRows = useMemo(
    () => getExpiringLots(state.medicines, state.config.expiryAlertDays, formatDateISO()),
    [state.medicines, state.config.expiryAlertDays]
  );

  const handleLogin = (user: UserAccount) => {
    setCurrentUser(user);
    saveActiveUserId(user.id);
    setActiveModule('dashboard');
    setShowExpiryModal(true);
  };

  const handleLogout = () => {
    if (cloud) return cloud.logout();
    setCurrentUser(null);
    saveActiveUserId(null);
    setActiveModule('dashboard');
    setShowExpiryModal(false);
  };

  if (!currentUser) {
    return <LoginScreen users={state.users} onLogin={handleLogin} />;
  }

  const isAdmin = currentUser.role === 'ADMIN';
  const canSell = currentUser.role === 'VENDEDOR';

  const canAccessModule = (mod: ModuleKey) => {
    if (mod === 'ventas') return canSell;
    return isAdmin || !ADMIN_MODULES.includes(mod);
  };

  const handleSelectModule = (mod: ModuleKey) => {
    if (!canAccessModule(mod)) {
      return;
    }
    setActiveModule(mod);
  };

  // Handlers
  const remoteChange = (action: string, input: unknown) =>
    cloud!.run(action, input).then(() => true, () => false);

  const handleCompleteSale: React.ComponentProps<typeof PosModule>['onCompleteSale'] = async (saleInput) => {
    if (cloud) return cloud.run<Sale>('sale', saleInput);
    const res = applySaleToState(state, {
      ...saleInput,
      userId: currentUser.id,
      username: currentUser.username,
    });
    setState(res.nextState);
    return res.createdSale;
  };

  const handleVoidSale = async (correlative: string, reason: string) => {
    if (cloud) {
      try {
        const sale = await cloud.run<Sale>('voidSale', { correlative, reason });
        return { ok: true, message: `Comprobante ${sale.correlative} anulado. Stock devuelto al inventario.` };
      } catch (error) {
        return { ok: false, message: error instanceof Error ? error.message : 'No se pudo anular la venta.' };
      }
    }
    const res = voidSaleInState(state, correlative, currentUser.username, reason);
    if (!res.voidedSale) {
      return { ok: false, message: res.error || 'No se pudo anular la venta.' };
    }
    setState(res.nextState);
    return {
      ok: true,
      message: `Comprobante ${res.voidedSale.correlative} anulado. Stock devuelto al inventario.`,
    };
  };

  const handleRegisterExpense = (exp: Omit<PettyCashExpense, 'id' | 'timestamp' | 'username'>) => {
    if (cloud) return remoteChange('expense', exp);
    const newExp: PettyCashExpense = {
      ...exp,
      id: `exp-${Date.now()}`,
      timestamp: new Date().toISOString(),
      username: currentUser.username,
    };
    setState((prev) => ({
      ...prev,
      expenses: [newExp, ...prev.expenses],
    }));
  };

  const handleToggleCashSession = (action: 'CLOSE' | 'OPEN', openingBalance?: number) => {
    if (cloud) return remoteChange('cash', { action, openingBalance });
    const nowIso = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      cashSession:
        action === 'CLOSE'
          ? {
              ...prev.cashSession,
              isOpen: false,
              closedAt: nowIso,
              closedBy: currentUser.username,
            }
          : {
              isOpen: true,
              openedAt: nowIso,
              openedBy: currentUser.username,
              openingBalance: openingBalance ?? 200,
            },
    }));
  };

  // Medicine CRUD
  const handleAddMedicine = (med: Medicine) => {
    if (cloud) return remoteChange('addMedicine', med);
    setState((prev) => ({
      ...prev,
      config: { ...prev.config, nextMedicineNumber: prev.config.nextMedicineNumber + 1 },
      medicines: [med, ...prev.medicines],
    }));
  };

  const handleUpdateMedicine = (med: Medicine) => {
    if (cloud) return remoteChange('updateMedicine', med);
    setState((prev) => ({
      ...prev,
      medicines: prev.medicines.map((m) => (m.id === med.id ? med : m)),
    }));
  };

  const handleDeleteMedicine = (id: string) => {
    if (cloud) return remoteChange('deleteMedicine', id);
    setState((prev) => ({
      ...prev,
      medicines: prev.medicines.filter((m) => m.id !== id),
    }));
  };

  // Purchases
  const handleRegisterPurchase: React.ComponentProps<typeof PurchasesModule>['onRegisterPurchase'] = async (
    input
  ) => {
    if (cloud) return cloud.run<Purchase>('purchase', input);
    const res = applyPurchaseToState(state, {
      ...input,
      userId: currentUser.id,
      username: currentUser.username,
    });
    setState(res.nextState);
    return res.createdPurchase;
  };

  const handleUpdatePurchase = (updated: Purchase) => {
    if (cloud) return remoteChange('updatePurchase', updated);
    setState((prev) => updatePurchaseInState(prev, updated, currentUser.username));
  };

  // Suppliers & Clients
  const handleSaveSupplier = (sup: Supplier) => {
    if (cloud) return remoteChange('saveSupplier', sup);
    setState((prev) => {
      const exists = prev.suppliers.some((s) => s.id === sup.id);
      return {
        ...prev,
        suppliers: exists
          ? prev.suppliers.map((s) => (s.id === sup.id ? sup : s))
          : [sup, ...prev.suppliers],
      };
    });
  };

  const handleDeleteSupplier = (id: string) => {
    if (cloud) return remoteChange('deleteSupplier', id);
    setState((prev) => ({
      ...prev,
      suppliers: prev.suppliers.filter((s) => s.id !== id),
    }));
  };

  const handleSaveClient = (cli: Client) => {
    if (cloud) return remoteChange('saveClient', cli);
    setState((prev) => {
      const exists = prev.clients.some((c) => c.id === cli.id);
      return {
        ...prev,
        clients: exists
          ? prev.clients.map((c) => (c.id === cli.id ? cli : c))
          : [cli, ...prev.clients],
      };
    });
  };

  const handleDeleteClient = (id: string) => {
    if (cloud) return remoteChange('deleteClient', id);
    setState((prev) => ({
      ...prev,
      clients: prev.clients.filter((c) => c.id !== id),
    }));
  };

  // Settings & Users
  const handleSaveUser = (user: UserAccount) => {
    if (!isAdmin || user.role !== 'VENDEDOR' || state.users.some((account) => account.id === user.id && account.role === 'ADMIN')) return;
    if (cloud) return remoteChange('saveUser', user);
    setState((prev) => {
      const exists = prev.users.some((u) => u.id === user.id);
      return {
        ...prev,
        users: exists ? prev.users.map((u) => (u.id === user.id ? user : u)) : [...prev.users, user],
      };
    });
  };

  const handleDeleteUser = (id: string) => {
    if (!isAdmin || !state.users.some((user) => user.id === id && user.role === 'VENDEDOR')) return;
    if (cloud) return remoteChange('deleteUser', id);
    setState((prev) => ({
      ...prev,
      users: prev.users.filter((u) => u.id !== id),
    }));
  };

  const navigationItems = PRIMARY_NAV.filter(({ module }) => canAccessModule(module)).map(({ module, label }) => {
    const isActive = module === 'reporte_utilidad' ? activeModule.startsWith('reporte_') : activeModule === module;
    return (
      <button
        key={module}
        type="button"
        onClick={() => handleSelectModule(module)}
        aria-current={isActive ? 'page' : undefined}
        className="min-h-11 cursor-pointer rounded-full px-2 text-center leading-tight transition-colors hover:bg-pink-50 hover:text-pink-800 focus-visible:outline-2 focus-visible:outline-pink-600 aria-[current=page]:bg-pink-100 aria-[current=page]:font-semibold aria-[current=page]:text-pink-800 xl:shrink-0 xl:whitespace-nowrap xl:px-3"
      >
        {module === 'compras' ? (
          <span className="inline-block xl:min-w-28">
            Ingreso de<br />medicamentos
          </span>
        ) : label}
      </button>
    );
  });

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col [--bottom-nav-height:calc(4.25rem+env(safe-area-inset-bottom))] xl:[--bottom-nav-height:0px]">
      {cloud?.error && <div role="alert" className="sticky top-0 z-50 flex justify-between gap-3 bg-red-50 p-3 text-sm text-red-900">
        <span>{cloud.error}</span>
        <button onClick={cloud.dismissError} type="button" className="underline">Cerrar</button>
      </div>}
      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-40 bg-white border-b border-slate-200 no-print">
        <div className="max-w-[1440px] mx-auto px-3 sm:px-6 h-16 flex items-center justify-between gap-2 xl:gap-6">
          {/* Zone 1: Brand / Back */}
          <div className="flex min-w-0 items-center gap-1.5 sm:gap-3">
            {activeModule !== 'dashboard' && (
              <button
                type="button"
                onClick={() => setActiveModule('dashboard')}
                aria-label="Volver al Menú Principal"
                className="h-9 px-3 rounded-lg border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <ArrowLeft className="w-4 h-4" />
                <span className="hidden sm:inline">Menú</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setActiveModule('dashboard')}
              className="flex min-w-0 items-center gap-2 text-left cursor-pointer"
            >
              <span className="truncate text-sm font-bold tracking-tight text-slate-900 sm:text-base">
                {state.config.boticaName}
              </span>
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={() => handleSelectModule('configuraciones')}
                aria-label="Configuraciones y gestión de usuarios"
                aria-current={activeModule === 'configuraciones' ? 'page' : undefined}
                title="Configuraciones y gestión de usuarios"
                className={`grid size-11 shrink-0 cursor-pointer place-items-center rounded-xl border transition-colors focus-visible:outline-2 focus-visible:outline-pink-600 ${activeModule === 'configuraciones' ? 'border-pink-200 bg-pink-100 text-pink-800' : 'border-transparent text-slate-600 hover:border-pink-100 hover:bg-pink-50 hover:text-pink-700'}`}
              >
                <Settings aria-hidden="true" className="size-5" />
              </button>
            )}
          </div>

          <nav aria-label="Navegación principal" className="hidden items-center gap-1 rounded-full bg-slate-100 p-1 text-sm font-medium text-slate-600 ring-1 ring-inset ring-slate-200/70 xl:flex">
            {navigationItems}
          </nav>

          {/* Zone 3: Alert Bell + Quick Action */}
          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setShowExpiryModal(true)}
              aria-label={`Ver alertas de vencimiento (${expiringRows.length})`}
              title="Alerta de próximos vencimientos"
              className="h-9 px-3 rounded-lg border border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-900 text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Bell className="w-4 h-4 text-amber-700" />
              <span className="font-mono tabular-nums">{expiringRows.length}</span>
            </button>

            <button
              type="button"
              onClick={handleLogout}
              disabled={cloud?.busy}
              aria-label="Cerrar Sesión"
              className="h-9 px-3 rounded-lg border border-slate-200 hover:bg-red-50 hover:border-red-200 hover:text-red-700 text-slate-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <LogOut className="w-4 h-4" />
              <span className="hidden sm:inline">Salir ({currentUser.username})</span>
            </button>
          </div>
        </div>
      </header>

      {/* Active Module Context Sub-bar */}
      {/* Main Content */}
      <main className="flex-1 pb-[var(--bottom-nav-height)] print:pb-0">
        {activeModule === 'dashboard' && (
          <DashboardMenu
            state={state}
            currentUser={currentUser}
            expiringCount={expiringRows.length}
            onSelectModule={handleSelectModule}
            onOpenExpiryModal={() => setShowExpiryModal(true)}
          />
        )}

        {activeModule === 'ventas' && canSell && (
          <PosModule
            state={state}
            currentUser={currentUser}
            onCompleteSale={handleCompleteSale}
            onVoidSale={handleVoidSale}
            onRegisterExpense={handleRegisterExpense}
            onToggleCashSession={handleToggleCashSession}
          />
        )}

        {activeModule === 'medicamentos' && isAdmin && (
          <MedicinesModule
            medicines={state.medicines}
            nextMedicineNumber={state.config.nextMedicineNumber}
            userRole={currentUser.role}
            onAddMedicine={handleAddMedicine}
            onUpdateMedicine={handleUpdateMedicine}
            onDeleteMedicine={handleDeleteMedicine}
          />
        )}

        {activeModule === 'compras' && isAdmin && (
          <PurchasesModule
            state={state}
            onRegisterPurchase={handleRegisterPurchase}
            onUpdatePurchase={handleUpdatePurchase}
          />
        )}

        {activeModule === 'kardex' && <KardexModule state={state} />}

        {(activeModule === 'reporte_utilidad' ||
          activeModule === 'reporte_ventas' ||
          activeModule === 'reporte_compras' ||
          activeModule === 'reporte_ventas_usuario' ||
          activeModule === 'reporte_cajas') &&
          isAdmin && (
            <ReportsModule
              state={state}
              mode={activeModule}
              onChangeMode={(m) => setActiveModule(m)}
            />
          )}

        {activeModule === 'proveedores' && isAdmin && (
          <SuppliersView
            suppliers={state.suppliers}
            onSaveSupplier={handleSaveSupplier}
            onDeleteSupplier={handleDeleteSupplier}
          />
        )}

        {activeModule === 'clientes' && (
          <ClientsView
            clients={state.clients}
            onSaveClient={handleSaveClient}
            onDeleteClient={handleDeleteClient}
          />
        )}

        {activeModule === 'configuraciones' && isAdmin && (
          <SettingsView
            state={state}
            onSaveUser={handleSaveUser}
            onDeleteUser={handleDeleteUser}
          />
        )}
      </main>

      <div className="no-print fixed inset-x-0 bottom-0 z-40 flex h-[var(--bottom-nav-height)] items-center justify-center px-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] xl:hidden">
        <nav aria-label="Navegación principal" className="flex w-fit max-w-full items-center overflow-x-auto rounded-full bg-slate-100 p-1 text-xs font-medium text-slate-600 shadow-sm ring-1 ring-inset ring-slate-200/70 [scrollbar-width:none] [&>button]:shrink-0 [&>button]:whitespace-nowrap [&>button]:focus-visible:-outline-offset-2 sm:[&>button]:px-3">
          {navigationItems}
        </nav>
      </div>

      {/* Automatic / On-Demand Expiry Alert Modal */}
      <ExpiryAlertModal
        isOpen={showExpiryModal}
        alertDays={state.config.expiryAlertDays}
        rows={expiringRows}
        onClose={() => setShowExpiryModal(false)}
      />
    </div>
  );
}
