import { useCallback, useEffect, useRef, useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { ROUTES, chatConversation } from '@/routes';
import { CHAT_SCENARIOS } from '@/data/chatScenarios';
import { deleteConversation, listConversations } from '@/services/smileApi';
import PageHeader from '@/components/layout/PageHeader';
import ComingSoon from '@/components/ui/ComingSoon';
import ChatSession from './ChatSession';
import ChatHistory from './parts/ChatHistory';
import ConfirmDialog from './parts/ConfirmDialog';
import Icon from './parts/icons';
import styles from './ChatPage.module.css';

/** Most conversations the history shows (the API's maximum for GET /api/conversations). */
const HISTORY_LIMIT = 100;

/**
 * Figma „Chat“ (AGALL-137): history on the left, the conversation on the right.
 * /chat                      → new chat
 * /chat/:scenario            → new conversation about a sample occasion (mail | termin)
 * /chat/verlauf/:id          → saved conversation from PostgreSQL
 */
export default function ChatPage() {
  const { scenarioId, conversationId } = useParams();
  const navigate = useNavigate();
  const [resetCount, setResetCount] = useState(0);
  const [conversations, setConversations] = useState(null);
  const [historyError, setHistoryError] = useState('');
  const [historyCollapsed, setHistoryCollapsed] = useState(false);
  const [toDelete, setToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  // When a new conversation gets its id, the URL changes but the running session stays.
  const createdIdRef = useRef(null);
  const keyRef = useRef(null);
  const routeKey = `${scenarioId ?? conversationId ?? 'neu'}-${resetCount}`;
  if (!(conversationId && conversationId === createdIdRef.current)) keyRef.current = routeKey;

  const loadHistory = useCallback(() => {
    listConversations(HISTORY_LIMIT)
      .then((list) => {
        setConversations(list);
        setHistoryError('');
      })
      .catch(() => setHistoryError('Der Verlauf konnte nicht geladen werden.'));
  }, []);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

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

  const closeDeleteDialog = () => {
    setToDelete(null);
    setDeleteError('');
  };

  const confirmDelete = async () => {
    setDeleting(true);
    try {
      await deleteConversation(toDelete.id);
      if (toDelete.id === conversationId) startNewChat();
      closeDeleteDialog();
      loadHistory();
    } catch (e) {
      setDeleteError(e.message);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <>
      <PageHeader
        title="Chat"
        actions={
          <ComingSoon feature="commandLibrary">
            <button type="button" disabled className={`t-label ${styles.libraryButton}`}>
              <Icon name="book" size={18} />
              Befehlsbibliothek
            </button>
          </ComingSoon>
        }
      />
      <div className={styles.chat}>
        <ChatHistory
          conversations={conversations}
          loadError={historyError}
          activeId={conversationId ?? null}
          collapsed={historyCollapsed}
          onToggle={() => setHistoryCollapsed((c) => !c)}
          onOpen={(id) => navigate(chatConversation(id))}
          onNew={startNewChat}
          onRequestDelete={setToDelete}
        />
        <ChatSession
          key={keyRef.current}
          scenario={scenario}
          conversationId={conversationId}
          onCreated={handleCreated}
          onAnswered={loadHistory}
        />
      </div>
      <ConfirmDialog
        open={toDelete !== null}
        title="Gespräch löschen?"
        text={toDelete ? `„${toDelete.title}“ wird endgültig gelöscht. Das kannst du nicht rückgängig machen.` : ''}
        confirmLabel="Endgültig löschen"
        busy={deleting}
        error={deleteError}
        onCancel={closeDeleteDialog}
        onConfirm={confirmDelete}
      />
    </>
  );
}
