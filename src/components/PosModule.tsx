import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  Calculator,
  Camera,
  CheckCircle2,
  Download,
  Pill,
  Plus,
  Printer,
  Receipt,
  Search,
  ShoppingCart,
  Trash2,
  UserRound,
  Wallet,
  X,
} from 'lucide-react';
import {
  BoticaState,
  Medicine,
  PaymentMethod,
  PettyCashExpense,
  ReceiptType,
  Sale,
  SaleItem,
  SaleModality,
  UserAccount,
} from '../types';
import {
  calculateChange,
  computeModalityPricing,
  formatCorrelative,
  formatDateISO,
  formatPEN,
  EXPIRY_ALERT_DAYS,
  getPrimaryLotSummary,
  round2,
} from '../utils/pharmacyLogic';
import { BarcodeCamera } from './BarcodeCamera';
import { medicineBarcodeKey, readMedicineBarcode } from '../utils/medicineBarcode';
import { downloadSaleReceipt } from '../utils/downloadSaleReceipt';

interface PosModuleProps {
  state: BoticaState;
  currentUser: UserAccount;
  onCompleteSale: (saleInput: {
    receiptType: ReceiptType;
    date: string;
    paymentMethod: PaymentMethod;
    clientDoc: string;
    clientName: string;
    comment: string;
    items: SaleItem[];
    amountPaid: number;
  }) => Promise<Sale>;
  onVoidSale: (correlative: string, reason: string) => Promise<{ ok: boolean; message: string }>;
  onRegisterExpense: (expense: Omit<PettyCashExpense, 'id' | 'timestamp' | 'username'>) => void | Promise<boolean>;
  onToggleCashSession: (action: 'CLOSE' | 'OPEN', openingBalance?: number) => void | Promise<boolean>;
}

const medicineNameOrder = new Intl.Collator('es', { sensitivity: 'base', numeric: true });

