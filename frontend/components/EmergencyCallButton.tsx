import { PhoneCall } from "lucide-react";

interface EmergencyCallButtonProps {
  compact?: boolean;
}

export function EmergencyCallButton({ compact = false }: EmergencyCallButtonProps) {
  return (
    <a
      href="tel:112"
      aria-label="Call Emergency Services 112"
      className={`inline-flex items-center justify-center gap-2 rounded-xl bg-red-600 font-bold text-white shadow-sm transition-colors hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-red-500 focus:ring-offset-2 ${
        compact ? "px-4 py-2.5 text-sm" : "px-5 py-3 text-base"
      }`}
    >
      <PhoneCall className="h-5 w-5 shrink-0" aria-hidden="true" />
      <span>Call Emergency Services (112)</span>
    </a>
  );
}
