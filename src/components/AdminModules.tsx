import React, { useRef, useState } from 'react';
import {
  Building2,
  Download,
  Edit3,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  Upload,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { BoticaConfig, BoticaState, Client, Supplier, UserAccount, UserRole } from '../types';
import { formatDateISO } from '../utils/pharmacyLogic';

interface SuppliersViewProps {
  suppliers: Supplier[];
  onSaveSupplier: (sup: Supplier) => void;
  onDeleteSupplier: (id: string) => void;
}

export const SuppliersView: React.FC<SuppliersViewProps> = ({
  suppliers,
  onSaveSupplier,
  onDeleteSupplier,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [ruc, setRuc] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [notice, setNotice] = useState('');

  const resetForm = () => {
    setEditingId(null);
    setRuc('');
    setBusinessName('');
    setPhone('');
    setAddress('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ruc.trim() || !businessName.trim()) {
      setNotice('RUC y Razón Social son obligatorios.');
      return;
    }
    onSaveSupplier({
      id: editingId || `sup-${Date.now()}`,
      ruc: ruc.trim(),
      businessName: businessName.trim().toUpperCase(),
      phone: phone.trim(),
      address: address.trim(),
    });
    setNotice(editingId ? 'Proveedor actualizado.' : 'Proveedor registrado.');
    resetForm();
  };

  return (
    <div className="max-w-[1280px] mx-auto px-4 md:px-6 py-5 space-y-5">
      <div className="flex items-center gap-2">
        <Building2 className="w-5 h-5 text-pink-700" />
        <h1 className="text-xl font-bold text-slate-900">Registro de Proveedor</h1>
      </div>

      {notice && (
        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800 flex justify-between">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice('')}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <form onSubmit={handleSubmit} className="bg-white border border-slate-200 rounded-xl p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
        <div className="lg:col-span-2">
          <label htmlFor="sup-ruc" className="block text-xs font-medium text-slate-600 mb-1">
            RUC (11 dígitos)
          </label>
          <input
            id="sup-ruc"
            type="text"
            value={ruc}
            onChange={(e) => setRuc(e.target.value)}
            placeholder="201000..."
            className="w-full h-9 px-3 rounded-lg border border-slate-300 font-mono text-xs"
          />
        </div>
        <div className="lg:col-span-4">
          <label htmlFor="sup-name" className="block text-xs font-medium text-slate-600 mb-1">
            Razón Social
          </label>
          <input
            id="sup-name"
            type="text"
            value={businessName}
            onChange={(e) => setBusinessName(e.target.value)}
            className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs"
          />
        </div>
        <div className="lg:col-span-2">
          <label htmlFor="sup-phone" className="block text-xs font-medium text-slate-600 mb-1">
            Teléfono
          </label>
          <input
            id="sup-phone"
            type="text"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs"
          />
        </div>
        <div className="lg:col-span-4">
          <label htmlFor="sup-addr" className="block text-xs font-medium text-slate-600 mb-1">
            Dirección
          </label>
          <input
            id="sup-addr"
            type="text"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs"
          />
        </div>
        <div className="sm:col-span-2 lg:col-span-12 flex justify-end gap-2 pt-1">
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              Cancelar Edición
            </button>
          )}
          <button
            type="submit"
            className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{editingId ? 'Guardar Cambios' : 'Registrar Proveedor'}</span>
          </button>
        </div>
      </form>

      <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
        <table className="w-full text-xs text-left border-collapse">
          <thead className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600">
            <tr>
              <th className="py-3 px-4">RUC</th>
              <th className="py-3 px-4">Razón Social</th>
              <th className="py-3 px-4">Teléfono</th>
              <th className="py-3 px-4">Dirección</th>
              <th className="py-3 px-4 text-center">Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {suppliers.map((s) => (
              <tr key={s.id} className="hover:bg-slate-50">
                <td className="py-2.5 px-4 font-mono font-semibold">{s.ruc}</td>
                <td className="py-2.5 px-4 font-medium text-slate-900">{s.businessName}</td>
                <td className="py-2.5 px-4">{s.phone}</td>
                <td className="py-2.5 px-4 text-slate-600">{s.address}</td>
                <td className="py-2.5 px-4 text-center">
                  <div className="inline-flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(s.id);
                        setRuc(s.ruc);
                        setBusinessName(s.businessName);
                        setPhone(s.phone);
                        setAddress(s.address);
                      }}
                      aria-label={`Editar ${s.businessName}`}
                      className="p-1.5 rounded bg-slate-100 hover:bg-pink-100 text-slate-700 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteSupplier(s.id)}
                      aria-label={`Eliminar ${s.businessName}`}
                      className="p-1.5 rounded bg-red-50 hover:bg-red-100 text-red-700 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

interface ClientsViewProps {
  clients: Client[];
  onSaveClient: (cli: Client) => void;
  onDeleteClient: (id: string) => void;
}

export const ClientsView: React.FC<ClientsViewProps> = ({
  clients,
  onSaveClient,
  onDeleteClient,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [docNumber, setDocNumber] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [notice, setNotice] = useState('');

  const resetForm = () => {
    setEditingId(null);
    setDocNumber('');
    setName('');
    setPhone('');
    setAddress('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!docNumber.trim() || !name.trim()) {
      setNotice('DNI/RUC y Nombres son obligatorios.');
      return;
    }
    onSaveClient({
      id: editingId || `cli-${Date.now()}`,
      docNumber: docNumber.trim(),
      name: name.trim().toUpperCase(),
      phone: phone.trim(),
      address: address.trim(),
    });
    setNotice(editingId ? 'Cliente actualizado.' : 'Cliente registrado.');
    resetForm();
  };

  return (
    <div className="max-w-[1280px] mx-auto px-4 md:px-6 py-5 space-y-5">
      <div className="flex items-center gap-2">
        <Users className="w-5 h-5 text-pink-700" />
        <h1 className="text-xl font-bold text-slate-900">Registro de Clientes</h1>
      </div>

      {notice && (
        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800 flex justify-between">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice('')}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <form onSubmit={handleSubmit} className="bg-white border border-slate-200 rounded-xl p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
        <div className="lg:col-span-2">
          <label htmlFor="cli-doc" className="block text-xs font-medium text-slate-600 mb-1">
            DNI / RUC
          </label>
          <input
            id="cli-doc"
            type="text"
            value={docNumber}
            onChange={(e) => setDocNumber(e.target.value)}
            placeholder="8 u 11 dígitos"
            className="w-full h-9 px-3 rounded-lg border border-slate-300 font-mono text-xs"
          />
        </div>
        <div className="lg:col-span-4">
          <label htmlFor="cli-name" className="block text-xs font-medium text-slate-600 mb-1">
            Nombres / Razón Social
          </label>
          <input
            id="cli-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs"
          />
        </div>
        <div className="lg:col-span-2">
          <label htmlFor="cli-phone" className="block text-xs font-medium text-slate-600 mb-1">
            Teléfono
          </label>
          <input
            id="cli-phone"
            type="text"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs"
          />
        </div>
        <div className="lg:col-span-4">
          <label htmlFor="cli-addr" className="block text-xs font-medium text-slate-600 mb-1">
            Dirección
          </label>
          <input
            id="cli-addr"
            type="text"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs"
          />
        </div>
        <div className="sm:col-span-2 lg:col-span-12 flex justify-end gap-2 pt-1">
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              Cancelar Edición
            </button>
          )}
          <button
            type="submit"
            className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{editingId ? 'Guardar Cambios' : 'Registrar Cliente'}</span>
          </button>
        </div>
      </form>

      <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
        <table className="w-full text-xs text-left border-collapse">
          <thead className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600">
            <tr>
              <th className="py-3 px-4">DNI / RUC</th>
              <th className="py-3 px-4">Nombres / Razón Social</th>
              <th className="py-3 px-4">Teléfono</th>
              <th className="py-3 px-4">Dirección</th>
              <th className="py-3 px-4 text-center">Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {clients.map((c) => (
              <tr key={c.id} className="hover:bg-slate-50">
                <td className="py-2.5 px-4 font-mono font-semibold">{c.docNumber}</td>
                <td className="py-2.5 px-4 font-medium text-slate-900">{c.name}</td>
                <td className="py-2.5 px-4">{c.phone}</td>
                <td className="py-2.5 px-4 text-slate-600">{c.address}</td>
                <td className="py-2.5 px-4 text-center">
                  <div className="inline-flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(c.id);
                        setDocNumber(c.docNumber);
                        setName(c.name);
                        setPhone(c.phone);
                        setAddress(c.address);
                      }}
                      aria-label={`Editar ${c.name}`}
                      className="p-1.5 rounded bg-slate-100 hover:bg-pink-100 text-slate-700 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteClient(c.id)}
                      aria-label={`Eliminar ${c.name}`}
                      className="p-1.5 rounded bg-red-50 hover:bg-red-100 text-red-700 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

interface SettingsViewProps {
  state: BoticaState;
  currentUser: UserAccount;
  onUpdateConfig: (cfg: BoticaConfig) => void;
  onSaveUser: (user: UserAccount) => void;
  onDeleteUser: (id: string) => void;
  onImportStateJSON: (newState: BoticaState) => void;
  onResetFactoryData: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  state,
  currentUser,
  onUpdateConfig,
  onSaveUser,
  onDeleteUser,
  onImportStateJSON,
  onResetFactoryData,
}) => {
  const [cfg, setCfg] = useState<BoticaConfig>(state.config);
  const [newUsername, setNewUsername] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newFullName, setNewFullName] = useState('');
  const [newRole, setNewRole] = useState<UserRole>('VENDEDOR');
  const [notice, setNotice] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);

  const jsonInputRef = useRef<HTMLInputElement>(null);

  const handleSaveConfig = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateConfig({
      ...cfg,
      boticaName: cfg.boticaName.trim() || "Botica Q'ori Farma",
      expiryAlertDays: Math.max(1, Number(cfg.expiryAlertDays) || 90),
    });
    setNotice('Configuración de la botica y parámetros de vencimiento guardados.');
  };

  const handleCreateUser = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUsername.trim() || !newPassword.trim() || !newFullName.trim()) return;
    onSaveUser({
      id: `usr-${Date.now()}`,
      username: newUsername.trim().toUpperCase(),
      password: newPassword.trim(),
      fullName: newFullName.trim(),
      role: newRole,
      active: true,
      createdAt: formatDateISO(),
    });
    setNewUsername('');
    setNewPassword('');
    setNewFullName('');
    setNotice('Nuevo usuario creado correctamente.');
  };

  const handleDownloadBackup = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `respaldo_${state.config.boticaName.toLowerCase().replace(/\s+/g, '_')}_${formatDateISO()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as BoticaState;
        if (!parsed.config || !Array.isArray(parsed.medicines)) {
          setNotice("El archivo JSON no tiene una estructura válida de Botica Q'ori Farma.");
          return;
        }
        onImportStateJSON(parsed);
        setCfg(parsed.config);
        setNotice('Respaldo JSON restaurado correctamente.');
      } catch {
        setNotice('Error al leer el archivo JSON de respaldo.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="max-w-[1280px] mx-auto px-4 md:px-6 py-5 space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Configuraciones del Sistema</h1>
        <p className="text-xs text-slate-500">
          Personalización de botica, parámetros de alertas, gestión de usuarios y respaldo JSON.
        </p>
      </div>

      {notice && (
        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800 flex justify-between">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice('')}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Botica Info & Expiry Parameter */}
      <form onSubmit={handleSaveConfig} className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <h2 className="text-sm font-bold text-slate-900">Datos de la Botica y Parámetros de Alerta</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div>
            <label htmlFor="cfg-name" className="block text-xs font-medium text-slate-600 mb-1">
              Nombre de la Botica (ej. FarmaExpress)
            </label>
            <input
              id="cfg-name"
              type="text"
              value={cfg.boticaName}
              onChange={(e) => setCfg({ ...cfg, boticaName: e.target.value })}
              className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs font-semibold"
            />
          </div>
          <div>
            <label htmlFor="cfg-ruc" className="block text-xs font-medium text-slate-600 mb-1">
              RUC
            </label>
            <input
              id="cfg-ruc"
              type="text"
              value={cfg.ruc}
              onChange={(e) => setCfg({ ...cfg, ruc: e.target.value })}
              className="w-full h-9 px-3 rounded-lg border border-slate-300 font-mono text-xs"
            />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="cfg-addr" className="block text-xs font-medium text-slate-600 mb-1">
              Dirección
            </label>
            <input
              id="cfg-addr"
              type="text"
              value={cfg.address}
              onChange={(e) => setCfg({ ...cfg, address: e.target.value })}
              className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs"
            />
          </div>
          <div>
            <label htmlFor="cfg-days" className="block text-xs font-medium text-slate-600 mb-1">
              Alerta Vencimiento (días)
            </label>
            <input
              id="cfg-days"
              type="number"
              min="1"
              max="365"
              value={cfg.expiryAlertDays}
              onChange={(e) => setCfg({ ...cfg, expiryAlertDays: Number(e.target.value) || 90 })}
              className="w-full h-9 px-3 rounded-lg border border-slate-300 font-mono text-xs"
            />
          </div>
        </div>
        <div className="flex justify-end">
          <button
            type="submit"
            className="px-4 py-2 rounded-lg bg-pink-600 hover:bg-pink-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>Guardar Configuración</span>
          </button>
        </div>
      </form>

      {/* Users Management */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <h2 className="text-sm font-bold text-slate-900">Gestión de Usuarios del Sistema</h2>
        <form onSubmit={handleCreateUser} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
          <div>
            <label htmlFor="usr-user" className="block text-xs font-medium text-slate-600 mb-1">
              Usuario
            </label>
            <input
              id="usr-user"
              type="text"
              value={newUsername}
              onChange={(e) => setNewUsername(e.target.value)}
              placeholder="Ej. CAJA2"
              className="w-full h-9 px-3 rounded-lg border border-slate-300 font-mono text-xs uppercase"
            />
          </div>
          <div>
            <label htmlFor="usr-pass" className="block text-xs font-medium text-slate-600 mb-1">
              Contraseña
            </label>
            <input
              id="usr-pass"
              type="text"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Clave"
              className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs"
            />
          </div>
          <div>
            <label htmlFor="usr-full" className="block text-xs font-medium text-slate-600 mb-1">
              Nombre Completo
            </label>
            <input
              id="usr-full"
              type="text"
              value={newFullName}
              onChange={(e) => setNewFullName(e.target.value)}
              className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs"
            />
          </div>
          <div>
            <label htmlFor="usr-role" className="block text-xs font-medium text-slate-600 mb-1">
              Rol
            </label>
            <select
              id="usr-role"
              value={newRole}
              onChange={(e) => setNewRole(e.target.value as UserRole)}
              className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold"
            >
              <option value="VENDEDOR">VENDEDOR / CAJERO</option>
              <option value="ADMIN">ADMINISTRADOR</option>
            </select>
          </div>
          <button
            type="submit"
            className="h-9 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <UserPlus className="w-4 h-4" />
            <span>Crear Usuario</span>
          </button>
        </form>

        <div className="border border-slate-200 rounded-lg overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse">
            <thead className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600">
              <tr>
                <th className="py-2.5 px-4">Usuario</th>
                <th className="py-2.5 px-4">Nombre Completo</th>
                <th className="py-2.5 px-4">Rol</th>
                <th className="py-2.5 px-4">Estado</th>
                <th className="py-2.5 px-4 text-center">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {state.users.map((u) => (
                <tr key={u.id}>
                  <td className="py-2.5 px-4 font-mono font-bold">{u.username}</td>
                  <td className="py-2.5 px-4">{u.fullName}</td>
                  <td className="py-2.5 px-4 font-semibold">{u.role}</td>
                  <td className="py-2.5 px-4">
                    <span
                      className={`inline-block px-2 py-0.5 rounded border text-[11px] font-semibold ${
                        u.active
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                          : 'bg-slate-100 border-slate-300 text-slate-600'
                      }`}
                    >
                      {u.active ? 'Activo' : 'Inactivo'}
                    </span>
                  </td>
                  <td className="py-2.5 px-4 text-center">
                    <div className="inline-flex gap-2">
                      <button
                        type="button"
                        disabled={u.id === currentUser.id}
                        onClick={() => onSaveUser({ ...u, active: !u.active })}
                        className="px-2.5 py-1 rounded border border-slate-300 text-xs font-medium disabled:opacity-40 cursor-pointer"
                      >
                        {u.active ? 'Desactivar' : 'Activar'}
                      </button>
                      <button
                        type="button"
                        disabled={u.id === currentUser.id}
                        onClick={() => onDeleteUser(u.id)}
                        aria-label={`Eliminar usuario ${u.username}`}
                        className="p-1.5 rounded bg-red-50 text-red-700 disabled:opacity-40 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* JSON Backup & Restore */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
        <h2 className="text-sm font-bold text-slate-900">Respaldo y Reinicio de Datos (JSON)</h2>
        <p className="text-xs text-slate-500">
          Exporte una copia de seguridad completa en formato JSON, restaure un archivo previo o restablezca los datos de demostración iniciales.
        </p>
        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button
            type="button"
            onClick={handleDownloadBackup}
            className="px-4 py-2 rounded-lg border border-pink-300 bg-pink-50 hover:bg-pink-100 text-pink-900 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Respaldar Datos (JSON)</span>
          </button>

          <input
            ref={jsonInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleImportBackup}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => jsonInputRef.current?.click()}
            className="px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            <span>Restaurar Respaldo JSON</span>
          </button>

          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="ml-auto px-4 py-2 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-800 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Reiniciar Datos de Fábrica</span>
            </button>
          ) : (
            <div className="ml-auto flex items-center gap-2">
              <span className="text-xs font-semibold text-red-700">¿Confirmar reinicio total?</span>
              <button
                type="button"
                onClick={() => {
                  onResetFactoryData();
                  setConfirmReset(false);
                  setNotice('Datos restablecidos a la demostración inicial.');
                }}
                className="px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-bold cursor-pointer"
              >
                Sí, Reiniciar
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold cursor-pointer"
              >
                Cancelar
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
