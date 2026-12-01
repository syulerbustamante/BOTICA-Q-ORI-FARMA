import React, { useMemo, useState } from 'react';
import {
  Check,
  Edit3,
  FileSearch,
  PackagePlus,
  Plus,
  ReceiptText,
  Save,
  ShoppingBag,
  Trash2,
  X,
} from 'lucide-react';
import { BoticaState, Purchase, PurchaseItem } from '../types';
import {
  formatDateISO,
  formatPEN,
  formatPurchaseCode,
  round2,
} from '../utils/pharmacyLogic';

interface PurchasesModuleProps {
  state: BoticaState;
  onRegisterPurchase: (input: {
    supplierId: string;
    supplierRuc: string;
    supplierName: string;
    receiptType: 'FACTURA' | 'BOLETA';
    receiptNumber: string;
    date: string;
    items: PurchaseItem[];
  }) => Promise<Purchase>;
  onUpdatePurchase: (updated: Purchase) => void | Promise<boolean>;
}

export const PurchasesModule: React.FC<PurchasesModuleProps> = ({
  state,
  onRegisterPurchase,
  onUpdatePurchase,
}) => {
  const today = formatDateISO();
  const [activeTab, setActiveTab] = useState<'register' | 'audit'>('register');
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Register Purchase State
  const [supplierRuc, setSupplierRuc] = useState<string>('');
  const [supplierName, setSupplierName] = useState<string>('');
  const [receiptType, setReceiptType] = useState<'FACTURA' | 'BOLETA'>('FACTURA');
  const [receiptNumber, setReceiptNumber] = useState('');
  const [purchaseDate, setPurchaseDate] = useState(today);

  const [medId, setMedId] = useState('');
  const [lotNumber, setLotNumber] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [qty, setQty] = useState('');
  const [costPrice, setCostPrice] = useState('');
  const [items, setItems] = useState<PurchaseItem[]>([]);

  // Audit / Critical Edit State
  const [searchCode, setSearchCode] = useState('C00005');
  const [auditDraft, setAuditDraft] = useState<Purchase | null>(() => {
    const p = state.purchases.find((pr) => pr.code === 'C00005');
    return p ? structuredClone(p) : null;
  });
  const [editingRowId, setEditingRowId] = useState<string | null>(null);
  const [rowForm, setRowForm] = useState<{
    lotNumber: string;
    expiryDate: string;
    quantity: string;
    purchasePrice: string;
  }>({ lotNumber: '', expiryDate: '', quantity: '', purchasePrice: '' });

  const nextCode = formatPurchaseCode(state.config.nextPurchaseNumber);

  const handleAddItem = () => {
    setNotice(null);
    const med = state.medicines.find((m) => m.id === medId);
    if (!med) {
      setNotice({ type: 'err', text: 'Seleccione un medicamento.' });
      return;
    }
    const q = Number(qty);
    const cost = Number(costPrice);
    if (!lotNumber.trim() || !expiryDate) {
      setNotice({ type: 'err', text: 'Indique N° de Lote y Fecha de Vencimiento.' });
      return;
    }
    if (!Number.isInteger(q) || q < 1) {
      setNotice({ type: 'err', text: 'Ingrese una cantidad entera mayor que cero.' });
      return;
    }
    if (!costPrice.trim() || !Number.isFinite(cost) || cost < 0) {
      setNotice({ type: 'err', text: 'Ingrese el precio de compra unitario.' });
      return;
    }
    const p = round2(cost);

    const item: PurchaseItem = {
      id: `pi-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      medicineId: med.id,
      medicineName: med.name,
      lotNumber: lotNumber.trim().toUpperCase(),
      expiryDate,
      quantity: q,
      purchasePrice: p,
      subtotal: round2(q * p),
    };
    setItems((prev) => [...prev, item]);
  };

  const purchaseTotal = useMemo(
    () => round2(items.reduce((acc, i) => acc + i.subtotal, 0)),
    [items]
  );

  const handleSubmitPurchase = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    if (!supplierName.trim()) {
      setNotice({ type: 'err', text: 'Ingrese el nombre o razón social del proveedor.' });
      return;
    }
    if (!receiptNumber.trim()) {
      setNotice({ type: 'err', text: 'Ingrese el número de comprobante de compra.' });
      return;
    }
    if (items.length === 0) {
      setNotice({ type: 'err', text: 'Agregue al menos un medicamento a la compra.' });
      return;
    }

    const created = await onRegisterPurchase({
      supplierId: 'sup-manual',
      supplierRuc: supplierRuc.trim() || '-',
      supplierName: supplierName.trim(),
      receiptType,
      receiptNumber: receiptNumber.trim(),
      date: purchaseDate,
      items,
    }).catch((error: Error) => {
      setNotice({ type: 'err', text: error.message });
      return null;
    });
    if (!created) return;

    setItems([]);
    setReceiptNumber('');
    setSupplierRuc('');
    setSupplierName('');
    setNotice({
      type: 'ok',
      text: `Compra ${created.code} registrada. Stock, lotes y Kardex actualizados.`,
    });
  };

  // Audit handlers
  const handleSearchPurchase = (codeToFind?: string) => {
    setNotice(null);
    const code = (codeToFind ?? searchCode).trim().toUpperCase();
    const found = state.purchases.find((p) => p.code.toUpperCase() === code);
    if (!found) {
      setAuditDraft(null);
      setEditingRowId(null);
      setNotice({ type: 'err', text: `No se encontró ninguna compra con el código ${code}.` });
      return;
    }
    setSearchCode(found.code);
    setAuditDraft(structuredClone(found));
    setEditingRowId(null);
  };

  const handleStartRowEdit = (row: PurchaseItem) => {
    setEditingRowId(row.id);
    setRowForm({
      lotNumber: row.lotNumber,
      expiryDate: row.expiryDate,
      quantity: String(row.quantity),
      purchasePrice: String(row.purchasePrice),
    });
  };

  const handleUpdateRow = () => {
    if (!auditDraft || !editingRowId) return;
    const q = Math.max(1, Number(rowForm.quantity) || 1);
    const p = Math.max(0, round2(Number(rowForm.purchasePrice) || 0));

    const updatedItems = auditDraft.items.map((item) => {
      if (item.id !== editingRowId) return item;
      return {
        ...item,
        lotNumber: rowForm.lotNumber.trim().toUpperCase(),
        expiryDate: rowForm.expiryDate,
        quantity: q,
        purchasePrice: p,
        subtotal: round2(q * p),
      };
    });

    setAuditDraft({
      ...auditDraft,
      items: updatedItems,
      total: round2(updatedItems.reduce((acc, i) => acc + i.subtotal, 0)),
    });
    setEditingRowId(null);
  };

  const handleSaveAuditModification = async () => {
    if (!auditDraft) return;
    const finalPurchase: Purchase = {
      ...auditDraft,
      supplierName: auditDraft.supplierName.trim() || '-',
    };
    if (await onUpdatePurchase(finalPurchase) === false) return;
    setNotice({
      type: 'ok',
      text: `Modificación crítica de compra ${finalPurchase.code} guardada. Inventario y lotes recalculados.`,
    });
  };

  return (
    <div className="mx-auto max-w-[1440px] space-y-4 px-3 py-4 sm:px-6">
      <header className="flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-[#2c1028] bg-[radial-gradient(ellipse_at_top_right,#82345d,transparent_70%)] p-5 text-white shadow-sm sm:px-6">
        <div className="flex items-center gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-white/10">
            <PackagePlus aria-hidden="true" className="size-5 text-pink-100" />
          </span>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Ingreso de medicamentos</h1>
            <p className="mt-0.5 text-sm text-pink-100">Compras a proveedores y control de lotes</p>
          </div>
        </div>

        <div role="group" aria-label="Vista de compras" className="inline-flex rounded-full bg-white/10 p-1 ring-1 ring-inset ring-white/20">
          <button
            type="button"
            onClick={() => setActiveTab('register')}
            aria-pressed={activeTab === 'register'}
            className={`flex min-h-10 cursor-pointer items-center gap-2 rounded-full px-3 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-white ${
              activeTab === 'register' ? 'bg-white text-pink-900 shadow-sm' : 'text-pink-100 hover:bg-white/10'
            }`}
          >
            <ShoppingBag className="w-4 h-4" />
            <span>Registrar compra</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('audit')}
            aria-pressed={activeTab === 'audit'}
            className={`flex min-h-10 cursor-pointer items-center gap-2 rounded-full px-3 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-white ${
              activeTab === 'audit' ? 'bg-white text-pink-900 shadow-sm' : 'text-pink-100 hover:bg-white/10'
            }`}
          >
            <FileSearch className="w-4 h-4" />
            <span>Auditoría</span>
          </button>
        </div>
      </header>

      {notice && (
        <div
          role="status"
          className={`p-3 rounded-lg border text-sm font-medium flex items-center justify-between ${
            notice.type === 'err'
              ? 'bg-red-50 border-red-200 text-red-800'
              : 'bg-emerald-50 border-emerald-200 text-emerald-800'
          }`}
        >
          <span>{notice.text}</span>
          <button type="button" onClick={() => setNotice(null)} aria-label="Cerrar aviso">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {activeTab === 'register' ? (
        <form onSubmit={handleSubmitPurchase} className="space-y-4">
          {/* Header Purchase Info */}
          <section aria-labelledby="purchase-details-title" className="grid grid-cols-1 items-end gap-4 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5 lg:grid-cols-12">
            <h2 id="purchase-details-title" className="col-span-full flex items-center gap-2 text-sm font-bold text-slate-900">
              <ReceiptText aria-hidden="true" className="size-4 text-pink-700" />
              Datos de la compra
            </h2>
            <div className="lg:col-span-2">
              <span className="block text-xs font-medium text-slate-600 mb-1">Código Compra</span>
              <div className="h-10 px-3 rounded-lg bg-pink-50 border border-pink-200 flex items-center font-mono text-sm font-bold text-pink-900">
                {nextCode}
              </div>
            </div>

            <div className="lg:col-span-4">
              <label htmlFor="pur-supplier-name" className="block text-xs font-medium text-slate-600 mb-1">
                Proveedor (RUC y Razón Social)
              </label>
              <div className="grid grid-cols-12 gap-2">
                <input
                  id="pur-supplier-ruc"
                  type="text"
                  value={supplierRuc}
                  onChange={(e) => setSupplierRuc(e.target.value)}
                  placeholder="RUC (opcional)"
                  className="col-span-5 h-10 px-2.5 rounded-lg border border-slate-300 bg-white font-mono text-xs text-slate-900"
                />
                <input
                  id="pur-supplier-name"
                  type="text"
                  value={supplierName}
                  onChange={(e) => setSupplierName(e.target.value)}
                  placeholder="Razón Social o Nombre"
                  className="col-span-7 h-10 px-2.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-900"
                />
              </div>
            </div>

            <div className="lg:col-span-2">
              <label htmlFor="pur-type" className="block text-xs font-medium text-slate-600 mb-1">
                Tipo Comprobante
              </label>
              <select
                id="pur-type"
                value={receiptType}
                onChange={(e) => setReceiptType(e.target.value as 'FACTURA' | 'BOLETA')}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-900"
              >
                <option value="FACTURA">FACTURA</option>
                <option value="BOLETA">BOLETA</option>
              </select>
            </div>

            <div className="lg:col-span-2">
              <label htmlFor="pur-number" className="block text-xs font-medium text-slate-600 mb-1">
                N° Comprobante
              </label>
              <input
                id="pur-number"
                type="text"
                value={receiptNumber}
                onChange={(e) => setReceiptNumber(e.target.value)}
                placeholder="F001-005120"
                className="w-full h-10 px-3 rounded-lg border border-slate-300 font-mono text-xs"
              />
            </div>

            <div className="lg:col-span-2">
              <label htmlFor="pur-date" className="block text-xs font-medium text-slate-600 mb-1">
                Fecha
              </label>
              <input
                id="pur-date"
                type="date"
                value={purchaseDate}
                onChange={(e) => setPurchaseDate(e.target.value)}
                className="w-full h-10 px-2.5 rounded-lg border border-slate-300 font-mono text-xs"
              />
            </div>
          </section>

          {/* Add Item Bar */}
          <section aria-labelledby="purchase-items-title" className="space-y-4 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="purchase-items-title" className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <PackagePlus aria-hidden="true" className="size-4 text-pink-700" />
                Medicamentos de la compra
              </h2>
              <span className="rounded-full bg-pink-50 px-3 py-1 text-xs font-semibold text-pink-800">
                {items.length} {items.length === 1 ? 'ítem' : 'ítems'}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
              <div className="lg:col-span-4">
                <label htmlFor="pur-med" className="block text-xs font-medium text-slate-600 mb-1">
                  Medicamento
                </label>
                <select
                  id="pur-med"
                  value={medId}
                  onChange={(e) => setMedId(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-900"
                >
                  <option value="">Seleccionar medicamento</option>
                  {Object.entries(
                    state.medicines.reduce<Record<string, typeof state.medicines>>((acc, m) => {
                      const cat = m.description?.trim() || 'Sin categoría';
                      if (!acc[cat]) acc[cat] = [];
                      acc[cat].push(m);
                      return acc;
                    }, {})
                  ).map(([category, meds]) => (
                    <optgroup key={category} label={category}>
                      {meds.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.id} · {m.name} (Stock: {m.stock})
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </div>

              <div className="lg:col-span-2">
                <label htmlFor="pur-lot" className="block text-xs font-medium text-slate-600 mb-1">
                  N° de Lote
                </label>
                <input
                  id="pur-lot"
                  type="text"
                  value={lotNumber}
                  placeholder="Ej. L-001"
                  onChange={(e) => setLotNumber(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 font-mono text-xs uppercase"
                />
              </div>

              <div className="lg:col-span-2">
                <label htmlFor="pur-exp" className="block text-xs font-medium text-slate-600 mb-1">
                  Vencimiento
                </label>
                <input
                  id="pur-exp"
                  type="date"
                  value={expiryDate}
                  onChange={(e) => setExpiryDate(e.target.value)}
                  className="w-full h-10 px-2.5 rounded-lg border border-slate-300 font-mono text-xs"
                />
              </div>

              <div className="lg:col-span-1">
                <label htmlFor="pur-qty" className="block text-xs font-medium text-slate-600 mb-1">
                  Cantidad
                </label>
                <input
                  id="pur-qty"
                  type="number"
                  min="1"
                  value={qty}
                  placeholder="0"
                  onChange={(e) => setQty(e.target.value)}
                  className="w-full h-10 px-2 rounded-lg border border-slate-300 font-mono text-xs tabular-nums"
                />
              </div>

              <div className="lg:col-span-2">
                <label htmlFor="pur-cost" className="block text-xs font-medium text-slate-600 mb-1">
                  P. Compra Unit. (S/)
                </label>
                <input
                  id="pur-cost"
                  type="number"
                  step="0.01"
                  min="0"
                  value={costPrice}
                  placeholder="0.00"
                  onChange={(e) => setCostPrice(e.target.value)}
                  className="w-full h-10 px-2.5 rounded-lg border border-slate-300 font-mono text-xs tabular-nums"
                />
              </div>

              <div className="lg:col-span-1">
                <button
                  type="button"
                  onClick={handleAddItem}
                  className="w-full min-h-10 rounded-full bg-pink-600 hover:bg-pink-700 text-white text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Agregar</span>
                </button>
              </div>
            </div>

            {/* Purchase Items Table */}
            <div className="overflow-x-auto rounded-2xl border border-slate-200">
              <table className="w-full text-xs text-left border-collapse">
                <thead className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600">
                  <tr>
                    <th className="py-2.5 px-3">Código</th>
                    <th className="py-2.5 px-3">Medicamento</th>
                    <th className="py-2.5 px-3">Lote</th>
                    <th className="py-2.5 px-3">Vencimiento</th>
                    <th className="py-2.5 px-3 text-right">Cantidad</th>
                    <th className="py-2.5 px-3 text-right">P. Compra</th>
                    <th className="py-2.5 px-3 text-right">Subtotal</th>
                    <th className="py-2.5 px-3 text-center">Quitar</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {items.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-8 text-center text-sm text-slate-600">
                        <ShoppingBag aria-hidden="true" className="mx-auto mb-2 size-7 text-slate-400" />
                        Aún no has agregado medicamentos.
                      </td>
                    </tr>
                  ) : (
                    items.map((it) => (
                      <tr key={it.id} className="hover:bg-slate-50">
                        <td className="py-2.5 px-3 font-mono">{it.medicineId}</td>
                        <td className="py-2.5 px-3 font-medium text-slate-900">{it.medicineName}</td>
                        <td className="py-2.5 px-3 font-mono">{it.lotNumber}</td>
                        <td className="py-2.5 px-3 font-mono">{it.expiryDate}</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">{it.quantity}</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                          {formatPEN(it.purchasePrice)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-bold tabular-nums">
                          {formatPEN(it.subtotal)}
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <button
                            type="button"
                            onClick={() => setItems((prev) => prev.filter((x) => x.id !== it.id))}
                            aria-label={`Quitar ${it.medicineName}`}
                            className="p-1 text-red-600 hover:bg-red-50 rounded cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-slate-50 p-4">
              <div>
                <span className="block text-xs font-medium text-slate-600">Total de la compra</span>
                <span className="block text-2xl font-bold tracking-tight text-slate-950 tabular-nums">
                  {formatPEN(purchaseTotal)}
                </span>
              </div>
              <button
                type="submit"
                className="flex min-h-11 cursor-pointer items-center gap-2 rounded-full bg-emerald-700 px-5 text-sm font-semibold text-white hover:bg-emerald-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
              >
                <Save className="w-4 h-4" />
                <span>Registrar Compra e Ingresar Stock</span>
              </button>
            </div>
          </section>
        </form>
      ) : (
        /* Tab: Auditoría / Edición Crítica de Compras */
        <div className="space-y-5">
          <section className="space-y-4 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="flex min-w-0 flex-wrap items-end gap-2">
                <div>
                  <label htmlFor="audit-code" className="block text-xs font-medium text-slate-600 mb-1">
                    Buscar Compra por Código (ej. C00005)
                  </label>
                  <input
                    id="audit-code"
                    type="text"
                    value={searchCode}
                    onChange={(e) => setSearchCode(e.target.value)}
                    className="h-10 px-3 rounded-lg border border-slate-300 font-mono text-sm uppercase"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => handleSearchPurchase()}
                  className="min-h-10 shrink-0 px-4 rounded-full bg-pink-600 hover:bg-pink-700 text-white text-xs font-semibold cursor-pointer"
                >
                  Buscar Compra
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs text-slate-500 mr-1">Recientes:</span>
                {state.purchases.slice(0, 5).map((pr) => (
                  <button
                    key={pr.id}
                    type="button"
                    onClick={() => handleSearchPurchase(pr.code)}
                    className={`px-2.5 py-1 rounded-md border text-xs font-mono cursor-pointer ${
                      auditDraft?.code === pr.code
                        ? 'bg-pink-600 border-pink-600 text-white'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-pink-300'
                    }`}
                  >
                    {pr.code}
                  </button>
                ))}
              </div>
            </div>

            {auditDraft && (
              <div className="pt-4 border-t border-slate-200 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
                  <div>
                    <label htmlFor="aud-date" className="block text-xs font-medium text-slate-600 mb-1">
                      Fecha
                    </label>
                    <input
                      id="aud-date"
                      type="date"
                      value={auditDraft.date}
                      onChange={(e) => setAuditDraft({ ...auditDraft, date: e.target.value })}
                      className="w-full h-9 px-2.5 rounded-lg border border-slate-300 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label htmlFor="aud-sup" className="block text-xs font-medium text-slate-600 mb-1">
                      Proveedor
                    </label>
                    <input
                      id="aud-sup"
                      type="text"
                      value={auditDraft.supplierName}
                      onChange={(e) => setAuditDraft({ ...auditDraft, supplierName: e.target.value })}
                      className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-xs font-medium"
                    />
                  </div>
                  <div>
                    <label htmlFor="aud-type" className="block text-xs font-medium text-slate-600 mb-1">
                      Comprobante
                    </label>
                    <select
                      id="aud-type"
                      value={auditDraft.receiptType}
                      onChange={(e) =>
                        setAuditDraft({
                          ...auditDraft,
                          receiptType: e.target.value as 'FACTURA' | 'BOLETA',
                        })
                      }
                      className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-xs font-medium"
                    >
                      <option value="FACTURA">FACTURA</option>
                      <option value="BOLETA">BOLETA</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="aud-num" className="block text-xs font-medium text-slate-600 mb-1">
                      N° Comprobante
                    </label>
                    <input
                      id="aud-num"
                      type="text"
                      value={auditDraft.receiptNumber}
                      onChange={(e) => setAuditDraft({ ...auditDraft, receiptNumber: e.target.value })}
                      className="w-full h-9 px-2.5 rounded-lg border border-slate-300 font-mono text-xs"
                    />
                  </div>
                </div>

                {/* Row editor if a row is selected */}
                {editingRowId && (
                  <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 grid grid-cols-1 sm:grid-cols-5 gap-3 items-end">
                    <div>
                      <label htmlFor="row-lot" className="block text-xs font-medium text-amber-900 mb-1">
                        Lote
                      </label>
                      <input
                        id="row-lot"
                        type="text"
                        value={rowForm.lotNumber}
                        onChange={(e) => setRowForm({ ...rowForm, lotNumber: e.target.value })}
                        className="w-full h-9 px-2.5 rounded-lg border border-amber-300 bg-white font-mono text-xs"
                      />
                    </div>
                    <div>
                      <label htmlFor="row-exp" className="block text-xs font-medium text-amber-900 mb-1">
                        Vencimiento
                      </label>
                      <input
                        id="row-exp"
                        type="date"
                        value={rowForm.expiryDate}
                        onChange={(e) => setRowForm({ ...rowForm, expiryDate: e.target.value })}
                        className="w-full h-9 px-2.5 rounded-lg border border-amber-300 bg-white font-mono text-xs"
                      />
                    </div>
                    <div>
                      <label htmlFor="row-qty" className="block text-xs font-medium text-amber-900 mb-1">
                        Cantidad
                      </label>
                      <input
                        id="row-qty"
                        type="number"
                        min="1"
                        value={rowForm.quantity}
                        onChange={(e) => setRowForm({ ...rowForm, quantity: e.target.value })}
                        className="w-full h-9 px-2.5 rounded-lg border border-amber-300 bg-white font-mono text-xs"
                      />
                    </div>
                    <div>
                      <label htmlFor="row-cost" className="block text-xs font-medium text-amber-900 mb-1">
                        Precio Compra (S/)
                      </label>
                      <input
                        id="row-cost"
                        type="number"
                        step="0.01"
                        value={rowForm.purchasePrice}
                        onChange={(e) => setRowForm({ ...rowForm, purchasePrice: e.target.value })}
                        className="w-full h-9 px-2.5 rounded-lg border border-amber-300 bg-white font-mono text-xs"
                      />
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={handleUpdateRow}
                        className="flex-1 h-9 px-3 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Actualizar Fila</span>
                      </button>
                    </div>
                  </div>
                )}

                <div className="border border-slate-200 rounded-lg overflow-x-auto">
                  <table className="w-full text-xs text-left border-collapse">
                    <thead className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600">
                      <tr>
                        <th className="py-2.5 px-3">Código</th>
                        <th className="py-2.5 px-3">Medicamento</th>
                        <th className="py-2.5 px-3">Lote</th>
                        <th className="py-2.5 px-3">Vencimiento</th>
                        <th className="py-2.5 px-3 text-right">Cantidad</th>
                        <th className="py-2.5 px-3 text-right">P. Compra</th>
                        <th className="py-2.5 px-3 text-right">Subtotal</th>
                        <th className="py-2.5 px-3 text-center">Acción</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {auditDraft.items.map((row) => (
                        <tr key={row.id} className={editingRowId === row.id ? 'bg-amber-50/70' : 'hover:bg-slate-50'}>
                          <td className="py-2.5 px-3 font-mono">{row.medicineId}</td>
                          <td className="py-2.5 px-3 font-medium text-slate-900">{row.medicineName}</td>
                          <td className="py-2.5 px-3 font-mono">{row.lotNumber}</td>
                          <td className="py-2.5 px-3 font-mono">{row.expiryDate}</td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">{row.quantity}</td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                            {formatPEN(row.purchasePrice)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono font-bold tabular-nums">
                            {formatPEN(row.subtotal)}
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            <button
                              type="button"
                              onClick={() => handleStartRowEdit(row)}
                              className="px-2.5 py-1 rounded bg-slate-100 hover:bg-pink-100 text-slate-700 hover:text-pink-800 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Edit3 className="w-3 h-3" />
                              <span>Editar</span>
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
                  <div className="text-sm font-bold text-slate-900">
                    Total Compra ({auditDraft.code}):{' '}
                    <span className="font-mono text-lg text-pink-800 tabular-nums">
                      {formatPEN(auditDraft.total)}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleSaveAuditModification}
                    className="px-5 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold flex items-center gap-2 cursor-pointer"
                  >
                    <Save className="w-4 h-4" />
                    <span>Guardar Modificación</span>
                  </button>
                </div>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
};
