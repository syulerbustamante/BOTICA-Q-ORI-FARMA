import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  Download,
  FileSpreadsheet,
  Layers,
  Printer,
  Search,
  TrendingUp,
  UserCheck,
  Wallet,
} from 'lucide-react';
import { BoticaState, ModuleKey } from '../types';
import {
  addDaysISO,
  buildAssetAuditReport,
  buildProfitReport,
  formatDateISO,
  formatPEN,
  round2,
  toCSVString,
} from '../utils/pharmacyLogic';

interface ReportsModuleProps {
  state: BoticaState;
  mode: Extract<
    ModuleKey,
    | 'reporte_compras'
    | 'reporte_cajas'
    | 'reporte_ventas'
    | 'reporte_ventas_usuario'
    | 'reporte_utilidad'
  >;
  onChangeMode: (mode: ReportsModuleProps['mode']) => void;
}

export const ReportsModule: React.FC<ReportsModuleProps> = ({ state, mode, onChangeMode }) => {
  const today = formatDateISO();
  const [startDate, setStartDate] = useState(() => addDaysISO(today, -30));
  const [endDate, setEndDate] = useState(today);
  const [searchQuery, setSearchQuery] = useState('');
  const [profitSubTab, setProfitSubTab] = useState<'utilidad' | 'activos'>('utilidad');

  const downloadCSV = (filename: string, headers: string[], rows: (string | number)[][]) => {
    const csv = toCSVString(headers, rows);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  // 1. Reporte de Utilidad
  const profitData = useMemo(
    () => buildProfitReport(state.sales, state.medicines, startDate, endDate, searchQuery),
    [state.sales, state.medicines, startDate, endDate, searchQuery]
  );

  // 2. Auditoría de Activos
  const assetData = useMemo(() => buildAssetAuditReport(state.medicines), [state.medicines]);

  // 3. Reporte de Ventas
  const filteredSales = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return state.sales.filter((s) => {
      if (startDate && s.date < startDate) return false;
      if (endDate && s.date > endDate) return false;
      if (
        q &&
        !s.correlative.toLowerCase().includes(q) &&
        !s.clientName.toLowerCase().includes(q) &&
        !s.username.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [state.sales, startDate, endDate, searchQuery]);

  // 4. Reporte de Compras
  const filteredPurchases = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return state.purchases.filter((p) => {
      if (startDate && p.date < startDate) return false;
      if (endDate && p.date > endDate) return false;
      if (
        q &&
        !p.code.toLowerCase().includes(q) &&
        !p.supplierName.toLowerCase().includes(q) &&
        !p.receiptNumber.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [state.purchases, startDate, endDate, searchQuery]);

  // 5. Reporte Ventas por Usuario
  const userSalesRows = useMemo(() => {
    const map = new Map<string, { username: string; count: number; total: number }>();
    for (const s of state.sales) {
      if (s.status === 'ANULADA') continue;
      if (startDate && s.date < startDate) continue;
      if (endDate && s.date > endDate) continue;
      const cur = map.get(s.username) || { username: s.username, count: 0, total: 0 };
      cur.count += 1;
      cur.total = round2(cur.total + s.total);
      map.set(s.username, cur);
    }
    return Array.from(map.values()).map((r) => ({
      ...r,
      avgTicket: r.count > 0 ? round2(r.total / r.count) : 0,
    }));
  }, [state.sales, startDate, endDate]);

  // 6. Reporte de Cajas
  const cashReportData = useMemo(() => {
    const validSales = state.sales.filter(
      (s) => s.status === 'COMPLETADA' && (!startDate || s.date >= startDate) && (!endDate || s.date <= endDate)
    );
    const expenses = state.expenses.filter(
      (ex) => (!startDate || ex.date >= startDate) && (!endDate || ex.date <= endDate)
    );
    const income = round2(validSales.reduce((acc, s) => acc + s.total, 0));
    const outflow = round2(expenses.reduce((acc, e) => acc + e.amount, 0));
    const netBalance = round2(income - outflow);
    return { validSales, expenses, income, outflow, netBalance };
  }, [state.sales, state.expenses, startDate, endDate]);

  const handleExportCurrent = () => {
    if (mode === 'reporte_utilidad' && profitSubTab === 'utilidad') {
      downloadCSV(
        `reporte_utilidad_${today}.csv`,
        ['Codigo', 'Medicamento', 'CantVendida', 'PCompraUnit', 'InversionTotal', 'IngresoVentas', 'UtilidadNeta', 'Margen%'],
        profitData.rows.map((r) => [
          r.medicineId,
          r.medicineName,
          r.unitsSold,
          r.unitPurchasePrice.toFixed(2),
          r.totalInvestment.toFixed(2),
          r.salesRevenue.toFixed(2),
          r.netProfit.toFixed(2),
          `${r.marginPercent}%`,
        ])
      );
    } else if (mode === 'reporte_utilidad' && profitSubTab === 'activos') {
      downloadCSV(
        `auditoria_activos_inventario_${today}.csv`,
        ['Codigo', 'Producto', 'Stock', 'CostoUnitario', 'Inversion', 'PrecioVenta', 'Proyeccion', 'UtilidadEsperada'],
        assetData.rows.map((r) => [
          r.medicineId,
          r.name,
          r.stock,
          r.unitCost.toFixed(2),
          r.investment.toFixed(2),
          r.unitSalePrice.toFixed(2),
          r.projectedRevenue.toFixed(2),
          r.expectedProfit.toFixed(2),
        ])
      );
    } else if (mode === 'reporte_ventas') {
      downloadCSV(
        `reporte_ventas_${today}.csv`,
        ['Correlativo', 'Tipo', 'Fecha', 'Cliente', 'Pago', 'Usuario', 'Estado', 'Total'],
        filteredSales.map((s) => [
          s.correlative,
          s.receiptType,
          s.date,
          s.clientName,
          s.paymentMethod,
          s.username,
          s.status,
          s.total.toFixed(2),
        ])
      );
    } else if (mode === 'reporte_compras') {
      downloadCSV(
        `reporte_compras_${today}.csv`,
        ['Codigo', 'Fecha', 'RUC', 'Proveedor', 'Comprobante', 'Total'],
        filteredPurchases.map((p) => [
          p.code,
          p.date,
          p.supplierRuc,
          p.supplierName,
          `${p.receiptType} ${p.receiptNumber}`,
          p.total.toFixed(2),
        ])
      );
    } else if (mode === 'reporte_ventas_usuario') {
      downloadCSV(
        `ventas_por_usuario_${today}.csv`,
        ['Usuario', 'CantidadVentas', 'TotalVendido', 'TicketPromedio'],
        userSalesRows.map((u) => [u.username, u.count, u.total.toFixed(2), u.avgTicket.toFixed(2)])
      );
    } else {
      downloadCSV(
        `reporte_cajas_${today}.csv`,
        ['Tipo', 'Fecha', 'Referencia/Concepto', 'Usuario', 'Monto'],
        [
          ...cashReportData.validSales.map((s) => [
            'INGRESO',
            s.date,
            `${s.receiptType} ${s.correlative} (${s.paymentMethod})`,
            s.username,
            s.total.toFixed(2),
          ]),
          ...cashReportData.expenses.map((e) => [
            'GASTO',
            e.date,
            `${e.category}: ${e.concept}`,
            e.username,
            (-e.amount).toFixed(2),
          ]),
        ]
      );
    }
  };

  return (
    <div className="max-w-[1440px] mx-auto px-4 md:px-6 py-5 space-y-5">
      {/* Header & Navigation Tabs across Report Modules */}
      <div className="flex flex-wrap items-center justify-between gap-4 no-print">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Reportes Financieros y Auditoría</h1>
          <p className="text-xs text-slate-500">
            Rentabilidad, inventario valorizado, flujo de cajas, compras y rendimiento por vendedor.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportCurrent}
            className="px-3.5 py-2 rounded-lg border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Exportar Reporte (CSV)</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>Imprimir / PDF</span>
          </button>
        </div>
      </div>

      {/* Report Switcher */}
      <div className="flex flex-wrap gap-1.5 p-1 bg-slate-200/70 rounded-xl no-print">
        {(
          [
            { key: 'reporte_utilidad', label: 'Utilidad y Activos', icon: TrendingUp },
            { key: 'reporte_ventas', label: 'Reporte de Ventas', icon: BarChart3 },
            { key: 'reporte_compras', label: 'Reporte de Compras', icon: FileSpreadsheet },
            { key: 'reporte_ventas_usuario', label: 'Ventas por Usuarios', icon: UserCheck },
            { key: 'reporte_cajas', label: 'Reporte de Cajas', icon: Wallet },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => onChangeMode(tab.key)}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                mode === tab.key ? 'bg-white text-pink-700 shadow-sm' : 'text-slate-700 hover:text-slate-900'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Filter Bar */}
      <section className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-end justify-between gap-4 no-print">
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label htmlFor="rep-start" className="block text-xs font-medium text-slate-600 mb-1">
              Fecha Inicio
            </label>
            <input
              id="rep-start"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="h-9 px-2.5 rounded-lg border border-slate-300 font-mono text-xs"
            />
          </div>
          <div>
            <label htmlFor="rep-end" className="block text-xs font-medium text-slate-600 mb-1">
              Fecha Final
            </label>
            <input
              id="rep-end"
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="h-9 px-2.5 rounded-lg border border-slate-300 font-mono text-xs"
            />
          </div>
          <div className="min-w-[240px]">
            <label htmlFor="rep-search" className="block text-xs font-medium text-slate-600 mb-1">
              Buscar por Código / Nombre / Comprobante
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="rep-search"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filtrar..."
                className="w-full h-9 pl-9 pr-3 rounded-lg border border-slate-300 text-xs"
              />
            </div>
          </div>
        </div>

        {mode === 'reporte_utilidad' && (
          <div className="inline-flex p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setProfitSubTab('utilidad')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                profitSubTab === 'utilidad' ? 'bg-white text-pink-700 shadow-sm' : 'text-slate-600'
              }`}
            >
              Reporte de Utilidad
            </button>
            <button
              type="button"
              onClick={() => setProfitSubTab('activos')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                profitSubTab === 'activos' ? 'bg-white text-emerald-700 shadow-sm' : 'text-slate-600'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Auditoría de Activos (Inventario Valorizado)</span>
            </button>
          </div>
        )}
      </section>

      {/* Content Views */}
      {mode === 'reporte_utilidad' && profitSubTab === 'utilidad' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse">
                <thead className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600">
                  <tr>
                    <th className="py-3 px-4">Código</th>
                    <th className="py-3 px-4">Medicamento</th>
                    <th className="py-3 px-4 text-right">Cant. Vendida</th>
                    <th className="py-3 px-4 text-right">P. Compra Unit.</th>
                    <th className="py-3 px-4 text-right">Inversión Total</th>
                    <th className="py-3 px-4 text-right">Ingreso Ventas</th>
                    <th className="py-3 px-4 text-right">Utilidad Neta</th>
                    <th className="py-3 px-4 text-right">Margen %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {profitData.rows.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-8 text-center text-slate-500">
                        Sin ventas completadas en el rango de fechas seleccionado.
                      </td>
                    </tr>
                  ) : (
                    profitData.rows.map((row) => (
                      <tr key={row.medicineId} className="hover:bg-slate-50">
                        <td className="py-2.5 px-4 font-mono">{row.medicineId}</td>
                        <td className="py-2.5 px-4 font-medium text-slate-900">{row.medicineName}</td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums">{row.unitsSold}</td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                          {formatPEN(row.unitPurchasePrice)}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">
                          {formatPEN(row.totalInvestment)}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                          {formatPEN(row.salesRevenue)}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums font-bold text-emerald-700">
                          {formatPEN(row.netProfit)}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-pink-700 font-semibold">
                          {row.marginPercent.toFixed(1)}%
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <span className="text-xs font-medium text-slate-500">Ingreso Bruto</span>
              <p className="text-2xl font-extrabold font-mono tabular-nums text-slate-900 mt-1">
                {formatPEN(profitData.grossRevenue)}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <span className="text-xs font-medium text-slate-500">Inversión</span>
              <p className="text-2xl font-extrabold font-mono tabular-nums text-slate-700 mt-1">
                {formatPEN(profitData.totalInvestment)}
              </p>
            </div>
            <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-5">
              <span className="text-xs font-semibold text-emerald-800">Utilidad Neta</span>
              <p className="text-2xl font-extrabold font-mono tabular-nums text-emerald-700 mt-1">
                {formatPEN(profitData.totalNetProfit)}
              </p>
            </div>
          </div>
        </div>
      )}

      {mode === 'reporte_utilidad' && profitSubTab === 'activos' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse">
                <thead className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600">
                  <tr>
                    <th className="py-3 px-4">Código</th>
                    <th className="py-3 px-4">Producto</th>
                    <th className="py-3 px-4 text-right">Stock</th>
                    <th className="py-3 px-4 text-right">Costo Unitario</th>
                    <th className="py-3 px-4 text-right">Inversión</th>
                    <th className="py-3 px-4 text-right">Precio Venta</th>
                    <th className="py-3 px-4 text-right">Proyección</th>
                    <th className="py-3 px-4 text-right">Utilidad Esperada</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {assetData.rows.map((row) => (
                    <tr key={row.medicineId} className="hover:bg-slate-50">
                      <td className="py-2.5 px-4 font-mono">{row.medicineId}</td>
                      <td className="py-2.5 px-4 font-medium text-slate-900">{row.name}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums">{row.stock}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                        {formatPEN(row.unitCost)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">
                        {formatPEN(row.investment)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                        {formatPEN(row.unitSalePrice)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-pink-800">
                        {formatPEN(row.projectedRevenue)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums font-bold text-emerald-700">
                        {formatPEN(row.expectedProfit)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <span className="text-xs font-medium text-slate-500">Capital Invertido</span>
              <p className="text-2xl font-extrabold font-mono tabular-nums text-slate-900 mt-1">
                {formatPEN(assetData.totalInvestedCapital)}
              </p>
            </div>
            <div className="bg-pink-50 border border-pink-200 rounded-xl p-5">
              <span className="text-xs font-semibold text-pink-800">Proyección Bruta</span>
              <p className="text-2xl font-extrabold font-mono tabular-nums text-pink-900 mt-1">
                {formatPEN(assetData.totalGrossProjection)}
              </p>
            </div>
            <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-5">
              <span className="text-xs font-semibold text-emerald-800">Ganancia Esperada</span>
              <p className="text-2xl font-extrabold font-mono tabular-nums text-emerald-700 mt-1">
                {formatPEN(assetData.totalExpectedProfit)}
              </p>
            </div>
          </div>
        </div>
      )}

      {mode === 'reporte_ventas' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse">
              <thead className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600">
                <tr>
                  <th className="py-3 px-4">Correlativo</th>
                  <th className="py-3 px-4">Comprobante</th>
                  <th className="py-3 px-4">Fecha</th>
                  <th className="py-3 px-4">Cliente</th>
                  <th className="py-3 px-4">Forma Pago</th>
                  <th className="py-3 px-4">Usuario</th>
                  <th className="py-3 px-4">Estado</th>
                  <th className="py-3 px-4 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredSales.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-4 font-mono font-bold text-slate-900">{s.correlative}</td>
                    <td className="py-2.5 px-4">{s.receiptType}</td>
                    <td className="py-2.5 px-4 font-mono">{s.date}</td>
                    <td className="py-2.5 px-4 font-medium">{s.clientName}</td>
                    <td className="py-2.5 px-4">{s.paymentMethod}</td>
                    <td className="py-2.5 px-4 font-mono">{s.username}</td>
                    <td className="py-2.5 px-4">
                      <span
                        className={`inline-block px-2 py-0.5 rounded border text-[11px] font-semibold ${
                          s.status === 'COMPLETADA'
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                            : 'bg-red-50 border-red-200 text-red-700'
                        }`}
                      >
                        {s.status}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono font-bold tabular-nums">
                      {formatPEN(s.total)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {mode === 'reporte_compras' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse">
              <thead className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600">
                <tr>
                  <th className="py-3 px-4">Código</th>
                  <th className="py-3 px-4">Fecha</th>
                  <th className="py-3 px-4">RUC</th>
                  <th className="py-3 px-4">Proveedor</th>
                  <th className="py-3 px-4">Comprobante</th>
                  <th className="py-3 px-4 text-right">Ítems</th>
                  <th className="py-3 px-4 text-right">Total Compra</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredPurchases.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-4 font-mono font-bold text-slate-900">{p.code}</td>
                    <td className="py-2.5 px-4 font-mono">{p.date}</td>
                    <td className="py-2.5 px-4 font-mono">{p.supplierRuc}</td>
                    <td className="py-2.5 px-4 font-medium">{p.supplierName}</td>
                    <td className="py-2.5 px-4 font-mono">
                      {p.receiptType} {p.receiptNumber}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums">{p.items.length}</td>
                    <td className="py-2.5 px-4 text-right font-mono font-bold tabular-nums">
                      {formatPEN(p.total)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {mode === 'reporte_ventas_usuario' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <table className="w-full text-xs text-left border-collapse">
            <thead className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600">
              <tr>
                <th className="py-3 px-4">Usuario / Cajero</th>
                <th className="py-3 px-4 text-right">Cantidad de Ventas</th>
                <th className="py-3 px-4 text-right">Ticket Promedio</th>
                <th className="py-3 px-4 text-right">Total Vendido</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {userSalesRows.map((u) => (
                <tr key={u.username} className="hover:bg-slate-50">
                  <td className="py-3 px-4 font-mono font-bold text-slate-900">{u.username}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">{u.count}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">
                    {formatPEN(u.avgTicket)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono font-bold tabular-nums text-emerald-700">
                    {formatPEN(u.total)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {mode === 'reporte_cajas' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <span className="text-xs font-medium text-slate-500">Ingresos por Ventas</span>
              <p className="text-2xl font-extrabold font-mono tabular-nums text-emerald-700 mt-1">
                {formatPEN(cashReportData.income)}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <span className="text-xs font-medium text-slate-500">Gastos de Caja Chica</span>
              <p className="text-2xl font-extrabold font-mono tabular-nums text-red-700 mt-1">
                - {formatPEN(cashReportData.outflow)}
              </p>
            </div>
            <div className="bg-pink-50 border border-pink-200 rounded-xl p-5">
              <span className="text-xs font-semibold text-pink-800">Saldo Neto</span>
              <p className="text-2xl font-extrabold font-mono tabular-nums text-pink-900 mt-1">
                {formatPEN(cashReportData.netBalance)}
              </p>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 font-bold text-xs text-slate-700">
              Detalle de Egresos de Caja Chica
            </div>
            <table className="w-full text-xs text-left border-collapse">
              <thead className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600">
                <tr>
                  <th className="py-2.5 px-4">Fecha</th>
                  <th className="py-2.5 px-4">Categoría</th>
                  <th className="py-2.5 px-4">Concepto</th>
                  <th className="py-2.5 px-4">Usuario</th>
                  <th className="py-2.5 px-4 text-right">Monto</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {cashReportData.expenses.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-500">
                      No hay egresos registrados en el período.
                    </td>
                  </tr>
                ) : (
                  cashReportData.expenses.map((ex) => (
                    <tr key={ex.id}>
                      <td className="py-2.5 px-4 font-mono">{ex.date}</td>
                      <td className="py-2.5 px-4 font-semibold">{ex.category}</td>
                      <td className="py-2.5 px-4">{ex.concept}</td>
                      <td className="py-2.5 px-4 font-mono">{ex.username}</td>
                      <td className="py-2.5 px-4 text-right font-mono font-bold text-red-700 tabular-nums">
                        - {formatPEN(ex.amount)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
