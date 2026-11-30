import { createSeedState } from '../data/seedData';
import { BoticaState } from '../types';

const STORAGE_KEY = 'boticapro_erp_state_v1';
const SESSION_USER_KEY = 'boticapro_active_user_id_v1';
const CATALOG_CLEARED_KEY = 'qori_catalog_cleared_v1';

export function readLocalBackup(): BoticaState | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const state = JSON.parse(raw) as BoticaState;
    return state?.config && Array.isArray(state.medicines) ? state : null;
  } catch {
    return null;
  }
}

export function loadBoticaState(): BoticaState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const seed = createSeedState();
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
      window.localStorage.setItem(CATALOG_CLEARED_KEY, '1');
      return seed;
    }
    const parsed = JSON.parse(raw) as BoticaState;
    if (!parsed || !parsed.config || !Array.isArray(parsed.medicines)) {
      const seed = createSeedState();
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
      window.localStorage.setItem(CATALOG_CLEARED_KEY, '1');
      return seed;
    }
    let migrated = false;
    if (!window.localStorage.getItem(CATALOG_CLEARED_KEY)) {
      parsed.medicines = [];
      parsed.purchases = [];
      parsed.sales = [];
      parsed.kardexMovements = [];
      parsed.config.nextMedicineNumber = 1;
      parsed.config.nextPurchaseNumber = 1;
      parsed.config.nextBoletaNumber = 1;
      parsed.config.nextFacturaNumber = 1;
      parsed.config.nextNotaVentaNumber = 1;
      window.localStorage.setItem(CATALOG_CLEARED_KEY, '1');
      migrated = true;
    }
    if (parsed.config.boticaName === 'BoticaPro') {
      parsed.config.boticaName = "Botica Q'ori Farma";
      migrated = true;
    }
    if (parsed.config.ruc === '20604589123') {
      parsed.config.ruc = '10742925566';
      migrated = true;
    }
    if (parsed.config.address === 'Av. Javier Prado Este 1450, San Isidro, Lima') {
      parsed.config.address = 'Psje. perfil de cristo cuadra 1 s/n';
      migrated = true;
    }
    if (Array.isArray(parsed.users)) {
      const users = parsed.users.filter((user) => user.id !== 'usr-vendedor');
      if (users.length !== parsed.users.length) {
        parsed.users = users;
        migrated = true;
      }
      for (const user of parsed.users) {
        if (user.id === 'usr-admin' && user.fullName === 'Q.F. Carlos Mendoza') {
          user.fullName = "Botica Q'ori Farma";
          migrated = true;
        }
      }
    }
    if (migrated) {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(parsed));
    }
    return parsed;
  } catch {
    return createSeedState();
  }
}

export function saveBoticaState(state: BoticaState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function resetBoticaState(): BoticaState {
  const seed = createSeedState();
  saveBoticaState(seed);
  return seed;
}

export function loadActiveUserId(): string | null {
  try {
    return window.localStorage.getItem(SESSION_USER_KEY);
  } catch {
    return null;
  }
}

export function saveActiveUserId(userId: string | null): void {
  try {
    if (userId) {
      window.localStorage.setItem(SESSION_USER_KEY, userId);
    } else {
      window.localStorage.removeItem(SESSION_USER_KEY);
    }
  } catch {
    // Ignore
  }
}
