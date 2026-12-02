import React, { useMemo, useState } from 'react';
import {
  Boxes,
  Camera,
  ChevronDown,
  Edit3,
  Eraser,
  Pill,
  PlusCircle,
  PowerOff,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { Medicine, UNIT_MEASURES, UnitMeasure, UserRole } from '../types';
import {
  formatMedicineId,
  formatPEN,
  getPrimaryLotSummary,
  round2,
} from '../utils/pharmacyLogic';
import { readMedicineBarcode } from '../utils/medicineBarcode';
import { BarcodeCamera } from './BarcodeCamera';

interface MedicinesModuleProps {
  medicines: Medicine[];
  nextMedicineNumber: number;
  userRole: UserRole;
  onAddMedicine: (med: Medicine) => void | Promise<boolean>;
  onUpdateMedicine: (med: Medicine) => void | Promise<boolean>;
  onDeleteMedicine: (id: string) => void | Promise<boolean>;
}

const medicineNameOrder = new Intl.Collator('es', { sensitivity: 'base', numeric: true });

interface FormState {
  id: string;
  digemidCode: string;
  barcode: string;
  name: string;
  laboratory: string;
  description: string;
  stock: string;
  unitMeasure: UnitMeasure;
  active: boolean;
  imageUrl: string;
  purchasePrice: string;
  unitPrice: string;
  blisterPrice: string;
  unitsPerBlister: string;
  boxPrice: string;
  unitsPerBox: string;
  discountPercent: string;
  initialLot: string;
  initialExpiry: string;
}

export const MedicinesModule: React.FC<MedicinesModuleProps> = ({
  medicines,
  nextMedicineNumber,
  userRole,
  onAddMedicine,
  onUpdateMedicine,
  onDeleteMedicine,
}) => {
  const isAdmin = userRole === 'ADMIN';

  const buildEmptyForm = (num: number): FormState => ({
    id: formatMedicineId(num),
    digemidCode: '',
    barcode: '',
    name: '',
    laboratory: '',
    description: '',
    stock: '0',
    unitMeasure: 'UNIDAD',
    active: true,
    imageUrl: '',
    purchasePrice: '',
    unitPrice: '',
    blisterPrice: '',
    unitsPerBlister: '',
    boxPrice: '',
    unitsPerBox: '',
    discountPercent: '',
    initialLot: '',
    initialExpiry: '',
  });

  const [form, setForm] = useState<FormState>(() => buildEmptyForm(nextMedicineNumber));
  const [selectedExistingId, setSelectedExistingId] = useState<string | null>(null);
  const [selectedLotId, setSelectedLotId] = useState<string | null>(null);
  const [expiryEdits, setExpiryEdits] = useState<Record<string, string>>({});
  const [searchQuery, setSearchQuery] = useState('');
  const [showBarcodeCamera, setShowBarcodeCamera] = useState(false);
  const [sortOrder, setSortOrder] = useState('default');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const existingMedicine = medicines.find((med) => med.id === selectedExistingId);
  const selectedLot = existingMedicine?.lots.find((lot) => lot.id === selectedLotId);


  const filteredMedicines = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const matches = q ? medicines.filter(
      (m) =>
        m.id.toLowerCase().includes(q) ||
        m.digemidCode.toLowerCase().includes(q) ||
        m.name.toLowerCase().includes(q) ||
        m.laboratory.toLowerCase().includes(q) ||
        m.barcode.toLowerCase().includes(q)
    ) : medicines;
    const sortByExpiry = sortOrder === 'date-asc' || sortOrder === 'date-desc';
    const rows = matches.map((med) => ({
      med,
      expiryDate: sortByExpiry ? getPrimaryLotSummary(med).expiryDate : '',
    }));
    if (sortOrder === 'default') return rows;

    const direction = sortOrder.endsWith('-desc') ? -1 : 1;
    return rows.sort((a, b) => {
      const byName = medicineNameOrder.compare(a.med.name, b.med.name);
      if (!sortByExpiry) return byName * direction;
      if (a.expiryDate === '-') return b.expiryDate === '-' ? byName : 1;
      if (b.expiryDate === '-') return -1;
      return a.expiryDate.localeCompare(b.expiryDate) * direction || byName;
    });
  }, [medicines, searchQuery, sortOrder]);

  const handleClear = (num = nextMedicineNumber) => {
    setSelectedExistingId(null);
    setSelectedLotId(null);
    setExpiryEdits({});
    setForm(buildEmptyForm(num));
    setFeedback(null);
  };

  const handleLoadRow = (med: Medicine) => {
    setSelectedExistingId(med.id);
    setSelectedLotId(med.lots[0]?.id ?? null);
    setExpiryEdits({});
    setForm({
      id: med.id,
      digemidCode: med.digemidCode,
      barcode: med.barcode,
      name: med.name,
      laboratory: med.laboratory,
      description: med.description,
      stock: String(med.stock),
      unitMeasure: med.unitMeasure,
      active: med.active,
      imageUrl: med.imageUrl,
      purchasePrice: String(med.purchasePrice),
      unitPrice: String(med.unitPrice),
      blisterPrice: String(med.blisterPrice),
      unitsPerBlister: String(med.unitsPerBlister),
      boxPrice: String(med.boxPrice),
      unitsPerBox: String(med.unitsPerBox),
      discountPercent: String(med.discountPercent),
      initialLot: '',
      initialExpiry: '',
    });
    setFeedback(null);
  };

  const buildMedicineFromForm = (isNew: boolean, existing?: Medicine): Medicine | null => {
    if (!form.name.trim()) {
      setFeedback({ type: 'err', text: 'El nombre del medicamento es obligatorio.' });
      return null;
    }
    const stockVal = Math.max(0, Number(form.stock) || 0);
    const lotNumber = form.initialLot.trim();
    const expiryDate = form.initialExpiry;
    if (isNew && (stockVal > 0 || lotNumber || expiryDate) && (!lotNumber || !expiryDate)) {
      setFeedback({ type: 'err', text: 'Completa el lote inicial y su fecha de vencimiento.' });
      return null;
    }
    const lotWithoutExpiry = existing?.lots.find((lot) => expiryEdits[lot.id] === '');
    if (lotWithoutExpiry) {
      setSelectedLotId(lotWithoutExpiry.id);
      setFeedback({ type: 'err', text: 'Ingresa la fecha de vencimiento del lote seleccionado.' });
      return null;
    }
    const purchasePrice = Math.max(0, round2(Number(form.purchasePrice) || 0));
    const unitPrice = Math.max(0, round2(Number(form.unitPrice) || 0));
    const blisterPrice = Math.max(0, round2(Number(form.blisterPrice) || 0));
    const unitsPerBlister = Math.max(1, Number(form.unitsPerBlister) || 1);
    const boxPrice = Math.max(0, round2(Number(form.boxPrice) || 0));
    const unitsPerBox = Math.max(1, Number(form.unitsPerBox) || 1);
    const discountPercent = Math.min(100, Math.max(0, Number(form.discountPercent) || 0));

    return {
      id: form.id,
      digemidCode: form.digemidCode.trim() || `DG-${Math.floor(10000 + Math.random() * 89999)}`,
      barcode: form.barcode.trim() || `7750${Date.now().toString().slice(-8)}`,
      name: form.name.trim(),
      laboratory: form.laboratory,
      description: form.description.trim() || 'Uso terapéutico general',
      initialStock: isNew ? stockVal : existing?.initialStock ?? stockVal,
      stock: stockVal,
      unitMeasure: form.unitMeasure,
      active: form.active,
      imageUrl: form.imageUrl,
      purchasePrice,
      unitPrice,
      blisterPrice,
      unitsPerBlister,
      boxPrice,
      unitsPerBox,
      discountPercent,
      lots: isNew && lotNumber && expiryDate
        ? [
            {
              id: `lot-${Date.now()}`,
              lotNumber,
              expiryDate,
              quantity: stockVal,
              purchasePrice,
            },
          ]
        : existing?.lots.map((lot) => {
            const updatedExpiry = expiryEdits[lot.id];
            return updatedExpiry ? { ...lot, expiryDate: updatedExpiry } : lot;
          }) ?? [],
    };
  };

  const handleRegister = async () => {
    if (!isAdmin) return;
    if (selectedExistingId) {
      setFeedback({
        type: 'err',
        text: 'Está editando un registro existente. Presione "Limpiar Formulario" para registrar uno nuevo o "Modificar" para guardar cambios.',
      });
      return;
    }
    const med = buildMedicineFromForm(true);
    if (!med) return;
    if (await onAddMedicine(med) === false) return;
    setFeedback({ type: 'ok', text: `Medicamento ${med.id} (${med.name}) registrado con éxito.` });
    setForm(buildEmptyForm(nextMedicineNumber + 1));
  };

  const handleModify = async () => {
    if (!isAdmin || !selectedExistingId) return;
    const existing = medicines.find((m) => m.id === selectedExistingId);
    if (!existing) return;
    const med = buildMedicineFromForm(false, existing);
    if (!med) return;
    if (await onUpdateMedicine(med) === false) return;
    setExpiryEdits((prev) => prev === expiryEdits ? {} : prev);
    setFeedback({ type: 'ok', text: `Medicamento ${med.id} actualizado correctamente.` });
  };

  const handleDeactivate = async () => {
    if (!isAdmin || !selectedExistingId) return;
    const existing = medicines.find((m) => m.id === selectedExistingId);
    if (!existing) return;
    const updated = { ...existing, active: !existing.active };
    if (await onUpdateMedicine(updated) === false) return;
    setForm((prev) => ({ ...prev, active: updated.active }));
    setFeedback({
      type: 'ok',
      text: `Medicamento ${existing.id} ${updated.active ? 'activado' : 'desactivado'}.`,
    });
  };

  const handleDelete = async () => {
    if (!isAdmin || !selectedExistingId) return;
    if (await onDeleteMedicine(selectedExistingId) === false) return;
    setFeedback({ type: 'ok', text: `Registro ${selectedExistingId} eliminado del catálogo.` });
    handleClear();
  };

  return (
    <div className="mx-auto max-w-[1440px] space-y-4 px-3 py-4 sm:px-6">
      <header className="flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-[#2c1028] bg-[radial-gradient(ellipse_at_top_right,#82345d,transparent_70%)] p-5 text-white shadow-sm sm:px-6">
        <div className="flex items-center gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-white/10">
            <Pill aria-hidden="true" className="size-5 text-pink-100" />
          </span>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Medicamentos</h1>
            <p className="mt-0.5 text-sm text-pink-100">Catálogo, lotes y precios</p>
          </div>
        </div>
        {!isAdmin && (
          <span className="px-3 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-800">
            Modo Consulta (Solo lectura para Vendedor)
          </span>
        )}
      </header>

      {feedback && (
        <div
          role="status"
          className={`p-3 rounded-lg border text-sm font-medium flex items-center justify-between ${
            feedback.type === 'err'
              ? 'bg-red-50 border-red-200 text-red-800'
              : 'bg-emerald-50 border-emerald-200 text-emerald-800'
          }`}
        >
          <span>{feedback.text}</span>
          <button type="button" onClick={() => setFeedback(null)} aria-label="Cerrar aviso">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Upper Form */}
      <section aria-labelledby="medicine-form-title" className="space-y-5 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <h2 id="medicine-form-title" className="text-base font-bold text-slate-900">
          {selectedExistingId ? 'Editar medicamento' : 'Nuevo medicamento'}
        </h2>
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4 [&_input:not([type=checkbox])]:min-h-10 [&_select]:min-h-10 [&_input]:focus-visible:outline-pink-600 [&_select]:focus-visible:outline-pink-600">
            <div>
              <label htmlFor="med-id" className="block text-xs font-medium text-slate-600 mb-1">
                ID Producto
              </label>
              <input
                id="med-id"
                type="text"
                readOnly
                value={form.id}
                className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-slate-100 font-mono text-xs font-bold text-slate-800"
              />
            </div>

            <div>
              <label htmlFor="med-digemid" className="block text-xs font-medium text-slate-600 mb-1">
                Código DIGEMID
              </label>
              <input
                id="med-digemid"
                type="text"
                disabled={!isAdmin}
                value={form.digemidCode}
                onChange={(e) => setForm({ ...form, digemidCode: e.target.value })}
                placeholder="Ej. DG-04512"
                className="w-full h-9 px-3 rounded-lg border border-slate-300 font-mono text-xs text-slate-900"
              />
            </div>

            <div>
              <label htmlFor="med-barcode" className="block text-xs font-medium text-slate-600 mb-1">
                Código de Barras
              </label>
              <div className="flex gap-2">
                <input
                  id="med-barcode"
                  type="text"
                  disabled={!isAdmin}
                  value={form.barcode}
                  onChange={(e) => setForm({ ...form, barcode: e.target.value })}
                  placeholder="7750..."
                  className="h-9 min-w-0 flex-1 rounded-lg border border-slate-300 px-3 font-mono text-xs text-slate-900"
                />
                {isAdmin && (
                  <button
                    type="button"
                    aria-label="Escanear código de barras con cámara"
                    title="Escanear código de barras"
                    onClick={() => setShowBarcodeCamera(true)}
                    className="grid size-9 shrink-0 cursor-pointer place-items-center rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-pink-600"
                  >
                    <Camera aria-hidden="true" className="size-4" />
                  </button>
                )}
              </div>
              {showBarcodeCamera && (
                <BarcodeCamera
                  onScan={(code) => {
                    const { barcode } = readMedicineBarcode(code);
                    if (barcode) setForm((prev) => ({ ...prev, barcode }));
                    setShowBarcodeCamera(false);
                  }}
                  onClose={() => setShowBarcodeCamera(false)}
                />
              )}
            </div>

            <div>
              <label htmlFor="med-lab" className="block text-xs font-medium text-slate-600 mb-1">
                Laboratorio
              </label>
              <input
                id="med-lab"
                type="text"
                disabled={!isAdmin}
                value={form.laboratory}
                onChange={(e) => setForm({ ...form, laboratory: e.target.value })}
                placeholder="Ej. Genfar, Medifarma..."
                className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-900"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="med-name" className="block text-xs font-medium text-slate-600 mb-1">
                Nombre de Medicamento
              </label>
              <input
                id="med-name"
                type="text"
                disabled={!isAdmin}
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Ej. Paracetamol 500 mg Tabletas"
                className="w-full h-9 px-3 rounded-lg border border-slate-300 text-sm text-slate-900"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="med-desc" className="block text-xs font-medium text-slate-600 mb-1">
                Descripción / Acción Terapéutica
              </label>
              <input
                id="med-desc"
                type="text"
                disabled={!isAdmin}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="Ej. Fiebre, Antibiótico, Analgésico..."
                className="w-full h-9 px-3 rounded-lg border border-slate-300 text-sm text-slate-900"
              />
            </div>

            <h3 className="col-span-full mt-1 border-t border-slate-100 pt-3 text-sm font-bold text-slate-900">Inventario y lote</h3>
            <div>
              <label htmlFor="med-stock" className="block text-xs font-medium text-slate-600 mb-1">
                Existencia Inicial
              </label>
              <input
                id="med-stock"
                type="number"
                min="0"
                disabled={!isAdmin}
                value={form.stock}
                onChange={(e) => setForm({ ...form, stock: e.target.value })}
                className="w-full h-9 px-3 rounded-lg border border-slate-300 font-mono text-sm tabular-nums"
              />
            </div>

            <div>
              <label htmlFor="med-um" className="block text-xs font-medium text-slate-600 mb-1">
                Unidad de Medida
              </label>
              <select
                id="med-um"
                disabled={!isAdmin}
                value={form.unitMeasure}
                onChange={(e) => setForm({ ...form, unitMeasure: e.target.value as UnitMeasure })}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-900"
              >
                {UNIT_MEASURES.map((um) => (
                  <option key={um} value={um}>
                    {um}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="med-lot" className="block text-xs font-medium text-slate-600 mb-1">
                {selectedExistingId ? 'Lote' : 'Lote Inicial'}
              </label>
              {selectedExistingId ? (
                <select
                  id="med-lot"
                  disabled={!selectedLot}
                  value={selectedLot?.id ?? ''}
                  onChange={(e) => setSelectedLotId(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg border border-slate-300 font-mono text-xs"
                >
                  {!selectedLot && <option value="">Sin lote</option>}
                  {existingMedicine?.lots.map((lot) => (
                    <option key={lot.id} value={lot.id}>
                      {lot.lotNumber} · {lot.expiryDate} · Stock: {lot.quantity}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  id="med-lot"
                  type="text"
                  disabled={!isAdmin}
                  value={form.initialLot}
                  placeholder="Ej. L-001"
                  onChange={(e) => setForm({ ...form, initialLot: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg border border-slate-300 font-mono text-xs"
                />
              )}
            </div>

            <div className="flex items-end justify-between gap-2 pb-1">
              <div className="flex-1">
                <label htmlFor="med-expiry" className="block text-xs font-medium text-slate-600 mb-1">
                  Vencimiento
                </label>
                <input
                  id="med-expiry"
                  type="date"
                  disabled={!isAdmin || (!!selectedExistingId && !selectedLot)}
                  value={selectedLot ? expiryEdits[selectedLot.id] ?? selectedLot.expiryDate : form.initialExpiry}
                  onChange={(e) => {
                    const expiryDate = e.target.value;
                    if (selectedLot) {
                      setExpiryEdits((prev) => ({ ...prev, [selectedLot.id]: expiryDate }));
                    } else {
                      setForm({ ...form, initialExpiry: expiryDate });
                    }
                  }}
                  className="w-full h-9 px-2 rounded-lg border border-slate-300 font-mono text-xs"
                />
              </div>

              <label className="inline-flex items-center gap-2 h-9 px-2.5 rounded-lg border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-800 cursor-pointer shrink-0">
                <input
                  type="checkbox"
                  disabled={!isAdmin}
                  checked={form.active}
                  onChange={(e) => setForm({ ...form, active: e.target.checked })}
                  className="h-4 w-4 rounded border-slate-300 text-emerald-600"
                />
                <span>Activo</span>
              </label>
            </div>
        </div>

        {/* Pricing & Fractioning Structure */}
        <div className="rounded-2xl border border-slate-100 bg-slate-50 p-3 sm:p-4">
          <h3 className="mb-3 text-sm font-bold text-slate-900">Precios y fraccionamiento (S/)</h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
            <div>
              <label htmlFor="p-compra" className="block text-xs text-slate-600 mb-1">
                Precio Compra
              </label>
              <input
                id="p-compra"
                type="number"
                step="0.01"
                disabled={!isAdmin}
                placeholder="0.00"
                value={form.purchasePrice}
                onChange={(e) => setForm({ ...form, purchasePrice: e.target.value })}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-300 font-mono text-xs tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="p-unidad" className="block text-xs text-slate-600 mb-1">
                Precio Unidad
              </label>
              <input
                id="p-unidad"
                type="number"
                step="0.01"
                disabled={!isAdmin}
                placeholder="0.00"
                value={form.unitPrice}
                onChange={(e) => setForm({ ...form, unitPrice: e.target.value })}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-300 font-mono text-xs tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="p-blister" className="block text-xs text-slate-600 mb-1">
                Precio Blíster
              </label>
              <input
                id="p-blister"
                type="number"
                step="0.01"
                disabled={!isAdmin}
                placeholder="0.00"
                value={form.blisterPrice}
                onChange={(e) => setForm({ ...form, blisterPrice: e.target.value })}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-300 font-mono text-xs tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="u-blister" className="block text-xs text-slate-600 mb-1">
                Unid. x Blíster
              </label>
              <input
                id="u-blister"
                type="number"
                min="0"
                disabled={!isAdmin}
                placeholder="0"
                value={form.unitsPerBlister}
                onChange={(e) => setForm({ ...form, unitsPerBlister: e.target.value })}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-300 font-mono text-xs tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="p-caja" className="block text-xs text-slate-600 mb-1">
                Precio Caja
              </label>
              <input
                id="p-caja"
                type="number"
                step="0.01"
                disabled={!isAdmin}
                placeholder="0.00"
                value={form.boxPrice}
                onChange={(e) => setForm({ ...form, boxPrice: e.target.value })}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-300 font-mono text-xs tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="u-caja" className="block text-xs text-slate-600 mb-1">
                Unid. x Caja
              </label>
              <input
                id="u-caja"
                type="number"
                min="0"
                disabled={!isAdmin}
                placeholder="0"
                value={form.unitsPerBox}
                onChange={(e) => setForm({ ...form, unitsPerBox: e.target.value })}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-300 font-mono text-xs tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="p-desc" className="block text-xs text-slate-600 mb-1">
                Descuento %
              </label>
              <input
                id="p-desc"
                type="number"
                min="0"
                max="100"
                disabled={!isAdmin}
                placeholder="0"
                value={form.discountPercent}
                onChange={(e) => setForm({ ...form, discountPercent: e.target.value })}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-300 font-mono text-xs tabular-nums"
              />
            </div>
          </div>
        </div>

        {/* Bottom Action Buttons */}
        <div className="flex flex-wrap items-center gap-2 border-t border-slate-200 pt-4 [&>button]:min-h-10 [&>button]:rounded-full [&>button]:disabled:cursor-default">
          <button
            type="button"
            disabled={!isAdmin || Boolean(selectedExistingId)}
            onClick={handleRegister}
            className="flex cursor-pointer items-center gap-1.5 bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
          >
            <PlusCircle className="w-4 h-4" />
            <span>Registrar Medicamento</span>
          </button>

          <button
            type="button"
            disabled={!isAdmin || !selectedExistingId}
            onClick={handleModify}
            className="px-4 py-2 rounded-lg bg-pink-600 hover:bg-pink-700 disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Edit3 className="w-4 h-4" />
            <span>Modificar</span>
          </button>

          <button
            type="button"
            disabled={!isAdmin || !selectedExistingId}
            onClick={handleDelete}
            className="flex cursor-pointer items-center gap-1.5 border border-red-200 bg-red-50 px-4 py-2 text-xs font-semibold text-red-800 hover:bg-red-100 disabled:opacity-50"
          >
            <Trash2 className="w-4 h-4" />
            <span>Eliminar Registro</span>
          </button>

          <button
            type="button"
            onClick={() => handleClear()}
            className="px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Eraser className="w-4 h-4" />
            <span>Limpiar Formulario</span>
          </button>

          <button
            type="button"
            disabled={!isAdmin || !selectedExistingId}
            onClick={handleDeactivate}
            className="px-4 py-2 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 disabled:opacity-50 text-amber-900 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <PowerOff className="w-4 h-4" />
            <span>{form.active ? 'Desactivar' : 'Activar'}</span>
          </button>

        </div>
      </section>

      {/* Catalog Search & Table */}
      <section aria-labelledby="medicine-catalog-title" className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-4 sm:px-5">
          <div>
            <h2 id="medicine-catalog-title" className="text-base font-bold text-slate-900">Catálogo</h2>
            <p className="text-xs text-slate-600">{filteredMedicines.length} de {medicines.length} medicamentos</p>
          </div>
          <div className="relative w-full sm:max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Buscar en el catálogo"
              placeholder="Buscar por nombre, código o laboratorio…"
              className="h-11 w-full rounded-full border border-slate-200 bg-slate-50 pl-9 pr-3 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-pink-600"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse">
            <thead className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600">
              <tr>
                <th className="py-2.5 px-3">ID</th>
                <th className="py-2.5 px-3">DIGEMID</th>
                <th className="py-2.5 px-3">
                  <label className="relative inline-flex items-center gap-2 rounded focus-within:ring-2 focus-within:ring-slate-500">
                    Medicamento
                    <span className="rounded-md border border-slate-300 bg-white p-0.5 text-slate-700">
                      <ChevronDown aria-hidden="true" className="size-4" />
                    </span>
                    <select
                      aria-label="Ordenar catálogo de medicamentos"
                      className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                      value={sortOrder}
                      onChange={(event) => setSortOrder(event.target.value)}
                    >
                      <option value="default">Orden del catálogo</option>
                      <option value="name-asc">Medicamento de A a Z</option>
                      <option value="name-desc">Medicamento de Z a A</option>
                      <option value="date-asc">Vencimiento más antiguo primero</option>
                      <option value="date-desc">Vencimiento más lejano primero</option>
                    </select>
                  </label>
                </th>
                <th className="py-2.5 px-3">Laboratorio</th>
                <th className="py-2.5 px-3">U.M.</th>
                <th className="py-2.5 px-3 text-right">Stock</th>
                <th className="py-2.5 px-3 text-right">P. Compra</th>
                <th className="py-2.5 px-3 text-right">P. Unidad</th>
                <th className="py-2.5 px-3 text-right">P. Blíster</th>
                <th className="py-2.5 px-3 text-right">P. Caja</th>
                <th className="py-2.5 px-3 text-center">Desc %</th>
                <th className="py-2.5 px-3">Estado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredMedicines.length === 0 && (
                <tr>
                  <td colSpan={12} className="px-4 py-10 text-center text-sm text-slate-600">
                    <Boxes aria-hidden="true" className="mx-auto mb-3 size-8 text-slate-400" />
                    {medicines.length === 0 ? 'Todavía no hay medicamentos en el catálogo.' : 'No hay medicamentos que coincidan con la búsqueda.'}
                  </td>
                </tr>
              )}
              {filteredMedicines.map(({ med, expiryDate }) => {
                const isSelected = selectedExistingId === med.id;
                return (
                  <tr
                    key={med.id}
                    onClick={() => handleLoadRow(med)}
                    className={`cursor-pointer transition-colors ${
                      isSelected ? 'bg-pink-50' : 'hover:bg-slate-50'
                    }`}
                  >
                    <td className="py-2.5 px-3 font-mono font-semibold text-slate-800">{med.id}</td>
                    <td className="py-2.5 px-3 font-mono text-slate-600">{med.digemidCode}</td>
                    <td className="py-2.5 px-3 font-medium text-slate-900">
                      <div className="flex items-center gap-2">
                        {med.imageUrl ? (
                          <img
                            src={med.imageUrl}
                            alt={med.name}
                            referrerPolicy="no-referrer"
                            className="w-7 h-7 rounded object-cover border border-slate-200 shrink-0"
                          />
                        ) : (
                          <div className="w-7 h-7 rounded bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0 text-slate-400">
                            <Pill className="w-3.5 h-3.5" />
                          </div>
                        )}
                        <div>
                          <div className="font-semibold text-slate-900">{med.name}</div>
                          <div className="text-[11px] text-slate-500">{med.description}</div>
                          {expiryDate && (
                            <div className="text-[11px] text-slate-600">
                              {expiryDate === '-' ? 'Sin lote con stock' : `Vencimiento: ${expiryDate}`}
                            </div>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-slate-700">{med.laboratory}</td>
                    <td className="py-2.5 px-3 text-slate-600">{med.unitMeasure}</td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold tabular-nums text-slate-900">
                      {med.stock}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600">
                      {formatPEN(med.purchasePrice)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {formatPEN(med.unitPrice)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                      {formatPEN(med.blisterPrice)} ({med.unitsPerBlister}u)
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                      {formatPEN(med.boxPrice)} ({med.unitsPerBox}u)
                    </td>
                    <td className="py-2.5 px-3 text-center font-mono tabular-nums">
                      {med.discountPercent}%
                    </td>
                    <td className="py-2.5 px-3">
                      <span
                        className={`inline-block px-2 py-0.5 rounded border text-[11px] font-semibold ${
                          med.active
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                            : 'bg-slate-100 border-slate-300 text-slate-600'
                        }`}
                      >
                        {med.active ? 'Activo' : 'Inactivo'}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
