import { useState, useEffect, useRef, KeyboardEvent } from 'react';
import {
  getSpecialistMessages,
  streamSpecialistChat,
  Message,
  SpecialistInfo,
} from '../api';
import { getColors } from './SpecialistPicker';
import { Send, User, AlertCircle } from 'lucide-react';

interface SpecialistChatProps {
  conversationId: string;
  specialist: SpecialistInfo;
  onNewMessage: () => void;
}

export default function SpecialistChat({
  conversationId,
  specialist,
  onNewMessage,
}: SpecialistChatProps) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [streamingText, setStreamingText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const bottomRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    setLoadingHistory(true);
    setMessages([]);
    setError(null);
    getSpecialistMessages(conversationId)
      .then(setMessages)
      .catch((e) => setError(e instanceof Error ? e.message : String(e)))
      .finally(() => setLoadingHistory(false));
  }, [conversationId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, streamingText]);

  useEffect(() => { return () => { cancelRef.current?.(); }; }, []);

  function handleSend() {
    const content = input.trim();
    if (!content || streaming) return;

    const userMsg: Message = {
      id: `temp-${Date.now()}`,
      role: 'user',
      content,
      created_at: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setStreamingText('');
    setError(null);
    setStreaming(true);

    cancelRef.current = streamSpecialistChat(
      conversationId,
      content,
      (token) => setStreamingText((prev) => prev + token),
      (_messageId) => {
        getSpecialistMessages(conversationId).then(setMessages).catch(() => null);
        setStreamingText('');
        setStreaming(false);
        onNewMessage();
      },
      (err) => {
        setError(err);
        setStreamingText('');
        setStreaming(false);
      },
    );
  }

  function handleKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend(); }
  }

  const activeColors = getColors(specialist.color);
  const activeColorsBadge = getColors(specialist.color, true);

  return (
    <div className="flex flex-col h-full">
      {/* Specialist header */}
      <div className={`flex items-center gap-3 px-5 py-3 border-b border-slate-200 flex-shrink-0 ${activeColors}`}>
        <span className="text-2xl">{specialist.emoji}</span>
        <div>
          <div className="font-bold text-sm">{specialist.name}</div>
          <div className="text-xs opacity-70">{specialist.description}</div>
        </div>
        <span className={`ml-auto text-xs px-2.5 py-1 rounded-full font-medium ${activeColorsBadge}`}>
          MedGemma 4B
        </span>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
        {loadingHistory ? (
          <div className="flex justify-center py-8">
            <div className="animate-spin rounded-full h-8 w-8 border-2 border-brand-200 border-t-brand-600" />
          </div>
        ) : messages.filter((m) => m.role !== 'system').length === 0 && !streaming ? (
          <div className="flex flex-col items-center justify-center h-full py-16 text-center">
            <span className="text-6xl mb-4">{specialist.emoji}</span>
            <h3 className="text-lg font-semibold text-slate-700 mb-1">{specialist.name}</h3>
            <p className="text-sm text-slate-400 max-w-xs">{specialist.description}</p>
            <p className="text-xs text-amber-600 mt-3 max-w-xs">
              ⚠ Always consult a qualified healthcare professional for diagnosis and treatment.
            </p>
          </div>
        ) : (
          <>
            {messages
              .filter((m) => m.role !== 'system')
              .map((msg) => (
                <SpecialistBubble key={msg.id} message={msg} specialist={specialist} />
              ))}

            {streaming && streamingText && (
              <div className="flex gap-3">
                <div className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 text-sm ${activeColors}`}>
                  {specialist.emoji}
                </div>
                <div className="flex-1 max-w-3xl">
                  <div className="bg-white border border-slate-200 rounded-2xl rounded-tl-sm px-4 py-3 shadow-sm">
                    <p className="text-sm text-slate-700 whitespace-pre-wrap leading-relaxed streaming-cursor">
                      {streamingText}
                    </p>
                  </div>
                </div>
              </div>
            )}

            {streaming && !streamingText && (
              <div className="flex gap-3">
                <div className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 text-sm ${activeColors}`}>
                  {specialist.emoji}
                </div>
                <div className="bg-white border border-slate-200 rounded-2xl rounded-tl-sm px-4 py-3 shadow-sm">
                  <div className="flex gap-1 items-center h-5">
                    <span className="w-2 h-2 bg-brand-400 rounded-full animate-bounce [animation-delay:-0.3s]" />
                    <span className="w-2 h-2 bg-brand-400 rounded-full animate-bounce [animation-delay:-0.15s]" />
                    <span className="w-2 h-2 bg-brand-400 rounded-full animate-bounce" />
                  </div>
                </div>
              </div>
            )}
          </>
        )}

        {error && (
          <div className="flex items-center gap-2 bg-red-50 border border-red-200 text-red-700 rounded-lg px-4 py-3 text-sm">
            <AlertCircle className="w-4 h-4 flex-shrink-0" /> {error}
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      {/* Input */}
      <div className="border-t border-slate-200 bg-white px-4 py-3">
        <div className="flex items-end gap-2 max-w-4xl mx-auto">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={`Ask the ${specialist.name} specialist… (Enter to send)`}
            rows={1}
            disabled={streaming}
            className="flex-1 resize-none border border-slate-300 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-transparent transition disabled:bg-slate-50 min-h-[48px] max-h-40 overflow-y-auto"
            onInput={(e) => {
              const el = e.currentTarget;
              el.style.height = 'auto';
              el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
            }}
          />
          <button
            onClick={handleSend}
            disabled={!input.trim() || streaming}
            className="bg-brand-600 hover:bg-brand-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white p-3 rounded-xl transition flex-shrink-0"
          >
            <Send className="w-5 h-5" />
          </button>
        </div>
      </div>
    </div>
  );
}

function SpecialistBubble({ message, specialist }: { message: Message; specialist: SpecialistInfo }) {
  const isUser = message.role === 'user';
  const colors = getColors(specialist.color);

  if (isUser) {
    return (
      <div className="flex gap-3 justify-end">
        <div className="flex-1 max-w-2xl flex justify-end">
          <div className="bg-brand-600 text-white rounded-2xl rounded-tr-sm px-4 py-3 shadow-sm">
            <p className="text-sm whitespace-pre-wrap leading-relaxed">{message.content}</p>
          </div>
        </div>
        <div className="w-8 h-8 rounded-full bg-slate-200 flex items-center justify-center flex-shrink-0">
          <User className="w-4 h-4 text-slate-600" />
        </div>
      </div>
    );
  }

  return (
    <div className="flex gap-3">
      <div className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 text-sm border ${colors}`}>
        {specialist.emoji}
      </div>
      <div className="flex-1 max-w-3xl">
        <div className="bg-white border border-slate-200 rounded-2xl rounded-tl-sm px-4 py-3 shadow-sm">
          <p className="text-sm text-slate-700 whitespace-pre-wrap leading-relaxed">{message.content}</p>
        </div>
      </div>
    </div>
  );
}
