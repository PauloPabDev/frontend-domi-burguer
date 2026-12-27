'use client';

import { useEffect, useRef, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useProducts } from '@/contexts/ProductsContext';
import { WorkerOrder, WorkerKitchen } from '@/types/worker';
import { DeliveryAddress, OrderItem } from '@/types/orders';
import { Location } from '@/types/locations';
import { Product } from '@/types/product';
import { ClientService } from '@/services/clientService';
import { LocationService } from '@/services/locationService';
import { UserService } from '@/services/userService';
import type { Details } from '@/lib/offlineBoard';

type CourierInfo = NonNullable<WorkerOrder['courier']>;
type ClientInfo = NonNullable<WorkerOrder['client']>;
type UserInfo = NonNullable<WorkerOrder['user']>;

function resolveItemNames(
  items: OrderItem[],
  productMap: Map<string, Product>,
): OrderItem[] {
  return items.map((item) => {
    const product = productMap.get(item.id);

    const resolvedComplements = item.complements?.map((c): OrderItem => {
      const comp = productMap.get(c.id);
      return {
        ...comp,
        ...c,
      }
    });


    return {
      ...product,
      ...item,
      complements: resolvedComplements || []
    };
  });
}

/** Último resultado de cada orden y con qué datos se armó, para devolver el mismo objeto si nada cambió */
type EnrichmentCache = WeakMap<WorkerOrder, { inputs: unknown[]; result: WorkerOrder }>;

//agrupa la información de las órdenes con la información de cocinas, productos, repartidores, clientes y direcciones etc
function applyEnrichment(
  orders: WorkerOrder[],
  kitchens: WorkerKitchen[],
  productMap: Map<string, Product>,
  courierCache: Map<string, CourierInfo>,
  clientCache: Map<string, ClientInfo>,
  userCache: Map<string, UserInfo>,
  locCache: Map<string, DeliveryAddress>,
  locationObjCache: Map<string, Location>,
  savedOrders: Map<string, WorkerOrder>,
  resultCache: EnrichmentCache,
): WorkerOrder[] {
  return orders.map((order) => {
    console.log("name order productos ", order.orderItems.map(item => item.name).join(', '));
    // Al volver el internet, los datos guardados se siguen viendo mientras la API manda los de ahora
    const saved = savedOrders.get(order.id);
    const samePlace = saved?.locationId === order.locationId ? saved : undefined;
    const kitchen =
      order.kitchen ??
      (order.kitchenId ? kitchens.find((k) => k.id === order.kitchenId) ?? undefined : undefined);
    const courier =
      order.courier ?? (order.courierId ? courierCache.get(order.courierId) : undefined)
      ?? (saved?.courierId === order.courierId ? saved?.courier : undefined);
    const client =
      order.client ?? (order.clientId ? clientCache.get(order.clientId) : undefined)
      ?? (saved?.clientId === order.clientId ? saved?.client : undefined);
    const user =
      order.user ?? (order.userId ? userCache.get(order.userId) : undefined)
      ?? (saved?.userId === order.userId ? saved?.user : undefined);
    const deliveryAddress =
      order.deliveryAddress ?? (order.locationId ? locCache.get(order.locationId) : undefined) ?? samePlace?.deliveryAddress;
    const location =
      order.location ?? (order.locationId ? locationObjCache.get(order.locationId) : undefined) ?? samePlace?.location;

    // Sin esto, cada evento del socket creaba de nuevo TODAS las órdenes y se repintaban todas las cards
    const inputs = [kitchen, courier, client, user, deliveryAddress, location, productMap];
    const cached = resultCache.get(order);
    if (cached && cached.inputs.every((value, i) => value === inputs[i])) return cached.result;

    const orderItems = productMap.size > 0 ? resolveItemNames(order.orderItems, productMap) : order.orderItems;

    if (
      kitchen === order.kitchen &&
      courier === order.courier &&
      client === order.client &&
      user === order.user &&
      deliveryAddress === order.deliveryAddress &&
      location === order.location &&
      orderItems === order.orderItems
    ) {
      console.log('No changes for order:', order.id);
      return order;
    }

    const result: WorkerOrder = {
      ...order,
      orderItems,
      ...(kitchen && { kitchen: { id: kitchen.id, name: kitchen.name } }),
      ...(courier && { courier }),
      ...(client && { client }),
      ...(user && { user }),
      ...(deliveryAddress && { deliveryAddress }),
      ...(location && { location }),
    };
    resultCache.set(order, { inputs, result });
    return result;
  });
}

// Sólo reemplaza el estado si alguna referencia cambió para evitar re-renders infinitos
function setIfChanged(
  prev: WorkerOrder[],
  next: WorkerOrder[],
): WorkerOrder[] {
  if (prev.length === next.length && next.every((o, i) => o === prev[i])) return prev;
  return next;
}

