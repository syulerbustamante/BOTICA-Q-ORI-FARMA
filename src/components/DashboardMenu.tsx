import React, { useRef } from 'react';
import {
  BarChart3,
  Building2,
  ClipboardList,
  DollarSign,
  FileSpreadsheet,
  Lock,
  LogOut,
  Pill,
  Settings,
  ShoppingBag,
  ShoppingCart,
  TrendingUp,
  Upload,
  UserCheck,
  Users,
  Wallet,
} from 'lucide-react';
import { BoticaState, ModuleKey, UserAccount } from '../types';
import { formatDateISO, formatPEN } from '../utils/pharmacyLogic';
import { BoticaLogo } from './BoticaLogo';

interface DashboardMenuProps {
  state: BoticaState;
  currentUser: UserAccount;
  expiringCount: number;
  onSelectModule: (mod: ModuleKey) => void;
  onUploadLogo: (dataUrl: string) => void;
  onLogout: () => void;
  onOpenExpiryModal: () => void;
}

interface ShortcutItem {
  key: ModuleKey;
  title: string;
  subtitle: string;
  adminOnly: boolean;
  accent: 'sky' | 'emerald' | 'slate';
  icon: React.ComponentType<{ className?: string }>;
}

const SHORTCUTS: ShortcutItem[] = [
  {
    key: 'medicamentos',
    title: 'Registro de Medicamentos',
    subtitle: 'Catálogo DIGEMID, fraccionamiento y precios',
    adminOnly: false,
    accent: 'sky',
    icon: Pill,
  },
  {
    key: 'compras',
    title: 'Registro de Compras',
    subtitle: 'Ingreso de facturas, lotes y auditoría',
    adminOnly: true,
    accent: 'emerald',
    icon: ShoppingBag,
  },
  {
    key: 'kardex',
    title: 'Control de Stock',
    subtitle: 'Control de stock, entradas, salidas y pedidos',
    adminOnly: false,
    accent: 'sky',
    icon: ClipboardList,
  },
  {
    key: 'ventas',
    title: 'Módulo de Ventas',
    subtitle: 'POS rápido por unidad, blíster y caja',
    adminOnly: false,
    accent: 'emerald',
    icon: ShoppingCart,
  },
  {
    key: 'reporte_compras',
    title: 'Reporte de Compras',
    subtitle: 'Historial de adquisiciones por proveedor',
    adminOnly: true,
    accent: 'slate',
    icon: FileSpreadsheet,
  },
  {
    key: 'reporte_cajas',
    title: 'Reporte de Cajas',
    subtitle: 'Ingresos, gastos de caja chica y arqueos',
    adminOnly: true,
    accent: 'slate',
    icon: Wallet,
  },
  {
    key: 'reporte_ventas',
    title: 'Reporte de Ventas',
    subtitle: 'Comprobantes emitidos y anulaciones',
    adminOnly: true,
    accent: 'slate',
    icon: BarChart3,
  },
  {
    key: 'reporte_ventas_usuario',
    title: 'Reporte Ventas por Usuarios',
    subtitle: 'Rendimiento por cajero y vendedor',
    adminOnly: true,
    accent: 'slate',
    icon: UserCheck,
  },
  {
    key: 'reporte_utilidad',
    title: 'Reporte Utilidad',
    subtitle: 'Rentabilidad neta y Auditoría de Activos',
    adminOnly: true,
    accent: 'emerald',
    icon: TrendingUp,
  },
  {
    key: 'proveedores',
    title: 'Registro de Proveedor',
    subtitle: 'Directorio de droguerías y laboratorios',
    adminOnly: true,
    accent: 'slate',
    icon: Building2,
  },
  {
    key: 'clientes',
    title: 'Registro de Clientes',
    subtitle: 'Padrones DNI/RUC para boletas y facturas',
    adminOnly: false,
    accent: 'sky',
    icon: Users,
  },
  {
    key: 'configuraciones',
    title: 'Configuraciones',
    subtitle: 'Usuarios, alertas de vencimiento y respaldo',
    adminOnly: true,
    accent: 'slate',
    icon: Settings,
  },
];