export const PosModule: React.FC<PosModuleProps> = ({
  state,
  currentUser,
  onCompleteSale,
  onVoidSale,
  onRegisterExpense,
  onToggleCashSession,
}) => {
  const today = formatDateISO();

  // Header & client state
  const [receiptType, setReceiptType] = useState<ReceiptType>('BOLETA');
  const [saleDate, setSaleDate] = useState(today);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('EFECTIVO');
  const [clientDoc, setClientDoc] = useState('');
  const [clientName, setClientName] = useState('');
  const [comment, setComment] = useState('');
  const [clientFeedback, setClientFeedback] = useState('');

  // Product search & selection
  const [searchQuery, setSearchQuery] = useState('');
  const [productSort, setProductSort] = useState('default');
  const [scanMode, setScanMode] = useState(false);
  const [showBarcodeCamera, setShowBarcodeCamera] = useState(false);
  const [selectedMedId, setSelectedMedId] = useState<string>(
    state.medicines.find((m) => m.active)?.id || ''
  );
  const [modality, setModality] = useState<SaleModality>('UNIDAD');
  const [quantity, setQuantity] = useState<number>(1);
  const [discountPercent, setDiscountPercent] = useState<number>(0);
  const [posNotice, setPosNotice] = useState<{ type: 'error' | 'success'; text: string } | null>(null);
  const [stockAlert, setStockAlert] = useState<{
    medicineName: string;
    requestedUnits: number;
    availableUnits: number;
    inCartUnits: number;
  } | null>(null);

  // Cart
  const [cart, setCart] = useState<SaleItem[]>([]);

  // Modals
  const [showPayModal, setShowPayModal] = useState(false);
  const [amountPaidInput, setAmountPaidInput] = useState('');
  const [ticketSale, setTicketSale] = useState<Sale | null>(null);
  const [ticketDownloadError, setTicketDownloadError] = useState('');

  const [showVoidModal, setShowVoidModal] = useState(false);
  const [voidSearchCode, setVoidSearchCode] = useState('');
  const [voidReason, setVoidReason] = useState('Error de digitación / devolución');
  const [voidFeedback, setVoidFeedback] = useState('');

  const [showExpenseModal, setShowExpenseModal] = useState(false);
  const [expenseConcept, setExpenseConcept] = useState('');
  const [expenseCategory, setExpenseCategory] = useState<PettyCashExpense['category']>('SUMINISTROS');
  const [expenseAmount, setExpenseAmount] = useState('');

  const [showCashCloseModal, setShowCashCloseModal] = useState(false);
  const [reopenBalance, setReopenBalance] = useState('200');

  const nextCorrelative = formatCorrelative(receiptType, state.config);

  const activeMedicines = useMemo(
    () => state.medicines.filter((m) => m.active),
    [state.medicines]
  );

  const filteredMedicines = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const matches = q ? activeMedicines.filter(
      (m) =>
        m.id.toLowerCase().includes(q) ||
        m.name.toLowerCase().includes(q) ||
        m.barcode.toLowerCase().includes(q) ||
        m.digemidCode.toLowerCase().includes(q)
    ) : activeMedicines;
    if (productSort === 'default') return matches;

    const direction = productSort.endsWith('-desc') ? -1 : 1;
    return [...matches].sort((a, b) => direction * (productSort.startsWith('name-')
      ? medicineNameOrder.compare(a.name, b.name)
      : a.stock - b.stock));
  }, [activeMedicines, searchQuery, productSort]);

  const selectedMed: Medicine | undefined = useMemo(
    () => activeMedicines.find((m) => m.id === selectedMedId) || filteredMedicines[0],
    [activeMedicines, filteredMedicines, selectedMedId]
  );

  const lotSummary = useMemo(
    () =>
      selectedMed
        ? getPrimaryLotSummary(selectedMed, EXPIRY_ALERT_DAYS, today)
        : null,
    [selectedMed, today]
  );

  // Units already reserved in cart for the selected medicine
  const reservedInCart = useMemo(() => {
    if (!selectedMed) return 0;
    return cart
      .filter((c) => c.medicineId === selectedMed.id)
      .reduce((acc, c) => acc + c.unitsDeducted, 0);
  }, [cart, selectedMed]);

  const availableStock = selectedMed ? Math.max(0, selectedMed.stock - reservedInCart) : 0;

  const pricing = useMemo(() => {
    if (!selectedMed) {
      return {
        unitPrice: 0,
        unitsPerSelection: 1,
        unitsToDeduct: 0,
        subtotal: 0,
        unitMeasureLabel: 'UNIDAD',
      };
    }
    return computeModalityPricing(selectedMed, modality, quantity, discountPercent);
  }, [selectedMed, modality, quantity, discountPercent]);

  const exceedsStock = Boolean(selectedMed && pricing.unitsToDeduct > availableStock);

  const cartTotal = useMemo(
    () => round2(cart.reduce((acc, item) => acc + item.subtotal, 0)),
    [cart]
  );

  const todaySalesTotal = useMemo(
    () =>
      round2(
        state.sales
          .filter((s) => s.date === today && s.status === 'COMPLETADA')
          .reduce((acc, s) => acc + s.total, 0)
      ),
    [state.sales, today]
  );

  const handleSearchClient = () => {
    setClientFeedback('');
    const doc = clientDoc.trim();
    if (!doc) return;
    const found = state.clients.find((c) => c.docNumber === doc);
    if (found) {
      setClientName(found.name);
      setClientFeedback('Cliente encontrado en el padrón.');
    } else {
      setClientFeedback('No registrado. Puede escribir el nombre manualmente.');
    }
  };

  const handleSelectMedicine = (med: Medicine) => {
    setSelectedMedId(med.id);
    setModality('UNIDAD');
    setQuantity(1);
    setDiscountPercent(med.discountPercent || 0);
    setPosNotice(null);
  };

  const addMedicineToCart = (med: Medicine, mod: SaleModality, qty: number, disc: number) => {
    setPosNotice(null);
    if (!state.cashSession.isOpen) {
      setPosNotice({ type: 'error', text: 'La caja está cerrada. Abra la caja para registrar ventas.' });
      return;
    }
    if (qty <= 0 || Number.isNaN(qty)) {
      setPosNotice({ type: 'error', text: 'Ingrese una cantidad válida mayor a 0.' });
      return;
    }

    const calc = computeModalityPricing(med, mod, qty, disc);
    const alreadyInCart = cart
      .filter((c) => c.medicineId === med.id)
      .reduce((acc, c) => acc + c.unitsDeducted, 0);

    if (calc.unitsToDeduct > med.stock - alreadyInCart) {
      setStockAlert({
        medicineName: med.name,
        requestedUnits: calc.unitsToDeduct,
        availableUnits: Math.max(0, med.stock - alreadyInCart),
        inCartUnits: alreadyInCart,
      });
      return;
    }

    const newItem: SaleItem = {
      id: `cart-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      medicineId: med.id,
      medicineName: med.name,
      modality: mod,
      unitMeasureLabel: calc.unitMeasureLabel,
      quantity: qty,
      unitsDeducted: calc.unitsToDeduct,
      discountPercent: Math.min(100, Math.max(0, disc)),
      unitPrice: calc.unitPrice,
      unitCost: med.purchasePrice,
      subtotal: calc.subtotal,
    };

    setCart((prev) => [...prev, newItem]);
    setQuantity(1);
  };

  const handleScanKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter' || !scanMode) return;
    e.preventDefault();
    const q = searchQuery.trim().toLowerCase();
    if (!q) return;
    const exact = activeMedicines.find(
      (m) => m.barcode.toLowerCase() === q || m.id.toLowerCase() === q
    );
    if (exact) {
      handleSelectMedicine(exact);
      addMedicineToCart(exact, 'UNIDAD', 1, exact.discountPercent || 0);
      setSearchQuery('');
    }
  };

  const handleCameraScan = (code: string) => {
    setShowBarcodeCamera(false);
    const { barcode } = readMedicineBarcode(code);
    const key = medicineBarcodeKey(barcode);
    const match = activeMedicines.find((med) => medicineBarcodeKey(med.barcode) === key);
    setSearchQuery(match?.barcode ?? barcode);
    if (match) {
      handleSelectMedicine(match);
    } else {
      setPosNotice({ type: 'error', text: `No se encontró un medicamento con el código ${barcode}.` });
    }
  };

  const handleOpenPayModal = () => {
    if (!state.cashSession.isOpen) {
      setPosNotice({ type: 'error', text: 'No puede cobrar con la caja cerrada.' });
      return;
    }
    if (cart.length === 0) {
      setPosNotice({ type: 'error', text: 'Agregue al menos un medicamento al carrito.' });
      return;
    }
    if (receiptType === 'FACTURA' && clientDoc.trim().length !== 11) {
      setPosNotice({ type: 'error', text: 'Para emitir FACTURA ingrese un RUC válido de 11 dígitos.' });
      return;
    }
    setAmountPaidInput(cartTotal.toFixed(2));
    setPosNotice(null);
    setShowPayModal(true);
  };

  const parsedPaid = Number(amountPaidInput) || 0;
  const computedChange = calculateChange(cartTotal, parsedPaid);

  const handleConfirmPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (paymentMethod === 'EFECTIVO' && parsedPaid < cartTotal) {
      setPosNotice({ type: 'error', text: 'El monto recibido es menor al total a pagar.' });
      return;
    }

    const created = await onCompleteSale({
      receiptType,
      date: saleDate,
      paymentMethod,
      clientDoc: clientDoc.trim() || '00000000',
      clientName: clientName.trim(),
      comment,
      items: cart,
      amountPaid: parsedPaid >= cartTotal ? parsedPaid : cartTotal,
    }).catch((error: Error) => {
      setPosNotice({ type: 'error', text: error.message });
      return null;
    });
    if (!created) return;

    setShowPayModal(false);
    setCart([]);
    setClientDoc('');
    setClientName('');
    setClientFeedback('');
    setComment('');
    setTicketDownloadError('');
    setTicketSale(created);
    setPosNotice({ type: 'success', text: `Venta ${created.correlative} registrada correctamente.` });
  };

  const searchedVoidSale = useMemo(() => {
    const q = voidSearchCode.trim().toUpperCase();
    if (!q) return null;
    return state.sales.find((s) => s.correlative.toUpperCase() === q) || null;
  }, [state.sales, voidSearchCode]);

  const handleConfirmVoid = async () => {
    if (!voidSearchCode.trim()) return;
    const res = await onVoidSale(voidSearchCode.trim(), voidReason.trim() || 'Anulación desde POS');
    setVoidFeedback(res.message);
    if (res.ok) {
      setVoidSearchCode('');
    }
  };

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(expenseAmount);
    if (!expenseConcept.trim() || Number.isNaN(amt) || amt <= 0) return;
    const saved = await onRegisterExpense({
      date: today,
      concept: expenseConcept.trim(),
      category: expenseCategory,
      amount: round2(amt),
    });
    if (saved === false) return;
    setExpenseConcept('');
    setExpenseAmount('');
    setShowExpenseModal(false);
    setPosNotice({ type: 'success', text: `Egreso de ${formatPEN(amt)} registrado en caja chica.` });
  };

  // Shift summary for Cerrar Caja
  const shiftSummary = useMemo(() => {
    const todayCompleted = state.sales.filter((s) => s.date === today && s.status === 'COMPLETADA');
    const byMethod = {
      EFECTIVO: 0,
      'YAPE/PLIN': 0,
      TARJETA: 0,
      TRANSFERENCIA: 0,
    };
    for (const s of todayCompleted) {
      byMethod[s.paymentMethod] += s.total;
    }
    const totalExpenses = state.expenses
      .filter((ex) => ex.date === today)
      .reduce((acc, ex) => acc + ex.amount, 0);
    const totalSales = Object.values(byMethod).reduce((a, b) => a + b, 0);
    const expectedCashInDrawer = round2(
      state.cashSession.openingBalance + byMethod.EFECTIVO - totalExpenses
    );

    return {
      count: todayCompleted.length,
      byMethod,
      totalSales: round2(totalSales),
      totalExpenses: round2(totalExpenses),
      expectedCashInDrawer,
    };
  }, [state.sales, state.expenses, state.cashSession.openingBalance, today]);

  return (
    <div className="mx-auto max-w-[1440px] space-y-4 px-3 pt-4 pb-20 sm:px-6">
      {/* Cabecera POS */}
      <div className="flex flex-wrap items-center justify-between gap-5 rounded-3xl bg-[#2c1028] bg-[radial-gradient(ellipse_at_top_right,#82345d,transparent_70%)] px-5 py-4 text-white shadow-sm sm:px-6">
        <div className="flex flex-wrap items-center gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Ventas</h1>
            <p className="mt-0.5 text-sm text-pink-100">{currentUser.fullName || currentUser.username}</p>
          </div>

          <span
            className={`rounded-full px-3 py-1 text-xs font-semibold ${
              state.cashSession.isOpen
                ? 'bg-emerald-100 text-emerald-900'
                : 'bg-red-100 text-red-900'
            }`}
          >
            {state.cashSession.isOpen ? 'CAJA ABIERTA' : 'CAJA CERRADA'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div>
            <label htmlFor="pos-receipt-type" className="mb-1 block text-xs font-medium text-pink-100">
              Comprobante
            </label>
            <select
              id="pos-receipt-type"
              value={receiptType}
              onChange={(e) => setReceiptType(e.target.value as ReceiptType)}
              className="h-9 px-3 rounded-lg border border-slate-300 bg-white text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-pink-500"
            >
              <option value="NOTA DE VENTA">NOTA DE VENTA</option>
              <option value="BOLETA">BOLETA</option>
              <option value="FACTURA">FACTURA</option>
            </select>
          </div>

          <div className="rounded-2xl bg-white/10 px-4 py-2 ring-1 ring-inset ring-white/15">
            <span className="block text-xs font-medium text-pink-100">N° correlativo</span>
            <span className="text-base font-semibold tabular-nums">{nextCorrelative}</span>
          </div>
        </div>
      </div>

      {posNotice && (
        <div
          role="status"
          className={`p-3 rounded-lg border text-sm font-medium flex items-center justify-between ${
            posNotice.type === 'error'
              ? 'bg-red-50 border-red-200 text-red-800'
              : 'bg-emerald-50 border-emerald-200 text-emerald-800'
          }`}
        >
          <span>{posNotice.text}</span>
          <button
            type="button"
            onClick={() => setPosNotice(null)}
            aria-label="Cerrar notificación"
            className="p-1 rounded hover:bg-black/5"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left/Center Main POS Workspace */}
        <div className="min-w-0 space-y-4 lg:col-span-8 xl:col-span-9">
          {/* Datos del Cliente */}
          <section className="space-y-3 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
            <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <UserRound aria-hidden="true" className="size-4 text-pink-700" />
              Cliente y pago
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-12 gap-3">
              <div className="md:col-span-2">
                <label htmlFor="pos-date" className="block text-xs font-medium text-slate-600 mb-1">
                  Fecha
                </label>
                <input
                  id="pos-date"
                  type="date"
                  value={saleDate}
                  onChange={(e) => setSaleDate(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-300 text-xs font-mono text-slate-900"
                />
              </div>

              <div className="md:col-span-3">
                <label htmlFor="pos-payment-method" className="block text-xs font-medium text-slate-600 mb-1">
                  Forma de Pago
                </label>
                <select
                  id="pos-payment-method"
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-900 bg-white"
                >
                  <option value="EFECTIVO">EFECTIVO</option>
                  <option value="YAPE/PLIN">YAPE/PLIN</option>
                  <option value="TARJETA">TARJETA</option>
                  <option value="TRANSFERENCIA">TRANSFERENCIA</option>
                </select>
              </div>

              <div className="md:col-span-3">
                <label htmlFor="pos-client-doc" className="block text-xs font-medium text-slate-600 mb-1">
                  N° Doc (DNI/RUC)
                </label>
                <div className="flex gap-1.5">
                  <input
                    id="pos-client-doc"
                    type="text"
                    value={clientDoc}
                    onChange={(e) => setClientDoc(e.target.value)}
                    placeholder="DNI o RUC"
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-300 text-xs font-mono text-slate-900"
                  />
                  <button
                    type="button"
                    onClick={handleSearchClient}
                    aria-label="Buscar cliente"
                    className="h-9 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold flex items-center gap-1 shrink-0 cursor-pointer"
                  >
                    <Search className="w-3.5 h-3.5" />
                    <span>Buscar</span>
                  </button>
                </div>
              </div>

              <div className="md:col-span-4">
                <label htmlFor="pos-client-name" className="block text-xs font-medium text-slate-600 mb-1">
                  Nombre del Cliente
                </label>
                <input
                  id="pos-client-name"
                  type="text"
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-300 text-xs font-medium text-slate-900"
                />
              </div>

              <div className="sm:col-span-2 md:col-span-12">
                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex-1 min-w-[220px]">
                    <label htmlFor="pos-comment" className="sr-only">
                      Comentario
                    </label>
                    <input
                      id="pos-comment"
                      type="text"
                      value={comment}
                      onChange={(e) => setComment(e.target.value)}
                      placeholder="Comentario u observación de venta (opcional)"
                      className="w-full h-9 px-2.5 rounded-lg border border-slate-300 text-xs text-slate-800"
                    />
                  </div>
                  {clientFeedback && (
                    <span className="text-xs text-pink-700 font-medium">{clientFeedback}</span>
                  )}
                </div>
              </div>
            </div>
          </section>

          {/* Buscador y Selección de Medicamento */}
          <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
            <div className="grid grid-cols-1 divide-y divide-slate-200 md:min-h-72 md:grid-cols-12 md:divide-x md:divide-y-0">

              {/* Panel izquierdo: lista de medicamentos */}
              <div className="md:col-span-4 flex flex-col">
                <div className="space-y-2 border-b border-slate-200 bg-slate-50/80 p-3 sm:p-4">
                  <h2 className="text-sm font-bold text-slate-900">Medicamentos</h2>
                  <div className="flex items-center gap-2">
                    <div className="relative flex-1">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        id="pos-med-search"
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        onKeyDown={handleScanKeyDown}
                        placeholder="Buscar medicamento..."
                        aria-label="Buscar medicamento"
                        className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-8 pr-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-pink-500"
                      />
                    </div>
                    <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 cursor-pointer select-none shrink-0">
                      <input
                        type="checkbox"
                        checked={scanMode}
                        onChange={(e) => setScanMode(e.target.checked)}
                        className="h-3.5 w-3.5 rounded border-slate-300 text-pink-600"
                      />
                      <span>Lector USB</span>
                    </label>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowBarcodeCamera(true)}
                    className="inline-flex min-h-9 items-center gap-2 self-start rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-100"
                  >
                    <Camera aria-hidden="true" className="size-4" />
                    Escanear con cámara
                  </button>
                  {showBarcodeCamera && <BarcodeCamera onScan={handleCameraScan} onClose={() => setShowBarcodeCamera(false)} />}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[10px] text-slate-400 font-medium">
                      {filteredMedicines.length} producto{filteredMedicines.length !== 1 ? 's' : ''}
                    </p>
                    <select
                      aria-label="Ordenar productos"
                      className="cursor-pointer rounded-md border border-slate-300 bg-white px-2 py-1 text-xs text-slate-700"
                      value={productSort}
                      onChange={(event) => setProductSort(event.target.value)}
                    >
                      <option value="default">Ordenar productos</option>
                      <option value="name-asc">Nombre de A a Z</option>
                      <option value="name-desc">Nombre de Z a A</option>
                      <option value="stock-asc">Menor stock primero</option>
                      <option value="stock-desc">Mayor stock primero</option>
                    </select>
                  </div>
                </div>
                <div className="overflow-y-auto flex-1" style={{ maxHeight: '420px' }}>
                  {filteredMedicines.length === 0 ? (
                    <div className="flex items-center justify-center h-full py-8">
                      <p className="text-xs text-slate-400">Sin resultados</p>
                    </div>
                  ) : (
                    <ul className="divide-y divide-slate-100">
                      {filteredMedicines.map((med) => {
                        const isSel = selectedMed?.id === med.id;
                        const stockLow = med.stock > 0 && med.stock <= 10;
                        const outOfStock = med.stock === 0;
                        return (
                          <li key={med.id}>
                            <button
                              type="button"
                              onClick={() => handleSelectMedicine(med)}
                              className={`w-full text-left px-3 py-2.5 flex items-center gap-3 transition-colors cursor-pointer ${
                                isSel
                                  ? 'bg-pink-50 border-l-4 border-pink-600'
                                  : 'hover:bg-slate-50 border-l-4 border-transparent'
                              }`}
                            >
                              <div className="flex-1 min-w-0">
                                <p className={`text-xs font-semibold truncate ${isSel ? 'text-pink-700' : 'text-slate-900'}`}>
                                  {med.name}
                                </p>
                                <p className="text-[10px] text-slate-400 font-mono mt-0.5">
                                  {med.id} · {med.laboratory || 'Sin lab.'}
                                </p>
                              </div>
                              <span className={`shrink-0 text-xs font-bold font-mono tabular-nums px-2 py-0.5 rounded-full ${
                                outOfStock
                                  ? 'bg-red-100 text-red-700'
                                  : stockLow
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-emerald-100 text-emerald-800'
                              }`}>
                                {med.stock}
                              </span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              </div>

              {/* Panel derecho: detalle y controles del medicamento seleccionado */}
              <div className="md:col-span-8 p-4">
                {!selectedMed ? (
                  <div className="flex flex-col items-center justify-center h-full py-12 text-slate-400 space-y-2">
                    <Pill className="w-10 h-10 opacity-30" />
                    <p className="text-sm">Selecciona un medicamento de la lista</p>
                  </div>
                ) : (
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-slate-500">
                        {selectedMed.id} · {selectedMed.digemidCode}
                      </span>
                      {lotSummary && (
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded border text-xs font-semibold ${
                            lotSummary.status === 'VIGENTE'
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                              : lotSummary.status === 'VENCIDO'
                              ? 'bg-red-50 border-red-200 text-red-700'
                              : 'bg-amber-50 border-amber-200 text-amber-800'
                          }`}
                        >
                          {lotSummary.label} (Lote {lotSummary.lotNumber})
                        </span>
                      )}
                    </div>
                    <h3 className="text-base font-bold text-slate-900 mt-1">{selectedMed.name}</h3>
                    <p className="text-xs text-slate-500">
                      {selectedMed.laboratory} · {selectedMed.description}
                    </p>
                  </div>

                  {/* Real-time Stock & Price Strip */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-right">
                    <div className="px-3 py-1.5 rounded-lg bg-white border border-slate-200">
                      <span className="block text-[10px] font-medium text-slate-500">Existencia</span>
                      <span
                        className={`text-sm font-mono font-bold tabular-nums ${
                          availableStock <= 10 ? 'text-red-700' : 'text-emerald-700'
                        }`}
                      >
                        {availableStock} u.
                      </span>
                    </div>
                    <div className="px-3 py-1.5 rounded-lg bg-white border border-slate-200">
                      <span className="block text-[10px] font-medium text-slate-500">P. Unidad</span>
                      <span className="text-sm font-mono font-bold tabular-nums text-slate-900">
                        {formatPEN(selectedMed.unitPrice)}
                      </span>
                    </div>
                    <div className="px-3 py-1.5 rounded-lg bg-white border border-slate-200">
                      <span className="block text-[10px] font-medium text-slate-500">
                        P. Blíster ({selectedMed.unitsPerBlister}u)
                      </span>
                      <span className="text-sm font-mono font-bold tabular-nums text-slate-900">
                        {formatPEN(selectedMed.blisterPrice)}
                      </span>
                    </div>
                    <div className="px-3 py-1.5 rounded-lg bg-white border border-slate-200">
                      <span className="block text-[10px] font-medium text-slate-500">
                        P. Caja ({selectedMed.unitsPerBox}u)
                      </span>
                      <span className="text-sm font-mono font-bold tabular-nums text-slate-900">
                        {formatPEN(selectedMed.boxPrice)}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                  <div className="md:col-span-5">
                    <span className="block text-xs font-medium text-slate-600 mb-1">
                      Modalidad de Venta
                    </span>
                    <div className="grid grid-cols-3 gap-1 p-1 bg-slate-200/70 rounded-lg">
                      {(['UNIDAD', 'BLISTER', 'CAJA'] as SaleModality[]).map((mod) => (
                        <button
                          key={mod}
                          type="button"
                          onClick={() => setModality(mod)}
                          className={`py-1.5 px-2 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                            modality === mod
                              ? 'bg-white text-pink-700 shadow-sm'
                              : 'text-slate-700 hover:text-slate-900'
                          }`}
                        >
                          {mod === 'UNIDAD' ? 'Unidad' : mod === 'BLISTER' ? 'Blíster' : 'Caja'}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="md:col-span-2">
                    <label htmlFor="pos-qty" className="block text-xs font-medium text-slate-600 mb-1">
                      Cantidad
                    </label>
                    <input
                      id="pos-qty"
                      type="number"
                      min={1}
                      value={quantity}
                      onChange={(e) => setQuantity(Math.max(1, Number(e.target.value) || 1))}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          addMedicineToCart(selectedMed, modality, quantity, discountPercent);
                        }
                      }}
                      className={`w-full h-9 px-2.5 rounded-lg border font-mono text-sm tabular-nums ${
                        exceedsStock
                          ? 'border-red-500 bg-red-50 text-red-900'
                          : 'border-slate-300 bg-white text-slate-900'
                      }`}
                    />
                  </div>

                  <div className="md:col-span-2">
                    <label htmlFor="pos-discount" className="block text-xs font-medium text-slate-600 mb-1">
                      Descuento %
                    </label>
                    <input
                      id="pos-discount"
                      type="number"
                      min={0}
                      max={100}
                      value={discountPercent}
                      onChange={(e) =>
                        setDiscountPercent(Math.min(100, Math.max(0, Number(e.target.value) || 0)))
                      }
                      className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white font-mono text-sm tabular-nums text-slate-900"
                    />
                  </div>

                  <div className="md:col-span-3 flex items-center justify-between gap-2">
                    <div className="text-right flex-1">
                      <span className="block text-[10px] text-slate-500">
                        Descuenta {pricing.unitsToDeduct} u.
                      </span>
                      <span className="text-sm font-mono font-bold tabular-nums text-pink-700">
                        {formatPEN(pricing.subtotal)}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => addMedicineToCart(selectedMed, modality, quantity, discountPercent)}
                      aria-label="Agregar medicamento al carrito"
                      className="h-9 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm flex items-center gap-1.5 shrink-0 cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Agregar</span>
                    </button>
                  </div>
                </div>
              </div>
                )}
              </div>
            </div>
          </section>

          {/* Tabla de Carrito de Venta */}
          <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
            <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 sm:px-5">
              <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <ShoppingCart aria-hidden="true" className="size-4 text-pink-700" />
                Carrito de venta
                <span className="rounded-full bg-pink-50 px-2 py-0.5 text-xs text-pink-800">{cart.length} ítems</span>
              </h2>
              {cart.length > 0 && (
                <button
                  type="button"
                  onClick={() => setCart([])}
                  className="text-xs font-medium text-red-600 hover:underline cursor-pointer"
                >
                  Vaciar carrito
                </button>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left border-collapse">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="py-2.5 px-3">Código</th>
                    <th className="py-2.5 px-3">Producto</th>
                    <th className="py-2.5 px-3">U.M.</th>
                    <th className="py-2.5 px-3 text-right">Cantidad</th>
                    <th className="py-2.5 px-3 text-right">Desc. %</th>
                    <th className="py-2.5 px-3 text-right">Precio Unit.</th>
                    <th className="py-2.5 px-3 text-right">Subtotal</th>
                    <th className="py-2.5 px-3 text-center">Quitar</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {cart.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-10 text-center text-sm text-slate-500">
                        El carrito está vacío. Seleccione un medicamento y presione el botón Agregar (+).
                      </td>
                    </tr>
                  ) : (
                    cart.map((item) => (
                      <tr key={item.id} className="hover:bg-slate-50">
                        <td className="py-2.5 px-3 font-mono text-xs text-slate-700">{item.medicineId}</td>
                        <td className="py-2.5 px-3 font-medium text-slate-900">{item.medicineName}</td>
                        <td className="py-2.5 px-3 text-xs text-slate-600">{item.unitMeasureLabel}</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">{item.quantity}</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">{item.discountPercent}%</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                          {formatPEN(item.unitPrice)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-bold tabular-nums text-slate-900">
                          {formatPEN(item.subtotal)}
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <button
                            type="button"
                            onClick={() => setCart((prev) => prev.filter((c) => c.id !== item.id))}
                            aria-label={`Quitar ${item.medicineName}`}
                            className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 cursor-pointer"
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
          </section>
        </div>

        {/* Right Side Action & Payment Panel */}
        <aside aria-label="Cobro y caja" className="lg:sticky lg:top-20 lg:col-span-4 xl:col-span-3">
          <div className="space-y-4 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="rounded-2xl bg-[#2c1028] bg-[radial-gradient(ellipse_at_top_right,#683453,transparent_75%)] p-4 text-white">
              <h2 className="text-sm font-medium text-pink-100">Total de la venta</h2>
              <p className="mt-1 break-words text-3xl font-bold tracking-tight tabular-nums">
                {formatPEN(cartTotal)}
              </p>
            </div>

            <button
              type="button"
              onClick={handleOpenPayModal}
              className="flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-emerald-700 px-4 text-sm font-bold text-white transition-colors hover:bg-emerald-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
            >
              <Calculator className="w-4 h-4" />
              <span>Registrar Venta</span>
            </button>

            <div className="space-y-2 border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={() => {
                  setVoidFeedback('');
                  setShowVoidModal(true);
                }}
                className="w-full py-2.5 px-3 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-800 font-semibold text-xs flex items-center justify-center gap-2 cursor-pointer"
              >
                <Ban className="w-4 h-4" />
                <span>Anular Venta Registrada</span>
              </button>

              <button
                type="button"
                onClick={() => setShowExpenseModal(true)}
                className="w-full py-2.5 px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-semibold text-xs flex items-center justify-center gap-2 cursor-pointer"
              >
                <Receipt className="w-4 h-4" />
                <span>Reg. Gastos</span>
              </button>

              <button
                type="button"
                onClick={() => setShowCashCloseModal(true)}
                className="w-full py-2.5 px-3 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 font-semibold text-xs flex items-center justify-center gap-2 cursor-pointer"
              >
                <Wallet className="w-4 h-4" />
                <span>Cerrar Caja</span>
              </button>
            </div>
          </div>
        </aside>
      </div>

      {/* Fixed Bottom Sales Total Bar */}
      <div className="no-print pointer-events-none fixed inset-x-0 bottom-[var(--bottom-nav-height,0px)] z-30 flex justify-end px-3 pb-2 sm:px-6">
        <div className="rounded-full bg-slate-900 px-4 py-2 text-xs text-white shadow-md sm:text-sm">
          <span className="text-slate-200">Vendido hoy</span>
          <span className="ml-2 font-bold tabular-nums text-emerald-300">{formatPEN(todaySalesTotal)}</span>
        </div>
      </div>

      {/* Modal: Pago de Venta */}
      {showPayModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pay-modal-title"
        >
          <form
            onSubmit={handleConfirmPayment}
            className="w-full max-w-md bg-white rounded-xl border border-slate-200 p-6 shadow-xl space-y-5"
          >
            <div className="flex items-center justify-between">
              <h2 id="pay-modal-title" className="text-lg font-bold text-slate-900">
                Pago de Venta · {nextCorrelative}
              </h2>
              <button
                type="button"
                onClick={() => setShowPayModal(false)}
                aria-label="Cerrar pago"
                className="h-8 w-8 rounded-lg text-slate-500 hover:bg-slate-100 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 rounded-xl bg-pink-50 border border-pink-200 text-center">
              <span className="block text-xs font-semibold text-pink-800">TOTAL A PAGAR</span>
              <span className="text-4xl font-extrabold font-mono tabular-nums text-pink-950 mt-1 block">
                {formatPEN(cartTotal)}
              </span>
            </div>

            <div>
              <label htmlFor="pay-amount-input" className="block text-sm font-bold text-slate-700 mb-1.5">
                PAGA CON: (S/)
              </label>
              <input
                id="pay-amount-input"
                type="number"
                step="0.01"
                min="0"
                autoFocus
                value={amountPaidInput}
                onChange={(e) => setAmountPaidInput(e.target.value)}
                className="w-full h-12 px-4 rounded-lg border border-slate-300 font-mono text-xl font-bold tabular-nums text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-between">
              <span className="text-sm font-bold text-emerald-900">VUELTO:</span>
              <span className="text-2xl font-extrabold font-mono tabular-nums text-emerald-700">
                {formatPEN(computedChange)}
              </span>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowPayModal(false)}
                className="px-4 py-2.5 rounded-lg border border-slate-300 text-slate-700 text-sm font-semibold hover:bg-slate-50 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-5 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold flex items-center gap-2 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Confirmar</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Vista Previa Ticket Imprimible */}
      {ticketSale && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="ticket-preview-title"
        >
          <div className="w-full max-w-sm bg-white rounded-xl border border-slate-200 p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between no-print">
              <h2 id="ticket-preview-title" className="text-base font-bold text-slate-900">
                Comprobante Generado
              </h2>
              <button
                type="button"
                onClick={() => setTicketSale(null)}
                aria-label="Cerrar vista previa de ticket"
                className="h-8 w-8 rounded-lg text-slate-500 hover:bg-slate-100 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="border border-dashed border-slate-300 rounded-lg p-4 font-mono text-xs text-slate-800 space-y-2">
              <div className="text-center border-b border-dashed border-slate-300 pb-2">
                <p className="font-bold text-sm">{state.config.boticaName}</p>
                <p>RUC: {state.config.ruc}</p>
                <p>{state.config.address}</p>
                <p className="font-bold mt-1">
                  {ticketSale.receiptType} N° {ticketSale.correlative}
                </p>
              </div>
              <div className="space-y-0.5 text-[11px]">
                <p>Fecha: {ticketSale.date}</p>
                <p>Cliente: {ticketSale.clientName}</p>
                <p>Doc: {ticketSale.clientDoc}</p>
                <p>Pago: {ticketSale.paymentMethod} · Cajero: {ticketSale.username}</p>
              </div>
              <div className="border-t border-b border-dashed border-slate-300 py-2 space-y-1">
                {ticketSale.items.map((it) => (
                  <div key={it.id} className="flex justify-between gap-2">
                    <span className="truncate">
                      {it.quantity}x {it.medicineName} ({it.modality})
                    </span>
                    <span className="tabular-nums shrink-0">{formatPEN(it.subtotal)}</span>
                  </div>
                ))}
              </div>
              <div className="space-y-1 text-right">
                <p className="font-bold text-sm">TOTAL: {formatPEN(ticketSale.total)}</p>
                <p>Paga con: {formatPEN(ticketSale.amountPaid)}</p>
                <p>Vuelto: {formatPEN(ticketSale.change)}</p>
              </div>
              <p className="text-center text-[10px] pt-2 text-slate-500">
                ¡Gracias por su preferencia! Conserve su comprobante.
              </p>
            </div>

            {ticketDownloadError && (
              <p role="alert" className="no-print text-xs text-red-700">{ticketDownloadError}</p>
            )}
            <div className="flex flex-wrap items-center justify-end gap-2 no-print">
              <button
                type="button"
                onClick={() => setTicketSale(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-50 cursor-pointer"
              >
                Cerrar
              </button>
              <button
                type="button"
                onClick={async () => {
                  setTicketDownloadError('');
                  try {
                    await downloadSaleReceipt(ticketSale, state.config);
                  } catch {
                    setTicketDownloadError('No se pudo descargar el comprobante. Vuelve a intentarlo.');
                  }
                }}
                className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
              >
                <Download aria-hidden="true" className="size-4" />
                Descargar PDF
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="px-4 py-2 rounded-lg bg-pink-600 hover:bg-pink-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>Imprimir Ticket</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Anular Venta Registrada */}
      {showVoidModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="void-modal-title"
        >
          <div className="w-full max-w-lg bg-white rounded-xl border border-slate-200 p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h2 id="void-modal-title" className="text-lg font-bold text-slate-900">
                Anular Venta Registrada
              </h2>
              <button
                type="button"
                onClick={() => setShowVoidModal(false)}
                aria-label="Cerrar anulación"
                className="h-8 w-8 rounded-lg text-slate-500 hover:bg-slate-100 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label htmlFor="void-correlative-input" className="block text-xs font-medium text-slate-600 mb-1">
                  N° Correlativo de Comprobante (ej. B5826)
                </label>
                <input
                  id="void-correlative-input"
                  type="text"
                  value={voidSearchCode}
                  onChange={(e) => setVoidSearchCode(e.target.value)}
                  placeholder="Ingrese correlativo..."
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 font-mono text-sm uppercase"
                />
              </div>

              {searchedVoidSale ? (
                <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 text-xs space-y-1">
                  <div className="flex justify-between font-bold text-slate-900">
                    <span>
                      {searchedVoidSale.receiptType} {searchedVoidSale.correlative}
                    </span>
                    <span className="font-mono">{formatPEN(searchedVoidSale.total)}</span>
                  </div>
                  <p className="text-slate-600">
                    Fecha: {searchedVoidSale.date} · Cliente: {searchedVoidSale.clientName}
                  </p>
                  <p className="text-slate-600">
                    Estado:{' '}
                    <strong className={searchedVoidSale.status === 'ANULADA' ? 'text-red-700' : 'text-emerald-700'}>
                      {searchedVoidSale.status}
                    </strong>
                  </p>
                </div>
              ) : (
                voidSearchCode.trim() && (
                  <p className="text-xs text-slate-500">No se encontró comprobante con ese correlativo.</p>
                )
              )}

              <div>
                <label htmlFor="void-reason-input" className="block text-xs font-medium text-slate-600 mb-1">
                  Motivo de Anulación
                </label>
                <input
                  id="void-reason-input"
                  type="text"
                  value={voidReason}
                  onChange={(e) => setVoidReason(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg border border-slate-300 text-sm"
                />
              </div>

              {voidFeedback && (
                <div className="p-3 rounded-lg bg-pink-50 border border-pink-200 text-xs font-medium text-pink-900">
                  {voidFeedback}
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowVoidModal(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                Cerrar
              </button>
              <button
                type="button"
                onClick={handleConfirmVoid}
                disabled={!searchedVoidSale || searchedVoidSale.status === 'ANULADA'}
                className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
              >
                Anular y Devolver Stock
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Registrar Gastos */}
      {showExpenseModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="expense-modal-title"
        >
          <form
            onSubmit={handleAddExpense}
            className="w-full max-w-md bg-white rounded-xl border border-slate-200 p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 id="expense-modal-title" className="text-lg font-bold text-slate-900">
                Registrar Gasto de Caja Chica
              </h2>
              <button
                type="button"
                onClick={() => setShowExpenseModal(false)}
                aria-label="Cerrar gasto"
                className="h-8 w-8 rounded-lg text-slate-500 hover:bg-slate-100 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label htmlFor="exp-concept" className="block text-xs font-medium text-slate-600 mb-1">
                  Concepto / Descripción
                </label>
                <input
                  id="exp-concept"
                  type="text"
                  required
                  value={expenseConcept}
                  onChange={(e) => setExpenseConcept(e.target.value)}
                  placeholder="Ej. Movilidad de reparto, útiles de limpieza..."
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="exp-cat" className="block text-xs font-medium text-slate-600 mb-1">
                    Categoría
                  </label>
                  <select
                    id="exp-cat"
                    value={expenseCategory}
                    onChange={(e) => setExpenseCategory(e.target.value as PettyCashExpense['category'])}
                    className="w-full h-10 px-2.5 rounded-lg border border-slate-300 text-sm bg-white"
                  >
                    <option value="SUMINISTROS">Suministros</option>
                    <option value="SERVICIOS">Servicios</option>
                    <option value="TRANSPORTE">Transporte</option>
                    <option value="OTROS">Otros</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="exp-amt" className="block text-xs font-medium text-slate-600 mb-1">
                    Monto (S/)
                  </label>
                  <input
                    id="exp-amt"
                    type="number"
                    step="0.01"
                    min="0.1"
                    required
                    value={expenseAmount}
                    onChange={(e) => setExpenseAmount(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 font-mono text-sm"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowExpenseModal(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-pink-600 hover:bg-pink-700 text-white text-xs font-semibold cursor-pointer"
              >
                Guardar Gasto
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Arqueo y Cierre de Caja */}
      {showCashCloseModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="cash-close-title"
        >
          <div className="w-full max-w-md bg-white rounded-xl border border-slate-200 p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h2 id="cash-close-title" className="text-lg font-bold text-slate-900">
                Arqueo y Control de Caja
              </h2>
              <button
                type="button"
                onClick={() => setShowCashCloseModal(false)}
                aria-label="Cerrar arqueo de caja"
                className="h-8 w-8 rounded-lg text-slate-500 hover:bg-slate-100 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2 text-sm border border-slate-200 rounded-lg p-4 bg-slate-50">
              <div className="flex justify-between">
                <span className="text-slate-600">Saldo inicial de apertura:</span>
                <span className="font-mono font-semibold tabular-nums">
                  {formatPEN(state.cashSession.openingBalance)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Ventas en Efectivo ({shiftSummary.count} comprobs.):</span>
                <span className="font-mono font-semibold tabular-nums text-emerald-700">
                  {formatPEN(shiftSummary.byMethod.EFECTIVO)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Ventas Yape / Plin:</span>
                <span className="font-mono tabular-nums">{formatPEN(shiftSummary.byMethod['YAPE/PLIN'])}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Ventas Tarjeta / Transferencia:</span>
                <span className="font-mono tabular-nums">
                  {formatPEN(shiftSummary.byMethod.TARJETA + shiftSummary.byMethod.TRANSFERENCIA)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Egresos de Caja Chica hoy:</span>
                <span className="font-mono font-semibold tabular-nums text-red-700">
                  - {formatPEN(shiftSummary.totalExpenses)}
                </span>
              </div>
              <div className="pt-2 border-t border-slate-200 flex justify-between font-bold text-slate-900">
                <span>Efectivo esperado en gaveta:</span>
                <span className="font-mono tabular-nums text-pink-800">
                  {formatPEN(shiftSummary.expectedCashInDrawer)}
                </span>
              </div>
            </div>

            {!state.cashSession.isOpen && (
              <div>
                <label htmlFor="reopen-bal" className="block text-xs font-medium text-slate-600 mb-1">
                  Monto de Apertura (S/)
                </label>
                <input
                  id="reopen-bal"
                  type="number"
                  step="0.01"
                  value={reopenBalance}
                  onChange={(e) => setReopenBalance(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg border border-slate-300 font-mono text-sm"
                />
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowCashCloseModal(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                Cancelar
              </button>
              {state.cashSession.isOpen ? (
                <button
                  type="button"
                  onClick={async () => {
                    if (await onToggleCashSession('CLOSE') === false) return;
                    setShowCashCloseModal(false);
                  }}
                  className="px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold cursor-pointer"
                >
                  Confirmar Cierre de Caja
                </button>
              ) : (
                <button
                  type="button"
                  onClick={async () => {
                    if (await onToggleCashSession('OPEN', Number(reopenBalance) || 200) === false) return;
                    setShowCashCloseModal(false);
                  }}
                  className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                >
                  Abrir Caja
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal: Alerta de Stock Insuficiente (centrado en pantalla) */}
      {stockAlert && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Alerta de stock insuficiente"
        >
          <div className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-6 space-y-4 shadow-xl text-center">
            <div className="mx-auto w-12 h-12 rounded-full bg-red-100 text-red-600 flex items-center justify-center">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div className="space-y-1.5">
              <h3 className="text-lg font-bold text-slate-900">Stock insuficiente</h3>
              <p className="text-sm text-slate-600">
                Para <strong className="text-slate-900">{stockAlert.medicineName}</strong> estás
                intentando vender <strong className="font-mono text-red-700">{stockAlert.requestedUnits} u.</strong>,
                pero solo hay <strong className="font-mono text-emerald-700">{stockAlert.availableUnits} u.</strong> disponibles.
              </p>
              {stockAlert.inCartUnits > 0 && (
                <p className="text-xs text-slate-500">
                  (Ya tienes {stockAlert.inCartUnits} u. agregadas en el carrito.)
                </p>
              )}
            </div>
            <div className="pt-2">
              <button
                type="button"
                onClick={() => setStockAlert(null)}
                className="w-full py-2.5 px-4 rounded-xl bg-pink-600 hover:bg-pink-700 text-white text-sm font-semibold cursor-pointer"
              >
                Entendido
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
