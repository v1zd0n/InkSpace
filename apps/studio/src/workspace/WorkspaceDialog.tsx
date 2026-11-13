import { announce } from '@ssb/a11y';
import { newBlock, renderDocument, registry } from '@ssb/blocks';
import { blockSchema } from '@ssb/schema';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { create } from 'zustand';
import {
  mediaDetails,
  workspaceKinds,
  entrySchema,
  snapshotSchema,
  type WorkspaceEntry,
  type WorkspaceInput,
} from '../../../../services/api/src/workspace/contracts';
import { uploadMedia } from '../api/blog';
import { ApiError } from '../api/client';
import { useModal } from '../blog/useModal';
import { useEditorStore } from '../editor/editorStore';
import { autosaver, useSaveStatus } from '../editor/save/autosave';
import { usePaintBridge } from '../paint/drawings/paintBridge';
import { paths } from '../paths';
import { listWorkspace, saveWorkspace, workspaceRequest } from './api';
import { importSectionMedia, insertReusable, selectedSection } from './blocks';

type Kind = WorkspaceInput['kind'];
export const useWorkspace = create<{
  open: boolean;
  tab: Kind;
  show(tab?: Kind): void;
  close(): void;
}>((set) => ({
  open: false,
  tab: 'media',
  show: (tab = 'media') => set({ open: true, tab }),
  close: () => set({ open: false }),
}));

export async function flushWorkspace() {
  await autosaver.flush();
  if (useSaveStatus.getState().status !== 'saved') throw new Error('Unsaved changes');
}

export function WorkspaceButton() {
  const { t } = useTranslation('workspace');
  return (
    <button
      type="button"
      className="button button--small"
      onClick={() => useWorkspace.getState().show()}
    >
      {t('library')}
    </button>
  );
}

/** One durable workspace for uploaded pictures, reusable sections and full-site versions. */
export function WorkspaceDialog({ projectId }: { projectId: string }) {
  const open = useWorkspace((state) => state.open);
  return open ? <WorkspaceContent key={projectId} projectId={projectId} /> : null;
}

