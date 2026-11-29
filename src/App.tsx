import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Bell, LogOut } from 'lucide-react';
import { ClientsView, SettingsView, SuppliersView } from './components/AdminModules';
import { BoticaLogo } from './components/BoticaLogo';
import { DashboardMenu } from './components/DashboardMenu';
import { ExpiryAlertModal } from './components/ExpiryAlertModal';
import { KardexModule } from './components/KardexModule';
import { LoginScreen } from './components/LoginScreen';
import { MedicinesModule } from './components/MedicinesModule';
import { PosModule } from './components/PosModule';
import { PurchasesModule } from './components/PurchasesModule';
import { ReportsModule } from './components/ReportsModule';
import {
  BoticaConfig,
  BoticaState,
  Client,
  Medicine,
  ModuleKey,
  PettyCashExpense,
  Purchase,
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
  resetBoticaState,
  saveActiveUserId,
  saveBoticaState,
} from './utils/storage';

const MODULE_LABELS: Record<ModuleKey, string> = {
  dashboard: 'Menú Principal',
  medicamentos: 'Registro de Medicamentos',
  compras: 'Registro de Compras',
  kardex: 'Control de Stock',
  ventas: 'Módulo de Ventas (POS)',
  reporte_compras: 'Reporte de Compras',
  reporte_cajas: 'Reporte de Cajas',
  reporte_ventas: 'Reporte de Ventas',
  reporte_ventas_usuario: 'Reporte Ventas por Usuarios',
  reporte_utilidad: 'Reporte de Utilidad y Activos',
  proveedores: 'Registro de Proveedor',
  clientes: 'Registro de Clientes',
  configuraciones: 'Configuraciones',
};

