import { useEffect, useId, useRef, useState } from 'react';
import ComingSoon from '@/components/ui/ComingSoon';
import Icon from '@/components/ui/Icon';
import { formatHistoryDate, groupConversations } from './historyGroups';
import styles from './ChatHistory.module.css';

/** Return the enabled menu items of a row menu. */
const enabledItems = (menu) => [...(menu?.querySelectorAll('[role="menuitem"]:not([disabled])') ?? [])];

/** "…" menu of one history row: delete now; pin, rename and archive are still planned. */
function RowMenu({ title, onDelete }) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);
  const buttonRef = useRef(null);
  const label = `Aktionen für „${title}“`;

  useEffect(() => {
    if (!open) return undefined;
    enabledItems(wrapRef.current)[0]?.focus();
    const onDown = (e) => !wrapRef.current?.contains(e.target) && setOpen(false);
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  const onKeyDown = (e) => {
    const items = enabledItems(wrapRef.current);
    const i = items.indexOf(document.activeElement);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const step = e.key === 'ArrowDown' ? 1 : -1;
      items[(i + step + items.length) % items.length]?.focus();
    } else if (e.key === 'Escape') {
      e.stopPropagation();
      setOpen(false);
      buttonRef.current?.focus();
    } else if (e.key === 'Tab') {
      setOpen(false);
    }
  };

  return (
    <div ref={wrapRef} className={styles.menuWrap} onKeyDown={onKeyDown}>
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={label}
        className={styles.iconButton}
        onClick={() => setOpen((o) => !o)}
      >
        <Icon name="more" />
      </button>
      {open && (
        <div role="menu" aria-label={label} className={styles.menu}>
          <ComingSoon feature="conversationActions">
            {[
              ['pin', 'Anheften'],
              ['pencil', 'Umbenennen'],
              ['archive', 'Archivieren'],
            ].map(([icon, text]) => (
              <button key={text} type="button" role="menuitem" disabled className={`t-small ${styles.menuItem}`}>
                <Icon name={icon} size={18} />
                {text}
              </button>
            ))}
          </ComingSoon>
          <button
            type="button"
            role="menuitem"
            className={`t-small ${styles.menuItem} ${styles.danger}`}
            onClick={() => {
              setOpen(false);
              onDelete();
            }}
          >
            <Icon name="trash" size={18} />
            Löschen
          </button>
        </div>
      )}
    </div>
  );
}

/**
 * Figma „Chat“, left column: new chat, search over the titles, conversations grouped by date, collapsible.
 * `conversations` is null while the list loads.
 */
export default function ChatHistory({
  conversations,
  loadError,
  activeId,
  collapsed,
  onToggle,
  onOpen,
  onNew,
  onRequestDelete,
}) {
  const searchId = useId();
  const [query, setQuery] = useState('');
  // Reference time for the date groups, fixed while the page is open.
  const [now] = useState(() => new Date());

  if (collapsed) {
    return (
      <aside aria-label="Gesprächsverlauf" className={`${styles.history} ${styles.collapsed}`}>
        <button
          type="button"
          aria-label="Verlauf einblenden"
          aria-expanded={false}
          title="Verlauf einblenden"
          className={styles.iconButton}
          onClick={onToggle}
        >
          <Icon name="panel" />
        </button>
        <button type="button" aria-label="Neuer Chat" title="Neuer Chat" className={styles.newIcon} onClick={onNew}>
          <Icon name="plus" />
        </button>
      </aside>
    );
  }

  const groups = groupConversations(conversations ?? [], query, now);

  return (
    <aside aria-label="Gesprächsverlauf" className={styles.history}>
      <div className={styles.top}>
        <div className={styles.topRow}>
          <button type="button" className={`t-label ${styles.newChat}`} onClick={onNew}>
            <Icon name="plus" size={18} />
            Neuer Chat
          </button>
          <button
            type="button"
            aria-label="Verlauf ausblenden"
            aria-expanded={true}
            title="Verlauf ausblenden"
            className={styles.iconButton}
            onClick={onToggle}
          >
            <Icon name="panel" />
          </button>
        </div>
        <div>
          <label htmlFor={searchId} className="t-label c-ink">
            Gespräche durchsuchen
          </label>
          <div className={styles.searchField}>
            <Icon name="search" size={18} className={styles.searchIcon} />
            <input
              id={searchId}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Titel"
              autoComplete="off"
              className={`t-small ${styles.searchInput}`}
            />
          </div>
        </div>
      </div>

      <div className={styles.list}>
        {conversations === null && !loadError && <p className="t-small c-muted">Verlauf wird geladen …</p>}
        {loadError && (
          <p className="t-small c-danger" role="alert">
            {loadError}
          </p>
        )}
        {conversations !== null && groups.length === 0 && (
          <p className="t-small c-muted">{query.trim() ? `Keine Treffer für „${query.trim()}“.` : 'Noch keine Gespräche.'}</p>
        )}
        {groups.map(({ group, items }) => (
          <section key={group} aria-label={group} className={styles.group}>
            <h3 className={`t-mono c-muted ${styles.groupTitle}`}>{group}</h3>
            <ul>
              {items.map((c) => (
                <li key={c.id} className={styles.row}>
                  <button
                    type="button"
                    aria-current={c.id === activeId ? 'true' : undefined}
                    title={c.title}
                    className={`t-small ${styles.rowButton}`}
                    onClick={() => onOpen(c.id)}
                  >
                    <span className={styles.rowTitle}>{c.title}</span>
                    <span className={`t-mono c-muted ${styles.rowDate}`}>{formatHistoryDate(c.updatedAt, now)}</span>
                  </button>
                  <div className={styles.rowMenu}>
                    <RowMenu title={c.title} onDelete={() => onRequestDelete(c)} />
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      <div className={styles.footer}>
        <ComingSoon feature="conversationActions">
          <button type="button" disabled className={`t-label ${styles.footerButton}`}>
            <Icon name="archive" size={18} />
            Archiv
          </button>
        </ComingSoon>
        <ComingSoon feature="historyFilter">
          <button type="button" disabled className={`t-label ${styles.footerButton}`}>
            <Icon name="filter" size={18} />
            Nach Methode oder Modell filtern
          </button>
        </ComingSoon>
      </div>
    </aside>
  );
}
