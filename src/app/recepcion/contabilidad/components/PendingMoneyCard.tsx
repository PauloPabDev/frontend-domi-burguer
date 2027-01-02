import { CheckCircle2, Hourglass } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { PendingAmount, PendingMoney } from '../pendingMoney';
import { formatCOP } from '../utils';

const ordersText = (count: number) => `${count} pedido${count !== 1 ? 's' : ''}`;

function PendingRow({ label, hint, amount }: { label: string; hint: string; amount: PendingAmount }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <p className="text-sm font-semibold text-neutral-black-80">{label}</p>
        <p className="text-xs text-neutral-600">{hint}</p>
      </div>
      <div className="shrink-0 text-right">
        <p className="text-sm font-bold text-neutral-black-80">{formatCOP(amount.total)}</p>
        <p className="text-xs text-neutral-600">{ordersText(amount.count)}</p>
      </div>
    </div>
  );
}

/** Plata de los pedidos de la lista que falta por aprobar o por facturar */
export function PendingMoneyCard({ pending }: { pending: PendingMoney }) {
  const done = pending.count === 0;
  const Icon = done ? CheckCircle2 : Hourglass;

  return (
    <section
      aria-label="Plata que falta por aprobar o facturar"
      className={cn('rounded-2xl border bg-white p-4', done ? 'border-neutral-black-20' : 'border-amber-300')}
    >
      <div className="flex items-center gap-3">
        <div className={cn('w-9 h-9 rounded-full flex items-center justify-center shrink-0', done ? 'bg-emerald-100' : 'bg-amber-100')}>
          <Icon size={18} className={done ? 'text-emerald-600' : 'text-amber-700'} aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <p className="text-xs text-neutral-600">Falta por aprobar o facturar</p>
          <p className="text-xl font-bold text-neutral-black-80 leading-tight">{formatCOP(pending.total)}</p>
        </div>
        <p className="ml-auto shrink-0 self-start text-xs text-neutral-600">
          {done ? 'Todo al día' : ordersText(pending.count)}
        </p>
      </div>

      {!done && (
        <div className="mt-3 space-y-2.5 border-t border-neutral-black-10 pt-3">
          <PendingRow label="Pago sin aprobar" hint="Recepción no ha confirmado el pago" amount={pending.unapproved} />
          <PendingRow label="Pagado, sin facturar" hint="Solo falta marcarlo como facturado" amount={pending.uninvoiced} />
          {pending.invoicedUnapproved.count > 0 && (
            <p className="text-xs text-neutral-600">
              De lo que falta por aprobar, {formatCOP(pending.invoicedUnapproved.total)} ya está facturado y también
              aparece en Ventas totales.
            </p>
          )}
        </div>
      )}
    </section>
  );
}
