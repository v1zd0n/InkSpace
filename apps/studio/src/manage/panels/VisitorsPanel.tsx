import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { type Analytics, getAnalytics } from '../../api/manage';
import { useProjectData } from '../../projects/loaders';
import { Loaded, Panel, PanelPart } from '../parts';
import { useApiData } from '../useApiData';

export const periods = [7, 30, 90] as const;

/** The busiest day, for the chart's short description. */
export function busiestDay(days: Analytics['days']): Analytics['days'][number] | undefined {
  return days.reduce<Analytics['days'][number] | undefined>(
    (best, day) => (!best || day.visits > best.visits ? day : best),
    undefined,
  );
}

function Chart({ data, label }: { data: Analytics; label: string }) {
  const max = Math.max(...data.days.map((day) => day.visits), 1);
  const width = 600;
  const height = 180;
  const gap = 2;
  const bar = width / data.days.length - gap;
  return (
    // The chart is a picture with a short description; the table below has every number.
    <svg className="visits-chart" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={label}>
      {data.days.map((day, index) => {
        const barHeight = Math.max((day.visits / max) * (height - 10), 2);
        return (
          <rect
            key={day.date}
            x={index * (bar + gap)}
            y={height - barHeight}
            width={bar}
            height={barHeight}
            rx={Math.min(3, bar / 2)}
          />
        );
      })}
    </svg>
  );
}

/** Visitors: visits per day as a chart, the same numbers as a table, and the most visited pages. */
export function VisitorsPanel() {
  const { t, i18n } = useTranslation();
  const { project } = useProjectData();
  const periodId = useId();
  const [days, setDays] = useState<(typeof periods)[number]>(30);
  const analytics = useApiData(`visits:${project.id}:${days}`, () =>
    getAnalytics(project.id, days),
  );
  const date = (value: string) =>
    new Intl.DateTimeFormat(i18n.language, { day: 'numeric', month: 'long' }).format(
      new Date(value),
    );

  return (
    <Panel title={t('manage.visitors.title')} intro={t('manage.visitors.intro')}>
      <div className="field manage-period">
        <label htmlFor={periodId} className="field__label">
          {t('manage.visitors.period')}
        </label>
        <select
          id={periodId}
          className="field__input"
          value={days}
          onChange={(event) => setDays(Number(event.target.value) as (typeof periods)[number])}
        >
          {periods.map((period) => (
            <option key={period} value={period}>
              {t('manage.visitors.lastDays', { count: period })}
            </option>
          ))}
        </select>
      </div>
      <Loaded data={analytics}>
        {(data) => {
          if (data.days.length === 0)
            return <p className="empty-state">{t('manage.visitors.none')}</p>;
          const busiest = busiestDay(data.days);
          return (
            <>
              <p className="manage-total">
                {t('manage.visitors.total', { count: data.total, days: data.days.length })}
              </p>
              <PanelPart title={t('manage.visitors.byDay')}>
                <Chart
                  data={data}
                  label={t('manage.visitors.chartLabel', {
                    total: data.total,
                    max: busiest?.visits ?? 0,
                    date: busiest ? date(busiest.date) : '',
                  })}
                />
                <details className="manage-details">
                  <summary>{t('manage.visitors.asTable')}</summary>
                  <div className="manage-table-wrap">
                    <table className="manage-table">
                      <caption className="visually-hidden">{t('manage.visitors.byDay')}</caption>
                      <thead>
                        <tr>
                          <th scope="col">{t('manage.visitors.day')}</th>
                          <th scope="col">{t('manage.visitors.visits')}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {data.days.map((day) => (
                          <tr key={day.date}>
                            <th scope="row">{date(day.date)}</th>
                            <td>{day.visits}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </details>
              </PanelPart>
              <PanelPart title={t('manage.visitors.pages')}>
                <div className="manage-table-wrap">
                  <table className="manage-table">
                    <caption className="visually-hidden">{t('manage.visitors.pages')}</caption>
                    <thead>
                      <tr>
                        <th scope="col">{t('manage.visitors.page')}</th>
                        <th scope="col">{t('manage.visitors.visits')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.pages.map((page) => (
                        <tr key={page.path}>
                          <th scope="row">
                            <code>{page.path}</code>
                          </th>
                          <td>{page.visits}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </PanelPart>
              <p className="manage-note">{t('manage.visitors.privacy')}</p>
            </>
          );
        }}
      </Loaded>
    </Panel>
  );
}
