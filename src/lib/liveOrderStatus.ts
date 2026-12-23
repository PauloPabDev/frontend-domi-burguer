// Lo que ve el cliente de su pedido en vivo: nombre del estado, qué significa, en qué paso va y cómo
// se ve. Es la misma voz para la tarjeta de Mis pedidos, el detalle y los avisos de arriba en pantalla,
// así todo dice lo mismo. Nunca muestra datos internos (domiciliario, cocina, ids).

export type LiveTone = "red" | "mikado" | "green" | "gray";
export type LiveIcon = "receipt" | "flame" | "pause" | "bag" | "moto" | "pin" | "check" | "x";

export interface LiveStatusInfo {
    /** Nombre del estado tal como lo ve el cliente */
    title: string;
    /** Una frase: qué pasa y qué sigue */
    message: string;
    /** Paso en la línea Recibido → Entregado (0 a 4); -1 si el pedido no sigue (cancelado, devuelto) */
    step: number;
    tone: LiveTone;
    icon: LiveIcon;
    /** Ya no va a cambiar: no hace falta escuchar en vivo */
    finished: boolean;
}

export const LIVE_STEPS = ["Recibido", "En cocina", "Listo", "En camino", "Entregado"] as const;

const RECEIVED: LiveStatusInfo = {
    title: "Pedido recibido",
    message: "Ya lo tenemos. La cocina lo revisa y lo confirma en un momento.",
    step: 0, tone: "red", icon: "receipt", finished: false,
};
const IN_KITCHEN: LiveStatusInfo = {
    title: "En cocina",
    message: "La cocina confirmó tu pedido y ya lo está preparando.",
    step: 1, tone: "red", icon: "flame", finished: false,
};
const DELIVERED: LiveStatusInfo = {
    title: "Entregado",
    message: "¡Buen provecho! Gracias por pedir en Domi Burguer.",
    step: 4, tone: "green", icon: "check", finished: true,
};
const CANCELLED: LiveStatusInfo = {
    title: "Pedido cancelado",
    message: "Si tienes dudas, escríbenos por WhatsApp y lo revisamos.",
    step: -1, tone: "gray", icon: "x", finished: true,
};

// Incluye estados que el backend tiene aunque el tipo OrderStatus del frontend aún no los nombre
const LIVE_STATUS: Record<string, LiveStatusInfo> = {
    pending_payment: {
        title: "Verificando tu pago",
        message: "Estamos confirmando tu transferencia. Apenas llegue, pasa a la cocina.",
        step: 0, tone: "mikado", icon: "receipt", finished: false,
    },
    pending_confirmation: RECEIVED,
    fresh: RECEIVED,
    confirmed: IN_KITCHEN,
    preparing: IN_KITCHEN,
    on_hold: {
        title: "En espera",
        message: "Lo pausamos un momento. Si necesitamos algo, te escribimos.",
        step: 1, tone: "mikado", icon: "pause", finished: false,
    },
    ready_for_pickup: {
        title: "Listo y empacado",
        message: "Está empacado y espera a su domiciliario.",
        step: 2, tone: "red", icon: "bag", finished: false,
    },
    dispatched: {
        title: "En camino",
        message: "El domiciliario ya salió hacia tu dirección.",
        step: 3, tone: "red", icon: "moto", finished: false,
    },
    at_destination: {
        title: "Llegó tu domiciliario",
        message: "Está en tu dirección. Ten listo el pago si es en efectivo.",
        step: 3, tone: "red", icon: "pin", finished: false,
    },
    delivered: DELIVERED,
    invoiced: DELIVERED,
    cancelled: CANCELLED,
    rejected: CANCELLED,
    failed: CANCELLED,
    returned: {
        title: "Devuelto",
        message: "Tu pedido fue devuelto. Te contamos por WhatsApp cómo va el reembolso.",
        step: -1, tone: "gray", icon: "x", finished: true,
    },
    refunded: {
        title: "Reembolsado",
        message: "Te devolvimos el pago de este pedido.",
        step: -1, tone: "gray", icon: "x", finished: true,
    },
    deleted: {
        title: "Pedido no disponible",
        message: "Este pedido ya no está disponible. Si tienes dudas, escríbenos por WhatsApp.",
        step: -1, tone: "gray", icon: "x", finished: true,
    },
};

const UNKNOWN: LiveStatusInfo = {
    title: "Estamos en eso",
    message: "Tu pedido está en proceso. Si necesitas algo, escríbenos por WhatsApp.",
    step: 0, tone: "red", icon: "receipt", finished: false,
};

