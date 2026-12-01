import { useRef, useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { ROUTES, chatConversation } from '@/routes';
import { CHAT_SCENARIOS } from '@/data/chatScenarios';
import PageHeader from '@/components/layout/PageHeader';
import ChatSession from './ChatSession';

/**
 * Figma: „Chat" (Einstieg) und „Chat · Kontexttipps" (Gespräch).
 * /chat                      → neuer Chat mit Einstiegsvorschlägen + letzten Gesprächen
 * /chat/:scenario            → neues Gespräch zu einem Beispiel-Anlass (mail | termin)
 * /chat/verlauf/:id          → gespeichertes Gespräch aus PostgreSQL
 */
export default function ChatPage() {
  const { scenarioId, conversationId } = useParams();
  const navigate = useNavigate();
  const [resetCount, setResetCount] = useState(0);

  // Bekommt ein neues Gespräch seine ID, wechselt die URL – die laufende Sitzung bleibt aber erhalten.
  const createdIdRef = useRef(null);
  const keyRef = useRef(null);
  const routeKey = `${scenarioId ?? conversationId ?? 'neu'}-${resetCount}`;
  if (!(conversationId && conversationId === createdIdRef.current)) keyRef.current = routeKey;

  const scenario = scenarioId ? CHAT_SCENARIOS[scenarioId] : null;
  if (scenarioId && !scenario) return <Navigate to={ROUTES.chat} replace />;

  const startNewChat = () => {
    createdIdRef.current = null;
    setResetCount((c) => c + 1);
    navigate(ROUTES.chat);
  };

  const handleCreated = (id) => {
    createdIdRef.current = id;
    navigate(chatConversation(id), { replace: true });
  };

  return (
    <>
      <PageHeader title="Chat" />
      <ChatSession
        key={keyRef.current}
        scenario={scenario}
        conversationId={conversationId}
        onCreated={handleCreated}
        onNewChat={startNewChat}
      />
    </>
  );
}
