import React, { useRef, useState } from 'react';
import { Bell, ChevronDown, ChevronRight, Download, Pill, ShoppingCart, TrendingUp, X } from 'lucide-react';
import { BoticaState, ModuleKey, Sale, UserAccount } from '../types';
import { downloadSaleReceipt } from '../utils/downloadSaleReceipt';
import { formatDateISO, formatPEN } from '../utils/pharmacyLogic';

interface DashboardMenuProps {
  state: BoticaState;
  currentUser: UserAccount;
  expiringCount: number;
  onSelectModule: (mod: ModuleKey) => void;
  onOpenExpiryModal: () => void;
}

export const DashboardMenu: React.FC<DashboardMenuProps> = ({
  state,
  currentUser,
  expiringCount,
  onSelectModule,
  onOpenExpiryModal,
}) => {
  const isAdmin = currentUser.role === 'ADMIN';
  const today = formatDateISO();
  const salesDialog = useRef<HTMLDialogElement>(null);
  const expandedSaleBlock = useRef<HTMLLIElement>(null);
  const [expandedSaleId, setExpandedSaleId] = useState<string | null>(null);
  const [downloadError, setDownloadError] = useState('');

  const todaySales = state.sales.filter(
    (sale) => sale.userId === currentUser.id && sale.date === today && sale.status === 'COMPLETADA'
  );
  const todaySalesTotal = todaySales.reduce((total, sale) => total + sale.total, 0);
  const activeMedicinesCount = state.medicines.filter((m) => m.active).length;

  const handleDownloadReceipt = async (sale: Sale) => {
    setDownloadError('');
    try {
      await downloadSaleReceipt(sale, state.config);
    } catch {
      setDownloadError(`No se pudo descargar el comprobante ${sale.correlative}. Vuelve a intentarlo.`);
    }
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
            {isAdmin ? 'Administrador' : 'Vendedor'}
          </p>
          <button
            type="button"
            onClick={() => onSelectModule(isAdmin ? 'medicamentos' : 'ventas')}
            className="mt-7 inline-flex min-h-12 cursor-pointer items-center gap-2.5 rounded-xl bg-white px-5 font-semibold text-[#751447] transition-colors hover:bg-pink-100 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
          >
            {isAdmin ? <Pill aria-hidden="true" className="size-5" /> : <ShoppingCart aria-hidden="true" className="size-5" />}
            {isAdmin ? 'Registrar medicamentos' : 'Ir a ventas'}
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3 lg:gap-4">
          <button
            type="button"
            aria-haspopup="dialog"
            onClick={() => salesDialog.current?.showModal()}
            className="cursor-pointer rounded-2xl border border-emerald-100 bg-emerald-50 p-4 text-left transition-colors hover:bg-emerald-100 focus-visible:outline-2 focus-visible:outline-emerald-700"
          >
            <TrendingUp aria-hidden="true" className="mb-2 size-5 text-emerald-700" />
            <span className="block text-sm font-medium text-emerald-900">Vendido hoy</span>
            <span className="mt-1 block break-words text-xl font-bold tabular-nums text-emerald-950">{formatPEN(todaySalesTotal)}</span>
            <span className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-emerald-800">
              Ver ventas <ChevronRight aria-hidden="true" className="size-4 shrink-0" />
            </span>
          </button>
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

      <dialog
        ref={salesDialog}
        aria-labelledby="today-sales-title"
        onClose={() => {
          setExpandedSaleId(null);
          setDownloadError('');
        }}
        onClickCapture={(event) => {
          if (expandedSaleBlock.current && !expandedSaleBlock.current.contains(event.target as Node)) {
            setExpandedSaleId(null);
          }
          if (event.target === event.currentTarget) {
            const { left, right, top, bottom } = event.currentTarget.getBoundingClientRect();
            if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) {
              event.currentTarget.close();
            }
          }
        }}
        className="m-auto max-h-[85dvh] w-[calc(100%-2rem)] max-w-lg overflow-auto rounded-2xl border border-slate-200 bg-white p-5 text-slate-900 shadow-xl backdrop:bg-slate-950/50 sm:p-6"
      >
        <div className="flex items-start justify-between gap-4">
          <h2 id="today-sales-title" className="text-xl font-bold">Ventas de hoy</h2>
          <button
            type="button"
            autoFocus
            aria-label="Cerrar detalle de ventas"
            onClick={() => salesDialog.current?.close()}
            className="grid size-9 shrink-0 cursor-pointer place-items-center rounded-lg text-slate-600 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-emerald-700"
          >
            <X aria-hidden="true" className="size-5" />
          </button>
        </div>
        {todaySales.length > 0 ? (
          <ul className="mt-4 divide-y divide-slate-200 border-y border-slate-200">
            {todaySales.map((sale) => {
              const isExpanded = expandedSaleId === sale.id;
              const detailId = `today-sale-items-${sale.id}`;
              const label = `${sale.receiptType.charAt(0)}${sale.receiptType.slice(1).toLowerCase()} ${sale.correlative}`;
              return (
                <li key={sale.id} ref={isExpanded ? expandedSaleBlock : undefined} className="py-2">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      aria-expanded={isExpanded}
                      aria-controls={detailId}
                      onClick={() => setExpandedSaleId(isExpanded ? null : sale.id)}
                      className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center justify-between gap-2 rounded-lg px-2 text-left text-sm font-semibold hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-emerald-700"
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <ChevronDown aria-hidden="true" className={`size-4 shrink-0 text-emerald-700 ${isExpanded ? 'rotate-180' : ''}`} />
                        <span className="break-words">{label}</span>
                      </span>
                      <span className="shrink-0 tabular-nums">{formatPEN(sale.total)}</span>
                    </button>
                    <button
                      type="button"
                      aria-label={`Descargar ${label} en PDF`}
                      onClick={() => void handleDownloadReceipt(sale)}
                      className="inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg bg-emerald-50 px-2 text-xs font-semibold text-emerald-900 hover:bg-emerald-100 focus-visible:outline-2 focus-visible:outline-emerald-700"
                    >
                      <Download aria-hidden="true" className="size-4" />
                      PDF
                    </button>
                  </div>
                  <ul id={detailId} hidden={!isExpanded} className="mt-1 divide-y divide-slate-200 rounded-lg bg-slate-50 px-3">
                    {isExpanded && sale.items.map((item) => (
                      <li key={item.id} className="flex items-start justify-between gap-3 py-2">
                        <div className="min-w-0">
                          <p className="break-words text-sm font-medium">{item.medicineName}</p>
                          <p className="text-xs text-slate-600">{item.quantity} × {item.unitMeasureLabel}</p>
                        </div>
                        <span className="shrink-0 text-sm tabular-nums">{formatPEN(item.subtotal)}</span>
                      </li>
                    ))}
                  </ul>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="mt-4 text-sm text-slate-600">Aún no hay ventas completadas hoy.</p>
        )}
        {downloadError && <p role="alert" className="mt-4 text-sm text-red-700">{downloadError}</p>}
        <div className="mt-4 flex justify-between gap-4 rounded-xl bg-emerald-50 px-4 py-3 font-semibold text-emerald-950">
          <span>Total vendido hoy</span>
          <span className="tabular-nums">{formatPEN(todaySalesTotal)}</span>
        </div>
      </dialog>

      <footer className="flex flex-wrap gap-x-4 gap-y-1 border-t border-slate-200 pt-4 text-sm text-slate-600">
        <span>RUC {state.config.ruc}</span>
        <span>{state.config.address}</span>
      </footer>
    </div>
  );
};

