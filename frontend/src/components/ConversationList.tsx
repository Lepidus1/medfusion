import { useState } from 'react';
import {
  MessageSquarePlus,
  Trash2,
  MessageCircle,
  Send,
  Globe,
  ChevronRight,
} from 'lucide-react';
import type { Conversation } from '../api';

interface ConversationListProps {
  conversations: Conversation[];
  activeId: string | null;
  onSelect: (id: string) => void;
  onNew: () => void;
  onDelete: (id: string) => void;
  loading: boolean;
}

function timeAgo(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime();
  const m = Math.floor(diff / 60_000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  return `${d}d ago`;
}

export default function ConversationList({
  conversations,
  activeId,
  onSelect,
  onNew,
  onDelete,
  loading,
}: ConversationListProps) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  return (
    <div className="flex flex-col h-full">
      {/* New chat button */}
      <div className="p-3 border-b border-slate-200">
        <button
          onClick={onNew}
          className="w-full flex items-center justify-center gap-2 bg-brand-600 hover:bg-brand-700 text-white text-sm font-medium py-2.5 px-4 rounded-lg transition"
        >
          <MessageSquarePlus className="w-4 h-4" />
          New conversation
        </button>
      </div>

      {/* List */}
      <div className="flex-1 overflow-y-auto">
        {loading ? (
          <div className="p-4 text-sm text-slate-400 text-center animate-pulse">Loading…</div>
        ) : conversations.length === 0 ? (
          <div className="p-6 text-center">
            <MessageCircle className="w-8 h-8 text-slate-300 mx-auto mb-2" />
            <p className="text-sm text-slate-400">No conversations yet</p>
            <p className="text-xs text-slate-300 mt-1">Start a new one above</p>
          </div>
        ) : (
          <ul className="py-1">
            {conversations.map((conv) => (
              <li
                key={conv.id}
                onMouseEnter={() => setHoveredId(conv.id)}
                onMouseLeave={() => setHoveredId(null)}
                className={`group relative flex items-center gap-2 px-3 py-2.5 cursor-pointer border-b border-slate-100 transition ${
                  activeId === conv.id
                    ? 'bg-brand-50 border-l-2 border-l-brand-500'
                    : 'hover:bg-slate-50'
                }`}
                onClick={() => onSelect(conv.id)}
              >
                {/* Source icon */}
                {conv.source === 'telegram' ? (
                  <Send className="w-3.5 h-3.5 text-sky-500 flex-shrink-0" />
                ) : (
                  <Globe className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
                )}

                <div className="flex-1 min-w-0">
                  <p
                    className={`text-sm truncate ${
                      activeId === conv.id ? 'text-brand-700 font-medium' : 'text-slate-700'
                    }`}
                  >
                    {conv.title}
                  </p>
                  <p className="text-xs text-slate-400 truncate">{timeAgo(conv.updated_at)}</p>
                </div>

                {activeId === conv.id && (
                  <ChevronRight className="w-3.5 h-3.5 text-brand-400 flex-shrink-0" />
                )}

                {/* Delete button */}
                {hoveredId === conv.id && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onDelete(conv.id);
                    }}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded hover:bg-red-50 text-slate-300 hover:text-red-500 transition"
                    title="Delete conversation"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
