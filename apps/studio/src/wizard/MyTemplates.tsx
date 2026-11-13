import { announce } from '@ssb/a11y';
import { LayoutTemplate, Trash2 } from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';

import {
  createSiteFromTemplate,
  deleteTemplate,
  listTemplates,
  type Template,
} from '../api/templates';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { paths } from '../paths';

/**
 * "Моите шаблони" at the start of "Нов сайт": a new site from one of one's templates, straight
 * into the editor, or a template deleted after asking. Nothing shows while there are none.
 */
export function MyTemplates() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const titleId = useId();
  const [templates, setTemplates] = useState<Template[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<Template | null>(null);

  useEffect(() => {
    let current = true;
    listTemplates()
      .then((items) => current && setTemplates(items))
      // Without them the wizard still works; there is nothing to say.
      .catch(() => current && setTemplates([]));
    return () => {
      current = false;
    };
  }, []);

  if (!templates || templates.length === 0) return null;

  const start = async (template: Template) => {
    setBusy(true);
    setProblem(null);
    try {
      const project = await createSiteFromTemplate(template.id, template.name);
      announce(t('wizard.templates.made', { name: template.name }));
      await navigate(paths.editor(project.id));
    } catch {
      setProblem(t('wizard.templates.failed'));
      setBusy(false);
    }
  };

  const remove = async (template: Template) => {
    setDeleting(null);
    try {
      await deleteTemplate(template.id);
      setTemplates((items) => items?.filter((item) => item.id !== template.id) ?? null);
      announce(t('wizard.templates.deleted', { name: template.name }));
    } catch {
      setProblem(t('wizard.templates.failed'));
    }
  };

  return (
    <section className="my-templates" aria-labelledby={titleId}>
      <h2 id={titleId} className="my-templates__title">
        {t('wizard.templates.title')}
      </h2>
      <ul className="my-templates__list">
        {templates.map((template) => (
          <li key={template.id} className="my-templates__item">
            <button
              type="button"
              className="my-templates__use"
              disabled={busy}
              onClick={() => void start(template)}
            >
              <LayoutTemplate className="icon" aria-hidden="true" />
              <span className="my-templates__words">
                <span className="my-templates__name">
                  {t('wizard.templates.use', { name: template.name })}
                </span>
                <span className="my-templates__pages">
                  {t('wizard.templates.pages', { count: template.pageCount })}
                </span>
              </span>
            </button>
            <button
              type="button"
              className="button button--small button--ghost"
              aria-label={t('wizard.templates.delete', { name: template.name })}
              onClick={() => setDeleting(template)}
            >
              <Trash2 className="icon" aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
      {problem && (
        <p className="field__error" role="alert">
          {problem}
        </p>
      )}
      <ConfirmDialog
        open={deleting !== null}
        title={t('wizard.templates.deleteTitle', { name: deleting?.name ?? '' })}
        description={t('wizard.templates.deleteText')}
        confirmLabel={t('wizard.templates.deleteConfirm')}
        cancelLabel={t('common.cancel')}
        onConfirm={() => deleting && void remove(deleting)}
        onCancel={() => setDeleting(null)}
      />
    </section>
  );
}
