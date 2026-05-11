import { useEffect, useState } from 'react';
import { getStatus, SystemStatus } from '../api';
import { CheckCircle, XCircle, AlertTriangle, Cpu, Clock, MessageSquare } from 'lucide-react';

function uptimeStr(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

export default function StatusBar() {
  const [status, setStatus] = useState<SystemStatus | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    function fetch_() {
      getStatus()
        .then((s) => { setStatus(s); setLoading(false); })
        .catch(() => setLoading(false));
    }
    fetch_();
    const interval = setInterval(fetch_, 15_000);
    return () => clearInterval(interval);
  }, []);

  if (loading) {
    return (
      <div className="h-10 bg-slate-100 border-b border-slate-200 flex items-center px-4 gap-2 text-xs text-slate-400">
        <div className="animate-pulse">Checking Ollama status…</div>
      </div>
    );
  }

  if (!status) {
    return (
      <div className="h-10 bg-red-50 border-b border-red-200 flex items-center px-4 gap-2 text-xs text-red-600">
        <XCircle className="w-3.5 h-3.5" />
        Cannot connect to MedFusion backend
      </div>
    );
  }

  const ok = status.status === 'ok';

  return (
    <div
      className={`h-10 border-b flex items-center px-4 gap-4 text-xs font-medium flex-shrink-0 ${
        ok ? 'bg-emerald-50 border-emerald-200 text-emerald-700' : 'bg-amber-50 border-amber-200 text-amber-700'
      }`}
    >
      {ok ? (
        <CheckCircle className="w-3.5 h-3.5 flex-shrink-0" />
      ) : (
        <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0" />
      )}

      <span className="flex items-center gap-1">
        <Cpu className="w-3 h-3" />
        {status.model}
        {status.ollama.modelAvailable ? (
          <span className="ml-1 text-emerald-600">● ready</span>
        ) : (
          <span className="ml-1 text-amber-600">● not loaded</span>
        )}
      </span>

      <span className="flex items-center gap-1 text-slate-500">
        <Clock className="w-3 h-3" />
        uptime {uptimeStr(status.uptime)}
      </span>

      {status.telegramEnabled && (
        <span className="flex items-center gap-1 text-brand-600">
          <MessageSquare className="w-3 h-3" />
          Telegram active
        </span>
      )}

      {status.ollama.error && (
        <span className="text-red-600 ml-auto truncate max-w-xs">
          ⚠ {status.ollama.error}
        </span>
      )}
    </div>
  );
}
