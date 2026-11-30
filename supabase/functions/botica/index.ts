import {
  applyPurchaseToState,
  applySaleToState,
  computeModalityPricing,
  formatMedicineId,
  round2,
  updatePurchaseInState,
  voidSaleInState,
} from '../_shared/pharmacyLogic.ts';
import type {
  BoticaState, Client, Medicine, PettyCashExpense, Purchase, PurchaseItem, SaleItem, Supplier, UserAccount,
} from '../_shared/types.ts';

declare const Deno: { env: { get(name: string): string | undefined }; serve(handler: (request: Request) => Promise<Response>): void };

type Store = Omit<BoticaState, 'users'>;
type Staff = { user_id: string; username: string; full_name: string; email: string | null; role: UserAccount['role']; active: boolean; created_at: string };
type SaleInput = Parameters<typeof applySaleToState>[1];
type PurchaseInput = Parameters<typeof applyPurchaseToState>[1];

const base = Deno.env.get('SUPABASE_URL')!;
const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const publicKey = Deno.env.get('SUPABASE_ANON_KEY')!;
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

class RequestError extends Error {
  constructor(message: string, readonly status = 400) { super(message); }
}

function requireValue(condition: unknown, message: string): asserts condition {
  if (!condition) throw new RequestError(message);
}

async function api<T>(path: string, init: RequestInit = {}, token?: string): Promise<T> {
  const response = await fetch(base + path, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      apikey: token ? publicKey : serviceKey,
      Authorization: 'Bearer ' + (token ?? serviceKey),
      ...init.headers,
    },
  });
  if (!response.ok) {
    if (token) throw new RequestError('La sesión ha vencido.', 401);
    throw new Error('Supabase API ' + response.status + ' ' + path.split('?')[0]);
  }
  const body = await response.text();
  return body ? JSON.parse(body) as T : undefined as T;
}

function publicUser(staff: Staff): UserAccount {
  return {
    id: staff.user_id, username: staff.username, fullName: staff.full_name,
    email: staff.email ?? undefined,
    role: staff.role, active: staff.active, createdAt: staff.created_at, password: '',
  };
}

function upsert<T extends { id: string }>(items: T[], item: T): T[] {
  requireValue(typeof item?.id === 'string' && item.id, 'Registro inválido.');
  return items.some((existing) => existing.id === item.id)
    ? items.map((existing) => existing.id === item.id ? item : existing)
    : [item, ...items];
}

function purchaseItems(state: BoticaState, items: PurchaseItem[]): PurchaseItem[] {
  requireValue(Array.isArray(items) && items.length > 0, 'Agrega medicamentos a la compra.');
  return items.map((item) => {
    const medicine = state.medicines.find((row) => row.id === item.medicineId);
    requireValue(medicine && Number.isSafeInteger(item.quantity) && item.quantity > 0 &&
      Number.isFinite(item.purchasePrice) && item.purchasePrice >= 0 &&
      typeof item.lotNumber === 'string' && item.lotNumber.trim() && validDate(item.expiryDate),
    'El medicamento, lote, cantidad o precio de compra es inválido.');
    return { ...item, medicineName: medicine.name, subtotal: round2(item.quantity * item.purchasePrice) };
  });
}

function validDate(value: unknown): boolean {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
}

function purchaseDetails(state: BoticaState, input: PurchaseInput | Purchase) {
  requireValue(typeof input.supplierId === 'string' && typeof input.supplierName === 'string' &&
    input.supplierName.trim() && typeof input.supplierRuc === 'string' && ['BOLETA', 'FACTURA'].includes(input.receiptType) &&
    typeof input.receiptNumber === 'string' && input.receiptNumber.trim() && validDate(input.date),
  'Revisa el proveedor, comprobante y fecha.');
  return { ...input, supplierName: input.supplierName.trim(), items: purchaseItems(state, input.items) };
}

