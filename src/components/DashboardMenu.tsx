import React, { useRef } from 'react';
import { Bell, Pill, ShoppingCart, TrendingUp, Upload } from 'lucide-react';
import { BoticaState, ModuleKey, UserAccount } from '../types';
import { formatDateISO, formatPEN } from '../utils/pharmacyLogic';

interface DashboardMenuProps {
  state: BoticaState;
  currentUser: UserAccount;
  expiringCount: number;
  onSelectModule: (mod: ModuleKey) => void;
  onUploadLogo: (dataUrl: string) => void;
  onOpenExpiryModal: () => void;
}

export const DashboardMenu: React.FC<DashboardMenuProps> = ({
  state,
  currentUser,
  expiringCount,
  onSelectModule,
  onUploadLogo,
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

  return (
    <div className="mx-auto max-w-[1400px] space-y-8 px-4 py-6 sm:px-6 lg:py-8">
      <section className="grid gap-4 lg:grid-cols-[2fr_1fr]" aria-labelledby="dashboard-title">
        <div className="relative isolate overflow-hidden rounded-3xl bg-[#2c1028] px-6 py-8 text-white sm:px-9 sm:py-10">
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_top_right,#9d245d,transparent_68%)]" />
          <Pill aria-hidden="true" className="pointer-events-none absolute -right-10 -bottom-16 -z-10 size-64 rotate-12 text-white/10" strokeWidth={0.75} />
          <span className={`inline-flex rounded-full px-3 py-1 text-sm font-medium ${state.cashSession.isOpen ? 'bg-emerald-100 text-emerald-900' : 'bg-white/15 text-white'}`}>
            {state.cashSession.isOpen ? 'Caja abierta' : 'Caja cerrada'}
          </span>
          <h1 id="dashboard-title" className="mt-4 text-3xl font-bold tracking-tight sm:text-5xl">
            Hola, {currentUser.fullName || currentUser.username}
          </h1>
          <p className="mt-2 text-sm text-pink-100">
            {currentUser.role === 'ADMIN' ? 'Administrador' : 'Vendedor / Cajero'}
          </p>
          <button
            type="button"
            onClick={() => onSelectModule('ventas')}
            className="mt-7 inline-flex min-h-12 cursor-pointer items-center gap-2.5 rounded-xl bg-white px-5 font-semibold text-[#751447] transition-colors hover:bg-pink-100 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
          >
            <ShoppingCart aria-hidden="true" className="size-5" />
            Ir a ventas
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3 lg:gap-4">
          <div className="rounded-2xl border border-emerald-100 bg-emerald-50 p-4">
            <TrendingUp aria-hidden="true" className="mb-2 size-5 text-emerald-700" />
            <p className="text-sm font-medium text-emerald-900">Vendido hoy</p>
            <p className="mt-1 break-words text-xl font-bold tabular-nums text-emerald-950">{formatPEN(todaySalesTotal)}</p>
          </div>
          <div className="rounded-2xl border border-pink-100 bg-pink-50 p-4">
            <Pill aria-hidden="true" className="mb-2 size-5 text-pink-700" />
            <p className="text-sm font-medium text-pink-900">Medicamentos activos</p>
            <p className="mt-1 text-xl font-bold tabular-nums text-pink-950">{activeMedicinesCount}</p>
          </div>
          <button
            type="button"
            onClick={onOpenExpiryModal}
            className="col-span-2 flex min-h-14 cursor-pointer items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-left text-amber-950 transition-colors hover:bg-amber-100 focus-visible:outline-2 focus-visible:outline-amber-700"
          >
            <Bell aria-hidden="true" className="size-5 shrink-0 text-amber-700" />
            <span className="flex-1 text-sm font-semibold">Lotes por vencer o vencidos</span>
            <span className="text-xl font-bold tabular-nums">{expiringCount}</span>
          </button>
        </div>
      </section>

      <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4 text-sm text-slate-600">
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          <span>RUC {state.config.ruc}</span>
          <span>{state.config.address}</span>
        </div>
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
          className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 font-semibold text-slate-700 hover:border-pink-300 hover:text-pink-700"
        >
          <Upload aria-hidden="true" className="size-4" />
          Cargar logo
        </button>
      </footer>
    </div>
  );
};