export function useEnrichedOrders(
  orders: WorkerOrder[],
  kitchens: WorkerKitchen[] = [],
  /** 'saved' si las órdenes salieron del equipo y no del servidor */
  boardSource: 'server' | 'saved' = 'server',
  /** Recibe lo que se trae de la API, para guardarlo en el equipo. Debe ser estable. */
  onDetails?: (details: Details) => void,
): WorkerOrder[] {
  const { user } = useAuth();
  const { products } = useProducts();
  const [enriched, setEnriched] = useState<WorkerOrder[]>(orders);

  const courierCache = useRef<Map<string, CourierInfo>>(new Map());
  const clientCache = useRef<Map<string, ClientInfo>>(new Map());
  const userCache = useRef<Map<string, UserInfo>>(new Map());
  const locCache = useRef<Map<string, DeliveryAddress>>(new Map());
  const locationObjCache = useRef<Map<string, Location>>(new Map());
  const resultCache = useRef<EnrichmentCache>(new WeakMap());
  const inFlight = useRef<Set<string>>(new Set());
  // Órdenes que se mostraron desde el equipo, sin internet: traen los datos ya completos
  const savedOrders = useRef<Map<string, WorkerOrder>>(new Map());

  // Guardamos kitchens en un ref para no meterlo en el dep array:
  // el valor por defecto `[]` crea una nueva referencia en cada render,
  // lo que causaría un loop infinito si estuviera en deps.
  const kitchensRef = useRef<WorkerKitchen[]>(kitchens);
  kitchensRef.current = kitchens;

  // Lo último que llegó: los datos pueden contestar cuando ya hay otras órdenes u otro catálogo
  const latest = useRef({ orders, products });
  latest.current = { orders, products };
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  useEffect(() => {
    // Comparación por referencia: si ningún elemento cambió, no actualizamos estado
    const refresh = () => {
      const next = applyEnrichment(
        latest.current.orders,
        kitchensRef.current,
        latest.current.products,
        courierCache.current,
        clientCache.current,
        userCache.current,
        locCache.current,
        locationObjCache.current,
        savedOrders.current,
        resultCache.current,
      );
      setEnriched((prev) => setIfChanged(prev, next));
    };

    if (boardSource === 'saved') savedOrders.current = new Map(orders.map((o) => [o.id, o]));
    refresh();

    if (!user) return;

    const missingCouriers = new Set<string>();
    const missingClients = new Set<string>();
    const missingUsers = new Set<string>();
    const missingLocations = new Set<string>();

    for (const order of orders) {
      if (order.courierId && !order.courier && !courierCache.current.has(order.courierId) && !inFlight.current.has(`courier:${order.courierId}`)) {
        missingCouriers.add(order.courierId);
      }
      if (order.clientId && !order.client && !clientCache.current.has(order.clientId) && !inFlight.current.has(`client:${order.clientId}`)) {
        missingClients.add(order.clientId);
      }
      if (order.userId && !order.user && !userCache.current.has(order.userId) && !inFlight.current.has(`user:${order.userId}`)) {
        missingUsers.add(order.userId);
      }
      if (order.locationId && (!order.deliveryAddress || !order.location) && !locCache.current.has(order.locationId) && !inFlight.current.has(`location:${order.locationId}`)) {
        missingLocations.add(order.locationId);
      }
    }

    if (missingCouriers.size === 0 && missingClients.size === 0 && missingUsers.size === 0 && missingLocations.size === 0) return;

    const fetchAll = async () => {
      let token: string;
      try {
        token = await user.getIdToken();
      } catch {
        return; // sin internet: se vuelven a pedir cuando lleguen las órdenes
      }
      const promises: Promise<void>[] = [];
      const fetched: Required<Details> = { clients: {}, users: {}, couriers: {}, locations: {} };

      for (const id of missingCouriers) {
        inFlight.current.add(`courier:${id}`);
        promises.push(
          UserService.getUserById(id, token)
            .then(({ body }) => {
              const courier = { id: body.id, name: body.name, photoURL: body.photoUrl };
              courierCache.current.set(id, courier);
              fetched.couriers[id] = courier;
            })
            .catch(() => { })
            .finally(() => inFlight.current.delete(`courier:${id}`)),
        );
      }

      for (const id of missingClients) {
        inFlight.current.add(`client:${id}`);
        promises.push(
          ClientService.getById(id, token)
            .then(({ body }) => {
              const client = { name: body.name, phone: body.phone, email: body.email, photoURL: body.photoUrl };
              clientCache.current.set(id, client);
              fetched.clients[id] = client;
            })
            .catch(() => { })
            .finally(() => inFlight.current.delete(`client:${id}`)),
        );
      }

      for (const id of missingUsers) {
        inFlight.current.add(`user:${id}`);
        promises.push(
          UserService.getUserById(id, token)
            .then(({ body }) => {
              const orderUser = { name: body.name, phone: body.phone || undefined, email: body.email, photoURL: body.photoUrl };
              userCache.current.set(id, orderUser);
              fetched.users[id] = orderUser;
            })
            .catch(() => { })
            .finally(() => inFlight.current.delete(`user:${id}`)),
        );
      }

      for (const id of missingLocations) {
        inFlight.current.add(`location:${id}`);
        promises.push(
          LocationService.getByIdAuthenticated(id, token)
            .then(({ body }) => {
              locCache.current.set(id, {
                name: body.name,
                address: body.address,
                city: body.city,
                country: body.country,
                floor: body.floor || undefined,
                coordinates: body.coordinates,
                deliveryPrice: 0,
                comment: body.comment || undefined,
              });
              locationObjCache.current.set(id, body);
              fetched.locations[id] = body;
            })
            .catch(() => { })
            .finally(() => inFlight.current.delete(`location:${id}`)),
        );
      }

      await Promise.allSettled(promises);
      onDetails?.(fetched);

      // Aunque entretanto haya llegado otra orden: ese otro pase no volvió a pedir estos datos
      if (mounted.current) refresh();
    };

    fetchAll();
  }, [orders, user, products, boardSource, onDetails]); // kitchens se lee via kitchensRef para evitar el loop

  return enriched;
}
