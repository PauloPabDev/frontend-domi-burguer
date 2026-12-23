import { Bike, Check, Flame, MapPin, Pause, Receipt, ShoppingBag, X, type LucideProps } from "lucide-react";
import { LiveIcon, LiveTone } from "@/lib/liveOrderStatus";

const ICONS: Record<LiveIcon, React.ComponentType<LucideProps>> = {
    receipt: Receipt,
    flame: Flame,
    pause: Pause,
    bag: ShoppingBag,
    moto: Bike,
    pin: MapPin,
    check: Check,
    x: X,
};

export function LiveStatusIcon({ icon, ...props }: { icon: LiveIcon } & LucideProps) {
    const Icon = ICONS[icon];
    return <Icon aria-hidden="true" {...props} />;
}

/** Fondo y texto de cada tono, con contraste suficiente para texto pequeño sobre el color */
export const TONE_CLASSES: Record<LiveTone, { solid: string; text: string; soft: string }> = {
    red: { solid: "bg-primary-red-100", text: "text-white", soft: "text-primary-red-100" },
    mikado: { solid: "bg-accent-yellow-100", text: "text-neutral-black-90", soft: "text-[#6B4E00]" },
    green: { solid: "bg-[#0F7A63]", text: "text-white", soft: "text-[#0F7A63]" },
    gray: { solid: "bg-[#5E5E5E]", text: "text-white", soft: "text-[#4A4A4A]" },
};
