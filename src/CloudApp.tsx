import { useEffect, useRef, useState } from 'react';
import App from './App';
import { LoginScreen } from './components/LoginScreen';
import { createSeedState } from './data/seedData';
import {
  CloudError, cloudOperation, cloudSignIn, cloudSignOut, hasCloudSession,
} from './utils/cloud';
import type { CloudSnapshot } from './utils/cloud';
import { readLocalBackup } from './utils/storage';

export default function CloudApp() {
  const [snapshot, setSnapshot] = useState<CloudSnapshot | null>(null);
  const [loading, setLoading] = useState(hasCloudSession);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const locked = useRef(false);
  const generation = useRef(0);

  const logout = () => {
    generation.current++;
    setSnapshot(null);
    void cloudSignOut();
  };

  const refresh = async () => {
    const started = generation.current;
    const next = await cloudOperation('load');
    if (started === generation.current) setSnapshot(next);
  };

  const showError = (failure: unknown) => {
    setError(failure instanceof Error ? failure.message : 'No se pudo conectar con Supabase.');
    if (failure instanceof CloudError && failure.status === 401) logout();
  };

  useEffect(() => {
    if (!hasCloudSession()) return;
    refresh().catch(showError).finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!snapshot) return;
    const update = async () => {
      if (locked.current || document.hidden) return;
      locked.current = true;
      try { await refresh(); }
      catch (error) { showError(error); }
      finally { locked.current = false; }
    };
    const timer = window.setInterval(update, 15000);
    return () => window.clearInterval(timer);
  }, [Boolean(snapshot)]);

  const run = async <T,>(action: string, payload?: unknown): Promise<T> => {
    if (locked.current) {
      const failure = new Error('Espera a que termine la sincronización.');
      setError(failure.message);
      throw failure;
    }
    locked.current = true;
    setBusy(true);
    setError('');
    const started = generation.current;
    try {
      const next = await cloudOperation<T>(action, payload, snapshot?.revision);
      if (started === generation.current) setSnapshot(next);
      return next.result;
    } catch (error) {
      if (error instanceof CloudError && error.status === 409) await refresh().catch(showError);
      showError(error);
      throw error;
    } finally {
      locked.current = false;
      setBusy(false);
    }
  };

  if (loading) return <p className="p-6" role="status">Conectando con Supabase…</p>;
  if (!snapshot) return <>
    {error && <p role="alert" className="bg-red-50 p-3 text-center text-red-800">{error}</p>}
    <LoginScreen users={[]} onLogin={() => undefined}
      onCloudLogin={async (username, password) => {
        setError('');
        await cloudSignIn(username, password);
        try { await refresh(); }
        catch (error) {
          await cloudSignOut();
          throw error;
        }
      }}
    />
  </>;

  if (!snapshot.state) {
    const backup = readLocalBackup();
    const initialize = (importBackup: boolean) => {
      if (importBackup && !backup) return;
      if (!importBackup && backup && !window.confirm('Hay datos guardados en este navegador. ¿Crear la botica sin importarlos?')) return;
      const state = importBackup ? backup! : { ...createSeedState(), clients: [], suppliers: [] };
      const { users: _users, ...data } = state;
      void run('initialize', data).catch(() => undefined);
    };
    return <main className="mx-auto max-w-lg space-y-5 p-6">
      <h1 className="text-2xl font-bold">Preparar Q’ori Farma en Supabase</h1>
      {error && <p role="alert" className="text-red-800">{error}</p>}
      {snapshot.currentUser.role === 'ADMIN' ? <>
        <p>{backup ? 'Encontré datos guardados en este navegador. Puedes importar ese inventario y su historial una sola vez. Las cuentas se crean en Configuraciones.' : 'Todavía no hay datos en Supabase. Si ya usabas Q’ori Farma, abre la app en el mismo navegador y dirección donde guardaste los datos para importarlos.'}</p>
        {backup && <button disabled={busy} className="block rounded-lg bg-pink-700 px-4 py-2 text-white" onClick={() => initialize(true)}>Importar datos de este navegador</button>}
        <button disabled={busy} className="block rounded-lg border px-4 py-2" onClick={() => initialize(false)}>Crear botica vacía</button>
      </> : <p>La cuenta administradora debe preparar la botica antes de operar.</p>}
      <button onClick={logout} disabled={busy} className="block text-sm underline">Cerrar sesión</button>
    </main>;
  }

  return <App cloud={{ state: snapshot.state, currentUser: snapshot.currentUser, run, logout, busy, error, dismissError: () => setError('') }} />;
}
