"use client";

import { useEffect, useMemo, useState } from 'react';
import { Loader2, ShieldAlert, WifiOff } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { SettingField } from '@/components/admin/settings/SettingField';
import { DeliveryExamples } from '@/components/admin/settings/DeliveryExamples';
import { ReviewChangesModal } from '@/components/admin/settings/ReviewChangesModal';
import { useAdminSettings } from '@/hooks/admin/useAdminSettings';
import { useKitchensStatus } from '@/hooks/kitchen/useKitchensStatus';
import { AdminService } from '@/services/adminService';
import { BusinessSetting, SettingValue } from '@/types/businessSettings';
import { mergeDraft, problemWith, sameValue, SettingValues, toPayload } from '@/lib/businessSettings';
import { isNetworkError } from '@/utils/httpError';
import { notify } from '@/utils/notify';

const GROUPS: Record<string, { title: string; note: string }> = {
  domicilio: { title: 'Domicilio', note: 'Rige para los pedidos nuevos; los ya hechos conservan su precio. Cámbialo mejor con las cocinas cerradas.' },
  puntos: { title: 'Puntos', note: 'Los puntos que ya tienen los clientes no cambian: esto es para los que ganen desde ahora.' },
  premios: { title: 'Premios', note: 'Los códigos de premio que ya se entregaron siguen igual.' },
  pedidos: { title: 'Alertas de demora', note: 'El reloj de cada pedido en cocina, recepción y domiciliarios.' },
  domiciliarios: { title: 'Domiciliarios', note: 'Al llegar a la meta, su historial lo celebra con confeti. No cambia lo que se les paga.' },
  contacto: { title: 'Contacto', note: 'A dónde escriben los clientes desde el pie de página, sus pedidos y las pantallas de error.' },
};

const HINTS: Record<string, string> = {
  'delivery.baseFare': 'Se suma siempre, antes de contar los kilómetros',
  'delivery.minPrice': 'Nadie paga menos que esto, salvo los que están en la distancia gratis',
  'delivery.surcharge': 'Para festivos o lluvia. Déjalo en $0 cuando pase el día',
  'points.perReferral': 'Es lo que promete la página de Referidos, que se pone al día en unos 5 minutos',
  'points.receptionDailyLimit': 'Lo que pase de aquí le pide aprobación a un administrador',
  'prizes.pointsRequired': 'Si lo subes, quien ya estaba cerca del combo queda más lejos',
  'contact.whatsapp': 'Escríbelo sin el 57. Pruébalo después de guardar',
};

/** Nombres de quienes hicieron los últimos cambios */
function useEditorNames(settings: BusinessSetting[] | null) {
  const { user } = useAuth();
  const [names, setNames] = useState<Record<string, string>>({});
  const ids = [...new Set(settings?.map((s) => s.updatedBy).filter((id): id is string => !!id))].sort().join(',');

  useEffect(() => {
    if (!user || !ids) return;
    let cancelled = false;
    (async () => {
      const token = await user.getIdToken();
      const found = await Promise.all(ids.split(',').map(async (id) => {
        const name = await AdminService.getUserById(token, id).then(({ body }) => body?.name, () => undefined);
        return [id, name] as const;
      }));
      if (!cancelled) setNames(Object.fromEntries(found.filter(([, name]) => name)) as Record<string, string>);
    })().catch(() => {}); // sin nombres solo se ve la fecha
    return () => { cancelled = true; };
  }, [user, ids]);

  return names;
}

const Notice = ({ children, offline = false }: { children: React.ReactNode; offline?: boolean }) => {
  const Icon = offline ? WifiOff : ShieldAlert;
  return (
    <div role={offline ? 'status' : undefined} className="flex gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
      <Icon size={18} className="mt-0.5 shrink-0" />
      <div className="space-y-1">{children}</div>
    </div>
  );
};

