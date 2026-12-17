import { PhoneCall } from "lucide-react";

interface EmergencyCallButtonProps {
  compact?: boolean;
}

export function EmergencyCallButton({ compact = false }: EmergencyCallButtonProps) {
  return (
    <a
      href="tel:112"
      aria-label="Call Emergency Services 112"
      className={`inline-flex items-center justify-center gap-2.5 rounded-[30px] bg-[#EF4623] font-bold text-white shadow-lg shadow-[#EF4623]/20 transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5 hover:bg-[#d83a19] focus:outline-none focus:ring-2 focus:ring-[#EF4623] focus:ring-offset-2 ${
        compact ? "px-5 py-2.5 text-sm" : "px-6 py-3.5 text-base"
      }`}
    >
      <PhoneCall className="h-5 w-5 shrink-0" aria-hidden="true" />
      <span>Call Emergency Services (112)</span>
    </a>
  );
}
