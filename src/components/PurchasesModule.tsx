import React, { useMemo, useState } from 'react';
import {
  Check,
  Edit3,
  FileSearch,
  Plus,
  Save,
  ShoppingBag,
  Trash2,
  X,
} from 'lucide-react';
import { BoticaState, Purchase, PurchaseItem, Supplier } from '../types';
import {
  addDaysISO,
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
  }) => Purchase;
  onUpdatePurchase: (updated: Purchase) => void;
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
  const [supplierId, setSupplierId] = useState<string>(state.suppliers[0]?.id || '');
  const [receiptType, setReceiptType] = useState<'FACTURA' | 'BOLETA'>('FACTURA');
  const [receiptNumber, setReceiptNumber] = useState('');
  const [purchaseDate, setPurchaseDate] = useState(today);

  const [medId, setMedId] = useState<string>(state.medicines[0]?.id || '');
  const [lotNumber, setLotNumber] = useState('L-2027A');
  const [expiryDate, setExpiryDate] = useState(addDaysISO(today, 365));
  const [qty, setQty] = useState('20');
  const [costPrice, setCostPrice] = useState(() =>
    String(state.medicines[0]?.purchasePrice || 0.5)
  );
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

  const selectedSupplier: Supplier | undefined = useMemo(
    () => state.suppliers.find((s) => s.id === supplierId),
    [state.suppliers, supplierId]
  );

  const nextCode = formatPurchaseCode(state.config.nextPurchaseNumber);

  const handleMedicineChange = (newId: string) => {
    setMedId(newId);
    const m = state.medicines.find((med) => med.id === newId);
    if (m) {
      setCostPrice(String(m.purchasePrice));
    }
  };

  const handleAddItem = () => {
    setNotice(null);
    const med = state.medicines.find((m) => m.id === medId);
    if (!med) return;
    const q = Math.max(1, Number(qty) || 0);
    const p = Math.max(0, round2(Number(costPrice) || 0));
    if (!lotNumber.trim() || !expiryDate) {
      setNotice({ type: 'err', text: 'Indique N° de Lote y Fecha de Vencimiento.' });
      return;
    }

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

  const handleSubmitPurchase = (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    if (!selectedSupplier) {
      setNotice({ type: 'err', text: 'Seleccione un proveedor válido.' });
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

    const created = onRegisterPurchase({
      supplierId: selectedSupplier.id,
      supplierRuc: selectedSupplier.ruc,
      supplierName: selectedSupplier.businessName,
      receiptType,
      receiptNumber: receiptNumber.trim(),
      date: purchaseDate,
      items,
    });

    setItems([]);
    setReceiptNumber('');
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

  const handleSaveAuditModification = () => {
    if (!auditDraft) return;
    const sup = state.suppliers.find((s) => s.id === auditDraft.supplierId);
    const finalPurchase: Purchase = {
      ...auditDraft,
      supplierRuc: sup?.ruc || auditDraft.supplierRuc,
      supplierName: sup?.businessName || auditDraft.supplierName,
    };
    onUpdatePurchase(finalPurchase);
    setNotice({
      type: 'ok',
      text: `Modificación crítica de compra ${finalPurchase.code} guardada. Inventario y lotes recalculados.`,
    });
  };

  return (
    <div className="max-w-[1440px] mx-auto px-4 md:px-6 py-5 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Módulo de Compras y Auditoría</h1>
          <p className="text-xs text-slate-500">
            Ingreso de facturas/boletas de proveedores, control de lotes y edición crítica de compras.
          </p>
        </div>

        <div className="inline-flex p-1 bg-slate-200/70 rounded-xl">
          <button
            type="button"
            onClick={() => setActiveTab('register')}
            className={`px-4 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer ${
              activeTab === 'register' ? 'bg-white text-pink-700 shadow-sm' : 'text-slate-700'
            }`}
          >
            <ShoppingBag className="w-4 h-4" />
            <span>Registro de Compras</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('audit')}
            className={`px-4 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer ${
              activeTab === 'audit' ? 'bg-white text-pink-700 shadow-sm' : 'text-slate-700'
            }`}
          >
            <FileSearch className="w-4 h-4" />
            <span>Auditoría / Edición Crítica</span>
          </button>
        </div>
      </div>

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
        <form onSubmit={handleSubmitPurchase} className="space-y-5">
          {/* Header Purchase Info */}
          <section className="bg-white border border-slate-200 rounded-xl p-5 grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
            <div className="md:col-span-2">
              <span className="block text-xs font-medium text-slate-600 mb-1">Código Compra</span>
              <div className="h-10 px-3 rounded-lg bg-pink-50 border border-pink-200 flex items-center font-mono text-sm font-bold text-pink-900">
                {nextCode}
              </div>
            </div>

            <div className="md:col-span-4">
              <label htmlFor="pur-supplier" className="block text-xs font-medium text-slate-600 mb-1">
                Proveedor (RUC y Razón Social)
              </label>
              <select
                id="pur-supplier"
                value={supplierId}
                onChange={(e) => setSupplierId(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-900"
              >
                {state.suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.ruc} — {s.businessName}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2">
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

            <div className="md:col-span-2">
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

            <div className="md:col-span-2">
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
          <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <h2 className="text-sm font-bold text-slate-900">Agregar Medicamento a la Compra</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
              <div className="lg:col-span-4">
                <label htmlFor="pur-med" className="block text-xs font-medium text-slate-600 mb-1">
                  Medicamento
                </label>
                <select
                  id="pur-med"
                  value={medId}
                  onChange={(e) => handleMedicineChange(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-900"
                >
                  {state.medicines.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.id} · {m.name} (Stock: {m.stock})
                    </option>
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
                  onChange={(e) => setCostPrice(e.target.value)}
                  className="w-full h-10 px-2.5 rounded-lg border border-slate-300 font-mono text-xs tabular-nums"
                />
              </div>

              <div className="lg:col-span-1">
                <button
                  type="button"
                  onClick={handleAddItem}
                  className="w-full h-10 rounded-lg bg-pink-600 hover:bg-pink-700 text-white text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Agregar</span>
                </button>
              </div>
            </div>

            {/* Purchase Items Table */}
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
                    <th className="py-2.5 px-3 text-center">Quitar</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {items.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-8 text-center text-slate-500">
                        Aún no hay ítems agregados en esta compra.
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

            <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
              <div className="text-sm font-bold text-slate-900">
                TOTAL COMPRA:{' '}
                <span className="font-mono text-lg text-emerald-700 tabular-nums">
                  {formatPEN(purchaseTotal)}
                </span>
              </div>
              <button
                type="submit"
                className="px-5 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold flex items-center gap-2 cursor-pointer"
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
          <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="flex items-end gap-2">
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
                  className="h-10 px-4 rounded-lg bg-pink-600 hover:bg-pink-700 text-white text-xs font-semibold cursor-pointer"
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
                    <select
                      id="aud-sup"
                      value={auditDraft.supplierId}
                      onChange={(e) => setAuditDraft({ ...auditDraft, supplierId: e.target.value })}
                      className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-xs font-medium"
                    >
                      {state.suppliers.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.businessName}
                        </option>
                      ))}
                    </select>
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