export const getLiveStatus = (status: string): LiveStatusInfo => LIVE_STATUS[status] ?? UNKNOWN;

/** Cuánto se llena la barra: medio paso adelante mientras está en curso, para que se note que avanza */
export const progressPercent = (step: number): number => {
    if (step < 0) return 0;
    if (step >= LIVE_STEPS.length - 1) return 100;
    return Math.round(((step + 0.5) / (LIVE_STEPS.length - 1)) * 100);
};

const BOGOTA_OFFSET_MS = -5 * 60 * 60 * 1000;
const BUSINESS_DAY_SHIFT_MS = 4 * 60 * 60 * 1000;

/**
 * Noche de operación en Bogotá, igual que la API: lo pedido antes de las 4 a. m. cuenta para el día
 * anterior. Devuelve AAAA-MM-DD.
 */
export const businessDay = (date: Date): string =>
    new Date(date.getTime() + BOGOTA_OFFSET_MS - BUSINESS_DAY_SHIFT_MS).toISOString().slice(0, 10);

/** El pedido va arriba y en grande: sigue en curso, o es de la noche de hoy aunque ya terminó */
export const isCurrentOrder = (order: { status: string; createdAt: string }, now = new Date()): boolean => {
    if (!getLiveStatus(order.status).finished) return true;
    if (order.status === "deleted") return false;
    const created = new Date(order.createdAt);
    if (Number.isNaN(created.getTime())) return false;
    return businessDay(created) === businessDay(now);
};

/** Separa los pedidos de hoy (más reciente primero) de los anteriores, sin cambiar el orden de estos */
export const splitOrders = <T extends { status: string; createdAt: string }>(orders: T[], now = new Date()) => {
    const current: T[] = [];
    const past: T[] = [];
    for (const order of orders) (isCurrentOrder(order, now) ? current : past).push(order);
    current.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    return { current, past };
};

export interface LiveSnapshot {
    status: string;
    courierAssigned: boolean;
}

export interface LiveNotice {
    title: string;
    body: string;
    tone: LiveTone;
    icon: LiveIcon;
}

/**
 * El aviso que corresponde a un cambio del pedido, o null si no hay nada nuevo para el cliente.
 * Título siempre "Pedido #27 · Estado" y una frase; igual que la tarjeta.
 */
export const noticeFor = (
    previous: LiveSnapshot | undefined,
    next: LiveSnapshot,
    dailyOrderNumber?: number,
    opts: { whileAway?: boolean } = {},
): LiveNotice | null => {
    if (!previous) return null;
    const label = dailyOrderNumber ? `Pedido #${dailyOrderNumber}` : "Tu pedido";
    const before = getLiveStatus(previous.status);
    const after = getLiveStatus(next.status);

    if (before.title !== after.title || before.step !== after.step) {
        if (opts.whileAway) {
            return { title: "Mientras no estabas", body: `${label} pasó a ${after.title}.`, tone: after.tone, icon: after.icon };
        }
        return { title: `${label} · ${after.title}`, body: after.message, tone: after.tone, icon: after.icon };
    }

    if (!previous.courierAssigned && next.courierAssigned && !after.finished && after.step < 3) {
        return {
            title: `${label} · Domiciliario asignado`,
            body: "Ya tiene quién lo lleve. Sale apenas esté listo.",
            tone: "mikado",
            icon: "check",
        };
    }

    return null;
};

export type LiveConnectionView = "live" | "reconnecting" | "offline";

const RECONNECTING_AFTER_MS = 3_000;
const OFFLINE_AFTER_MS = 30_000;

/**
 * Qué dice la señal de conexión. Un corte de menos de 3 s no se muestra para que no parpadee; después de
 * 30 s sin conexión se habla de "Sin conexión" y se ofrece Actualizar.
 */
export const connectionView = (connected: boolean, disconnectedSince: number | null, now: number): LiveConnectionView => {
    if (connected || disconnectedSince === null) return "live";
    const elapsed = now - disconnectedSince;
    if (elapsed < RECONNECTING_AFTER_MS) return "live";
    if (elapsed < OFFLINE_AFTER_MS) return "reconnecting";
    return "offline";
};

/** "hace un momento", "hace 3 min", "hace 1 h" */
export const updatedAgo = (since: number, now: number): string => {
    const minutes = Math.floor((now - since) / 60_000);
    if (minutes < 1) return "hace un momento";
    if (minutes < 60) return `hace ${minutes} min`;
    return `hace ${Math.floor(minutes / 60)} h`;
};
