import { useCallback, useEffect, useState } from 'react';
import { Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import { ROUTES, chatConversation } from '@/routes';
import { CHAT_SCENARIOS } from '@/data/chatScenarios';
import { deleteConversation, listConversations } from '@/services/smileApi';
import PageHeader from '@/components/layout/PageHeader';
import ComingSoon from '@/components/ui/ComingSoon';
import ChatSession from './ChatSession';
import ChatHistory from './parts/ChatHistory';
import ConfirmDialog from './parts/ConfirmDialog';
import Icon from '@/components/ui/Icon';
import styles from './ChatPage.module.css';

/** Most conversations the history shows (the API's maximum for GET /api/conversations). */
const HISTORY_LIMIT = 100;

/**
 * Drop a Home question from the browser's history entry, so a reload does not send it again. This bypasses the router
 * on purpose: navigating would give the entry a new key and remount the session that is waiting for the answer.
 */
function forgetQuestion() {
  const { state } = window.history;
  if (state?.usr?.question) window.history.replaceState({ ...state, usr: undefined }, '');
}

/**
 * Figma „Chat“ (AGALL-137): history on the left, the conversation on the right.
 * /chat                      → new chat
 * /chat/:scenario            → new conversation about a sample occasion (mail | termin)
 * /chat/verlauf/:id          → saved conversation from PostgreSQL
 * /chat with state.chatContext → new chat about a real occasion, e.g. the weekly update (AGALL-143)
 * /chat with state.question    → new chat that sends this question at once, e.g. from the Home hero (AGALL-162)
 */
export default function ChatPage() {
  const { scenarioId, conversationId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  // A context handed over by navigation (e.g. „Ansehen“ in the weekly update); only for a new chat.
  const chatContext = !scenarioId && !conversationId ? (location.state?.chatContext ?? null) : null;
  // A question typed on Home; the session sends it once, then it is dropped from the history entry (see below).
  const question = !scenarioId && !conversationId ? (location.state?.question ?? null) : null;
  const [resetCount, setResetCount] = useState(0);
  const [conversations, setConversations] = useState(null);
  const [historyError, setHistoryError] = useState('');
  const [historyCollapsed, setHistoryCollapsed] = useState(false);
  const [toDelete, setToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  // When a new conversation gets its id, the URL changes but the running session keeps its key and stays.
  // `created` = { id, key, reached }: `reached` once the URL shows the id. When the URL then leaves it, the reset
  // gives every route a fresh key, so opening the conversation again loads it like any saved one.
  const [created, setCreated] = useState(null);
  if (created && !created.reached && conversationId === created.id) setCreated({ ...created, reached: true });
  if (created?.reached && conversationId !== created.id) {
    setCreated(null);
    setResetCount((c) => c + 1);
  }
  const newChatKey = chatContext ? `kontext-${location.key}` : question ? `frage-${location.key}` : 'neu';
  const routeKey = `${scenarioId ?? conversationId ?? newChatKey}-${resetCount}`;
  const sessionKey = created && (conversationId ?? created.id) === created.id ? created.key : routeKey;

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
    setCreated(null);
    setResetCount((c) => c + 1);
    navigate(ROUTES.chat);
  };

  const handleCreated = (id) => {
    setCreated({ id, key: sessionKey, reached: false });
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
          key={sessionKey}
          scenario={scenario}
          context={chatContext}
          question={question}
          onQuestionSent={forgetQuestion}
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
