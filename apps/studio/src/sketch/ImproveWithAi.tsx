import { announce } from '@ssb/a11y';
import { registry } from '@ssb/blocks';
import type { Block } from '@ssb/schema';
import { checkImprovement, type OutlineChange, outlineChanges, type Sketch } from '@ssb/sketch';
import { Sparkles } from 'lucide-react';
import { useEffect, useEffectEvent, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ApiError } from '../api/client';
import { improveSketch } from '../api/improve';
import { useFocusWrap } from '../components/useFocusWrap';
import { blockTypeName } from '../editor/blockLabels';
import { useOnline } from '../utils/useOnline';
import { sketchPicture } from './sketchPicture';
import { DrawnIcon } from '../art/DrawnIcon';

type Problem = 'ai_unavailable' | 'offline' | 'other';

type Stage =
  | { kind: 'asking' }
  | {
      kind: 'proposal';
      draft: Block[];
      improved: Block[];
      changes: OutlineChange[];
      notes: string[];
    }
  | { kind: 'refused'; draft: Block[] }
  | { kind: 'problem'; draft: Block[]; problem: Problem };

type Mark = 'changed' | 'added';

/** What happened to the blocks of the improved page: the changes say it by place in reading order. */
export function changeMarks(
  blocks: readonly Block[],
  changes: readonly OutlineChange[],
): Map<Block, Mark> {
  const byPlace = new Map(
    changes
      .filter((change) => change.kind !== 'removed')
      .map((change) => [change.position, change.kind as Mark]),
  );
  const marks = new Map<Block, Mark>();
  let place = 0;
  const visit = (items: readonly Block[]) => {
    for (const block of items) {
      place += 1;
      const mark = byPlace.get(place);
      if (mark) marks.set(block, mark);
      visit(block.children);
    }
  };
  visit(blocks);
  return marks;
}

/** A page's blocks as a nested list, read by screen readers like the layers tree. */
function Outline({
  blocks,
  marks,
  language,
}: {
  blocks: readonly Block[];
  marks?: ReadonlyMap<Block, Mark>;
  language: string;
}) {
  const { t } = useTranslation();
  return (
    <ol>
      {blocks.map((block) => {
        const mark = marks?.get(block);
        return (
          <li key={block.id} className={mark ? `improve-outline__item--${mark}` : undefined}>
            {blockTypeName(block.type, language)}
            {mark && (
              <span className="improve-outline__mark"> ({t(`sketch.improve.${mark}`)})</span>
            )}
            {block.children.length > 0 && (
              <Outline blocks={block.children} marks={marks} language={language} />
            )}
          </li>
        );
      })}
    </ol>
  );
}

interface ImproveDialogProps {
  projectId: string;
  sketch: Sketch;
  makeDraft(): Block[];
  onUse(blocks: Block[]): void;
  onClose(): void;
}

