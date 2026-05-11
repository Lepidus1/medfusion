import { useState, useEffect, useRef, FormEvent } from 'react';
import {
  startConsult,
  pollConsult,
  ConsultSession,
  ConsultResult,
  SpecialistInfo,
} from '../api';
import { getColors } from './SpecialistPicker';
import { Send, CheckCircle, AlertCircle, Loader2, Stethoscope } from 'lucide-react';

interface ConsultPanelProps {
  specialists: SpecialistInfo[];
  /** Pre-fill a query (e.g. when user clicked "Consult All" from a chat) */
  initialQuery?: string;
}

export default function ConsultPanel({ specialists, initialQuery = '' }: ConsultPanelProps) {
  const [query, setQuery] = useState(initialQuery);
  const [session, setSession] = useState<ConsultSession | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(
    new Set(specialists.map((s) => s.id)),
  );
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Update initial query if parent passes a new one
  useEffect(() => { setQuery(initialQuery); }, [initialQuery]);

  // Stop polling when done
  useEffect(() => {
    if (session?.done && pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
  }, [session?.done]);

  // Cleanup on unmount
  useEffect(() => {
    return () => { if (pollRef.current) clearInterval(pollRef.current); };
  }, []);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!query.trim() || loading) return;

    if (pollRef.current) clearInterval(pollRef.current);
    setLoading(true);
    setError(null);
    setSession(null);

    try {
      const ids = [...selectedIds];
      const initial = await startConsult(query.trim(), ids);
      const sessionId = initial.consultSessionId;

      const pollFn = async () => {
        try {
          const data = await pollConsult(sessionId);
          setSession(data);
          if (data.done && pollRef.current) {
            clearInterval(pollRef.current);
            pollRef.current = null;
          }
        } catch { /* keep polling */ }
      };

      await pollFn();
      pollRef.current = setInterval(pollFn, 2000);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }

  function toggleSpecialist(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) { if (next.size > 1) next.delete(id); }
      else next.add(id);
      return next;
    });
  }

  const specialistMap = Object.fromEntries(specialists.map((s) => [s.id, s]));

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="border-b border-slate-200 bg-white px-6 py-4 flex-shrink-0">
        <div className="flex items-center gap-3 mb-3">
          <div className="bg-gradient-to-br from-brand-600 to-violet-600 rounded-xl p-2.5">
            <Stethoscope className="w-5 h-5 text-white" />
          </div>
          <div>
            <h2 className="font-bold text-slate-800 text-lg leading-none">Consult All Specialists</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Your question is sent to multiple MedGemma agents in parallel
            </p>
          </div>
        </div>

        {/* Specialist toggles */}
        <div className="flex flex-wrap gap-1.5 mb-3">
          {specialists.map((s) => (
            <button
              key={s.id}
              onClick={() => toggleSpecialist(s.id)}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium border transition ${
                selectedIds.has(s.id)
                  ? getColors(s.color, true) + ' border-transparent'
                  : 'bg-slate-100 text-slate-400 border-slate-200'
              }`}
            >
              <span>{s.emoji}</span>
              {s.name}
            </button>
          ))}
        </div>

        {/* Query form */}
        <form onSubmit={handleSubmit} className="flex gap-2">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Ask all selected specialists the same question…"
            className="flex-1 border border-slate-300 rounded-lg px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-transparent"
            disabled={loading}
          />
          <button
            type="submit"
            disabled={!query.trim() || loading || selectedIds.size === 0}
            className="bg-brand-600 hover:bg-brand-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white px-4 py-2.5 rounded-lg transition flex items-center gap-2 text-sm font-medium"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            Consult
          </button>
        </form>

        {error && (
          <div className="flex items-center gap-2 bg-red-50 border border-red-200 text-red-700 rounded-lg px-3 py-2 text-sm mt-2">
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            {error}
          </div>
        )}
      </div>

      {/* Results grid */}
      <div className="flex-1 overflow-y-auto p-4">
        {!session ? (
          <div className="flex flex-col items-center justify-center h-full text-center py-16">
            <div className="text-5xl mb-4">🩺💊🧠🎗️🩻</div>
            <h3 className="text-lg font-semibold text-slate-700 mb-1">Parallel specialist consultation</h3>
            <p className="text-sm text-slate-400 max-w-sm">
              Type a medical question above and all selected specialists will answer simultaneously using MedGemma 4B.
            </p>
          </div>
        ) : (
          <div>
            {/* Query header */}
            <div className="bg-brand-50 border border-brand-200 rounded-xl px-4 py-3 mb-4 text-sm text-brand-800">
              <span className="font-semibold">Query: </span>
              {session.query}
              {!session.done && (
                <span className="ml-2 inline-flex items-center gap-1 text-xs text-brand-500">
                  <Loader2 className="w-3 h-3 animate-spin" />
                  Processing…
                </span>
              )}
              {session.done && (
                <span className="ml-2 inline-flex items-center gap-1 text-xs text-emerald-600">
                  <CheckCircle className="w-3 h-3" />
                  All done
                </span>
              )}
            </div>

            {/* Results grid */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {session.results.map((result) => (
                <SpecialistResultCard
                  key={result.id}
                  result={result}
                  specialist={specialistMap[result.specialist_id]}
                />
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function SpecialistResultCard({
  result,
  specialist,
}: {
  result: ConsultResult;
  specialist?: SpecialistInfo;
}) {
  if (!specialist) return null;
  const colors = getColors(specialist.color);

  return (
    <div className={`rounded-xl border p-4 ${colors}`}>
      {/* Specialist header */}
      <div className="flex items-center gap-2 mb-3">
        <span className="text-xl">{specialist.emoji}</span>
        <div className="flex-1">
          <div className="font-semibold text-sm">{specialist.name}</div>
          <div className="text-xs opacity-70">{specialist.description}</div>
        </div>
        <StatusBadge status={result.status} />
      </div>

      {/* Content */}
      <div className="bg-white rounded-lg p-3 min-h-[80px]">
        {result.status === 'pending' || result.status === 'streaming' ? (
          <div className="flex items-center gap-2 text-slate-400 text-sm">
            <Loader2 className="w-4 h-4 animate-spin" />
            {result.status === 'pending' ? 'Waiting in queue…' : 'MedGemma is thinking…'}
          </div>
        ) : result.status === 'error' ? (
          <div className="flex items-start gap-2 text-red-600 text-sm">
            <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
            {result.error ?? 'Unknown error'}
          </div>
        ) : (
          <p className="text-sm text-slate-700 whitespace-pre-wrap leading-relaxed">
            {result.content}
          </p>
        )}
      </div>
    </div>
  );
}

function StatusBadge({ status }: { status: ConsultResult['status'] }) {
  if (status === 'done')
    return (
      <span className="flex items-center gap-1 text-xs text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
        <CheckCircle className="w-3 h-3" /> Done
      </span>
    );
  if (status === 'error')
    return (
      <span className="flex items-center gap-1 text-xs text-red-600 bg-red-50 px-2 py-0.5 rounded-full border border-red-200">
        <AlertCircle className="w-3 h-3" /> Error
      </span>
    );
  return (
    <span className="flex items-center gap-1 text-xs text-brand-600 bg-brand-50 px-2 py-0.5 rounded-full border border-brand-200">
      <Loader2 className="w-3 h-3 animate-spin" />
      {status === 'streaming' ? 'Generating' : 'Queued'}
    </span>
  );
}