export default function App() {
  const [state, setState] = useState<BoticaState>(() => loadBoticaState());
  const [currentUser, setCurrentUser] = useState<UserAccount | null>(() => {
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

  const [activeModule, setActiveModule] = useState<ModuleKey>('dashboard');
  const [showExpiryModal, setShowExpiryModal] = useState<boolean>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('autostart') === '1';
  });

  // Persist state whenever it updates
  useEffect(() => {
    saveBoticaState(state);
  }, [state]);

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
    setCurrentUser(null);
    saveActiveUserId(null);
    setActiveModule('dashboard');
    setShowExpiryModal(false);
  };

  if (!currentUser) {
    return <LoginScreen config={state.config} users={state.users} onLogin={handleLogin} />;
  }

  const isAdmin = currentUser.role === 'ADMIN';

  const handleSelectModule = (mod: ModuleKey) => {
    const adminModules: ModuleKey[] = [
      'compras',
      'reporte_compras',
      'reporte_cajas',
      'reporte_ventas',
      'reporte_ventas_usuario',
      'reporte_utilidad',
      'proveedores',
      'configuraciones',
    ];
    if (!isAdmin && adminModules.includes(mod)) {
      return;
    }
    setActiveModule(mod);
  };

  // Handlers
  const handleUploadLogo = (dataUrl: string) => {
    setState((prev) => ({
      ...prev,
      config: { ...prev.config, logoDataUrl: dataUrl },
    }));
  };

  const handleCompleteSale: React.ComponentProps<typeof PosModule>['onCompleteSale'] = (saleInput) => {
    const res = applySaleToState(state, {
      ...saleInput,
      userId: currentUser.id,
      username: currentUser.username,
    });
    setState(res.nextState);
    return res.createdSale;
  };

  const handleVoidSale = (correlative: string, reason: string) => {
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
    setState((prev) => ({
      ...prev,
      config: { ...prev.config, nextMedicineNumber: prev.config.nextMedicineNumber + 1 },
      medicines: [med, ...prev.medicines],
    }));
  };

  const handleUpdateMedicine = (med: Medicine) => {
    setState((prev) => ({
      ...prev,
      medicines: prev.medicines.map((m) => (m.id === med.id ? med : m)),
    }));
  };

  const handleDeleteMedicine = (id: string) => {
    setState((prev) => ({
      ...prev,
      medicines: prev.medicines.filter((m) => m.id !== id),
    }));
  };

  const handleBulkImportMedicines = (meds: Medicine[]) => {
    setState((prev) => ({
      ...prev,
      config: {
        ...prev.config,
        nextMedicineNumber: prev.config.nextMedicineNumber + meds.length,
      },
      medicines: [...meds, ...prev.medicines],
    }));
  };

  // Purchases
  const handleRegisterPurchase: React.ComponentProps<typeof PurchasesModule>['onRegisterPurchase'] = (
    input
  ) => {
    const res = applyPurchaseToState(state, {
      ...input,
      userId: currentUser.id,
      username: currentUser.username,
    });
    setState(res.nextState);
    return res.createdPurchase;
  };

  const handleUpdatePurchase = (updated: Purchase) => {
    setState((prev) => updatePurchaseInState(prev, updated, currentUser.username));
  };

  // Suppliers & Clients
  const handleSaveSupplier = (sup: Supplier) => {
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
    setState((prev) => ({
      ...prev,
      suppliers: prev.suppliers.filter((s) => s.id !== id),
    }));
  };

  const handleSaveClient = (cli: Client) => {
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
    setState((prev) => ({
      ...prev,
      clients: prev.clients.filter((c) => c.id !== id),
    }));
  };

  // Settings & Users
  const handleUpdateConfig = (cfg: BoticaConfig) => {
    setState((prev) => ({ ...prev, config: cfg }));
  };

  const handleSaveUser = (user: UserAccount) => {
    setState((prev) => {
      const exists = prev.users.some((u) => u.id === user.id);
      return {
        ...prev,
        users: exists ? prev.users.map((u) => (u.id === user.id ? user : u)) : [...prev.users, user],
      };
    });
  };

  const handleDeleteUser = (id: string) => {
    setState((prev) => ({
      ...prev,
      users: prev.users.filter((u) => u.id !== id),
    }));
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-40 bg-white border-b border-slate-200 no-print">
        <div className="max-w-[1440px] mx-auto px-4 md:px-6 h-16 flex items-center justify-between gap-6">
          {/* Zone 1: Brand / Back */}
          <div className="flex items-center gap-3 shrink-0">
            {activeModule !== 'dashboard' && (
              <button
                type="button"
                onClick={() => setActiveModule('dashboard')}
                aria-label="Volver al Menú Principal"
                className="h-9 px-3 rounded-lg border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Menú</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setActiveModule('dashboard')}
              className="flex items-center gap-2.5 text-left cursor-pointer whitespace-nowrap shrink-0"
            >
              <BoticaLogo
                boticaName={state.config.boticaName}
                logoDataUrl={state.config.logoDataUrl}
                size="sm"
              />
              <span className="text-base font-bold tracking-tight text-slate-900">
                {state.config.boticaName}
              </span>
            </button>
          </div>

          {/* Zone 2: Concise single-line nav links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <button
              type="button"
              onClick={() => handleSelectModule('dashboard')}
              className={`whitespace-nowrap shrink-0 hover:text-slate-900 cursor-pointer ${
                activeModule === 'dashboard' ? 'text-pink-700 font-semibold' : ''
              }`}
            >
              Inicio
            </button>
            <button
              type="button"
              onClick={() => handleSelectModule('ventas')}
              className={`whitespace-nowrap shrink-0 hover:text-slate-900 cursor-pointer ${
                activeModule === 'ventas' ? 'text-pink-700 font-semibold' : ''
              }`}
            >
              Ventas
            </button>
            <button
              type="button"
              onClick={() => handleSelectModule('medicamentos')}
              className={`whitespace-nowrap shrink-0 hover:text-slate-900 cursor-pointer ${
                activeModule === 'medicamentos' ? 'text-pink-700 font-semibold' : ''
              }`}
            >
              Medicamentos
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={() => handleSelectModule('compras')}
                className={`whitespace-nowrap shrink-0 hover:text-slate-900 cursor-pointer ${
                  activeModule === 'compras' ? 'text-pink-700 font-semibold' : ''
                }`}
              >
                Ingreso de Medicamentos
              </button>
            )}
            <button
              type="button"
              onClick={() => handleSelectModule('kardex')}
              className={`whitespace-nowrap shrink-0 hover:text-slate-900 cursor-pointer ${
                activeModule === 'kardex' ? 'text-pink-700 font-semibold' : ''
              }`}
            >
              Control de Stock
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={() => handleSelectModule('reporte_utilidad')}
                className={`whitespace-nowrap shrink-0 hover:text-slate-900 cursor-pointer ${
                  activeModule.startsWith('reporte_') ? 'text-pink-700 font-semibold' : ''
                }`}
              >
                Reportes
              </button>
            )}
          </nav>

          {/* Zone 3: Alert Bell + Quick Action */}
          <div className="flex items-center gap-2.5 shrink-0">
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
      {activeModule !== 'dashboard' && (
        <div className="bg-white border-b border-slate-200 px-4 md:px-6 py-2 text-xs text-slate-500 no-print">
          <div className="max-w-[1440px] mx-auto flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveModule('dashboard')}
              className="hover:text-pink-700 cursor-pointer"
            >
              Menú Principal
            </button>
            <span aria-hidden="true">/</span>
            <span className="font-semibold text-slate-800">{MODULE_LABELS[activeModule]}</span>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1">
        {activeModule === 'dashboard' && (
          <DashboardMenu
            state={state}
            currentUser={currentUser}
            expiringCount={expiringRows.length}
            onSelectModule={handleSelectModule}
            onUploadLogo={handleUploadLogo}
            onLogout={handleLogout}
            onOpenExpiryModal={() => setShowExpiryModal(true)}
          />
        )}

        {activeModule === 'ventas' && (
          <PosModule
            state={state}
            currentUser={currentUser}
            onCompleteSale={handleCompleteSale}
            onVoidSale={handleVoidSale}
            onRegisterExpense={handleRegisterExpense}
            onToggleCashSession={handleToggleCashSession}
          />
        )}

        {activeModule === 'medicamentos' && (
          <MedicinesModule
            medicines={state.medicines}
            nextMedicineNumber={state.config.nextMedicineNumber}
            userRole={currentUser.role}
            onAddMedicine={handleAddMedicine}
            onUpdateMedicine={handleUpdateMedicine}
            onDeleteMedicine={handleDeleteMedicine}
            onBulkImport={handleBulkImportMedicines}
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
            currentUser={currentUser}
            onUpdateConfig={handleUpdateConfig}
            onSaveUser={handleSaveUser}
            onDeleteUser={handleDeleteUser}
            onImportStateJSON={(imported) => setState(imported)}
            onResetFactoryData={() => setState(resetBoticaState())}
          />
        )}
      </main>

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
