import { SpecialistInfo } from '../api';

// Map specialist color strings to Tailwind classes
const colorMap: Record<string, { bg: string; text: string; border: string; activeBg: string; activeText: string }> = {
  brand:  { bg: 'bg-brand-50',  text: 'text-brand-700',  border: 'border-brand-200',  activeBg: 'bg-brand-600',  activeText: 'text-white' },
  rose:   { bg: 'bg-rose-50',   text: 'text-rose-700',   border: 'border-rose-200',   activeBg: 'bg-rose-600',   activeText: 'text-white' },
  violet: { bg: 'bg-violet-50', text: 'text-violet-700', border: 'border-violet-200', activeBg: 'bg-violet-600', activeText: 'text-white' },
  amber:  { bg: 'bg-amber-50',  text: 'text-amber-700',  border: 'border-amber-200',  activeBg: 'bg-amber-500',  activeText: 'text-white' },
  cyan:   { bg: 'bg-cyan-50',   text: 'text-cyan-700',   border: 'border-cyan-200',   activeBg: 'bg-cyan-600',   activeText: 'text-white' },
  indigo: { bg: 'bg-indigo-50', text: 'text-indigo-700', border: 'border-indigo-200', activeBg: 'bg-indigo-600', activeText: 'text-white' },
  red:    { bg: 'bg-red-50',    text: 'text-red-700',    border: 'border-red-200',    activeBg: 'bg-red-600',    activeText: 'text-white' },
  green:  { bg: 'bg-green-50',  text: 'text-green-700',  border: 'border-green-200',  activeBg: 'bg-green-600',  activeText: 'text-white' },
};

export function getColors(color: string, active = false) {
  const c = colorMap[color] ?? colorMap['brand'];
  return active
    ? `${c.activeBg} ${c.activeText}`
    : `${c.bg} ${c.text} ${c.border}`;
}

interface SpecialistPickerProps {
  specialists: SpecialistInfo[];
  activeSpecialistId: string | null;
  onSelect: (id: string) => void;
  onConsultAll: () => void;
  loading: boolean;
}

export default function SpecialistPicker({
  specialists,
  activeSpecialistId,
  onSelect,
  onConsultAll,
  loading,
}: SpecialistPickerProps) {
  if (loading) {
    return (
      <div className="p-4 text-xs text-slate-400 animate-pulse">Loading specialists…</div>
    );
  }

  return (
    <div className="flex flex-col gap-1 p-2">
      {/* Consult All button */}
      <button
        onClick={onConsultAll}
        className="w-full flex items-center gap-2 px-3 py-2.5 rounded-lg text-sm font-semibold bg-gradient-to-r from-brand-600 to-violet-600 text-white hover:opacity-90 transition mb-1"
      >
        <span className="text-base">🩺💊🧠</span>
        <span>Consult All Specialists</span>
      </button>

      <div className="text-xs font-semibold text-slate-400 uppercase tracking-wide px-2 pt-1 pb-0.5">
        Specialists
      </div>

      {specialists.map((s) => {
        const active = s.id === activeSpecialistId;
        return (
          <button
            key={s.id}
            onClick={() => onSelect(s.id)}
            className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm text-left transition border ${
              active
                ? getColors(s.color, true) + ' border-transparent shadow'
                : getColors(s.color) + ' hover:opacity-80'
            }`}
          >
            <span className="text-base leading-none">{s.emoji}</span>
            <div className="min-w-0">
              <div className="font-medium truncate">{s.name}</div>
              <div className={`text-xs truncate ${active ? 'opacity-75' : 'opacity-60'}`}>
                {s.description}
              </div>
            </div>
          </button>
        );
      })}
    </div>
  );
}
