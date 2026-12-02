import React, { useState } from 'react';
import { AlertTriangle, ChevronDown, X } from 'lucide-react';
import { ExpiryAlertRow } from '../utils/pharmacyLogic';

interface ExpiryAlertModalProps {
  isOpen: boolean;
  alertDays: number;
  rows: ExpiryAlertRow[];
  onClose: () => void;
}

const medicineNameOrder = new Intl.Collator('es', { sensitivity: 'base', numeric: true });

export const ExpiryAlertModal: React.FC<ExpiryAlertModalProps> = ({
  isOpen,
  alertDays,
  rows,
  onClose,
}) => {
  const [sortOrder, setSortOrder] = useState('date-asc');
  if (!isOpen) return null;

  const sortedRows = [...rows].sort((a, b) => {
    const dateOrder = a.daysRemaining - b.daysRemaining;
    switch (sortOrder) {
      case 'name-asc':
        return medicineNameOrder.compare(a.medicineName, b.medicineName) || dateOrder;
      case 'name-desc':
        return medicineNameOrder.compare(b.medicineName, a.medicineName) || dateOrder;
      case 'date-desc':
        return -dateOrder;
      default:
        return dateOrder;
    }
  });

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="expiry-alert-title"
    >
      <div className="w-full max-w-4xl bg-white rounded-xl border border-slate-200 shadow-xl overflow-hidden flex flex-col max-h-[88vh]">
        <div className="px-6 py-4 bg-amber-50 border-b border-amber-200 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h2 id="expiry-alert-title" className="text-base md:text-lg font-bold text-slate-900">
                ATENCIÓN: PRÓXIMOS VENCIMIENTOS
              </h2>
              <p className="text-xs text-slate-600">
                Lotes caducados o que vencen dentro de los próximos {alertDays} días ({rows.length} registros)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar alerta de vencimientos"
            className="h-9 w-9 rounded-lg text-slate-500 hover:bg-amber-100 hover:text-slate-900 flex items-center justify-center shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-auto flex-1 p-6">
          {rows.length === 0 ? (
            <div className="py-12 text-center">
              <p className="text-sm font-medium text-emerald-700">
                No se registran lotes vencidos ni próximos a vencer en los próximos {alertDays} días.
              </p>
            </div>
          ) : (
            <div className="border border-slate-200 rounded-lg overflow-hidden">
              <table className="w-full text-sm text-left border-collapse">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="py-3 px-4">Código</th>
                    <th className="py-3 px-4">
                      <span className="relative inline-flex items-center gap-1 rounded px-1 -mx-1 hover:bg-slate-200 focus-within:ring-2 focus-within:ring-slate-500">
                        Medicamento
                        <ChevronDown aria-hidden="true" className="h-4 w-4" />
                        <select
                          aria-label="Ordenar lotes"
                          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                          value={sortOrder}
                          onChange={(event) => setSortOrder(event.target.value)}
                        >
                          <option value="date-asc">Vencimiento más próximo primero</option>
                          <option value="date-desc">Vencimiento más lejano primero</option>
                          <option value="name-asc">Medicamento de A a Z</option>
                          <option value="name-desc">Medicamento de Z a A</option>
                        </select>
                      </span>
                    </th>
                    <th className="py-3 px-4">Vencimiento</th>
                    <th className="py-3 px-4">Lote</th>
                    <th className="py-3 px-4 text-right">Stock Lote</th>
                    <th className="py-3 px-4">Estado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {sortedRows.map((row) => {
                    const statusStyle =
                      row.status === 'VENCIDO'
                        ? 'bg-red-50 text-red-700 border-red-200'
                        : row.status === 'CRITICO'
                        ? 'bg-orange-50 text-orange-700 border-orange-200'
                        : 'bg-amber-50 text-amber-800 border-amber-200';
                    return (
                      <tr key={`${row.medicineId}-${row.lotId}`} className="hover:bg-slate-50/80">
                        <td className="py-2.5 px-4 font-mono text-xs text-slate-700 whitespace-nowrap">
                          {row.medicineId}
                        </td>
                        <td className="py-2.5 px-4 font-medium text-slate-900">{row.medicineName}</td>
                        <td className="py-2.5 px-4 font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                          {row.expiryDate}
                        </td>
                        <td className="py-2.5 px-4 font-mono text-xs text-slate-700 whitespace-nowrap">
                          {row.lotNumber}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-800">
                          {row.quantity}
                        </td>
                        <td className="py-2.5 px-4 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-md border text-xs font-semibold ${statusStyle}`}
                          >
                            {row.label}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold transition-colors cursor-pointer"
          >
            Cerrar Ventana
          </button>
        </div>
      </div>
    </div>
  );
};
