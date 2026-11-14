import { announce } from '@ssb/a11y';
import type { TFunction } from 'i18next';
import { ScanSearch } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { ApiError, type SiteCheck, type SiteCheckProblem } from '../../api/client';
import { getSiteCheck, runSiteCheck } from '../../api/projects';
import { Snail } from '../../art/snail/Snail';
import { paths } from '../../paths';
import { formatSize } from '../../utils/formatSize';
import { Loaded, PanelPart, useDateTime } from '../parts';
import { useApiData } from '../useApiData';

/** How long after publishing the check's result may be said, in milliseconds. */
export const afterPublishDelay = 2000;

/** The last check of the published site, and checking it (again). */
export function useSiteCheck(projectId: string) {
  const { t } = useTranslation();
  const data = useApiData(`site-check:${projectId}`, () => getSiteCheck(projectId));
  const [running, setRunning] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const { set } = data;
  const sayTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(sayTimer.current), []);

  /**
   * Checks the site online. Right after publishing (`afterPublish`), nothing is said until the
   * message about publishing has been said: a new message cuts one not yet said.
   */
  const run = useCallback(
    async ({
      afterPublish = false,
    }: { afterPublish?: boolean } = {}): Promise<SiteCheck | null> => {
      const started = Date.now();
      setRunning(true);
      setProblem(null);
      if (!afterPublish) announce(t('manage.check.running'));
      try {
        const report = await runSiteCheck(projectId);
        set(report);
        const wait = afterPublish ? Math.max(0, started + afterPublishDelay - Date.now()) : 0;
        clearTimeout(sayTimer.current);
        sayTimer.current = setTimeout(() => announce(summaryOf(t, report)), wait);
        return report;
      } catch (error) {
        setProblem(
          t(
            error instanceof ApiError && error.code === 'not_published'
              ? 'manage.check.notPublished'
              : 'manage.check.failed',
          ),
        );
        return null;
      } finally {
        setRunning(false);
      }
    },
    [projectId, set, t],
  );

  return { data, running, problem, run };
}

type T = TFunction;

const mustCount = (report: SiteCheck) =>
  report.problems.filter((item) => item.level === 'must').length;

/** What the check found, in one sentence. */
export function summaryOf(t: T, report: SiteCheck): string {
  if (report.problems.length === 0) return t('manage.check.allGood');
  const must = mustCount(report);
  const should = report.problems.length - must;
  const mustText: string = t('manage.check.mustCount', { count: must });
  const shouldText: string = t('manage.check.shouldCount', { count: should });
  if (should === 0) return t('manage.check.summaryOne', { found: mustText });
  if (must === 0) return t('manage.check.summaryOne', { found: shouldText });
  return t('manage.check.summary', { must: mustText, should: shouldText });
}

/** The words of one problem: what it is, with its link, picture, title or size. */
export function problemText(t: T, problem: SiteCheckProblem, language: string): string {
  const detail =
    problem.kind === 'heavyPage'
      ? formatSize(Number(problem.detail ?? 0), language)
      : (problem.detail ?? '');
  return t(`manage.check.kinds.${problem.kind}`, { detail });
}

/** Where a problem is in the editor: its page with the block selected. */
export function problemAddress(projectId: string, problem: SiteCheckProblem): string | null {
  if (!problem.pageId) return null;
  const params = new URLSearchParams({ page: problem.pageId, mode: 'blocks' });
  if (problem.blockId) params.set('block', problem.blockId);
  return `${paths.editor(projectId)}?${params.toString()}`;
}

/** The problems page by page, in the order they were found. */
function byPage(problems: readonly SiteCheckProblem[]) {
  const groups = new Map<string, SiteCheckProblem[]>();
  for (const problem of problems) {
    groups.set(problem.address, [...(groups.get(problem.address) ?? []), problem]);
  }
  return [...groups];
}

