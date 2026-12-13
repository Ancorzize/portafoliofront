import { useEffect, useRef, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Bot, MessageSquare, RotateCcw, Send, Sparkles, X } from 'lucide-react';
import {
  PortfolioChatApiError,
  sendPortfolioChatMessage,
} from '../services/apiService';
import type { ChatHistoryMessage } from '../types/Portfolio';

type UiMessage = {
  id: string;
  role: 'user' | 'model';
  text: string;
  isError?: boolean;
};

const MAX_MESSAGE_LENGTH = 300;
const COUNTER_THRESHOLD = 200;
const MAX_HISTORY_TO_SEND = 4;

const SUGGESTED_QUESTIONS = [
  '¿Cuál es tu stack principal?',
  'Cuéntame sobre tu experiencia',
  '¿Estás disponible para trabajar?',
];

const LINK_OR_EMAIL_REGEX =
  /((?:https?:\/\/|www\.)[^\s<>]+|[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/g;

const renderTextWithLinks = (text: string): ReactNode[] => {
  const nodes: ReactNode[] = [];
  let lastIndex = 0;

  for (const match of text.matchAll(LINK_OR_EMAIL_REGEX)) {
    const rawMatch = match[0];
    const matchIndex = match.index ?? 0;

    if (matchIndex > lastIndex) {
      nodes.push(text.slice(lastIndex, matchIndex));
    }

    const trailingMatch = rawMatch.match(/[.,;:!?)]+$/);
    const trailing = trailingMatch ? trailingMatch[0] : '';
    const cleanTarget = trailing
      ? rawMatch.slice(0, rawMatch.length - trailing.length)
      : rawMatch;

    const isEmail =
      cleanTarget.includes('@') &&
      !cleanTarget.startsWith('http://') &&
      !cleanTarget.startsWith('https://') &&
      !cleanTarget.startsWith('www.');

    const href = isEmail
      ? `mailto:${cleanTarget}`
      : cleanTarget.startsWith('http://') || cleanTarget.startsWith('https://')
        ? cleanTarget
        : `https://${cleanTarget}`;

    nodes.push(
      <a
        key={`${matchIndex}-${cleanTarget}`}
        href={href}
        target={isEmail ? undefined : '_blank'}
        rel={isEmail ? undefined : 'noopener noreferrer'}
        className="text-purple-300 underline decoration-purple-400/50 underline-offset-2 hover:text-purple-200 transition-colors break-all"
      >
        {cleanTarget}
      </a>
    );

    if (trailing) {
      nodes.push(trailing);
    }

    lastIndex = matchIndex + rawMatch.length;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }

  return nodes;
};

const PortfolioChatWidget = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<UiMessage[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const messageCounterRef = useRef(0);

  const createMessageId = (prefix: string) => {
    messageCounterRef.current += 1;
    return `${prefix}-${messageCounterRef.current}`;
  };

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading, isOpen]);

  useEffect(() => {
    if (!isOpen) return;

    const focusTimer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 180);

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const handleSend = async (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed || trimmed.length > MAX_MESSAGE_LENGTH || isLoading) {
      return;
    }

    // Enviar solo pares completos user -> model (sin preguntas que fallaron)
    const cleanHistory: ChatHistoryMessage[] = [];
    for (let i = 0; i < messages.length; i += 1) {
      const current = messages[i];
      if (current.isError) continue;
      if (current.role === 'user') {
        const next = messages[i + 1];
        if (next && next.role === 'model' && !next.isError) {
          cleanHistory.push({ role: 'user', text: current.text });
          cleanHistory.push({ role: 'model', text: next.text });
        }
      }
    }
    const historyToSend = cleanHistory.slice(-MAX_HISTORY_TO_SEND);

    const userMessage: UiMessage = {
      id: createMessageId('user'),
      role: 'user',
      text: trimmed,
    };

    setMessages((prev) => [...prev, userMessage]);
    setInput('');
    setIsLoading(true);

    try {
      const response = await sendPortfolioChatMessage(trimmed, historyToSend);
      setMessages((prev) => [
        ...prev,
        {
          id: createMessageId('model'),
          role: 'model',
          text: response.reply,
        },
      ]);
    } catch (error) {
      const errorText =
        error instanceof PortfolioChatApiError
          ? error.message
          : 'No se pudo conectar con el asistente. Intenta nuevamente en un momento.';

      setMessages((prev) => [
        ...prev,
        {
          id: createMessageId('err'),
          role: 'model',
          text: errorText,
          isError: true,
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void handleSend(input);
  };

  const handleReset = () => {
    if (isLoading) return;
    setMessages([]);
    setInput('');
  };

  const showCounter = input.length >= COUNTER_THRESHOLD;
  const counterColor =
    input.length >= 290
      ? 'text-red-400'
      : input.length >= 260
        ? 'text-amber-300'
        : 'text-gray-400';

  return (
    <div className="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-50 flex flex-col items-end gap-3">
      <AnimatePresence>
        {isOpen && (
          <motion.div
            key="chat-window"
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.96 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
            className="relative flex flex-col w-[calc(100vw-2rem)] sm:w-[390px] h-[min(76vh,540px)] bg-[#0d091a]/95 backdrop-blur-2xl border border-white/10 rounded-3xl shadow-2xl shadow-purple-950/60 overflow-hidden"
          >
            {/* Brillo ambiental sutil coherente con el portafolio */}
            <div className="pointer-events-none absolute -top-20 -right-20 w-44 h-44 bg-purple-600/15 blur-[70px] rounded-full" />

            {/* Header */}
            <div className="relative flex items-center justify-between px-4 py-3.5 border-b border-white/10 bg-white/[0.03]">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-2xl bg-gradient-to-tr from-purple-600 to-blue-500 flex items-center justify-center shadow-lg shadow-purple-500/25">
                  <Bot className="w-5 h-5 text-white" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white leading-tight">
                    Asistente del Portafolio
                  </h3>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                    <span className="text-[10px] font-mono uppercase tracking-widest text-purple-300/80">
                      IA · En línea
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                {messages.length > 0 && (
                  <button
                    type="button"
                    onClick={handleReset}
                    disabled={isLoading}
                    aria-label="Reiniciar conversación"
                    title="Nueva conversación"
                    className="p-2 rounded-xl text-gray-400 hover:text-white hover:bg-white/10 transition-colors disabled:opacity-40"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  aria-label="Cerrar chat"
                  className="p-2 rounded-xl text-gray-400 hover:text-white hover:bg-white/10 transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Área de mensajes */}
            <div className="relative flex-1 overflow-y-auto px-4 py-4 space-y-3">
              {/* Mensaje de bienvenida */}
              <div className="flex items-start gap-2.5">
                <div className="w-7 h-7 shrink-0 rounded-xl bg-purple-600/20 border border-purple-500/30 flex items-center justify-center mt-0.5">
                  <Sparkles className="w-3.5 h-3.5 text-purple-300" />
                </div>
                <div className="bg-white/5 border border-white/10 rounded-2xl rounded-tl-sm px-3.5 py-2.5 text-xs sm:text-[13px] text-gray-200 leading-relaxed">
                  ¡Hola! Soy el asistente de Luis Ángel. Pregúntame sobre su
                  experiencia, tecnologías, formación o cómo contactarlo.
                </div>
              </div>

              {/* Chips de preguntas sugeridas al iniciar */}
              {messages.length === 0 && (
                <div className="pl-9 flex flex-wrap gap-2 pt-1">
                  {SUGGESTED_QUESTIONS.map((question) => (
                    <button
                      key={question}
                      type="button"
                      disabled={isLoading}
                      onClick={() => void handleSend(question)}
                      className="text-left text-xs px-3 py-1.5 rounded-xl bg-purple-500/10 border border-purple-500/25 text-purple-200 hover:bg-purple-600/25 hover:border-purple-400/50 hover:text-white transition-all duration-200 disabled:opacity-50"
                    >
                      {question}
                    </button>
                  ))}
                </div>
              )}

              {/* Conversación */}
              {messages.map((msg) => {
                const isUser = msg.role === 'user';
                return (
                  <motion.div
                    key={msg.id}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.18 }}
                    className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`max-w-[85%] px-3.5 py-2.5 text-xs sm:text-[13px] leading-relaxed whitespace-pre-wrap break-words ${
                        isUser
                          ? 'bg-purple-600 text-white rounded-2xl rounded-br-sm shadow-md shadow-purple-600/20'
                          : msg.isError
                            ? 'bg-amber-500/10 border border-amber-500/30 text-amber-200 rounded-2xl rounded-bl-sm'
                            : 'bg-white/5 border border-white/10 text-gray-200 rounded-2xl rounded-bl-sm'
                      }`}
                    >
                      {isUser ? msg.text : renderTextWithLinks(msg.text)}
                    </div>
                  </motion.div>
                );
              })}

              {/* Indicador escribiendo */}
              {isLoading && (
                <motion.div
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="flex justify-start"
                >
                  <div className="bg-white/5 border border-white/10 rounded-2xl rounded-bl-sm px-4 py-3 flex items-center gap-1.5">
                    {[0, 1, 2].map((dot) => (
                      <motion.span
                        key={dot}
                        className="w-1.5 h-1.5 rounded-full bg-purple-400"
                        animate={{
                          y: [0, -4, 0],
                          opacity: [0.4, 1, 0.4],
                        }}
                        transition={{
                          duration: 0.8,
                          repeat: Infinity,
                          delay: dot * 0.16,
                          ease: 'easeInOut',
                        }}
                      />
                    ))}
                  </div>
                </motion.div>
              )}

              <div ref={messagesEndRef} />
            </div>

            {/* Formulario de entrada */}
            <form
              onSubmit={handleSubmit}
              className="relative p-3 border-t border-white/10 bg-white/[0.02]"
            >
              <div className="flex items-center gap-2 bg-white/5 border border-white/10 focus-within:border-purple-500/60 rounded-2xl px-3 py-1.5 transition-colors">
                <input
                  ref={inputRef}
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  maxLength={MAX_MESSAGE_LENGTH}
                  disabled={isLoading}
                  placeholder="Escribe tu pregunta..."
                  aria-label="Escribe tu pregunta"
                  className="flex-1 bg-transparent text-xs sm:text-sm text-white placeholder:text-gray-500 focus:outline-none py-1.5 disabled:opacity-50"
                />
                <button
                  type="submit"
                  disabled={isLoading || !input.trim()}
                  aria-label="Enviar mensaje"
                  className="w-8 h-8 shrink-0 rounded-xl bg-purple-600 hover:bg-purple-500 disabled:bg-white/10 disabled:text-gray-500 text-white flex items-center justify-center transition-all duration-200 active:scale-95"
                >
                  <Send className="w-3.5 h-3.5" />
                </button>
              </div>

              {showCounter && (
                <div className="flex justify-end mt-1 px-1">
                  <span className={`text-[10px] font-mono ${counterColor}`}>
                    {input.length}/{MAX_MESSAGE_LENGTH}
                  </span>
                </div>
              )}
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Botón flotante + badge sutil */}
      <div className="flex items-center gap-2.5">
        <AnimatePresence>
          {!isOpen && (
            <motion.button
              type="button"
              initial={{ opacity: 0, x: 10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 10 }}
              transition={{ duration: 0.2 }}
              onClick={() => setIsOpen(true)}
              className="hidden sm:flex items-center gap-2 px-3.5 py-2 rounded-full bg-[#0d091a]/90 backdrop-blur-xl border border-purple-500/30 text-xs text-purple-200 hover:border-purple-400/60 hover:text-white shadow-lg shadow-purple-950/50 transition-all"
            >
              <span className="w-2 h-2 rounded-full bg-purple-400 animate-pulse" />
              <span>Pregúntame sobre mi experiencia</span>
            </motion.button>
          )}
        </AnimatePresence>

        <motion.button
          type="button"
          whileHover={{ scale: 1.06 }}
          whileTap={{ scale: 0.94 }}
          onClick={() => setIsOpen((prev) => !prev)}
          aria-label={isOpen ? 'Cerrar asistente' : 'Abrir asistente de IA'}
          className="relative w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-gradient-to-tr from-purple-600 to-blue-500 text-white shadow-[0_0_25px_rgba(147,51,234,0.45)] hover:shadow-[0_0_32px_rgba(147,51,234,0.65)] border border-white/15 flex items-center justify-center transition-shadow"
        >
          <AnimatePresence mode="wait" initial={false}>
            {isOpen ? (
              <motion.span
                key="close"
                initial={{ rotate: -90, opacity: 0 }}
                animate={{ rotate: 0, opacity: 1 }}
                exit={{ rotate: 90, opacity: 0 }}
                transition={{ duration: 0.15 }}
              >
                <X className="w-6 h-6" />
              </motion.span>
            ) : (
              <motion.span
                key="open"
                initial={{ rotate: 90, opacity: 0 }}
                animate={{ rotate: 0, opacity: 1 }}
                exit={{ rotate: -90, opacity: 0 }}
                transition={{ duration: 0.15 }}
                className="relative"
              >
                <MessageSquare className="w-6 h-6" />
                <Sparkles className="w-3 h-3 text-purple-100 absolute -top-1.5 -right-1.5" />
              </motion.span>
            )}
          </AnimatePresence>
        </motion.button>
      </div>
    </div>
  );
};

export default PortfolioChatWidget;