function WorkspaceContent({ projectId }: { projectId: string }) {
  const { t, i18n } = useTranslation('workspace');
  const navigate = useNavigate();
  const tab = useWorkspace((state) => state.tab);
  const close = useWorkspace((state) => state.close);
  const ref = useRef<HTMLDialogElement>(null);
  useModal(ref, 'input');
  const [items, setItems] = useState<WorkspaceEntry[]>([]);
  const [revision, setRevision] = useState('');
  const [search, setSearch] = useState('');
  const [name, setName] = useState('');
  const [folder, setFolder] = useState('');
  const [alt, setAlt] = useState('');
  const [chosen, setChosen] = useState<WorkspaceEntry | null>(null);
  const [previewPageId, setPreviewPageId] = useState('');
  const [busy, setBusy] = useState(true);
  const [problem, setProblem] = useState('');
  const [confirm, setConfirm] = useState<'remove' | 'restore' | null>(null);
  const page = useEditorStore((state) => state.page);
  const selected = useEditorStore((state) => state.selectedBlockId);
  const section = page ? selectedSection(page, selected) : undefined;
  const load = async () => {
    const data = await listWorkspace(projectId, tab);
    setItems(data.items);
    setRevision(data.revision);
  };
  useEffect(() => {
    let active = true;
    void (async () => {
      if (tab === 'version') await flushWorkspace();
      return listWorkspace(projectId, tab);
    })()
      .then((data) => {
        if (active) {
          setItems(data.items);
          setRevision(data.revision);
        }
      })
      .catch(() => {
        if (active) setProblem(t('error'));
      })
      .finally(() => {
        if (active) setBusy(false);
      });
    return () => {
      active = false;
    };
  }, [projectId, tab, t]);
  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setProblem('');
    try {
      await action();
      await load();
      announce(t('saved'));
    } catch (error) {
      setProblem(t(error instanceof ApiError && error.status === 409 ? 'conflict' : 'error'));
    } finally {
      setBusy(false);
    }
  };
  const choose = (item: WorkspaceEntry) => {
    if (item.kind === 'version') {
      setBusy(true);
      setProblem('');
      void workspaceRequest(projectId, `/${item.id}`)
        .then((data) => {
          setChosen(entrySchema.parse(data));
          setName(item.name);
          setConfirm(null);
        })
        .catch(() => setProblem(t('error')))
        .finally(() => setBusy(false));
      return;
    }
    setChosen(item);
    setName(item.name);
    setConfirm(null);
    if (item.kind === 'media') {
      const details = mediaDetails.parse(item.data);
      setFolder(details.folder);
      setAlt(details.alt);
    }
  };
  const upload = async (file: File) => {
    const uploaded = await uploadMedia(projectId, file);
    const saved = await saveWorkspace(projectId, {
      kind: 'media',
      name: file.name.slice(0, 120),
      data: { url: uploaded.url, alt: '', folder: '' },
    });
    choose(saved);
  };
  const snapshot = chosen?.kind === 'version' ? snapshotSchema.safeParse(chosen.data) : null;
  const savedSite = snapshot?.success ? snapshot.data : null;
  return (
    <dialog
      ref={ref}
      className="dialog workspace-dialog"
      aria-labelledby="workspace-title"
      onCancel={(event) => {
        if (event.target === event.currentTarget) {
          event.preventDefault();
          if (!busy) close();
        }
      }}
    >
      <div className="workspace-heading">
        <h2 id="workspace-title">{t('library')}</h2>
        <button type="button" className="button" disabled={busy} onClick={close}>
          {t('close')}
        </button>
      </div>
      <div className="workspace-tabs" role="group" aria-label={t('library')}>
        {workspaceKinds.map((kind) => (
          <button
            type="button"
            className="button"
            key={kind}
            aria-pressed={tab === kind}
            disabled={busy}
            onClick={() => {
              if (kind === tab) return;
              setChosen(null);
              setSearch('');
              setName('');
              setProblem('');
              setConfirm(null);
              setItems([]);
              setPreviewPageId('');
              setBusy(true);
              useWorkspace.setState({ tab: kind });
            }}
          >
            {t(kind)}
          </button>
        ))}
      </div>
      <label className="field__label">
        {t('search')}
        <input
          className="field__input"
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      </label>
      {problem && <p role="alert">{problem}</p>}
      {busy && <p role="status">{t('loading')}</p>}
      <div className="workspace-body">
        <div>
          <ul className="workspace-items">
            {items
              .filter((item) =>
                `${item.name} ${JSON.stringify(item.kind === 'media' ? item.data : '')}`
                  .toLocaleLowerCase()
                  .includes(search.toLocaleLowerCase()),
              )
              .map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    className="workspace-item"
                    aria-pressed={chosen?.id === item.id}
                    onClick={() => choose(item)}
                  >
                    {item.kind === 'media' && (
                      <img src={mediaDetails.parse(item.data).url} alt="" loading="lazy" />
                    )}
                    <strong>{item.name}</strong>
                    {item.kind === 'version' && (
                      <time dateTime={item.createdAt}>
                        {new Date(item.createdAt).toLocaleString(i18n.language)}
                      </time>
                    )}
                  </button>
                </li>
              ))}
          </ul>
          {!items.length && !busy && <p>{t('empty')}</p>}
        </div>
        <div className="workspace-detail">
          <label className="field__label">
            {t('name')}
            <input
              className="field__input"
              value={name}
              maxLength={120}
              onChange={(event) => setName(event.target.value)}
            />
          </label>
          {tab === 'media' && (
            <>
              <label className="field__label">
                {t('upload')}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  disabled={busy}
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    event.target.value = '';
                    if (file) void run(() => upload(file));
                  }}
                />
              </label>
              <p>{t('cropNotNeeded')}</p>
              <button
                type="button"
                className="button"
                disabled={busy || !usePaintBridge.getState().engine}
                onClick={() =>
                  void run(async () => {
                    const blob = await usePaintBridge.getState().engine?.toBlob('image/png');
                    if (!blob) throw new Error('No painting');
                    await upload(
                      new File([blob], `${name.trim() || 'drawing'}.png`, { type: 'image/png' }),
                    );
                  })
                }
              >
                {t('exportPaint')}
              </button>
              {chosen?.kind === 'media' && (
                <>
                  <label className="field__label">
                    {t('folder')}
                    <input
                      className="field__input"
                      value={folder}
                      maxLength={80}
                      onChange={(event) => setFolder(event.target.value)}
                    />
                  </label>
                  <label className="field__label" htmlFor="workspace-image-description">
                    {t('alt')}
                  </label>
                  <textarea
                    id="workspace-image-description"
                    className="field__input"
                    value={alt}
                    maxLength={250}
                    onChange={(event) => setAlt(event.target.value)}
                  />
                  <button
                    type="button"
                    className="button"
                    disabled={busy || !name.trim()}
                    onClick={() =>
                      void run(async () => {
                        const saved = await saveWorkspace(projectId, {
                          kind: 'media',
                          name,
                          data: { ...mediaDetails.parse(chosen.data), alt, folder },
                        });
                        setChosen(saved);
                      })
                    }
                  >
                    {t('save')}
                  </button>
                  <button
                    type="button"
                    className="button button--primary"
                    disabled={busy}
                    onClick={() => {
                      if (!alt.trim()) {
                        setProblem(t('descriptionRequired'));
                        return;
                      }
                      insertReusable(
                        newBlock('image', {
                          props: {
                            src: mediaDetails.parse(chosen.data).url,
                            alt,
                            decorative: false,
                          },
                        }),
                        t('imported'),
                      );
                      close();
                    }}
                  >
                    {t('insert')}
                  </button>
                </>
              )}
            </>
          )}
          {tab === 'section' && (
            <>
              <p>
                {section
                  ? t('selected', { name: String(section.props.label ?? t('savedSection')) })
                  : t('sectionHint')}
              </p>
              <button
                type="button"
                className="button"
                disabled={busy || !section || !name.trim()}
                onClick={() =>
                  void run(async () => {
                    if (section)
                      await saveWorkspace(projectId, { kind: 'section', name, data: section });
                  })
                }
              >
                {t('saveSection')}
              </button>
              {chosen?.kind === 'section' && (
                <button
                  type="button"
                  className="button button--primary"
                  disabled={busy}
                  onClick={() =>
                    void run(async () => {
                      const block = await importSectionMedia(
                        blockSchema.parse(chosen.data),
                        projectId,
                      );
                      insertReusable(block, t('imported'));
                      close();
                    })
                  }
                >
                  {t('insert')}
                </button>
              )}
            </>
          )}
          {tab === 'version' && (
            <>
              <button
                type="button"
                className="button"
                disabled={busy || !name.trim()}
                onClick={() =>
                  void run(async () => {
                    await flushWorkspace();
                    await saveWorkspace(projectId, { kind: 'version', name, data: {} });
                  })
                }
              >
                {t('capture')}
              </button>
              {savedSite && (
                <>
                  <p>{t('versionPages', { count: savedSite.pages.length })}</p>
                  <label className="field__label">
                    {t('previewPage')}
                    <select
                      className="field__input"
                      value={previewPageId || savedSite.pages[0]!.id}
                      onChange={(event) => setPreviewPageId(event.target.value)}
                    >
                      {savedSite.pages.map((savedPage) => (
                        <option key={savedPage.id} value={savedPage.id}>
                          {savedPage.title}
                        </option>
                      ))}
                    </select>
                  </label>
                  <p>{t('restoreHint')}</p>
                  <iframe
                    className="workspace-preview"
                    title={t('preview')}
                    sandbox=""
                    srcDoc={renderDocument(
                      savedSite.pages.find((p) => p.id === previewPageId) ?? savedSite.pages[0]!,
                      { registry, tokens: savedSite.tokens, settings: savedSite.settings },
                    )}
                  />
                  <button
                    type="button"
                    className="button"
                    disabled={busy}
                    onClick={() => setConfirm('restore')}
                  >
                    {t('restore')}
                  </button>
                </>
              )}
            </>
          )}
          {chosen && chosen.kind !== 'media' && (
            <button
              type="button"
              className="button"
              disabled={busy}
              onClick={() => setConfirm('remove')}
            >
              {t('remove')}
            </button>
          )}
          {confirm && (
            <div role="group" aria-label={confirm === 'remove' ? t('confirmDelete') : t('restore')}>
              <p>{confirm === 'remove' ? t('confirmDelete') : t('restoreHint')}</p>
              <button
                type="button"
                className="button button--primary"
                disabled={busy}
                onClick={() =>
                  void run(async () => {
                    if (!chosen) return;
                    if (confirm === 'remove') {
                      await workspaceRequest(chosen.projectId, `/${chosen.id}`, 'DELETE');
                      setChosen(null);
                      setConfirm(null);
                    } else {
                      await flushWorkspace();
                      await workspaceRequest(projectId, `/${chosen.id}/restore`, 'POST', {
                        revision,
                        backupName: t('beforeRestore'),
                      });
                      close();
                      useEditorStore.getState().closeProject();
                      const mode = new URLSearchParams(window.location.search).get('mode');
                      await navigate(
                        paths.editor(projectId) + (mode ? `?mode=${encodeURIComponent(mode)}` : ''),
                      );
                      window.location.reload();
                    }
                  })
                }
              >
                {t('apply')}
              </button>
              <button
                type="button"
                className="button"
                disabled={busy}
                onClick={() => setConfirm(null)}
              >
                {t('cancel')}
              </button>
            </div>
          )}
        </div>
      </div>
    </dialog>
  );
}
