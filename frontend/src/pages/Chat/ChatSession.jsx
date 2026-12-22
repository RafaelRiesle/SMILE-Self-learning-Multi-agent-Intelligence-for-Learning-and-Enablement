import { useEffect, useRef, useState } from 'react';
import { getConversation, getServices, sendChatMessage } from '@/services/smileApi';
import { CHAT_SCENARIOS } from '@/data/chatScenarios';
import ChatComposer from './parts/ChatComposer';
import ChatEmpty from './parts/ChatEmpty';
import ContextBar from './parts/ContextBar';
import { ErrorReply, ScenarioReply, SmileReply, ThinkingReply, UserMessage } from './parts/ChatMessages';
import styles from './ChatSession.module.css';

let nextId = 0;
const localId = () => `m${(nextId += 1)}`;

/** Opening of a sample occasion (static content from chatScenarios.js). */
const scenarioIntro = (scenario) => [
  { id: localId(), type: 'user', text: scenario.question },
  { id: localId(), type: 'scenario', scenario },
];

/** Stored message from the DB -> display item. */
const fromServer = (m) =>
  m.role === 'user' ? { id: localId(), type: 'user', text: m.text } : { id: localId(), type: 'smile', ...m };

/**
 * One conversation, restarted via `key` („Neuer Chat“). The backend reads profile and data sources from the DB.
 * `onCreated(id)` runs when the first answer gives a new conversation its id, `onAnswered()` after every answer.
 * `question` (from Home) is sent once at the start, then `onQuestionSent()` runs.
 */
export default function ChatSession({
  scenario: scenarioProp,
  context: contextProp = null,
  conversationId: idProp,
  question = null,
  onQuestionSent,
  onCreated,
  onAnswered,
}) {
  // Only the id at mount counts: when the first answer creates the conversation, the URL (and this prop) changes,
  // but the running session must not reload it from the server.
  const [initialId] = useState(idProp);
  const [scenario, setScenario] = useState(scenarioProp);
  // Like the scenario, the occasion (e.g. the weekly update) is kept for the whole session: after the first answer
  // the URL changes and the page no longer passes it, but follow-up questions still need it.
  const [context] = useState(contextProp);
  const [conversationId, setConversationId] = useState(initialId ?? null);
  const [messages, setMessages] = useState(() => (scenarioProp ? scenarioIntro(scenarioProp) : []));
  const [loading, setLoading] = useState(Boolean(initialId));
  const [pending, setPending] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [appliedMethods, setAppliedMethods] = useState([]); // methods already marked as applied (from the DB)
  const [serviceLabels, setServiceLabels] = useState({}); // id -> name from GET /api/services, for „Verbundene Quellen"
  const scrollRef = useRef(null);
  const lastCount = useRef(null);
  const mountedRef = useRef(false); // false once the person has left this session (other conversation, new chat)

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Only names; if the list cannot be loaded, an answer shows the source ids instead.
  useEffect(() => {
    let cancelled = false;
    getServices()
      .then((list) => {
        if (!cancelled && list) setServiceLabels(Object.fromEntries(list.map((s) => [s.id, s.label])));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  // Load a saved conversation.
  useEffect(() => {
    if (!initialId) return undefined;
    let cancelled = false;
    getConversation(initialId)
      .then((conv) => {
        if (cancelled) return;
        const loadedScenario = conv.scenario ? CHAT_SCENARIOS[conv.scenario] : null;
        setScenario(loadedScenario);
        setAppliedMethods(conv.appliedMethods ?? []);
        setMessages([...(loadedScenario ? scenarioIntro(loadedScenario) : []), ...conv.messages.map(fromServer)]);
      })
      .catch((e) => !cancelled && setLoadError(e.status === 404 ? 'Dieses Gespräch gibt es nicht (mehr).' : e.message))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [initialId]);

  // Scroll to the end only for new messages, not when a conversation opens.
  useEffect(() => {
    const count = messages.length + (pending ? 1 : 0);
    const el = scrollRef.current;
    if (el && lastCount.current !== null && count > lastCount.current) el.scrollTop = el.scrollHeight;
    if (!loading) lastCount.current = count;
  }, [messages, pending, loading]);

  /** Ask the backend for an answer to `text`; a failure becomes an error item that can send it again. */
  const requestAnswer = async (text) => {
    setPending(true);
    try {
      const reply = await sendChatMessage({
        message: text,
        conversationId: conversationId ?? undefined,
        scenario: scenario?.id,
        context: occasion ? { source: occasion.source, title: occasion.title, detail: occasion.detail } : undefined,
      });
      // Left while waiting: the answer is saved, so only refresh the history; never navigate back to it.
      if (!mountedRef.current) {
        onAnswered?.();
        return;
      }
      setMessages((m) => [...m, { id: localId(), type: 'smile', ...reply }]);
      if (!conversationId) {
        setConversationId(reply.conversationId);
        onCreated?.(reply.conversationId);
      }
      onAnswered?.();
    } catch (e) {
      setMessages((m) => [...m, { id: localId(), type: 'error', text, detail: e.message }]);
    } finally {
      setPending(false);
    }
  };

  const handleSend = (text) => {
    setMessages((m) => [...m.filter((msg) => msg.type !== 'error'), { id: localId(), type: 'user', text }]);
    requestAnswer(text);
  };

  // A question handed over from Home is sent once when the session starts; the ref keeps StrictMode's second effect
  // run from sending it twice.
  const questionSent = useRef(false);
  useEffect(() => {
    if (!question || questionSent.current) return;
    questionSent.current = true;
    handleSend(question);
    onQuestionSent?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only the question at mount counts
  }, []);

  const handleRetry = (text) => {
    setMessages((m) => m.filter((msg) => msg.type !== 'error'));
    requestAnswer(text);
  };

  // What the conversation is about: a sample occasion (mail | termin) or a real one handed over (weekly update).
  const occasion = scenario ?? context;

  const isEmpty = messages.length === 0 && !loading && !initialId;

  return (
    <section aria-label="Gespräch" className={styles.session}>
      {occasion && <ContextBar occasion={occasion} example={Boolean(scenario)} />}

      <div ref={scrollRef} className={styles.scroll}>
        {isEmpty ? (
          <ChatEmpty />
        ) : (
          <div className={styles.messages} aria-live="polite" aria-busy={loading}>
            {loading && <p className="t-small c-muted">Gespräch wird geladen …</p>}
            {loadError && (
              <p className="t-small c-danger" role="alert">
                {loadError}
              </p>
            )}
            {messages.map((msg) => {
              switch (msg.type) {
                case 'user':
                  return <UserMessage key={msg.id} text={msg.text} />;
                case 'scenario':
                  return (
                    <ScenarioReply
                      key={msg.id}
                      scenario={msg.scenario}
                      conversationId={conversationId}
                      appliedMethods={appliedMethods}
                    />
                  );
                case 'error':
                  return (
                    <ErrorReply
                      key={msg.id}
                      detail={msg.detail}
                      onRetry={() => handleRetry(msg.text)}
                      retryDisabled={pending}
                    />
                  );
                default:
                  return (
                    <SmileReply
                      key={msg.id}
                      {...msg}
                      conversationId={conversationId}
                      appliedMethods={appliedMethods}
                      serviceLabels={serviceLabels}
                    />
                  );
              }
            })}
            {pending && <ThinkingReply />}
          </div>
        )}
      </div>

      <ChatComposer onSend={handleSend} busy={pending} disabled={loading || Boolean(loadError)} />
    </section>
  );
}