function Report({ report, projectId }: { report: SiteCheck; projectId: string }) {
  const { t, i18n } = useTranslation();
  const dateTime = useDateTime();

  return (
    <div className="site-check">
      <p className="manage-note">
        {t('manage.check.checked', {
          date: dateTime(report.checkedAt),
          pages: t('manage.check.pages', { count: report.pages }),
          size: formatSize(report.bytes, i18n.language),
        })}
        {report.externalSkipped > 0 &&
          ` ${t('manage.check.skipped', { count: report.externalSkipped })}`}
      </p>
      {report.problems.length === 0 ? (
        <div className="site-check__good">
          <Snail className="site-check__snail" feeling="happy" />
          <p>{t('manage.check.allGood')}</p>
        </div>
      ) : (
        <>
          <p className="site-check__summary">{summaryOf(t, report)}</p>
          {byPage(report.problems).map(([address, problems]) => (
            <section key={address} className="site-check__page">
              <h4 className="site-check__page-title">
                {problems[0]?.pageTitle
                  ? t('manage.check.pageTitle', { title: problems[0].pageTitle, address })
                  : address}
              </h4>
              <ul className="site-check__list">
                {problems.map((problem, index) => {
                  const to = problemAddress(projectId, problem);
                  return (
                    <li
                      key={index}
                      className={`site-check__item site-check__item--${problem.level}`}
                    >
                      <span className="site-check__level">
                        {t(`manage.check.levels.${problem.level}`)}
                      </span>
                      <span className="site-check__text">
                        {problemText(t, problem, i18n.language)}
                      </span>
                      {to && (
                        <Link to={to} className="button button--small">
                          {t(problem.blockId ? 'manage.check.toBlock' : 'manage.check.toPage')}
                        </Link>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </>
      )}
    </div>
  );
}

/**
 * "Проверка на публикувания сайт" in Publishing: what visitors of the site online would run
 * into (links that lead nowhere, missing headings, heavy pages…), page by page, each with the
 * way to it in the editor; checked after every publish and again on request.
 */
export function SiteCheckPart({
  projectId,
  check,
  canCheck,
}: {
  projectId: string;
  check: ReturnType<typeof useSiteCheck>;
  canCheck: boolean;
}) {
  const { t } = useTranslation();
  const { data, running, problem, run } = check;

  return (
    <PanelPart title={t('manage.check.title')}>
      <p className="manage-note">{t('manage.check.help')}</p>
      <Loaded data={data}>
        {(report) =>
          report ? (
            <Report report={report} projectId={projectId} />
          ) : (
            <p className="manage-note">{t('manage.check.never')}</p>
          )
        }
      </Loaded>
      {canCheck && (
        <button
          type="button"
          className="button"
          aria-disabled={running || undefined}
          onClick={() => {
            if (!running) void run();
          }}
        >
          <ScanSearch className="icon" aria-hidden="true" />
          {running
            ? t('manage.check.runningButton')
            : t(data.data ? 'manage.check.again' : 'manage.check.now')}
        </button>
      )}
      {problem && (
        <p role="alert" className="manage-error">
          {problem}
        </p>
      )}
    </PanelPart>
  );
}

/** One line in Overview: what the last check of the site online found, and the way to it. */
export function SiteCheckLine({
  projectId,
  check,
}: {
  projectId: string;
  check: ReturnType<typeof useSiteCheck>;
}) {
  const { t } = useTranslation();
  const report = check.data.data;
  if (check.data.status !== 'ready' && !check.running) return null;
  return (
    <p className="manage-note site-check__line">
      <ScanSearch className="icon" aria-hidden="true" />
      {check.running
        ? t('manage.check.running')
        : report
          ? summaryOf(t, report)
          : t('manage.check.never')}{' '}
      <Link to={paths.managePanel(projectId, 'publishing')}>
        {t(report ? 'manage.check.toReport' : 'manage.check.toCheck')}
      </Link>
    </p>
  );
}