/** Valores del negocio para administradores: se editan aquí, se revisan y se guardan en la API todos juntos */
export default function AdminConfiguracionPage() {
  const { settings, source, unsupported, error, fetchNow, save } = useAdminSettings();
  const { statuses } = useKitchensStatus();
  const names = useEditorNames(settings);
  const [draft, setDraft] = useState<SettingValues>({});
  const [reviewing, setReviewing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const changes = Object.keys(draft).length;
  const online = source === 'api';

  useEffect(() => {
    if (changes === 0) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [changes]);

  const values = useMemo(() => mergeDraft(settings ?? [], draft), [settings, draft]);
  const groups = useMemo(() => {
    const order = [...Object.keys(GROUPS), ...(settings ?? []).map((s) => s.group)];
    return [...new Set(order)]
      .map((key) => ({ key, items: (settings ?? []).filter((s) => s.group === key) }))
      .filter(({ items }) => items.length > 0);
  }, [settings]);

  if (error) return <p role="alert" className="py-16 text-center text-sm text-red-600">{error}</p>;
  if (!settings) return <div className="flex justify-center py-16 text-neutral-black-50"><Loader2 className="animate-spin" /></div>;

  const problems = Object.fromEntries(settings.map((s) => [s.id, problemWith(s, values[s.id], values)]));
  const blocked = settings.some(({ id }) => problems[id] !== null);

  const change = (setting: BusinessSetting, value: SettingValue | null) => {
    setDraft((previous) => {
      const next = { ...previous, [setting.id]: value };
      if (sameValue(value, setting.value)) delete next[setting.id];
      return next;
    });
  };

  // Se vuelve a leer la API antes de mostrar el resumen: otro administrador pudo cambiar algo mientras tanto
  const review = async () => {
    setBusy(true);
    try {
      const fresh = await fetchNow();
      const pending = Object.fromEntries(Object.entries(draft).filter(([id, value]) => {
        const current = fresh.find((s) => s.id === id);
        return current && !sameValue(value, current.value);
      }));
      setDraft(pending);
      setSaveError(null);
      if (Object.keys(pending).length === 0) notify.info('No queda nada por guardar', 'La API ya tiene esos valores.');
      else setReviewing(true);
    } catch (e) {
      notify.error('No hay conexión con la API', isNetworkError(e) ? 'Tus cambios siguen aquí. Intenta de nuevo en un momento.' : (e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const confirm = async () => {
    setBusy(true);
    setSaveError(null);
    try {
      await save(toPayload(settings, draft));
      setDraft({});
      setReviewing(false);
      notify.success('Configuración guardada', 'Los valores nuevos ya están vigentes.');
    } catch (e) {
      setSaveError(isNetworkError(e)
        ? 'Se cortó la conexión y no sabemos si alcanzó a guardar. Cierra este aviso y vuelve a revisar: verás lo que quedó.'
        : (e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-4">
      <div>
        <h1 className="text-lg font-bold text-neutral-black-80">Configuración del negocio</h1>
        <p className="text-sm text-neutral-black-50">Valores que usan la web y los pedidos. Nada cambia hasta que lo revises y lo guardes.</p>
      </div>

      {online ? (
        <Notice>
          <p className="font-bold">Son datos delicados</p>
          <p>Lo que guardes aquí cambia de inmediato lo que pagan los clientes y los puntos que ganan, sin publicar nada más.</p>
        </Notice>
      ) : (
        <Notice offline>
          <p className="font-bold">{unsupported ? 'La API todavía no tiene esta configuración' : 'Sin conexión con la API'}</p>
          <p>
            {source === 'saved' ? 'Ves los últimos valores que se consultaron en este equipo.' : 'Ves los valores iniciales.'}
            {' '}Puedes probar cambios y ver los ejemplos, pero para guardar hace falta la API.
          </p>
        </Notice>
      )}

      {groups.map(({ key, items }) => (
        <section key={key} aria-labelledby={`grupo-${key}`} className="rounded-3xl border border-neutral-black-10 bg-white p-4 space-y-3">
          <div>
            <h2 id={`grupo-${key}`} className="text-base font-bold text-neutral-black-80 first-letter:uppercase">{GROUPS[key]?.title ?? key}</h2>
            {GROUPS[key] && <p className="text-xs text-neutral-black-50">{GROUPS[key].note}</p>}
          </div>
          {key === 'domicilio' && <DeliveryExamples settings={settings} draft={draft} />}
          <div className="grid gap-2 sm:grid-cols-2 -mx-1">
            {items.map((setting) => (
              <div key={setting.id} className={setting.type === 'productIds' ? 'sm:col-span-2' : undefined}>
                <SettingField
                  setting={setting}
                  value={values[setting.id]}
                  onChange={(value) => change(setting, value)}
                  problem={problems[setting.id]}
                  hint={HINTS[setting.id]}
                  changedBy={setting.updatedBy ? names[setting.updatedBy] : undefined}
                />
              </div>
            ))}
          </div>
        </section>
      ))}

      {changes > 0 && (
        <div className="sticky bottom-28 md:bottom-4 z-20 flex flex-wrap items-center justify-between gap-2 rounded-3xl border border-neutral-black-20 bg-white p-3 shadow-lg">
          <p role="status" className="px-1 text-sm font-semibold text-neutral-black-80">
            {changes === 1 ? '1 cambio sin guardar' : `${changes} cambios sin guardar`}
          </p>
          <div className="flex gap-2">
            <Button variant="ghost" size="sm" onClick={() => setDraft({})} disabled={busy}>Descartar</Button>
            <Button size="sm" onClick={review} disabled={!online || blocked || busy} loading={busy && !reviewing}>Revisar cambios</Button>
          </div>
        </div>
      )}

      <ReviewChangesModal
        open={reviewing}
        onOpenChange={setReviewing}
        settings={settings}
        draft={draft}
        kitchensOpen={statuses.some((s) => s.open)}
        saving={busy}
        error={saveError}
        onConfirm={confirm}
      />
    </div>
  );
}
