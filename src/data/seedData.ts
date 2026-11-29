import { BoticaState, Medicine } from '../types';
import { addDaysISO, formatDateISO } from '../utils/pharmacyLogic';

export const LABORATORIES = [
  'Genfar',
  'Medifarma',
  'Farmindustria',
  'Portugal',
  'Bayer',
  'Teva',
  'Abbott',
  'Pfizer',
  'Bagó',
  'Sanofi',
  'Hersil',
  'Albis',
];

export const LOGIN_PHARMACY_VISUAL = '/src/assets/images/pharmacy_login_visual_1795904912792.jpg';

export function createSeedState(): BoticaState {
  const today = formatDateISO();
  const threeDaysAgo = addDaysISO(today, -3);

  const medicines: Medicine[] = [];

  return {
    config: {
      boticaName: "Botica Q'ori Farma",
      ruc: '20604589123',
      address: 'Av. Javier Prado Este 1450, San Isidro, Lima',
      phone: '(01) 445-8920',
      logoDataUrl: '',
      expiryAlertDays: 90,
      nextBoletaNumber: 1,
      nextFacturaNumber: 1,
      nextNotaVentaNumber: 1,
      nextPurchaseNumber: 1,
      nextMedicineNumber: 1,
    },
    users: [
      {
        id: 'usr-admin',
        username: 'ADMIN',
        password: '1234',
        fullName: "Botica Q'ori Farma",
        role: 'ADMIN',
        active: true,
        createdAt: threeDaysAgo,
      },
      {
        id: 'usr-vendedor',
        username: 'VENDEDOR',
        password: '1234',
        fullName: 'Lucía Paredes Rojas',
        role: 'VENDEDOR',
        active: true,
        createdAt: threeDaysAgo,
      },
    ],
    medicines,
    suppliers: [
      {
        id: 'sup-1',
        ruc: '20100047218',
        businessName: 'QUÍMICA SUIZA S.A.',
        phone: '(01) 211-4000',
        address: 'Av. República de Panamá 2577, La Victoria, Lima',
      },
      {
        id: 'sup-2',
        ruc: '20100070970',
        businessName: 'DROGUERÍA MEDIFARMA S.A.',
        phone: '(01) 332-6200',
        address: 'Jr. Ecuador 787, Lima',
      },
      {
        id: 'sup-3',
        ruc: '20504789211',
        businessName: 'ALFARO DISTRIBUIDORA FARMACÉUTICA S.A.C.',
        phone: '(01) 471-8890',
        address: 'Av. Argentina 2150, Callao',
      },
    ],
    clients: [
      {
        id: 'cli-1',
        docNumber: '45891234',
        name: 'MARÍA ELENA TORRES QUISPE',
        phone: '987654321',
        address: 'Av. Arequipa 1120, Lince, Lima',
      },
      {
        id: 'cli-2',
        docNumber: '72341908',
        name: 'JOSÉ LUIS HUAMÁN CÁCERES',
        phone: '991234567',
        address: 'Jr. Los Pinos 340, Surco, Lima',
      },
      {
        id: 'cli-3',
        docNumber: '20512348901',
        name: 'CLÍNICA SAN GABRIEL S.A.C.',
        phone: '(01) 614-2200',
        address: 'Av. La Marina 2955, San Miguel, Lima',
      },
    ],
    purchases: [],
    sales: [],
    expenses: [],
    cashSession: {
      isOpen: true,
      openedAt: `${today}T08:00:00.000Z`,
      openedBy: 'ADMIN',
      openingBalance: 0,
    },
    kardexMovements: [],
  };
}
