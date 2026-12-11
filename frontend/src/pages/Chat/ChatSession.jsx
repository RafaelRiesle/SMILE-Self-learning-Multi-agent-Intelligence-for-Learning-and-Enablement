import { useEffect, useRef, useState } from 'react';
import { deleteConversation, getConversation, getServices, sendChatMessage } from '@/services/smileApi';
import { CHAT_SCENARIOS } from '@/data/chatScenarios';
import Button from '@/components/ui/Button';
import ChatWelcome from './parts/ChatWelcome';
import ChatComposer from './parts/ChatComposer';
import { ContextNote, UserMessage, Recommendation, SmileReply, PendingReply } from './parts/ChatMessages';
import styles from './ChatPage.module.css';

let nextId = 0;
const localId = () => `m${(nextId += 1)}`;

/** Einstieg eines Beispiel-Anlasses (statische Inhalte aus chatScenarios.js) */
const scenarioIntro = (scenario) => [
  { id: localId(), type: 'context', scenario },
  { id: localId(), type: 'user', text: scenario.question },
  { id: localId(), type: 'recommendation', scenario },
];

/** Gespeicherte Nachricht aus der DB -> Anzeige */
const fromServer = (m) =>
  m.role === 'user' ? { id: localId(), type: 'user', text: m.text } : { id: localId(), type: 'smile', ...m };

/**
 * Ein Gesprächsverlauf. Wird über `key` neu gestartet („Neuer Chat").
 * Profil und Dienst-Schalter liest das Backend selbst aus der Datenbank.
 */
export default function ChatSession({ scenario: scenarioProp, conversationId: initialId, onCreated, onNewChat }) {
  const [scenario, setScenario] = useState(scenarioProp);
  const [conversationId, setConversationId] = useState(initialId ?? null);
  const [messages, setMessages] = useState(() => (scenarioProp ? scenarioIntro(scenarioProp) : []));
  const [loading, setLoading] = useState(Boolean(initialId));
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [appliedMethods, setAppliedMethods] = useState([]); // bereits markierte Methoden (aus der DB)
  const [serviceLabels, setServiceLabels] = useState({}); // id -> name from GET /api/services, for „Verbundene Quellen"
  const historyRef = useRef(null);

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

  // Gespeichertes Gespräch laden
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
      .catch((e) => !cancelled && setError(e.status === 404 ? 'Dieses Gespräch gibt es nicht (mehr).' : e.message))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [initialId]);

  useEffect(() => {
    const el = historyRef.current;
    if (el && messages.length > 3) el.scrollTop = el.scrollHeight;
  }, [messages, pending]);

  const handleSend = async (text) => {
    setMessages((m) => [...m, { id: localId(), type: 'user', text }]);
    setPending(true);
    setError('');
    try {
      const reply = await sendChatMessage({
        message: text,
        conversationId: conversationId ?? undefined,
        scenario: scenario?.id,
        context: scenario ? { source: scenario.source, title: scenario.title, detail: scenario.detail } : undefined,
      });
      setMessages((m) => [...m, { id: localId(), type: 'smile', ...reply }]);
      if (!conversationId) {
        setConversationId(reply.conversationId);
        onCreated?.(reply.conversationId);
      }
    } catch (e) {
      setError(e.message);
    } finally {
      setPending(false);
    }
  };

  const handleDelete = async () => {
    if (!window.confirm('Dieses Gespräch endgültig löschen?')) return;
    try {
      await deleteConversation(conversationId);
      onNewChat();
    } catch (e) {
      setError(e.message);
    }
  };

  const isEmpty = messages.length === 0 && !loading && !initialId;

  return (
    <div className={`${styles.chat} ${isEmpty ? styles.chatEmpty : ''}`}>
      {isEmpty ? (
        <ChatWelcome />
      ) : (
        <>
          <div className={styles.actions}>
            <p className="t-label c-muted">{scenario?.topic ?? 'Dein Gespräch mit SMILE'}</p>
            <div className={styles.actionButtons}>
              {conversationId && (
                <button type="button" className={`t-small c-muted ${styles.deleteButton}`} onClick={handleDelete}>
                  Löschen
                </button>
              )}
              <Button variant="outline" className={styles.newChat} onClick={onNewChat}>
                Neuer Chat
              </Button>
            </div>
          </div>

          <div ref={historyRef} className={styles.history} aria-live="polite" aria-busy={loading}>
            {loading && <p className="t-small c-muted">Gespräch wird geladen …</p>}
            {messages.map((msg) => {
              switch (msg.type) {
                case 'context':
                  return <ContextNote key={msg.id} scenario={msg.scenario} />;
                case 'user':
                  return <UserMessage key={msg.id} text={msg.text} />;
                case 'recommendation':
                  return <Recommendation key={msg.id} scenario={msg.scenario} conversationId={conversationId} appliedMethods={appliedMethods} />;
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
            {pending && <PendingReply />}
          </div>
        </>
      )}

      {error && (
        <p className={`t-small c-danger ${styles.error}`} role="alert">
          {error}
        </p>
      )}
      <ChatComposer onSend={handleSend} disabled={pending || loading} />
    </div>
  );
}
