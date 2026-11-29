import { ArrowLeft, Search } from 'lucide-react';
import { useId, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router';

import { Snail } from '../art/snail/Snail';
import { PageHeading } from '../components/PageHeading';
import { useDocumentTitle } from '../components/useDocumentTitle';
import { usePageMeta } from '../seo/usePageMeta';
import { useSettledAnnouncer } from '../editor/useSettledAnnouncer';
import { NotFoundPage } from '../layout/StatusPages';
import { paths } from '../paths';
import { WhatsNewList } from './WhatsNewCard';
import { type HelpArticle, helpArticle, helpArticles, searchArticles } from './articles';
import { articleSections, articleText } from './helpTexts';

/** The help: a search and the articles, each a link to its own page. */
export function HelpPage() {
  const { t } = useTranslation();
  useDocumentTitle(t('help.title'));
  usePageMeta({ description: t('help.lead') });
  const searchId = useId();
  const [query, setQuery] = useState('');
  const say = useSettledAnnouncer();
  const found = useMemo(() => searchArticles(query, (id) => articleText(t, id)), [query, t]);

  // How many articles the words found is said once typing stops.
  const change = (value: string) => {
    setQuery(value);
    const matches = searchArticles(value, (id) => articleText(t, id));
    say(
      matches.length > 0
        ? t('help.search.found', { count: matches.length })
        : t('help.search.none', { query: value.trim() }),
    );
  };

  return (
    <article className="help">
      <PageHeading>{t('help.title')}</PageHeading>
      <p className="help__lead">{t('help.lead')}</p>

      <form role="search" className="help__search" onSubmit={(event) => event.preventDefault()}>
        <label htmlFor={searchId} className="field__label">
          {t('help.search.label')}
        </label>
        <div className="help__search-field">
          <Search className="icon" aria-hidden="true" />
          <input
            id={searchId}
            type="search"
            className="field__input"
            value={query}
            onChange={(event) => change(event.target.value)}
          />
        </div>
      </form>

      {found.length > 0 ? (
        <ul className="help__list" aria-label={t('help.listLabel')}>
          {found.map((article) => (
            <li key={article.id}>
              <ArticleCard article={article} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="help__none">{t('help.search.none', { query: query.trim() })}</p>
      )}

      <section className="help__news" aria-labelledby="help-whats-new">
        <h2 id="help-whats-new">{t('help.whatsNew.title')}</h2>
        <WhatsNewList />
      </section>
    </article>
  );
}

function ArticleCard({ article }: { article: HelpArticle }) {
  const { t } = useTranslation();
  return (
    <Link to={paths.helpArticle(article.id)} className="help-card">
      <span className="help-card__title">{t(`help.articles.${article.id}.title`)}</span>
      <span className="help-card__summary">{t(`help.articles.${article.id}.summary`)}</span>
    </Link>
  );
}

/** One article: the snail, the title, a line on what it is about and its sections. */
export function HelpArticlePage() {
  const { articleId } = useParams();
  const article = helpArticle(articleId);
  if (!article) return <NotFoundPage />;
  return <Article article={article} />;
}

function Article({ article }: { article: HelpArticle }) {
  const { t } = useTranslation();
  const title = t(`help.articles.${article.id}.title`);
  useDocumentTitle(t('help.articleTitle', { title }));
  usePageMeta({ description: t(`help.articles.${article.id}.summary`) });
  const others = helpArticles.filter((other) => other.id !== article.id);
  return (
    <article className="help help-article">
      <p className="help-article__back">
        <Link to={paths.help}>
          <ArrowLeft className="icon" aria-hidden="true" />
          {t('help.all')}
        </Link>
      </p>
      <div className="help-article__head">
        <Snail className="help-article__snail" feeling={article.snail} />
        <PageHeading>{title}</PageHeading>
      </div>
      <p className="help__lead">{t(`help.articles.${article.id}.summary`)}</p>
      {articleSections(t, article.id).map(([id, section]) => (
        <section key={id} aria-labelledby={`help-${article.id}-${id}`}>
          <h2 id={`help-${article.id}-${id}`}>{section.title}</h2>
          <p>{section.text}</p>
        </section>
      ))}
      <nav className="help-article__more" aria-labelledby={`help-${article.id}-more`}>
        <h2 id={`help-${article.id}-more`}>{t('help.more')}</h2>
        <ul className="help__list help__list--small">
          {others.map((other) => (
            <li key={other.id}>
              <ArticleCard article={other} />
            </li>
          ))}
        </ul>
      </nav>
    </article>
  );
}
