'use client';

interface OptionalSelectProps {
  label: string;
  value: string;
  options: { id: string; label: string }[];
  onChange: (value: string) => void;
}

/** Selector que nunca bloquea: un dato sin indicar es mejor que uno inventado por un valor por defecto. */
export function OptionalSelect({ label, value, options, onChange }: OptionalSelectProps) {
  return (
    <label className="flex flex-col gap-1.5 text-sm font-semibold text-neutral-black-80">
      {label}
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="min-h-11 w-full rounded-lg border border-neutral-black-20 bg-white px-3 text-sm font-normal focus:outline-none focus:ring-2 focus:ring-primary-red/30"
      >
        <option value="">Sin indicar</option>
        {options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
      </select>
    </label>
  );
}
