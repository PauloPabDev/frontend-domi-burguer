// De dónde llega cada pedido y por qué se anula. Los valores los valida la API: cambiarlos aquí y allá.
import { CAMPAIGN_CLICK_PARAM } from '@/types/notifications';

const KEY = 'attribution';
// la ventana habitual de atribución de un clic en redes
const WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
const UTM = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'] as const;

export type Attribution = Partial<Record<(typeof UTM)[number] | 'push_campaign' | 'referrer' | 'contacto', string>>;

export const CONTACT_CHANNELS = [
  { id: 'whatsapp', label: 'WhatsApp' },
  { id: 'llamada', label: 'Llamada' },
  { id: 'instagram', label: 'Instagram' },
  { id: 'local', label: 'En el local' },
  { id: 'otro', label: 'Otro' },
];

export const CANCEL_REASONS = [
  { id: 'cliente', label: 'El cliente se arrepintió' },
  { id: 'demora', label: 'Demora' },
  { id: 'agotado', label: 'Producto agotado' },
  { id: 'error', label: 'Error o pedido duplicado' },
  { id: 'no_contesta', label: 'No contestó o dirección mala' },
  { id: 'otro', label: 'Otro' },
];

export function getAttribution(): Attribution | undefined {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    return stored && Date.now() - stored.at < WINDOW_MS ? stored.touch : undefined;
  } catch {
    return undefined;
  }
}

/** Se llama al abrir la web, antes de que otros quiten parámetros de la URL. */
export function captureAttribution(): void {
  try {
    const params = new URLSearchParams(window.location.search);
    const touch: Attribution = {};
    for (const key of UTM) {
      const value = params.get(key);
      if (value) touch[key] = value.slice(0, 100);
    }
    const push = params.get(CAMPAIGN_CLICK_PARAM);
    if (push) touch.push_campaign = push.slice(0, 100);
    const isCampaign = Object.keys(touch).length > 0;
    const host = document.referrer && new URL(document.referrer).hostname;
    if (host && host !== window.location.hostname) touch.referrer = host.slice(0, 100);
    // volver desde Google sin UTM no debe tapar la campaña que trajo a la persona
    if (!Object.keys(touch).length || (!isCampaign && getAttribution())) return;
    localStorage.setItem(KEY, JSON.stringify({ touch, at: Date.now() }));
  } catch {
    // sin almacenamiento o con un referrer raro: se pierde la medición, nunca la venta
  }
}