function ImproveDialog({ projectId, sketch, makeDraft, onUse, onClose }: ImproveDialogProps) {
  const { t, i18n } = useTranslation();
  const language = i18n.language === 'en' ? 'en' : 'bg';
  const dialogRef = useRef<HTMLDialogElement>(null);
  const outcomeRef = useRef<HTMLHeadingElement>(null);
  const asking = useRef<AbortController | null>(null);
  const [stage, setStage] = useState<Stage>({ kind: 'asking' });
  const titleId = useId();
  const introId = useId();
  const draftId = useId();
  const improvedId = useId();
  useFocusWrap(dialogRef, true);

  const name = (type: string) => blockTypeName(type, language);
  const changeText = (change: OutlineChange) =>
    change.kind === 'changed'
      ? t('sketch.improve.changeChanged', {
          position: change.position,
          from: name(change.from),
          to: name(change.to),
        })
      : change.kind === 'added'
        ? t('sketch.improve.changeAdded', { position: change.position, type: name(change.type) })
        : t('sketch.improve.changeRemoved', { position: change.position, type: name(change.type) });

  /** Asks the model; `again`: after an answer or a problem, so the dialog shows it asking. */
  const ask = async (again: boolean) => {
    asking.current?.abort();
    const abort = new AbortController();
    asking.current = abort;
    const draft = makeDraft();
    if (again) setStage({ kind: 'asking' });
    announce(t('sketch.improve.asking'));
    if (!navigator.onLine) {
      setStage({ kind: 'problem', draft, problem: 'offline' });
      announce(t('sketch.improve.problems.offline'));
      return;
    }
    try {
      const answer = await improveSketch(
        projectId,
        { image: sketchPicture(sketch), draft, language },
        abort.signal,
      );
      if (abort.signal.aborted) return;
      const checked = checkImprovement(answer.blocks, registry);
      if (!checked.ok) {
        setStage({ kind: 'refused', draft });
        announce(t('sketch.improve.refused'));
        return;
      }
      const changes = outlineChanges(draft, checked.blocks);
      setStage({ kind: 'proposal', draft, improved: checked.blocks, changes, notes: answer.notes });
      announce(
        changes.length
          ? t('sketch.improve.summary', { count: changes.length })
          : t('sketch.improve.noChanges'),
      );
    } catch (error) {
      if (abort.signal.aborted) return;
      const problem: Problem = !navigator.onLine
        ? 'offline'
        : error instanceof ApiError && error.code === 'ai_unavailable'
          ? 'ai_unavailable'
          : 'other';
      setStage({ kind: 'problem', draft, problem });
      announce(t(`sketch.improve.problems.${problem}`));
    }
  };

  const askOnOpen = useEffectEvent(() => {
    void ask(false);
  });
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialog.showModal();
    dialog.querySelector<HTMLButtonElement>('.improve-dialog__close button')?.focus();
    askOnOpen();
    return () => {
      asking.current?.abort();
      if (dialog.open) dialog.close();
      if (opener?.isConnected) opener.focus();
    };
  }, []);

  // The outcome is read out by moving focus to its heading.
  useEffect(() => {
    if (stage.kind !== 'asking') outcomeRef.current?.focus();
  }, [stage.kind]);

  const choose = (blocks: Block[]) => {
    onClose();
    onUse(blocks);
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={introId}
      className="dialog improve-dialog"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <h2 id={titleId} className="dialog__title">
        {t('sketch.improve.title')}
      </h2>
      <p id={introId}>{t('sketch.improve.intro')}</p>

      {stage.kind === 'asking' && (
        <p className="improve-dialog__status" role="status">
          {t('sketch.improve.asking')}
        </p>
      )}

      {stage.kind === 'proposal' && (
        <>
          <h3 ref={outcomeRef} tabIndex={-1} className="improve-dialog__outcome">
            {t('sketch.improve.proposal')}
          </h3>
          <p>
            {stage.changes.length
              ? t('sketch.improve.summary', { count: stage.changes.length })
              : t('sketch.improve.noChanges')}
          </p>
          {stage.changes.length > 0 && (
            <ul className="improve-dialog__changes">
              {stage.changes.map((change) => (
                <li key={`${change.kind}-${change.position}`}>{changeText(change)}</li>
              ))}
            </ul>
          )}
          {stage.notes.length > 0 && (
            <>
              <h4 className="improve-dialog__why">{t('sketch.improve.why')}</h4>
              <ul className="improve-dialog__notes">
                {stage.notes.map((note) => (
                  <li key={note}>{note}</li>
                ))}
              </ul>
            </>
          )}
          <div className="improve-dialog__outlines">
            <section aria-labelledby={draftId} className="improve-outline">
              <h4 id={draftId}>{t('sketch.improve.draft')}</h4>
              <Outline blocks={stage.draft} language={language} />
            </section>
            <section aria-labelledby={improvedId} className="improve-outline">
              <h4 id={improvedId}>{t('sketch.improve.improved')}</h4>
              <Outline
                blocks={stage.improved}
                marks={changeMarks(stage.improved, stage.changes)}
                language={language}
              />
            </section>
          </div>
          <div className="dialog__actions">
            <button type="button" className="button" onClick={() => choose(stage.draft)}>
              {t('sketch.improve.keepDraft')}
            </button>
            {stage.changes.length > 0 && (
              <button
                type="button"
                className="button button--primary"
                onClick={() => choose(stage.improved)}
              >
                {t('sketch.improve.accept')}
              </button>
            )}
          </div>
        </>
      )}

      {(stage.kind === 'refused' || stage.kind === 'problem') && (
        <>
          <h3 ref={outcomeRef} tabIndex={-1} className="improve-dialog__outcome">
            {t('sketch.improve.problemTitle')}
          </h3>
          <p className="improve-dialog__problem">
            {stage.kind === 'refused'
              ? t('sketch.improve.refused')
              : t(`sketch.improve.problems.${stage.problem}`)}
          </p>
          <div className="dialog__actions">
            <button type="button" className="button" onClick={() => void ask(true)}>
              {t('sketch.improve.retry')}
            </button>
            <button
              type="button"
              className="button button--primary"
              onClick={() => choose(stage.draft)}
            >
              {t('sketch.improve.keepDraft')}
            </button>
          </div>
        </>
      )}

      <div className="dialog__actions improve-dialog__close">
        <button type="button" className="button button--ghost" onClick={onClose}>
          {t('common.cancel')}
        </button>
      </div>
    </dialog>
  );
}

interface ImproveWithAiProps {
  projectId: string;
  sketch: Sketch;
  disabled: boolean;
  /** The pipeline's draft of the page from the sheet. */
  makeDraft(): Block[];
  /** Makes the page from these blocks (the draft or the improved ones). */
  onUse(blocks: Block[]): void;
}

/**
 * "Подобри с изкуствен интелект" (A23): optional, for messy drawings. The AI model sees the sheet
 * and the draft and proposes a corrected page; an answer that is not a valid page is refused, and
 * people see every difference before they accept it or keep their draft.
 */
export function ImproveWithAi({
  projectId,
  sketch,
  disabled,
  makeDraft,
  onUse,
}: ImproveWithAiProps) {
  const { t } = useTranslation();
  const online = useOnline();
  const [open, setOpen] = useState(false);
  const helpId = useId();
  return (
    <>
      <button
        type="button"
        className="button"
        aria-haspopup="dialog"
        aria-describedby={helpId}
        disabled={disabled || !online}
        onClick={() => setOpen(true)}
      >
        <DrawnIcon name="sketch-ai" icon={Sparkles} />
        {t('sketch.improve.button')}
      </button>
      <p id={helpId} className="sketch-convert__help">
        {online ? t('sketch.improve.help') : t('sketch.improve.offline')}
      </p>
      {open && (
        <ImproveDialog
          projectId={projectId}
          sketch={sketch}
          makeDraft={makeDraft}
          onUse={onUse}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}
