export type UserRole = 'ADMIN' | 'VENDEDOR';

export interface UserAccount {
  id: string;
  username: string;
  password: string;
  fullName: string;
  email?: string;
  role: UserRole;
  active: boolean;
  createdAt: string;
}

export const UNIT_MEASURES = [
  'UNIDAD',
  'TABLETA',
  'CAPSULA',
  'COMPRIMIDO',
  'BLISTER',
  'CAJA',
  'SACHET',
  'SOBRE',
  'FRASCO',
  'AMPOLLA',
  'VIAL',
  'JERINGA',
  'TUBO',
  'GOTERO',
  'SPRAY',
  'INHALADOR',
  'OVULO',
  'SUPOSITORIO',
  'PARCHE',
  'PAQUETE',
  'BOLSA',
  'ROLLO',
  'TIRA',
  'KIT',
] as const;

export type UnitMeasure = (typeof UNIT_MEASURES)[number];
export type SaleModality = 'UNIDAD' | 'BLISTER' | 'CAJA';
export type ReceiptType = 'NOTA DE VENTA' | 'BOLETA' | 'FACTURA';
export type PaymentMethod = 'EFECTIVO' | 'YAPE/PLIN' | 'TARJETA' | 'TRANSFERENCIA';

export interface MedicineLot {
  id: string;
  lotNumber: string;
  expiryDate: string; // YYYY-MM-DD
  quantity: number;
  purchasePrice: number;
  purchaseCode?: string;
}

export interface Medicine {
  id: string; // e.g. M001401
  digemidCode: string;
  barcode: string;
  name: string;
  laboratory: string;
  description: string; // Acción terapéutica
  initialStock: number;
  stock: number; // Existencia actual en unidades base
  unitMeasure: UnitMeasure;
  active: boolean;
  imageUrl: string;
  purchasePrice: number; // Precio Compra unitario
  unitPrice: number; // Precio Unidad
  blisterPrice: number; // Precio Blíster
  unitsPerBlister: number; // Unidades por Blíster
  boxPrice: number; // Precio Caja
  unitsPerBox: number; // Unidades por Caja
  discountPercent: number; // Descuento %
  lots: MedicineLot[];
}

export interface Supplier {
  id: string;
  ruc: string;
  businessName: string; // Razón Social
  phone: string;
  address: string;
}

export interface Client {
  id: string;
  docNumber: string; // DNI (8) o RUC (11)
  name: string;
  phone: string;
  address: string;
}

export interface SaleItem {
  id: string;
  medicineId: string;
  medicineName: string;
  modality: SaleModality;
  unitMeasureLabel: string;
  quantity: number; // cantidad en modalidad seleccionada
  unitsDeducted: number; // unidades base descontadas de stock
  discountPercent: number;
  unitPrice: number; // precio por modalidad antes o con descuento
  unitCost: number; // costo unitario base al momento de la venta
  subtotal: number;
}

export interface Sale {
  id: string;
  correlative: string; // e.g. B5827
  receiptType: ReceiptType;
  date: string; // YYYY-MM-DD
  timestamp: string; // ISO
  paymentMethod: PaymentMethod;
  clientDoc: string;
  clientName: string;
  comment: string;
  items: SaleItem[];
  total: number;
  amountPaid: number;
  change: number;
  userId: string;
  username: string;
  status: 'COMPLETADA' | 'ANULADA';
  voidReason?: string;
}

export interface PurchaseItem {
  id: string;
  medicineId: string;
  medicineName: string;
  lotNumber: string;
  expiryDate: string; // YYYY-MM-DD
  quantity: number;
  purchasePrice: number;
  subtotal: number;
}

export interface Purchase {
  id: string;
  code: string; // e.g. C00005
  supplierId: string;
  supplierRuc: string;
  supplierName: string;
  receiptType: 'FACTURA' | 'BOLETA';
  receiptNumber: string;
  date: string; // YYYY-MM-DD
  items: PurchaseItem[];
  total: number;
  userId: string;
  username: string;
  updatedAt?: string;
}

export interface PettyCashExpense {
  id: string;
  date: string; // YYYY-MM-DD
  timestamp: string;
  concept: string;
  category: 'SERVICIOS' | 'SUMINISTROS' | 'TRANSPORTE' | 'OTROS';
  amount: number;
  username: string;
}

export interface CashSession {
  isOpen: boolean;
  openedAt: string;
  openedBy: string;
  openingBalance: number;
  closedAt?: string;
  closedBy?: string;
}

export interface KardexMovement {
  id: string;
  date: string;
  timestamp: string;
  medicineId: string;
  medicineName: string;
  type: 'ENTRADA' | 'SALIDA' | 'AJUSTE_ANULACION' | 'AJUSTE_COMPRA';
  referenceCode: string;
  quantity: number; // positive or negative delta
  balanceAfter: number;
  note: string;
  username: string;
}

export interface BoticaConfig {
  boticaName: string;
  ruc: string;
  address: string;
  phone: string;
  logoDataUrl: string;
  expiryAlertDays: number; // default 90
  nextBoletaNumber: number; // starts 5827
  nextFacturaNumber: number;
  nextNotaVentaNumber: number;
  nextPurchaseNumber: number;
  nextMedicineNumber: number;
}

export interface BoticaState {
  config: BoticaConfig;
  users: UserAccount[];
  medicines: Medicine[];
  suppliers: Supplier[];
  clients: Client[];
  sales: Sale[];
  purchases: Purchase[];
  expenses: PettyCashExpense[];
  cashSession: CashSession;
  kardexMovements: KardexMovement[];
}

export type ModuleKey =
  | 'dashboard'
  | 'medicamentos'
  | 'compras'
  | 'kardex'
  | 'ventas'
  | 'reporte_compras'
  | 'reporte_cajas'
  | 'reporte_ventas'
  | 'reporte_ventas_usuario'
  | 'reporte_utilidad'
  | 'proveedores'
  | 'clientes'
  | 'configuraciones';
