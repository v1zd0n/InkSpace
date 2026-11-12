import { announce } from '@ssb/a11y';
import { Focus, LayoutPanelLeft, Minimize2 } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';

import { useDock, workspacePresets, type WorkspacePreset } from './dock/dockStore';
import type { EditorMode } from './editorMode';

/** Workspace choices affect the editor only, never a site's content or history. */
export function WorkspaceControls({
  mode,
  onMode,
}: {
  mode: EditorMode;
  onMode?: ((mode: EditorMode) => void) | undefined;
}) {
  const { t } = useTranslation();
  const focused = useDock((state) => state.focused);
  const details = useRef<HTMLDetailsElement>(null);
  const trigger = useRef<HTMLElement>(null);
  const toggle = () => {
    if (details.current) details.current.open = false;
    const next = !useDock.getState().focused;
    useDock.getState().setFocused(next);
    announce(t(`editor.workspace.${next ? 'focusOn' : 'focusOff'}`));
  };
  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.repeat || document.querySelector('dialog[open]')) return;
      const target = event.target as HTMLElement | null;
      if (
        target?.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"])')
      )
        return;
      if (
        event.code === 'KeyF' &&
        event.shiftKey &&
        !event.ctrlKey &&
        !event.altKey &&
        !event.metaKey
      ) {
        event.preventDefault();
        const focus = !useDock.getState().focused;
        // Do not leave keyboard focus inside a panel that is about to disappear.
        document.querySelector<HTMLButtonElement>('.workspace-focus')?.focus();
        useDock.getState().setFocused(focus);
        announce(t(`editor.workspace.${focus ? 'focusOn' : 'focusOff'}`));
      } else if (event.key === 'Escape') {
        if (details.current?.open) {
          details.current.open = false;
          trigger.current?.focus();
        } else if (useDock.getState().focused) {
          useDock.getState().setFocused(false);
          announce(t('editor.workspace.focusOff'));
        }
      }
    };
    window.addEventListener('keydown', shortcut);
    const dismiss = (event: PointerEvent) => {
      if (
        event.target instanceof Node &&
        !details.current?.contains(event.target) &&
        details.current
      ) {
        details.current.open = false;
      }
    };
    window.addEventListener('pointerdown', dismiss);
    return () => {
      window.removeEventListener('keydown', shortcut);
      window.removeEventListener('pointerdown', dismiss);
    };
  }, [t]);
  const choose = (preset: WorkspacePreset) => {
    useDock.getState().applyPreset(preset, mode);
    if (preset !== 'compact') onMode?.(preset === 'site' ? 'blocks' : 'paint');
    if (details.current) details.current.open = false;
    trigger.current?.focus();
    announce(t('editor.workspace.applied', { name: t(`editor.workspace.presets.${preset}.name`) }));
  };
  return (
    <div className="workspace-controls" role="group" aria-label={t('editor.workspace.label')}>
      <details ref={details} className="workspace-layouts">
        <summary ref={trigger}>
          <LayoutPanelLeft className="icon" aria-hidden="true" />
          {t('editor.workspace.layout')}
        </summary>
        <div className="workspace-layouts__choices">
          <p className="workspace-layouts__intro">{t('editor.workspace.hint')}</p>
          {workspacePresets.map((preset) => (
            <button
              key={preset}
              type="button"
              className="workspace-layouts__choice"
              onClick={() => choose(preset)}
            >
              <span className="workspace-layouts__diagram" data-layout={preset} aria-hidden="true">
                <i />
                <i />
                <i />
              </span>
              <span>
                <strong>{t(`editor.workspace.presets.${preset}.name`)}</strong>
                <span>{t(`editor.workspace.presets.${preset}.hint`)}</span>
              </span>
            </button>
          ))}
        </div>
      </details>
      <button
        type="button"
        className="button button--small workspace-focus"
        aria-pressed={focused}
        aria-keyshortcuts="Shift+F"
        title={t('editor.workspace.shortcut')}
        onClick={toggle}
      >
        {focused ? (
          <Minimize2 className="icon" aria-hidden="true" />
        ) : (
          <Focus className="icon" aria-hidden="true" />
        )}
        {t(focused ? 'editor.workspace.exitFocus' : 'editor.workspace.focus')}
      </button>
    </div>
  );
}