export const DashboardMenu: React.FC<DashboardMenuProps> = ({
  state,
  currentUser,
  expiringCount,
  onSelectModule,
  onUploadLogo,
  onLogout,
  onOpenExpiryModal,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const today = formatDateISO();

  const todaySalesTotal = state.sales
    .filter((s) => s.date === today && s.status === 'COMPLETADA')
    .reduce((acc, s) => acc + s.total, 0);

  const activeMedicinesCount = state.medicines.filter((m) => m.active).length;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onUploadLogo(reader.result);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const isRestricted = (item: ShortcutItem) =>
    item.adminOnly && currentUser.role !== 'ADMIN';

  return (
    <div className="max-w-[1400px] mx-auto px-4 md:px-6 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left Panel: Brand Logo, Upload Logo, Session */}
      <aside className="lg:col-span-3 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between gap-6">
        <div className="space-y-6">
          <div className="flex flex-col items-center text-center pb-6 border-b border-slate-200">
            <div className="mb-4 p-2 rounded-2xl bg-slate-50 border border-slate-200">
              <BoticaLogo
                boticaName={state.config.boticaName}
                logoDataUrl={state.config.logoDataUrl}
                size="lg"
              />
            </div>
            <h2 className="text-xl font-bold text-slate-900">{state.config.boticaName}</h2>
            <p className="text-xs text-slate-500 mt-1 font-mono">RUC {state.config.ruc}</p>
            <p className="text-xs text-slate-500 mt-0.5">{state.config.address}</p>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleFileChange}
              className="hidden"
              aria-label="Seleccionar archivo de logo"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="mt-4 w-full py-2 px-4 rounded-lg border border-pink-200 bg-pink-50 hover:bg-pink-100 text-pink-800 text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              <span>Cargar Logo</span>
            </button>
          </div>

          <div className="space-y-2 text-sm">
            <div className="flex items-center justify-between text-slate-600">
              <span>Usuario activo</span>
              <span className="font-semibold text-slate-900">{currentUser.username}</span>
            </div>
            <div className="flex items-center justify-between text-slate-600">
              <span>Nombre</span>
              <span className="font-medium text-slate-800 truncate max-w-[150px]">{currentUser.fullName}</span>
            </div>
            <div className="flex items-center justify-between text-slate-600">
              <span>Rol</span>
              <span className="font-semibold text-emerald-700">
                {currentUser.role === 'ADMIN' ? 'Administrador' : 'Vendedor / Cajero'}
              </span>
            </div>
            <div className="flex items-center justify-between text-slate-600">
              <span>Caja</span>
              <span
                className={`font-semibold ${
                  state.cashSession.isOpen ? 'text-emerald-700' : 'text-red-700'
                }`}
              >
                {state.cashSession.isOpen ? 'CAJA ABIERTA' : 'CAJA CERRADA'}
              </span>
            </div>
          </div>
        </div>

        <div className="pt-4 border-t border-slate-200 space-y-2.5">
          <button
            type="button"
            onClick={onOpenExpiryModal}
            className="w-full py-2.5 px-4 rounded-lg border border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-900 text-xs font-semibold flex items-center justify-between transition-colors cursor-pointer"
          >
            <span>Alertas de Vencimiento</span>
            <span className="font-mono font-bold tabular-nums">{expiringCount}</span>
          </button>

          <button
            type="button"
            onClick={onLogout}
            className="w-full py-2.5 px-4 rounded-lg border border-slate-300 bg-white hover:bg-red-50 hover:border-red-200 hover:text-red-700 text-slate-700 text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Cerrar Sesión</span>
          </button>
        </div>
      </aside>

      {/* Main Content: KPI Row + 12 Module Grid */}
      <div className="lg:col-span-9 space-y-6">
        {/* Operational KPI Row */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <p className="text-xs font-medium text-slate-500">Vendido Hoy</p>
            <p className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">
              {formatPEN(todaySalesTotal)}
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <p className="text-xs font-medium text-slate-500">Medicamentos Activos</p>
            <p className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">
              {activeMedicinesCount}
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <p className="text-xs font-medium text-slate-500">Lotes por Vencer / Vencidos</p>
            <p className={`text-xl font-bold font-mono tabular-nums mt-1 ${expiringCount > 0 ? 'text-amber-700' : 'text-emerald-700'}`}>
              {expiringCount}
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <p className="text-xs font-medium text-slate-500">Moneda / Comprobante</p>
            <p className="text-sm font-bold text-slate-900 mt-1.5 flex items-center gap-1.5 whitespace-nowrap">
              <DollarSign className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>Soles (S/ PEN)</span>
            </p>
          </div>
        </div>

        {/* 12-Module Grid */}
        <div>
          <div className="flex items-center justify-between mb-3">
            <h1 className="text-lg font-bold text-slate-900">Menú Principal de Operaciones</h1>
            {currentUser.role !== 'ADMIN' && (
              <span className="text-xs text-slate-500">
                Perfil Vendedor: acceso habilitado a Ventas, Consultas, Control de Stock y Clientes
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3.5">
            {SHORTCUTS.map((item, idx) => {
              const Icon = item.icon;
              const locked = isRestricted(item);
              const iconBg =
                locked
                  ? 'bg-slate-100 text-slate-400'
                  : item.accent === 'emerald'
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200/70'
                  : item.accent === 'sky'
                  ? 'bg-pink-50 text-pink-700 border border-pink-200/70'
                  : 'bg-slate-100 text-slate-700 border border-slate-200';

              return (
                <button
                  key={item.key}
                  type="button"
                  disabled={locked}
                  onClick={() => onSelectModule(item.key)}
                  className={`text-left p-4 rounded-xl border transition-all flex items-start gap-3.5 ${
                    locked
                      ? 'bg-slate-50 border-slate-200 opacity-65 cursor-not-allowed'
                      : 'bg-white border-slate-200 hover:border-pink-400 hover:bg-pink-50/30 cursor-pointer'
                  }`}
                >
                  <div className={`h-11 w-11 rounded-xl flex items-center justify-center shrink-0 ${iconBg}`}>
                    <Icon className="w-5 h-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-mono text-slate-400">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      {locked && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500">
                          <Lock className="w-3 h-3" />
                          Solo Admin
                        </span>
                      )}
                    </div>
                    <h3 className="text-sm font-bold text-slate-900 mt-0.5 leading-snug">
                      {item.title}
                    </h3>
                    <p className="text-xs text-slate-500 mt-1 line-clamp-2">{item.subtitle}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
