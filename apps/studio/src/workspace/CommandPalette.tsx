import { registry } from '@ssb/blocks';
import { walk } from '@ssb/schema';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate } from 'react-router';
import { useModal } from '../blog/useModal';
import { useEditorStore } from '../editor/editorStore';
import { useEditorMode } from '../editor/editorMode';
import { pageAddress } from '../editor/pages/PagesMenu';
import { libraryTypes, starterBlock } from '../editor/library/insertPlace';
import { blockLabels } from '../editor/blockLabels';
import { useDock } from '../editor/dock/dockStore';
import { useSettingsTab } from '../editor/voice/voiceStore';
import { useAssistantStore } from '../editor/assistant/assistantStore';
import { flushWorkspace, useWorkspace } from './WorkspaceDialog';
import { insertReusable } from './blocks';

export function matchesSearch(label: string, query: string): boolean {
  const text = label.toLocaleLowerCase().normalize('NFKC');
  return query
    .trim()
    .toLocaleLowerCase()
    .normalize('NFKC')
    .split(/\s+/)
    .every((word) => text.includes(word));
}
export function CommandPalette() {
  const shortcut = /Mac/.test(navigator.platform) ? '⌘K' : 'Ctrl+K';
  const { t, i18n } = useTranslation('workspace');
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const listener = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k' && !event.altKey) {
        if (document.querySelector('dialog[open]')) return;
        event.preventDefault();
        setOpen(true);
      }
    };
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, []);
  return (
    <>
      <button
        type="button"
        className="button button--small"
        aria-keyshortcuts="Control+k Meta+k"
        onClick={() => setOpen(true)}
      >
        {t('commandTitle')} <kbd>{shortcut}</kbd>
      </button>
      {open && <PaletteContent language={i18n.language} close={() => setOpen(false)} />}
    </>
  );
}
function PaletteContent({ language, close }: { language: string; close(): void }) {
  const { t } = useTranslation('workspace');
  const ref = useRef<HTMLDialogElement>(null);
  useModal(ref, 'input');
  const [query, setQuery] = useState(''),
    [error, setError] = useState('');
  const page = useEditorStore((state) => state.page),
    site = useEditorStore((state) => state.site);
  const projectId = useEditorStore((state) => state.projectId);
  const [, setMode] = useEditorMode();
  const navigate = useNavigate();
  const location = useLocation();
  const actions: { id: string; label: string; run(): void | Promise<void> }[] = [];
  for (const kind of ['media', 'section', 'version'] as const)
    actions.push({
      id: kind,
      label: `${t('openAction')} ${t(kind)}`,
      run: () => {
        close();
        useWorkspace.getState().show(kind);
      },
    });
  actions.push({
    id: 'assistant',
    label: t('openSnail'),
    run: () => {
      close();
      useAssistantStore.getState().setOpen(true);
    },
  });
  actions.push({
    id: 'background',
    label: t('changeBackground'),
    run: () => {
      close();
      setMode('blocks');
      useDock.getState().show('settings');
      useSettingsTab.getState().setTab('theme');
    },
  });
  for (const item of site?.pages ?? [])
    actions.push({
      id: `page-${item.id}`,
      label: `${t('pageResult')}: ${item.title}`,
      run: async () => {
        await flushWorkspace();
        close();
        await navigate(pageAddress(projectId!, item.id, location.search));
      },
    });
  if (page)
    walk(page.root, (block) => {
      if (block.type === 'page') return;
      const content = block.props.text ?? block.props.label ?? block.props.alt ?? '';
      actions.push({
        id: `block-${block.id}`,
        label: `${t('elementResult')}: ${blockLabels(block.type, language)?.name ?? block.type} ${String(content).slice(0, 180)}`,
        run: () => {
          close();
          setMode('blocks');
          useEditorStore.getState().selectBlock(block.id);
          useDock.getState().show('settings');
        },
      });
    });
  for (const type of libraryTypes(registry))
    actions.push({
      id: `add-${type}`,
      label:
        type === 'image'
          ? t('addImageAction')
          : `${t('addAction')} ${blockLabels(type, language)?.name ?? type}`,
      run: () => {
        insertReusable(starterBlock(type), t('imported'));
        close();
        setMode('blocks');
      },
    });
  const results = actions.filter((action) => matchesSearch(action.label, query)).slice(0, 50);
  const run = (action: (typeof actions)[number]) => {
    void Promise.resolve()
      .then(() => action.run())
      .catch(() => setError(t('error')));
  };
  return (
    <dialog
      ref={ref}
      className="dialog command-palette"
      aria-labelledby="command-title"
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
    >
      <h2 id="command-title">{t('commandTitle')}</h2>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (results[0]) run(results[0]);
        }}
      >
        <label className="field__label">
          {t('commandSearch')}
          <input
            type="search"
            className="field__input"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'ArrowDown') {
                event.preventDefault();
                ref.current?.querySelector<HTMLElement>('[data-command]')?.focus();
              }
            }}
          />
        </label>
      </form>
      {error && <p role="alert">{error}</p>}
      <p role="status">{t('resultCount', { count: results.length })}</p>
      <ul className="command-results">
        {results.map((action) => (
          <li key={action.id}>
            <button
              data-command
              type="button"
              className="button"
              onClick={() => run(action)}
              onKeyDown={(event) => {
                if (!['ArrowDown', 'ArrowUp'].includes(event.key)) return;
                event.preventDefault();
                const buttons = [
                  ...ref.current!.querySelectorAll<HTMLButtonElement>('[data-command]'),
                ];
                const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
                buttons[
                  (index + (event.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length
                ]?.focus();
              }}
            >
              {action.label}
            </button>
          </li>
        ))}
      </ul>
      <button type="button" className="button" onClick={close}>
        {t('close')}
      </button>
    </dialog>
  );
}
