import { useState, useEffect, useRef, KeyboardEvent } from 'react';
import { Send, Stethoscope, AlertCircle, User, Bot } from 'lucide-react';
import { getMessages, streamChat, Message } from '../api';

interface ChatProps {
  conversationId: string;
  onNewMessage: () => void;
}

export default function Chat({ conversationId, onNewMessage }: ChatProps) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [streamingText, setStreamingText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const bottomRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const cancelStreamRef = useRef<(() => void) | null>(null);

  // Load message history
  useEffect(() => {
    setLoadingHistory(true);
    setError(null);
    setMessages([]);
    getMessages(conversationId)
      .then(setMessages)
      .catch((e) => setError(e instanceof Error ? e.message : String(e)))
      .finally(() => setLoadingHistory(false));
  }, [conversationId]);

  // Scroll to bottom on new messages
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, streamingText]);

  // Cleanup stream on unmount
  useEffect(() => {
    return () => { cancelStreamRef.current?.(); };
  }, []);

  function handleSend() {
    const content = input.trim();
    if (!content || streaming) return;

    // Optimistically add user message
    const tempId = `temp-${Date.now()}`;
    const userMsg: Message = {
      id: tempId,
      role: 'user',
      content,
      created_at: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setStreamingText('');
    setError(null);
    setStreaming(true);

    cancelStreamRef.current = streamChat(
      conversationId,
      content,
      (token) => setStreamingText((prev) => prev + token),
      (messageId) => {
        setMessages((prev) => [
          ...prev,
          {
            id: messageId,
            role: 'assistant',
            content: '', // Will be refreshed on next load
            created_at: new Date().toISOString(),
          },
        ]);
        // Reload messages to get full content from server
        getMessages(conversationId).then(setMessages).catch(() => null);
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
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  }

  const visibleMessages = messages.filter((m) => m.role !== 'system');

  return (
    <div className="flex flex-col h-full">
      {/* Messages area */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
        {loadingHistory ? (
          <div className="flex justify-center py-8">
            <div className="animate-spin rounded-full h-8 w-8 border-2 border-brand-200 border-t-brand-600" />
          </div>
        ) : visibleMessages.length === 0 && !streaming ? (
          <div className="flex flex-col items-center justify-center h-full py-16 text-center">
            <div className="bg-brand-50 rounded-2xl p-6 mb-4">
              <Stethoscope className="w-12 h-12 text-brand-400" />
            </div>
            <h3 className="text-lg font-semibold text-slate-700 mb-1">Ask MedGemma</h3>
            <p className="text-sm text-slate-400 max-w-xs">
              Powered by MedGemma 4B. Ask about symptoms, medications, conditions, or clinical information.
            </p>
            <p className="text-xs text-amber-600 mt-3 max-w-xs">
              ⚠ Always consult a qualified healthcare professional for diagnosis and treatment.
            </p>
          </div>
        ) : (
          <>
            {visibleMessages.map((msg) => (
              <MessageBubble key={msg.id} message={msg} />
            ))}

            {/* Streaming bubble */}
            {streaming && streamingText && (
              <div className="flex gap-3">
                <div className="w-8 h-8 rounded-full bg-brand-100 flex items-center justify-center flex-shrink-0">
                  <Bot className="w-4 h-4 text-brand-600" />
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

            {/* Thinking indicator */}
            {streaming && !streamingText && (
              <div className="flex gap-3">
                <div className="w-8 h-8 rounded-full bg-brand-100 flex items-center justify-center flex-shrink-0">
                  <Bot className="w-4 h-4 text-brand-600" />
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
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            {error}
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      {/* Input area */}
      <div className="border-t border-slate-200 bg-white px-4 py-3">
        <div className="flex items-end gap-2 max-w-4xl mx-auto">
          <textarea
            ref={textareaRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Ask MedGemma a medical question… (Enter to send, Shift+Enter for newline)"
            rows={1}
            disabled={streaming}
            className="flex-1 resize-none border border-slate-300 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-transparent transition disabled:bg-slate-50 min-h-[48px] max-h-40 overflow-y-auto"
            style={{ height: 'auto' }}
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
            title="Send message"
          >
            <Send className="w-5 h-5" />
          </button>
        </div>
      </div>
    </div>
  );
}

function MessageBubble({ message }: { message: Message }) {
  const isUser = message.role === 'user';

  if (isUser) {
    return (
      <div className="flex gap-3 justify-end">
        <div className="flex-1 max-w-2xl flex justify-end">
          <div className="bg-brand-600 text-white rounded-2xl rounded-tr-sm px-4 py-3 shadow-sm max-w-full">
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
      <div className="w-8 h-8 rounded-full bg-brand-100 flex items-center justify-center flex-shrink-0">
        <Bot className="w-4 h-4 text-brand-600" />
      </div>
      <div className="flex-1 max-w-3xl">
        <div className="bg-white border border-slate-200 rounded-2xl rounded-tl-sm px-4 py-3 shadow-sm">
          <p className="text-sm text-slate-700 whitespace-pre-wrap leading-relaxed">{message.content}</p>
        </div>
      </div>
    </div>
  );
}
