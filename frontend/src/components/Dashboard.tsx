import { useState, useEffect, useCallback } from 'react';
import { Stethoscope, LogOut, Menu, X, MessageSquare, FlaskConical } from 'lucide-react';
import ConversationList from './ConversationList';
import Chat from './Chat';
import StatusBar from './StatusBar';
import SpecialistPicker from './SpecialistPicker';
import SpecialistChat from './SpecialistChat';
import ConsultPanel from './ConsultPanel';
import {
  listConversations,
  createConversation,
  deleteConversation,
  Conversation,
  listSpecialists,
  listSpecialistConversations,
  createSpecialistConversation,
  deleteSpecialistConversation,
  SpecialistInfo,
  SpecialistConversation,
} from '../api';

type SidebarTab = 'general' | 'specialists';
type MainView =
  | { type: 'welcome' }
  | { type: 'chat'; conversationId: string }
  | { type: 'specialist-chat'; conversationId: string; specialistId: string }
  | { type: 'consult' };

interface DashboardProps {
  onLogout: () => void;
}

export default function Dashboard({ onLogout }: DashboardProps) {
  // --- General conversations ---
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [loadingConvs, setLoadingConvs] = useState(true);

  // --- Specialists ---
  const [specialists, setSpecialists] = useState<SpecialistInfo[]>([]);
  const [loadingSpecialists, setLoadingSpecialists] = useState(true);
  const [activeSpecialistId, setActiveSpecialistId] = useState<string | null>(null);
  const [specialistConvs, setSpecialistConvs] = useState<SpecialistConversation[]>([]);

  // --- UI state ---
  const [sidebarTab, setSidebarTab] = useState<SidebarTab>('general');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mainView, setMainView] = useState<MainView>({ type: 'welcome' });

  // --- Load general conversations ---
  const loadConversations = useCallback(() => {
    listConversations()
      .then((convs) => { setConversations(convs); setLoadingConvs(false); })
      .catch(() => setLoadingConvs(false));
  }, []);

  // --- Load specialists ---
  const loadSpecialists = useCallback(() => {
    listSpecialists()
      .then((s) => { setSpecialists(s); setLoadingSpecialists(false); })
      .catch(() => setLoadingSpecialists(false));
  }, []);

  // --- Load specialist conversations ---
  const loadSpecialistConvs = useCallback((specialistId: string) => {
    listSpecialistConversations(specialistId)
      .then(setSpecialistConvs)
      .catch(() => null);
  }, []);

  useEffect(() => { loadConversations(); loadSpecialists(); }, [loadConversations, loadSpecialists]);

  useEffect(() => {
    if (activeSpecialistId) loadSpecialistConvs(activeSpecialistId);
    else setSpecialistConvs([]);
  }, [activeSpecialistId, loadSpecialistConvs]);

  // --- General chat actions ---
  async function handleNewChat() {
    try {
      const { id } = await createConversation();
      await loadConversations();
      setMainView({ type: 'chat', conversationId: id });
    } catch (e) { console.error(e); }
  }

  async function handleDeleteChat(id: string) {
    try {
      await deleteConversation(id);
      if (mainView.type === 'chat' && mainView.conversationId === id)
        setMainView({ type: 'welcome' });
      setConversations((prev) => prev.filter((c) => c.id !== id));
    } catch (e) { console.error(e); }
  }

  // --- Specialist actions ---
  function handleSelectSpecialist(id: string) {
    setActiveSpecialistId(id);
    setSidebarTab('specialists');
  }

  async function handleNewSpecialistConv(specialistId: string) {
    try {
      const { id } = await createSpecialistConversation(specialistId);
      await loadSpecialistConvs(specialistId);
      setMainView({ type: 'specialist-chat', conversationId: id, specialistId });
    } catch (e) { console.error(e); }
  }

  async function handleDeleteSpecialistConv(id: string, specialistId: string) {
    try {
      await deleteSpecialistConversation(id);
      if (
        mainView.type === 'specialist-chat' &&
        mainView.conversationId === id
      ) setMainView({ type: 'welcome' });
      loadSpecialistConvs(specialistId);
    } catch (e) { console.error(e); }
  }

  function handleLogout() {
    localStorage.removeItem('mf_token');
    onLogout();
  }

  const activeSpecialist = specialists.find((s) => s.id === activeSpecialistId) ?? null;

  return (
    <div className="flex flex-col h-screen bg-slate-50 overflow-hidden">
      {/* Top nav */}
      <header className="flex items-center gap-3 px-4 py-3 bg-white border-b border-slate-200 shadow-sm flex-shrink-0">
        <button
          onClick={() => setSidebarOpen((o) => !o)}
          className="p-1.5 rounded-lg hover:bg-slate-100 transition text-slate-500"
          title="Toggle sidebar"
        >
          {sidebarOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>

        <div className="flex items-center gap-2">
          <div className="bg-brand-600 rounded-lg p-1.5">
            <Stethoscope className="w-5 h-5 text-white" />
          </div>
          <div>
            <span className="font-bold text-slate-800 text-lg leading-none">MedFusion</span>
            <span className="block text-xs text-slate-400 leading-none mt-0.5">MedGemma 4B · Multi-Agent</span>
          </div>
        </div>

        <div className="flex-1" />

        <button
          onClick={() => setMainView({ type: 'consult' })}
          className="flex items-center gap-1.5 text-sm font-medium text-brand-600 hover:text-brand-700 transition px-3 py-1.5 rounded-lg hover:bg-brand-50 border border-brand-200"
        >
          <FlaskConical className="w-4 h-4" />
          Consult All
        </button>

        <button
          onClick={handleLogout}
          className="flex items-center gap-1.5 text-sm text-slate-500 hover:text-red-600 transition px-3 py-1.5 rounded-lg hover:bg-red-50"
        >
          <LogOut className="w-4 h-4" />
          Sign out
        </button>
      </header>

      {/* Status bar */}
      <StatusBar />

      {/* Body */}
      <div className="flex flex-1 overflow-hidden">
        {/* Sidebar */}
        {sidebarOpen && (
          <aside className="w-72 bg-white border-r border-slate-200 flex flex-col flex-shrink-0 overflow-hidden">
            {/* Sidebar tabs */}
            <div className="flex border-b border-slate-200 flex-shrink-0">
              <button
                onClick={() => setSidebarTab('general')}
                className={`flex-1 flex items-center justify-center gap-1.5 py-2.5 text-xs font-semibold transition ${
                  sidebarTab === 'general'
                    ? 'text-brand-600 border-b-2 border-brand-600'
                    : 'text-slate-400 hover:text-slate-600'
                }`}
              >
                <MessageSquare className="w-3.5 h-3.5" /> General
              </button>
              <button
                onClick={() => setSidebarTab('specialists')}
                className={`flex-1 flex items-center justify-center gap-1.5 py-2.5 text-xs font-semibold transition ${
                  sidebarTab === 'specialists'
                    ? 'text-brand-600 border-b-2 border-brand-600'
                    : 'text-slate-400 hover:text-slate-600'
                }`}
              >
                <FlaskConical className="w-3.5 h-3.5" /> Specialists
              </button>
            </div>

            <div className="flex-1 overflow-y-auto">
              {sidebarTab === 'general' ? (
                <ConversationList
                  conversations={conversations}
                  activeId={mainView.type === 'chat' ? mainView.conversationId : null}
                  onSelect={(id) => setMainView({ type: 'chat', conversationId: id })}
                  onNew={handleNewChat}
                  onDelete={handleDeleteChat}
                  loading={loadingConvs}
                />
              ) : (
                <div>
                  <SpecialistPicker
                    specialists={specialists}
                    activeSpecialistId={activeSpecialistId}
                    onSelect={handleSelectSpecialist}
                    onConsultAll={() => setMainView({ type: 'consult' })}
                    loading={loadingSpecialists}
                  />

                  {/* Specialist conversations sub-list */}
                  {activeSpecialist && (
                    <div className="border-t border-slate-100 mt-1">
                      <div className="px-3 py-2 flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-400 uppercase tracking-wide">
                          {activeSpecialist.emoji} Sessions
                        </span>
                        <button
                          onClick={() => handleNewSpecialistConv(activeSpecialist.id)}
                          className="text-xs text-brand-600 hover:underline font-medium"
                        >
                          + New
                        </button>
                      </div>
                      {specialistConvs.length === 0 ? (
                        <p className="text-xs text-slate-400 px-3 pb-3">No sessions yet</p>
                      ) : (
                        <ul>
                          {specialistConvs.map((conv) => {
                            const isActive =
                              mainView.type === 'specialist-chat' &&
                              mainView.conversationId === conv.id;
                            return (
                              <li
                                key={conv.id}
                                onClick={() =>
                                  setMainView({
                                    type: 'specialist-chat',
                                    conversationId: conv.id,
                                    specialistId: activeSpecialist.id,
                                  })
                                }
                                className={`flex items-center gap-2 px-3 py-2 cursor-pointer text-xs border-b border-slate-100 transition ${
                                  isActive ? 'bg-brand-50 text-brand-700 font-medium' : 'hover:bg-slate-50 text-slate-600'
                                }`}
                              >
                                <span className="flex-1 truncate">{conv.title}</span>
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleDeleteSpecialistConv(conv.id, activeSpecialist.id);
                                  }}
                                  className="text-slate-300 hover:text-red-500 transition flex-shrink-0"
                                >
                                  ×
                                </button>
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </aside>
        )}

        {/* Main area */}
        <main className="flex-1 overflow-hidden flex flex-col">
          {mainView.type === 'chat' && (
            <Chat
              key={mainView.conversationId}
              conversationId={mainView.conversationId}
              onNewMessage={loadConversations}
            />
          )}

          {mainView.type === 'specialist-chat' && activeSpecialist && (
            <SpecialistChat
              key={mainView.conversationId}
              conversationId={mainView.conversationId}
              specialist={activeSpecialist}
              onNewMessage={() => loadSpecialistConvs(mainView.specialistId)}
            />
          )}

          {mainView.type === 'consult' && (
            <ConsultPanel specialists={specialists} />
          )}

          {mainView.type === 'welcome' && (
            <div className="flex flex-col items-center justify-center h-full text-center px-8">
              <div className="bg-brand-50 rounded-3xl p-8 mb-6 max-w-lg">
                <Stethoscope className="w-16 h-16 text-brand-400 mx-auto mb-4" />
                <h2 className="text-2xl font-bold text-slate-700 mb-2">Welcome to MedFusion</h2>
                <p className="text-slate-500 text-sm leading-relaxed">
                  Your private medical AI powered by{' '}
                  <span className="font-semibold text-brand-600">MedGemma 4B</span> running locally via Ollama.
                </p>
                <div className="mt-4 grid grid-cols-2 gap-3 text-left">
                  <div className="bg-white rounded-xl p-3 border border-slate-200 text-xs text-slate-600">
                    <div className="font-semibold text-slate-700 mb-0.5">💬 General Chat</div>
                    Open-ended medical Q&amp;A with full conversation history
                  </div>
                  <div className="bg-white rounded-xl p-3 border border-slate-200 text-xs text-slate-600">
                    <div className="font-semibold text-slate-700 mb-0.5">🩺 Specialists</div>
                    8 specialist agents with tuned prompts — Cardiology, Oncology, and more
                  </div>
                  <div className="bg-white rounded-xl p-3 border border-slate-200 text-xs text-slate-600">
                    <div className="font-semibold text-slate-700 mb-0.5">🧠 Consult All</div>
                    Send one question to all specialists in parallel, see all answers side by side
                  </div>
                  <div className="bg-white rounded-xl p-3 border border-slate-200 text-xs text-slate-600">
                    <div className="font-semibold text-slate-700 mb-0.5">🔒 Private</div>
                    100% local — no data leaves your VPS
                  </div>
                </div>
              </div>
              <div className="flex gap-3">
                <button
                  onClick={handleNewChat}
                  className="bg-brand-600 hover:bg-brand-700 text-white font-semibold px-5 py-2.5 rounded-xl transition text-sm"
                >
                  Start general chat
                </button>
                <button
                  onClick={() => setMainView({ type: 'consult' })}
                  className="bg-white hover:bg-slate-50 text-brand-600 font-semibold px-5 py-2.5 rounded-xl transition text-sm border border-brand-200"
                >
                  Consult all specialists
                </button>
              </div>
              <p className="text-xs text-amber-600 mt-5 max-w-sm">
                ⚠ MedFusion provides informational content only. Always consult a qualified healthcare professional.
              </p>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
