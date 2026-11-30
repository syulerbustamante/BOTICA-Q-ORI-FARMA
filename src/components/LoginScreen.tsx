import React, { useState } from 'react';
import { Eye, EyeOff, HelpCircle, LogIn, X } from 'lucide-react';
import { UserAccount } from '../types';

interface LoginScreenProps {
  users: UserAccount[];
  onLogin: (user: UserAccount) => void;
  onCloudLogin?: (username: string, password: string) => Promise<void>;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({ users, onLogin, onCloudLogin }) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [showHelp, setShowHelp] = useState(false);
  const [pending, setPending] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pending) return;
    setError('');
    const cleanUser = username.trim().toUpperCase();
    if (!cleanUser || !password) {
      setError('Ingrese su usuario y contraseña para continuar.');
      return;
    }

    if (onCloudLogin) {
      setPending(true);
      try {
        await onCloudLogin(username, password);
      } catch (error) {
        setError(error instanceof Error ? error.message : 'No se pudo acceder a la botica.');
      } finally {
        setPending(false);
      }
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
    <div className="grid min-h-dvh place-items-center bg-slate-100 bg-[radial-gradient(ellipse_at_top,#fce7f3,transparent_58%)] px-4 py-8 sm:px-6">
      <main className="w-full max-w-sm rounded-[2rem] border border-white bg-white/95 px-6 py-8 shadow-xl shadow-slate-900/5 sm:px-9 sm:py-10">
        <h1 className="mb-8 text-center text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl">
          Q'ORI FARMA
        </h1>

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label htmlFor="login-username" className="mb-1.5 block text-sm font-medium text-slate-700">{onCloudLogin ? 'Usuario o correo' : 'Usuario'}</label>
            <input
              id="login-username"
              type="text"
              autoComplete="username"
              autoCapitalize="none"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Ingresa tu usuario"
              className="h-12 w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 text-base text-slate-950 placeholder:text-slate-500 focus-visible:border-pink-500 focus-visible:outline-2 focus-visible:outline-pink-500"
            />
          </div>
          <div>
            <label htmlFor="login-password" className="mb-1.5 block text-sm font-medium text-slate-700">Contraseña</label>
            <div className="relative">
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"

                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Ingresa tu contraseña"
                className="h-12 w-full rounded-2xl border border-slate-200 bg-slate-50 pl-4 pr-12 text-base text-slate-950 placeholder:text-slate-500 focus-visible:border-pink-500 focus-visible:outline-2 focus-visible:outline-pink-500"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                className="absolute inset-y-0 right-1 grid w-11 place-items-center rounded-xl text-slate-600 hover:text-slate-950 focus-visible:outline-2 focus-visible:outline-pink-600"
              >
                {showPassword ? <EyeOff aria-hidden="true" className="size-4" /> : <Eye aria-hidden="true" className="size-4" />}
              </button>
            </div>
          </div>
          {error && (
            <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm font-medium text-red-800">{error}</p>
          )}

          <button
            type="submit"
            disabled={pending}
            className="flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-pink-600 text-sm font-semibold text-white transition-colors hover:bg-pink-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pink-600"
          >
            <LogIn aria-hidden="true" className="size-4" />
            {pending ? 'Conectando…' : 'Ingresar'}
          </button>
        </form>
        {!onCloudLogin && <button
          type="button"
          onClick={() => setShowHelp(true)}
          className="mx-auto mt-4 flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-pink-600"
        >
          <HelpCircle aria-hidden="true" className="size-4" />
          Ayuda de acceso
        </button>}
      </main>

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
                  <p className="text-sm font-bold text-slate-900">Administrador</p>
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
