"use client";

import { exampleDeliveryPrice, mergeDraft, SettingValues } from '@/lib/businessSettings';
import { BusinessSetting } from '@/types/businessSettings';
import { formatMoney } from '@/lib/caja';
import { cn } from '@/lib/utils';

const EXAMPLE_KM = [1, 2, 3, 5, 8];

/** Cuánto pagaría un cliente a varias distancias: ahora y con los cambios sin guardar */
export function DeliveryExamples({ settings, draft }: { settings: BusinessSetting[]; draft: SettingValues }) {
  const now = mergeDraft(settings, {});
  const next = mergeDraft(settings, draft);
  const rows = EXAMPLE_KM.map((km) => ({ km, before: exampleDeliveryPrice(now, km * 1000), after: exampleDeliveryPrice(next, km * 1000) }));
  if (rows.some(({ before }) => before === null)) return null;

  return (
    <div className="rounded-2xl bg-neutral-black-3 p-3">
      <p className="text-xs font-semibold text-neutral-black-60 mb-2">Ejemplos de lo que paga el cliente por el domicilio</p>
      <ul className="grid grid-cols-5 gap-1 text-center tabular-nums">
        {rows.map(({ km, before, after }) => {
          const changed = after !== before;
          return (
            <li key={km} className="min-w-0">
              <p className="text-[11px] text-neutral-black-50">{km} km</p>
              <p className={cn('text-xs sm:text-sm font-bold', changed ? 'text-primary-red' : 'text-neutral-black-80')}>
                {after === null ? '—' : after === 0 ? 'Gratis' : formatMoney(after)}
              </p>
              {changed && (
                <p className="text-[11px] text-neutral-black-50">
                  <span className="sr-only">antes </span><s>{formatMoney(before ?? 0)}</s>
                </p>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