function saleItems(state: BoticaState, items: SaleItem[]): SaleItem[] {
  requireValue(Array.isArray(items) && items.length > 0, 'Agrega medicamentos a la venta.');
  const quantities = new Map<string, number>();
  return items.map((item) => {
    const medicine = state.medicines.find((row) => row.id === item.medicineId);
    requireValue(medicine?.active && ['UNIDAD', 'BLISTER', 'CAJA'].includes(item.modality) &&
      Number.isSafeInteger(item.quantity) && item.quantity > 0 &&
      Number.isFinite(item.discountPercent) && item.discountPercent >= 0 && item.discountPercent <= 100,
    'El medicamento, cantidad o descuento es inválido.');
    const pricing = computeModalityPricing(medicine, item.modality, item.quantity, item.discountPercent);
    requireValue(pricing.subtotal === item.subtotal && pricing.unitsToDeduct === item.unitsDeducted,
      'El precio o la presentación cambió. Vuelve a agregar ' + medicine.name + ' al carrito.');
    const units = (quantities.get(medicine.id) ?? 0) + pricing.unitsToDeduct;
    requireValue(Number.isSafeInteger(units) && units <= medicine.stock, 'Stock insuficiente para ' + medicine.name);
    quantities.set(medicine.id, units);
    return {
      id: crypto.randomUUID(), medicineId: medicine.id, medicineName: medicine.name,
      modality: item.modality, quantity: item.quantity, discountPercent: item.discountPercent,
      unitCost: medicine.purchasePrice, unitMeasureLabel: pricing.unitMeasureLabel,
      unitPrice: pricing.unitPrice, unitsDeducted: pricing.unitsToDeduct, subtotal: pricing.subtotal,
    };
  });
}

const sellerActions = ['sale', 'voidSale', 'expense', 'cash'];
const staffActions = ['saveClient', 'deleteClient'];

function mutate(state: BoticaState, action: string, payload: unknown, actor: UserAccount) {
  if (sellerActions.includes(action) ? actor.role !== 'VENDEDOR'
    : !staffActions.includes(action) && actor.role !== 'ADMIN') {
    throw new RequestError('Tu cuenta no tiene acceso a esta operación.', 403);
  }
  switch (action) {
    case 'sale': {
      const input = payload as SaleInput;
      requireValue(state.cashSession.isOpen && ['BOLETA', 'FACTURA', 'NOTA DE VENTA'].includes(input.receiptType) &&
        ['EFECTIVO', 'YAPE/PLIN', 'TARJETA', 'TRANSFERENCIA'].includes(input.paymentMethod) && validDate(input.date) &&
        [input.clientDoc, input.clientName, input.comment].every((value) => typeof value === 'string'),
      'Revisa la caja, comprobante, forma de pago y fecha.');
      requireValue(input.receiptType !== 'FACTURA' || /^\d{11}$/.test(input.clientDoc), 'Ingresa un RUC válido de 11 dígitos.');
      const items = saleItems(state, input.items);
      requireValue(Number.isFinite(input.amountPaid) &&
        round2(input.amountPaid) >= round2(items.reduce((total, item) => total + item.subtotal, 0)),
      'El pago es menor al total.');
      const { nextState, createdSale } = applySaleToState(state, { ...input, items, userId: actor.id, username: actor.username });
      return { nextState, result: createdSale };
    }
    case 'voidSale': {
      const { correlative, reason } = payload as { correlative: string; reason: string };
      requireValue(typeof correlative === 'string' && typeof reason === 'string' && reason.trim(), 'Indica el comprobante y motivo.');
      const sale = state.sales.find((row) => row.correlative.toUpperCase() === correlative.trim().toUpperCase());
      requireValue(sale?.userId === actor.id || sale?.username === actor.username, 'No se encontró el comprobante de tu cuenta.');
      const { nextState, voidedSale, error } = voidSaleInState(state, sale.correlative, actor.username, reason);
      requireValue(voidedSale, error ?? 'No se pudo anular la venta.');
      return { nextState, result: voidedSale };
    }
    case 'purchase': {
      const input = purchaseDetails(state, payload as PurchaseInput);
      const { nextState, createdPurchase } = applyPurchaseToState(state, { ...input, userId: actor.id, username: actor.username });
      return { nextState, result: createdPurchase };
    }
    case 'updatePurchase': {
      const updated = payload as Purchase;
      const original = state.purchases.find((row) => row.id === updated.id);
      requireValue(original, 'La compra ya no existe.');
      const input = purchaseDetails(state, updated);
      const total = round2(input.items.reduce((sum, item) => sum + item.subtotal, 0));
      const nextState = updatePurchaseInState(state, {
        ...original, ...input, id: original.id, code: original.code,
        userId: original.userId, username: original.username, total,
      }, actor.username);
      return { nextState };
    }
    case 'addMedicine':
    case 'updateMedicine': {
      const medicine = payload as Medicine;
      requireValue(typeof medicine?.name === 'string' && medicine.name.trim() &&
        Number.isSafeInteger(medicine.stock) && medicine.stock >= 0 && Array.isArray(medicine.lots) &&
        [medicine.unitPrice, medicine.blisterPrice, medicine.boxPrice, medicine.purchasePrice]
          .every((price) => Number.isFinite(price) && price >= 0),
      'Revisa los datos del medicamento.');
      const adding = action === 'addMedicine';
      const id = adding ? formatMedicineId(state.config.nextMedicineNumber) : medicine.id;
      requireValue(adding || state.medicines.some((row) => row.id === id), 'El medicamento ya no existe.');
      return { nextState: {
        ...state, medicines: upsert(state.medicines, { ...medicine, id }),
        config: { ...state.config, nextMedicineNumber: state.config.nextMedicineNumber + Number(adding) },
      } };
    }
    case 'deleteMedicine':
      return { nextState: { ...state, medicines: state.medicines.filter((row) => row.id !== payload) } };
    case 'saveSupplier':
      return { nextState: { ...state, suppliers: upsert(state.suppliers, payload as Supplier) } };
    case 'deleteSupplier':
      return { nextState: { ...state, suppliers: state.suppliers.filter((row) => row.id !== payload) } };
    case 'saveClient':
      return { nextState: { ...state, clients: upsert(state.clients, payload as Client) } };
    case 'deleteClient':
      return { nextState: { ...state, clients: state.clients.filter((row) => row.id !== payload) } };
    case 'expense': {
      const expense = payload as PettyCashExpense;
      requireValue(state.cashSession.isOpen && validDate(expense.date) &&
        typeof expense.concept === 'string' && expense.concept.trim() &&
        ['SERVICIOS', 'SUMINISTROS', 'TRANSPORTE', 'OTROS'].includes(expense.category) &&
        Number.isFinite(expense.amount) && expense.amount > 0, 'El gasto o el estado de caja es inválido.');
      const row = { ...expense, id: crypto.randomUUID(), timestamp: new Date().toISOString(), username: actor.username };
      return { nextState: { ...state, expenses: [row, ...state.expenses] } };
    }
    case 'cash': {
      const { action: operation, openingBalance } = payload as { action: string; openingBalance?: number };
      const now = new Date().toISOString();
      requireValue(operation === 'CLOSE' && state.cashSession.isOpen ||
        operation === 'OPEN' && !state.cashSession.isOpen &&
          (openingBalance === undefined || Number.isFinite(openingBalance) && openingBalance >= 0),
      'La caja cambió de estado o el saldo es inválido.');
      return { nextState: { ...state, cashSession: operation === 'CLOSE'
        ? { ...state.cashSession, isOpen: false, closedAt: now, closedBy: actor.username }
        : { isOpen: true, openedAt: now, openedBy: actor.username, openingBalance: openingBalance ?? 200 },
      } };
    }
    default:
      throw new RequestError('Operación desconocida.');
  }
}

