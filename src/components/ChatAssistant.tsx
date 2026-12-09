import React, { useEffect, useRef, useState } from 'react';
import { Send, Trash2, X, Loader2 } from 'lucide-react';
import { api, extractApiError } from '../lib/api.ts';
import { ChatMessage } from '../types/hostel.ts';
import { useAuth } from '../context/AuthContext.tsx';

interface ChatAssistantProps {
  open: boolean;
  onClose: () => void;
  previewStudentId?: number;
}

const ADMIN_PROMPTS = [
  'Summarize current room occupancy and pending dues',
  'Draft a formal notice reminding students of the fee deadline',
  'Which open complaints should maintenance prioritize today?',
];

const STUDENT_PROMPTS = [
  'What is my current room allocation and fee status?',
  'How do I raise and track a maintenance complaint?',
  'Summarize the latest hostel notices for me',
];

export const ChatAssistant: React.FC<ChatAssistantProps> = ({
  open,
  onClose,
  previewStudentId,
}) => {
  const { portalView, profile } = useAuth();
  const isAdminMode = profile?.role === 'ADMIN' && portalView === 'ADMIN';

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending, open]);

  const sendMessage = async (textToSend?: string) => {
    const trimmed = (textToSend ?? input).trim();
    if (!trimmed || sending) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: trimmed,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    const priorHistory = messages.map((m) => ({ role: m.role, text: m.text }));
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setSending(true);
    setErrorMsg(null);

    try {
      const { data } = await api.post<{ reply: string }>('/chat', {
        message: trimmed,
        mode: isAdminMode ? 'ADMIN' : 'STUDENT',
        previewStudentId: !isAdminMode ? previewStudentId : undefined,
        history: priorHistory,
      });

      const assistantMsg: ChatMessage = {
        id: `m-${Date.now()}`,
        role: 'model',
        text: data.reply,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err) {
      setErrorMsg(extractApiError(err));
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendMessage();
  };

  const quickPrompts = isAdminMode ? ADMIN_PROMPTS : STUDENT_PROMPTS;

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/35 no-print">
      <div
        className="w-full max-w-md bg-white h-full border-l border-slate-200 shadow-2xl flex flex-col"
        role="dialog"
        aria-label="Hostel Assistant"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 bg-[#0F1D3A] text-white">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg overflow-hidden bg-[#5A181F] ring-1 ring-amber-300/45 shrink-0">
              <img
                src="/assets/aistudio/image_7c0c318b.png"
                alt="GM University Logo"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold font-display truncate">
                {isAdminMode ? 'GMU Stay Admin Assistant' : 'GMU Stay Resident Desk'}
              </h2>
              <p className="text-xs text-slate-300 truncate">
                {isAdminMode
                  ? 'GM University · Occupancy, fees & circulars'
                  : 'GM University · Room, fees & hostel help'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {messages.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setMessages([]);
                  setErrorMsg(null);
                }}
                title="Clear conversation"
                className="p-1.5 rounded-md text-slate-300 hover:text-white hover:bg-white/10 transition-colors"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close assistant"
              className="p-1.5 rounded-md text-slate-300 hover:text-white hover:bg-white/10 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Message Thread */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4 bg-slate-50">
          {messages.length === 0 ? (
            <div className="space-y-4 pt-2">
              <div className="rounded-lg bg-white border border-slate-200 p-4">
                <p className="text-sm font-medium text-slate-900 font-display">
                  How can I assist you today?
                </p>
                <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                  {isAdminMode
                    ? 'Ask about current occupancy metrics, overdue payments, open maintenance issues, or draft an official hostel circular.'
                    : 'Ask about your room allocation, payment dues, complaint steps, mess schedule, or recent hostel announcements.'}
                </p>
              </div>
              <div className="space-y-2">
                <p className="text-xs font-medium text-slate-500">Suggested questions</p>
                {quickPrompts.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => void sendMessage(prompt)}
                    className="w-full text-left text-xs text-slate-700 bg-white hover:bg-slate-100 border border-slate-200 rounded-lg px-3.5 py-2.5 transition-colors"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${
                  msg.role === 'user' ? 'items-end' : 'items-start'
                }`}
              >
                <div
                  className={`max-w-[88%] rounded-lg px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-wrap ${
                    msg.role === 'user'
                      ? 'bg-[#0F1D3A] text-white'
                      : 'bg-white border border-slate-200 text-slate-800'
                  }`}
                >
                  {msg.text}
                </div>
                <span className="mt-1 text-[11px] text-slate-400 font-mono tabular-nums">
                  {msg.role === 'user' ? 'You' : 'Assistant'} · {msg.timestamp}
                </span>
              </div>
            ))
          )}

          {sending && (
            <div className="flex items-center gap-2 text-xs text-slate-500 bg-white border border-slate-200 rounded-lg px-3.5 py-2.5 w-fit">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-600" />
              <span>Preparing response...</span>
            </div>
          )}

          {errorMsg && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
              {errorMsg}
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        {/* Input Composer */}
        <form
          onSubmit={handleSubmit}
          className="p-4 border-t border-slate-200 bg-white flex items-center gap-2"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask a question..."
            disabled={sending}
            className="flex-1 rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600"
          />
          <button
            type="submit"
            disabled={sending || !input.trim()}
            className="inline-flex items-center justify-center rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-45 text-white px-3.5 py-2 transition-colors shrink-0"
            aria-label="Send message"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  );
};
