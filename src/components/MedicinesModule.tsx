import React, { useMemo, useRef, useState } from 'react';
import {
  Download,
  Edit3,
  Eraser,
  FileSpreadsheet,
  Image as ImageIcon,
  Pill,
  PlusCircle,
  PowerOff,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { LABORATORIES } from '../data/seedData';
import { Medicine, UnitMeasure, UserRole } from '../types';
import {
  addDaysISO,
  formatDateISO,
  formatMedicineId,
  formatPEN,
  parseMedicinesCSV,
  round2,
} from '../utils/pharmacyLogic';

interface MedicinesModuleProps {
  medicines: Medicine[];
  nextMedicineNumber: number;
  userRole: UserRole;
  onAddMedicine: (med: Medicine) => void;
  onUpdateMedicine: (med: Medicine) => void;
  onDeleteMedicine: (id: string) => void;
  onBulkImport: (meds: Medicine[]) => void;
}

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
  onBulkImport,
}) => {
  const isAdmin = userRole === 'ADMIN';
  const defaultExpiry = addDaysISO(formatDateISO(), 365);

  const buildEmptyForm = (num: number): FormState => ({
    id: formatMedicineId(num),
    digemidCode: '',
    barcode: '',
    name: '',
    laboratory: LABORATORIES[0],
    description: '',
    stock: '0',
    unitMeasure: 'UNIDAD',
    active: true,
    imageUrl: '',
    purchasePrice: '0.00',
    unitPrice: '0.00',
    blisterPrice: '0.00',
    unitsPerBlister: '10',
    boxPrice: '0.00',
    unitsPerBox: '100',
    discountPercent: '0',
    initialLot: 'L-001',
    initialExpiry: defaultExpiry,
  });

  const [form, setForm] = useState<FormState>(() => buildEmptyForm(nextMedicineNumber));
  const [selectedExistingId, setSelectedExistingId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [showBulkModal, setShowBulkModal] = useState(false);
  const [csvText, setCsvText] = useState('');

  const imageInputRef = useRef<HTMLInputElement>(null);
  const csvFileInputRef = useRef<HTMLInputElement>(null);

  const filteredMedicines = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return medicines;
    return medicines.filter(
      (m) =>
        m.id.toLowerCase().includes(q) ||
        m.digemidCode.toLowerCase().includes(q) ||
        m.name.toLowerCase().includes(q) ||
        m.laboratory.toLowerCase().includes(q) ||
        m.barcode.toLowerCase().includes(q)
    );
  }, [medicines, searchQuery]);

  const handleClear = (num = nextMedicineNumber) => {
    setSelectedExistingId(null);
    setForm(buildEmptyForm(num));
    setFeedback(null);
  };

  const handleLoadRow = (med: Medicine) => {
    setSelectedExistingId(med.id);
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
      initialLot: med.lots[0]?.lotNumber || 'L-001',
      initialExpiry: med.lots[0]?.expiryDate || defaultExpiry,
    });
    setFeedback(null);
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setForm((prev) => ({ ...prev, imageUrl: reader.result as string }));
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const buildMedicineFromForm = (isNew: boolean, existing?: Medicine): Medicine | null => {
    if (!form.name.trim()) {
      setFeedback({ type: 'err', text: 'El nombre del medicamento es obligatorio.' });
      return null;
    }
    const stockVal = Math.max(0, Number(form.stock) || 0);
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
      lots: isNew
        ? [
            {
              id: `lot-${Date.now()}`,
              lotNumber: form.initialLot.trim() || 'L-001',
              expiryDate: form.initialExpiry || defaultExpiry,
              quantity: stockVal,
              purchasePrice,
            },
          ]
        : existing?.lots || [],
    };
  };

  const handleRegister = () => {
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
    onAddMedicine(med);
    setFeedback({ type: 'ok', text: `Medicamento ${med.id} (${med.name}) registrado con éxito.` });
    setForm(buildEmptyForm(nextMedicineNumber + 1));
  };

  const handleModify = () => {
    if (!isAdmin || !selectedExistingId) return;
    const existing = medicines.find((m) => m.id === selectedExistingId);
    if (!existing) return;
    const med = buildMedicineFromForm(false, existing);
    if (!med) return;
    onUpdateMedicine(med);
    setFeedback({ type: 'ok', text: `Medicamento ${med.id} actualizado correctamente.` });
  };

  const handleDeactivate = () => {
    if (!isAdmin || !selectedExistingId) return;
    const existing = medicines.find((m) => m.id === selectedExistingId);
    if (!existing) return;
    const updated = { ...existing, active: !existing.active };
    onUpdateMedicine(updated);
    setForm((prev) => ({ ...prev, active: updated.active }));
    setFeedback({
      type: 'ok',
      text: `Medicamento ${existing.id} ${updated.active ? 'activado' : 'desactivado'}.`,
    });
  };

  const handleDelete = () => {
    if (!isAdmin || !selectedExistingId) return;
    onDeleteMedicine(selectedExistingId);
    setFeedback({ type: 'ok', text: `Registro ${selectedExistingId} eliminado del catálogo.` });
    handleClear();
  };

  const handleDownloadCSVTemplate = () => {
    const sample = [
      'Nombre,DIGEMID,CodigoBarras,Laboratorio,AccionTerapeutica,Stock,UM,PrecioCompra,PrecioUnidad,PrecioBlister,UnidBlister,PrecioCaja,UnidCaja,Descuento,Lote,Vencimiento',
      'Loratadina 10 mg Tabletas,DG-08911,7750101009901,Genfar,Antialérgico,60,UNIDAD,0.20,0.60,5.50,10,48.00,100,0,LOR-2027,2027-11-30',
      'Diclofenaco 50 mg Tabletas,DG-08912,7750101009902,Medifarma,Antiinflamatorio,45,UNIDAD,0.25,0.70,6.50,10,55.00,100,0,DIC-2027,2027-09-15',
    ].join('\n');
    const blob = new Blob([sample], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'plantilla_medicamentos_boticapro.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCSVFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCsvText(reader.result);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleConfirmBulkImport = () => {
    const parsed = parseMedicinesCSV(csvText, nextMedicineNumber);
    if (parsed.length === 0) {
      setFeedback({ type: 'err', text: 'No se detectaron filas válidas en el archivo CSV.' });
      return;
    }
    onBulkImport(parsed);
    setCsvText('');
    setShowBulkModal(false);
    setFeedback({ type: 'ok', text: `Carga masiva completada: ${parsed.length} medicamentos importados.` });
  };

  return (
    <div className="max-w-[1440px] mx-auto px-4 md:px-6 py-5 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Registro de Medicamentos (Catálogo)</h1>
          <p className="text-xs text-slate-500">
            Gestión de código DIGEMID, fraccionamiento por blíster/caja y precios en Soles (S/).
          </p>
        </div>
        {!isAdmin && (
          <span className="px-3 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-800">
            Modo Consulta (Solo lectura para Vendedor)
          </span>
        )}
      </div>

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
      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-5">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Fields Grid */}
          <div className="lg:col-span-9 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3.5">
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
              <input
                id="med-barcode"
                type="text"
                disabled={!isAdmin}
                value={form.barcode}
                onChange={(e) => setForm({ ...form, barcode: e.target.value })}
                placeholder="7750..."
                className="w-full h-9 px-3 rounded-lg border border-slate-300 font-mono text-xs text-slate-900"
              />
            </div>

            <div>
              <label htmlFor="med-lab" className="block text-xs font-medium text-slate-600 mb-1">
                Laboratorio
              </label>
              <select
                id="med-lab"
                disabled={!isAdmin}
                value={form.laboratory}
                onChange={(e) => setForm({ ...form, laboratory: e.target.value })}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-900"
              >
                {LABORATORIES.map((lab) => (
                  <option key={lab} value={lab}>
                    {lab}
                  </option>
                ))}
              </select>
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
                <option value="UNIDAD">UNIDAD</option>
                <option value="CAPSULA">CAPSULA</option>
                <option value="PAQUETE">PAQUETE</option>
                <option value="FRASCO">FRASCO</option>
              </select>
            </div>

            <div>
              <label htmlFor="med-lot" className="block text-xs font-medium text-slate-600 mb-1">
                Lote Inicial
              </label>
              <input
                id="med-lot"
                type="text"
                disabled={!isAdmin}
                value={form.initialLot}
                onChange={(e) => setForm({ ...form, initialLot: e.target.value })}
                className="w-full h-9 px-3 rounded-lg border border-slate-300 font-mono text-xs"
              />
            </div>

            <div className="flex items-end justify-between gap-2 pb-1">
              <div className="flex-1">
                <label htmlFor="med-expiry" className="block text-xs font-medium text-slate-600 mb-1">
                  Vencimiento
                </label>
                <input
                  id="med-expiry"
                  type="date"
                  disabled={!isAdmin}
                  value={form.initialExpiry}
                  onChange={(e) => setForm({ ...form, initialExpiry: e.target.value })}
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

          {/* Product Image Upload Preview */}
          <div className="lg:col-span-3 flex flex-col items-center justify-between p-4 rounded-xl bg-slate-50 border border-slate-200">
            <div className="w-28 h-28 rounded-xl bg-white border border-slate-200 flex items-center justify-center overflow-hidden">
              {form.imageUrl ? (
                <img
                  src={form.imageUrl}
                  alt={form.name || 'Vista previa'}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="flex flex-col items-center text-slate-400">
                  <Pill className="w-8 h-8 mb-1" />
                  <span className="text-[11px]">Sin imagen</span>
                </div>
              )}
            </div>
            <input
              ref={imageInputRef}
              type="file"
              accept="image/*"
              onChange={handleImageUpload}
              className="hidden"
            />
            <button
              type="button"
              disabled={!isAdmin}
              onClick={() => imageInputRef.current?.click()}
              className="mt-3 w-full py-2 px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-50 text-xs font-semibold text-slate-700 flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <ImageIcon className="w-3.5 h-3.5" />
              <span>Subir Imagen</span>
            </button>
          </div>
        </div>

        {/* Pricing & Fractioning Structure */}
        <div className="pt-4 border-t border-slate-200">
          <h2 className="text-xs font-bold text-slate-700 mb-3">Estructura de Precios y Fraccionamiento (S/)</h2>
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
                min="1"
                disabled={!isAdmin}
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
                min="1"
                disabled={!isAdmin}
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
                value={form.discountPercent}
                onChange={(e) => setForm({ ...form, discountPercent: e.target.value })}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-300 font-mono text-xs tabular-nums"
              />
            </div>
          </div>
        </div>

        {/* Bottom Action Buttons */}
        <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={!isAdmin || Boolean(selectedExistingId)}
            onClick={handleRegister}
            className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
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
            className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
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

          <button
            type="button"
            disabled={!isAdmin}
            onClick={() => setShowBulkModal(true)}
            className="ml-auto px-4 py-2 rounded-lg border border-pink-300 bg-pink-50 hover:bg-pink-100 disabled:opacity-50 text-pink-900 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>Carga Masiva</span>
          </button>
        </div>
      </section>

      {/* Catalog Search & Table */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[260px] max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar por ID, DIGEMID, nombre, laboratorio o código de barras..."
              className="w-full h-9 pl-9 pr-3 rounded-lg border border-slate-300 text-xs text-slate-900"
            />
          </div>
          <span className="text-xs text-slate-500">
            Mostrando {filteredMedicines.length} de {medicines.length} medicamentos (clic en fila para editar)
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse">
            <thead className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600">
              <tr>
                <th className="py-2.5 px-3">ID</th>
                <th className="py-2.5 px-3">DIGEMID</th>
                <th className="py-2.5 px-3">Medicamento</th>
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
              {filteredMedicines.map((med) => {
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

      {/* Modal: Carga Masiva CSV / Excel */}
      {showBulkModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="bulk-modal-title"
        >
          <div className="w-full max-w-2xl bg-white rounded-xl border border-slate-200 p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h2 id="bulk-modal-title" className="text-lg font-bold text-slate-900">
                Carga Masiva de Medicamentos (CSV / Excel)
              </h2>
              <button
                type="button"
                onClick={() => setShowBulkModal(false)}
                aria-label="Cerrar carga masiva"
                className="h-8 w-8 rounded-lg text-slate-500 hover:bg-slate-100 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-600">
              Suba un archivo CSV exportado desde Excel o pegue las filas debajo. El sistema generará automáticamente los códigos correlativos consecutivos.
            </p>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleDownloadCSVTemplate}
                className="px-3 py-2 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-800 flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Descargar Plantilla CSV</span>
              </button>

              <input
                ref={csvFileInputRef}
                type="file"
                accept=".csv,text/csv"
                onChange={handleCSVFileUpload}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => csvFileInputRef.current?.click()}
                className="px-3 py-2 rounded-lg border border-pink-300 bg-pink-50 hover:bg-pink-100 text-xs font-semibold text-pink-900 flex items-center gap-1.5 cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                <span>Seleccionar Archivo CSV</span>
              </button>
            </div>

            <div>
              <label htmlFor="bulk-csv-text" className="block text-xs font-medium text-slate-600 mb-1">
                Contenido CSV (o pegue desde Excel)
              </label>
              <textarea
                id="bulk-csv-text"
                rows={7}
                value={csvText}
                onChange={(e) => setCsvText(e.target.value)}
                placeholder="Nombre,DIGEMID,CodigoBarras,Laboratorio,AccionTerapeutica,Stock,UM,PrecioCompra,PrecioUnidad,PrecioBlister,UnidBlister,PrecioCaja,UnidCaja,Descuento,Lote,Vencimiento"
                className="w-full p-3 rounded-lg border border-slate-300 font-mono text-xs text-slate-900"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowBulkModal(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmBulkImport}
                className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
              >
                Importar Medicamentos
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