async function manageStaff(action: string, payload: unknown, staff: Staff) {
  if (staff.role !== 'ADMIN') throw new RequestError('Se requiere una cuenta administradora.', 403);
  if (action === 'deleteUser') {
    requireValue(typeof payload === 'string' && /^[\da-f-]{36}$/i.test(payload) && payload !== staff.user_id, 'No puedes eliminar esta cuenta.');
    await api('/rest/v1/qori_staff?role=eq.VENDEDOR&user_id=eq.' + payload, { method: 'DELETE' });
    return;
  }
  const user = payload as UserAccount;
  requireValue(user?.role === 'VENDEDOR' &&
    typeof user.fullName === 'string' && user.fullName.trim() && typeof user.active === 'boolean', 'Datos de cuenta inválidos.');
  requireValue(user.email === undefined || typeof user.email === 'string', 'Correo inválido.');
  const email = user.email?.trim() || null;
  requireValue(!email || (email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)), 'Correo inválido.');
  if (/^[\da-f-]{36}$/i.test(user.id)) {
    requireValue(user.id !== staff.user_id, 'La cuenta administradora no se puede modificar aquí.');
    await api('/rest/v1/qori_staff?role=eq.VENDEDOR&user_id=eq.' + user.id, {
      method: 'PATCH', body: JSON.stringify({ full_name: user.fullName, active: user.active }),
    });
    return;
  }
  requireValue(/^[A-Z0-9][A-Z0-9_-]{0,49}$/.test(user.username) && typeof user.password === 'string' &&
    user.password.length >= 8 && user.password.length <= 72, 'Usa un usuario de hasta 50 caracteres y una contraseña de 8 a 72 caracteres.');
  let created: { id: string };
  try {
    created = await api('/auth/v1/admin/users', {
      method: 'POST', body: JSON.stringify({
        email: user.username.toLowerCase() + '@qori-farma.example', password: user.password, email_confirm: true,
      }),
    });
  } catch {
    throw new RequestError('No se pudo crear la cuenta. Verifica que el usuario esté disponible.');
  }
  try {
    await api('/rest/v1/qori_staff', { method: 'POST', body: JSON.stringify({
      user_id: created.id, username: user.username, full_name: user.fullName, email, role: 'VENDEDOR', active: user.active,
    }) });
  } catch (error) {
    await api('/auth/v1/admin/users/' + created.id, { method: 'DELETE' });
    throw error;
  }
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response(null, { headers: cors });
  try {
    if (request.method !== 'POST') throw new RequestError('Método no permitido.', 405);
    const token = request.headers.get('authorization')?.match(/^Bearer (.+)$/i)?.[1];
    if (!token) throw new RequestError('Inicia sesión.', 401);
    const { id } = await api<{ id: string }>('/auth/v1/user', {}, token);
    const staffPath = '/rest/v1/qori_staff?user_id=eq.' + id;
    let [staff] = await api<Staff[]>(staffPath);
    if (!staff) {
      await api('/rest/v1/rpc/qori_claim_first_admin', {
        method: 'POST', body: JSON.stringify({ account: id }),
      });
      [staff] = await api<Staff[]>(staffPath);
    }
    if (!staff?.active) throw new RequestError('Tu cuenta aún no tiene acceso a la botica.', 403);
    const currentUser = publicUser(staff);
    const body = await request.json();
    const { action, payload, requestId, revision } = body;
    if (action === 'saveUser' || action === 'deleteUser') await manageStaff(action, payload, staff);

    const users = staff.role === 'ADMIN'
      ? (await api<Staff[]>('/rest/v1/qori_staff?order=created_at')).map(publicUser)
      : [currentUser];
    const [store] = await api<{ revision: number; state: Store }[]>('/rest/v1/qori_store?id=eq.true&select=state,revision');
    const response = (state: Store | null, nextRevision: number | null, result?: unknown) => Response.json({
      state: state && { ...state, users }, revision: nextRevision, currentUser, result,
    }, { headers: cors });
    if (['load', 'saveUser', 'deleteUser'].includes(action)) return response(store?.state ?? null, store?.revision ?? null);
    requireValue(typeof requestId === 'string' && /^[\da-f-]{36}$/i.test(requestId), 'Identificador de operación inválido.');

    const [prior] = await api<{ result: unknown }[]>('/rest/v1/qori_operation?user_id=eq.' + id + '&request_id=eq.' + requestId);
    if (prior && store) {
      const [current] = await api<{ revision: number; state: Store }[]>('/rest/v1/qori_store?id=eq.true&select=state,revision');
      return response(current.state, current.revision, prior.result);
    }

    let data: Partial<BoticaState>;
    let result: unknown = null;
    if (action === 'initialize') {
      if (store) throw new RequestError('La botica ya tiene datos en Supabase.', 409);
      if (staff.role !== 'ADMIN') throw new RequestError('Se requiere una cuenta administradora.', 403);
      const state = payload as BoticaState;
      requireValue(state?.config && typeof state.config.boticaName === 'string' &&
        ['nextMedicineNumber', 'nextPurchaseNumber', 'nextBoletaNumber', 'nextFacturaNumber', 'nextNotaVentaNumber']
          .every((field) => Number.isSafeInteger(state.config[field as keyof typeof state.config])) &&
        state.cashSession && ['medicines', 'suppliers', 'clients', 'sales', 'purchases', 'expenses', 'kardexMovements']
          .every((field) => Array.isArray(state[field as keyof BoticaState])), 'Los datos de inicio están incompletos.');
      data = {
        config: state.config, cashSession: state.cashSession, medicines: state.medicines, suppliers: state.suppliers,
        clients: state.clients, sales: state.sales, purchases: state.purchases, expenses: state.expenses,
        kardexMovements: state.kardexMovements,
      };
    } else {
      if (!store || revision !== store.revision) throw new RequestError('Otra sesión cambió los datos. Revisa los cambios y vuelve a intentar.', 409);
      const { nextState, result: operationResult } = mutate({ ...store.state, users }, action, payload, currentUser);
      const { users: _users, ...nextStore } = nextState;
      data = nextStore;
      result = operationResult ?? null;
    }

    const committed = await api<boolean>('/rest/v1/rpc/qori_commit', {
      method: 'POST',
      body: JSON.stringify({
        actor: id, request: requestId, expected_revision: store?.revision ?? null,
        next_state: data, operation_result: result,
      }),
    });
    if (!committed) throw new RequestError('Otra sesión cambió los datos. Revisa los cambios y vuelve a intentar.', 409);
    return response(data as Store, store ? store.revision + 1 : 0, result);
  } catch (error) {
    if (!(error instanceof RequestError)) console.error(error instanceof Error ? error.message : 'Unexpected error');
    return Response.json({ error: error instanceof RequestError ? error.message : 'No se pudo completar la operación.' },
      { status: error instanceof RequestError ? error.status : 500, headers: cors });
  }
});
