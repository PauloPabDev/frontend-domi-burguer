import { Phone } from 'lucide-react';
import { HighlightedText } from '@/components/ui/HighlightedText';
import { nationalPhone, type TextRange } from '@/lib/orderSearch';
import { cn } from '@/lib/utils';

// "3000004417" se muestra "300 000 4417": cada dígito se corre por los espacios que tiene antes
const shown = (digit: number) => digit + (digit >= 3 ? 1 : 0) + (digit >= 6 ? 1 : 0);

/** El teléfono no se ve en la card: aparece solo cuando fue lo que coincidió con la búsqueda */
export function MatchedPhone({ phone, ranges, className }: { phone: string; ranges: TextRange[]; className?: string }) {
  const digits = nationalPhone(phone);
  const text = [digits.slice(0, 3), digits.slice(3, 6), digits.slice(6)].filter(Boolean).join(' ');
  return (
    <p className={cn('flex items-center gap-1 text-xs font-semibold tabular-nums text-neutral-black-80', className)}>
      <Phone size={12} className="shrink-0" aria-hidden="true" />
      <span>
        <HighlightedText text={text} ranges={ranges.map(([a, b]) => [shown(a), shown(b - 1) + 1] as const)} />
      </span>
    </p>
  );
}
