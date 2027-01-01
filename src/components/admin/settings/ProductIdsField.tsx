"use client";

import { useMemo } from 'react';
import { X } from 'lucide-react';
import { useProducts } from '@/contexts/ProductsContext';
import { FIELD_CLASS } from '@/components/admin/fieldClass';

/** Nombre de un producto o adición para mostrar; el número si el catálogo no ha cargado o ya no existe */
export const useProductName = () => {
  const { products } = useProducts();
  return (id: string) => {
    const product = products.get(id);
    if (!product) return `Producto ${id}`;
    return product.type === 'complement' ? `${product.name} (adición)` : product.name;
  };
};

/** Lista de productos y adiciones: se quitan con la X y se agregan del catálogo */
export function ProductIdsField({ label, value, onChange }: { label: string; value: string[]; onChange: (ids: string[]) => void }) {
  const { products } = useProducts();
  const nameOf = useProductName();
  const available = useMemo(
    () => [...products.values()].filter((p) => p.name && !value.includes(p.id)).sort((a, b) => a.name.localeCompare(b.name, 'es')),
    [products, value],
  );

  return (
    <div className="space-y-2">
      <ul aria-label={label} className="flex flex-wrap gap-1.5">
        {value.length === 0 && <li className="text-sm text-neutral-black-50">Ninguno: solo dan puntos los pesos del pedido</li>}
        {value.map((id) => (
          <li key={id} className="inline-flex items-center gap-1 rounded-full border border-neutral-black-20 bg-white pl-3 pr-1 text-sm font-semibold text-neutral-black-80">
            {nameOf(id)}
            <button
              type="button"
              onClick={() => onChange(value.filter((other) => other !== id))}
              aria-label={`Quitar ${nameOf(id)}`}
              className="flex h-8 w-8 items-center justify-center rounded-full text-neutral-black-50 hover:text-primary-red"
            >
              <X size={14} />
            </button>
          </li>
        ))}
      </ul>
      <select
        aria-label={`Agregar a: ${label}`}
        value=""
        onChange={(e) => { if (e.target.value) onChange([...value, e.target.value]); }}
        disabled={available.length === 0}
        className={`${FIELD_CLASS} h-11`}
      >
        <option value="">{available.length === 0 ? 'El catálogo no ha cargado' : 'Agregar producto o adición…'}</option>
        {available.map((p) => <option key={p.id} value={p.id}>{nameOf(p.id)}</option>)}
      </select>
    </div>
  );
}
