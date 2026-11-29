import React, { useState } from 'react';
import { Eye, EyeOff, HelpCircle, LogIn, ShieldCheck, X } from 'lucide-react';
import { LOGIN_PHARMACY_VISUAL } from '../data/seedData';
import { BoticaConfig, UserAccount } from '../types';
import { BoticaLogo } from './BoticaLogo';

interface LoginScreenProps {
  config: BoticaConfig;
  users: UserAccount[];
  onLogin: (user: UserAccount) => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({ config, users, onLogin }) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [showHelp, setShowHelp] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const cleanUser = username.trim().toUpperCase();
    if (!cleanUser || !password) {
      setError('Ingrese su usuario y contraseña para continuar.');
      return;
    }

    const found = users.find(
      (u) => u.username.toUpperCase() === cleanUser && u.password === password
    );

    if (!found) {
      setError('Usuario o contraseña incorrectos.');
      return;
    }

    if (!found.active) {
      setError('Esta cuenta se encuentra desactivada. Contacte al administrador.');
      return;
    }

    onLogin(found);
  };

  const fillDemoUser = (u: string, p: string) => {
    setUsername(u);
    setPassword(p);
    setError('');
    setShowHelp(false);
  };

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4 md:p-8">
      <div className="w-full max-w-5xl bg-white border border-slate-200 rounded-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 shadow-sm">
        {/* Left Visual Column */}
        <div className="lg:col-span-6 relative min-h-[240px] lg:min-h-[580px] bg-pink-900 flex flex-col justify-between p-8 text-white">
          <img
            src={LOGIN_PHARMACY_VISUAL}
            alt="Interior de farmacia moderna"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-900/90 via-pink-950/60 to-pink-950/40" />

          <div className="relative z-10 flex items-center gap-3">
            <BoticaLogo boticaName={config.boticaName} logoDataUrl={config.logoDataUrl} size="md" />
            <div>
              <span className="text-lg font-bold tracking-tight block">{config.boticaName}</span>
              <span className="text-xs text-pink-200">Gestión Farmacéutica y POS · Perú</span>
            </div>
          </div>

          <div className="relative z-10 space-y-3 mt-12">
            <h2 className="text-2xl md:text-3xl font-bold leading-tight text-balance">
              Control integral de inventario, lotes DIGEMID y ventas en soles.
            </h2>
            <p className="text-sm text-slate-200 leading-relaxed max-w-md">
              Punto de venta ágil por unidad, blíster y caja, alertas de vencimiento a {config.expiryAlertDays} días, Kardex valorizado y auditoría financiera.
            </p>
            <div className="pt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-pink-200">
              <span>RUC {config.ruc}</span>
              <span aria-hidden="true">·</span>
              <span>Moneda S/ (PEN)</span>
            </div>
          </div>
        </div>

        {/* Right Login Form Column */}
        <div className="lg:col-span-6 p-8 md:p-12 flex flex-col justify-center">
          <div className="flex items-start justify-between gap-4 mb-8">
            <div>
              <p className="text-xs font-semibold tracking-wider text-emerald-700 mb-1">
                BIENVENIDO
              </p>
              <h1 className="text-3xl font-extrabold text-slate-900 tracking-tight">
                {config.boticaName}
              </h1>
              <p className="text-sm text-slate-500 mt-1">
                Inicie sesión con su cuenta de personal autorizado.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowHelp(true)}
              aria-label="Ayuda de inicio de sesión"
              title="Ayuda y credenciales de acceso"
              className="h-10 w-10 rounded-xl border border-slate-200 text-slate-600 hover:text-pink-700 hover:border-pink-300 hover:bg-pink-50 flex items-center justify-center transition-colors shrink-0"
            >
              <HelpCircle className="w-5 h-5" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label htmlFor="login-username" className="block text-sm font-medium text-slate-700 mb-1.5">
                Usuario
              </label>
              <input
                id="login-username"
                type="text"
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Ej. ADMIN o VENDEDOR"
                className="w-full h-11 px-3.5 rounded-lg border border-slate-300 bg-white text-slate-900 font-medium placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-pink-500 focus:border-pink-500"
              />
            </div>

            <div>
              <label htmlFor="login-password" className="block text-sm font-medium text-slate-700 mb-1.5">
                Contraseña
              </label>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Ingrese su contraseña"
                  className="w-full h-11 pl-3.5 pr-11 rounded-lg border border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-pink-500 focus:border-pink-500"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 h-8 w-8 rounded-md text-slate-500 hover:text-slate-800 hover:bg-slate-100 flex items-center justify-center"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>

              <label className="mt-2.5 inline-flex items-center gap-2 text-sm text-slate-600 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={showPassword}
                  onChange={(e) => setShowPassword(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-pink-600 focus:ring-pink-500"
                />
                <span>Mostrar contraseña</span>
              </label>
            </div>

            {error && (
              <div
                role="alert"
                className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700 font-medium"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              className="w-full h-11 rounded-lg bg-pink-600 hover:bg-pink-700 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <LogIn className="w-4 h-4" />
              <span>Ingresar</span>
            </button>
          </form>

          <div className="mt-8 pt-6 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              Roles: Administrador y Vendedor
            </span>
            <button
              type="button"
              onClick={() => setShowHelp(true)}
              className="text-pink-700 hover:underline font-medium"
            >
              Ver accesos de prueba
            </button>
          </div>
        </div>
      </div>

      {showHelp && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="login-help-title"
        >
          <div className="w-full max-w-md bg-white rounded-xl border border-slate-200 p-6 shadow-lg">
            <div className="flex items-center justify-between mb-4">
              <h2 id="login-help-title" className="text-lg font-bold text-slate-900">
                Ayuda y Credenciales de Acceso
              </h2>
              <button
                type="button"
                onClick={() => setShowHelp(false)}
                aria-label="Cerrar ayuda"
                className="h-8 w-8 rounded-lg text-slate-500 hover:bg-slate-100 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-sm text-slate-600 mb-4">
              Seleccione un perfil de prueba para autocompletar el acceso o ingrese manualmente las credenciales registradas en Configuraciones.
            </p>
            <div className="space-y-3">
              <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50 flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-bold text-slate-900">Administrador (Acceso total)</p>
                  <p className="text-xs text-slate-600 font-mono mt-0.5">Usuario: ADMIN · Clave: 1234</p>
                </div>
                <button
                  type="button"
                  onClick={() => fillDemoUser('ADMIN', '1234')}
                  className="px-3 py-1.5 rounded-lg bg-pink-600 hover:bg-pink-700 text-white text-xs font-semibold whitespace-nowrap shrink-0"
                >
                  Usar ADMIN
                </button>
              </div>
              <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50 flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-bold text-slate-900">Vendedor / Cajero</p>
                  <p className="text-xs text-slate-600 font-mono mt-0.5">Usuario: VENDEDOR · Clave: 1234</p>
                  <p className="text-xs text-slate-500 mt-0.5">POS, consultas básicas y clientes.</p>
                </div>
                <button
                  type="button"
                  onClick={() => fillDemoUser('VENDEDOR', '1234')}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold whitespace-nowrap shrink-0"
                >
                  Usar VENDEDOR
                </button>
              </div>
            </div>
            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setShowHelp(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 text-sm font-medium hover:bg-slate-50"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
