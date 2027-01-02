import { WorkerOrder } from '@/types/worker';
import { calculatePendingMoney, isDeadOrder, PendingMoney } from './pendingMoney';

export interface ProductStat {
  name: string;
  quantity: number;
  total: number;
  image?: string;
}

export interface CourierStat {
  name: string;
  photoURL?: string;
  orderCount: number;
  totalDelivery: number;
  /** Metros de ruta cocina→cliente de los pedidos facturados (solo ida, tal como los cotizó la API). */
  totalDistance: number;
  cashCollected: number;
  cashOrderCount: number;
  netToHandOver: number;
  digitalDeliveryOwed: number;
  digitalOrderCount: number;
  /** Todos los pedidos asignados al domiciliario, facturados o no (excluye cancelados/eliminados). */
  totalAssignedOrders: number;
  /** Suma del costo de domicilio de todos los pedidos asignados, facturados o no. */
  totalAssignedDelivery: number;
}

export interface KitchenStat {
  name: string;
  orderCount: number;
  total: number;
}

export interface PaymentMethodStat {
  count: number;
  total: number;
}

export interface ContabilidadStats {
  totalSales: number;
  totalInvoiced: number;
  /** Sin contar cancelados, eliminados ni devueltos */
  totalNotInvoiced: number;
  pendingMoney: PendingMoney;
  totalProductsSold: number;
  deliveryCount: number;
  totalDeliveryCost: number;
  totalDeliverySales: number;
  avgOrderValue: number;
  salesByPaymentMethod: Record<string, PaymentMethodStat>;
  productsSold: Record<string, ProductStat>;
  salesByCourier: Record<string, CourierStat>;
  salesByKitchen: Record<string, KitchenStat>;
}

export const calculateStats = (orders: WorkerOrder[]): ContabilidadStats => {
  const active = orders.filter((o) => o.status !== 'cancelled');
  const invoiced = active.filter((o) => o.status === 'invoiced');
  let totalSales = 0;
  let totalProductsSold = 0;
  let deliveryCount = 0;
  let totalDeliveryCost = 0;
  let totalDeliverySales = 0;

  const salesByPaymentMethod: Record<string, PaymentMethodStat> = {};
  const productsSold: Record<string, ProductStat> = {};
  const salesByCourier: Record<string, CourierStat> = {};
  const salesByKitchen: Record<string, KitchenStat> = {};

  const ensureCourierStat = (order: WorkerOrder) => {
    const courierId = order.assignedCourierUserId;
    if (!courierId) return null;
    if (!salesByCourier[courierId]) {
      salesByCourier[courierId] = {
        name: order.courier?.name || 'Desconocido',
        photoURL: order.courier?.photoURL,
        orderCount: 0,
        totalDelivery: 0,
        totalDistance: 0,
        cashCollected: 0,
        cashOrderCount: 0,
        netToHandOver: 0,
        digitalDeliveryOwed: 0,
        digitalOrderCount: 0,
        totalAssignedOrders: 0,
        totalAssignedDelivery: 0,
      };
    }
    return salesByCourier[courierId];
  };

  // Resumen rápido: todos los domicilios asignados, facturados o no (solo se excluyen los cancelados/eliminados).
  active.forEach((order) => {
    const stat = ensureCourierStat(order);
    if (!stat) return;
    stat.totalAssignedOrders++;
    stat.totalAssignedDelivery += order.delivery?.price ?? 0;
  });

  invoiced.forEach((order) => {
    totalSales += order.totalPrice ?? 0;

    const pm = order.paymentMethod ?? 'desconocido';
    if (!salesByPaymentMethod[pm]) salesByPaymentMethod[pm] = { count: 0, total: 0 };
    salesByPaymentMethod[pm].count++;
    salesByPaymentMethod[pm].total += order.totalPrice ?? 0;

    order.orderItems?.forEach((item) => {
      const qty = item.quantity ?? 1;
      totalProductsSold += qty;
      if (!productsSold[item.id]) {
        productsSold[item.id] = { name: item.name ?? '', quantity: 0, total: 0, image: item.image1 };
      }
      productsSold[item.id].quantity += qty;
      productsSold[item.id].total += (item.price ?? 0) * qty;

      item.complements?.forEach((comp) => {
        const cqty = comp.quantity ?? 1;
        totalProductsSold += cqty;
        const key = `comp:${comp.name}`;
        if (!productsSold[key]) {
          productsSold[key] = { name: comp.name ?? '', quantity: 0, total: 0 };
        }
        productsSold[key].quantity += cqty;
        productsSold[key].total += (comp.price ?? 0) * cqty;
      });
    });
    console.log("Order delivery price:", order.delivery.price, "Total price:", order.totalPrice);
    if (order.delivery.price && order.delivery.price > 0) {
      deliveryCount++;
      totalDeliverySales += order.totalPrice ?? 0;
      totalDeliveryCost += order.delivery.price;
    }

    if (order.assignedCourierUserId) {
      const stat = ensureCourierStat(order)!;
      stat.orderCount++;
      stat.totalDelivery += order.delivery.price ?? 0;
      stat.totalDistance += order.delivery.distance ?? 0;
      if ((order.paymentMethod ?? '') === 'cash') {
        stat.cashCollected += order.totalPrice ?? 0;
        stat.cashOrderCount++;
      } else if (order.delivery.price && order.delivery.price > 0) {
        stat.digitalDeliveryOwed += order.delivery.price;
        stat.digitalOrderCount++;
      }
      stat.netToHandOver = stat.cashCollected - stat.totalDelivery;
    }

    if (order.kitchenId && order.kitchen) {
      if (!salesByKitchen[order.kitchenId]) {
        salesByKitchen[order.kitchenId] = { name: order.kitchen.name, orderCount: 0, total: 0 };
      }
      salesByKitchen[order.kitchenId].orderCount++;
      salesByKitchen[order.kitchenId].total += order.totalPrice ?? 0;
    }
  });

  return {
    totalSales,
    totalInvoiced: invoiced.length,
    totalNotInvoiced: orders.filter((o) => !isDeadOrder(o) && o.status !== 'invoiced').length,
    pendingMoney: calculatePendingMoney(orders),
    totalProductsSold,
    deliveryCount,
    totalDeliveryCost,
    totalDeliverySales,
    avgOrderValue: invoiced.length > 0 ? totalSales / invoiced.length : 0,
    salesByPaymentMethod,
    productsSold,
    salesByCourier,
    salesByKitchen,
  };
};
