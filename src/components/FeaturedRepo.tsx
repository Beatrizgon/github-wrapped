// src/components/FeaturedRepo.tsx
import { useCallback, useEffect, useState } from 'react';
import type { Locale, translations } from '../i18n/translations';
import { daysSince, formatStars, getLangColor } from '../utils/repo';
import { ReadmeModal } from './ReadmeModal';
import './TrendingCard.css';
import './FeaturedRepo.css';

interface FeaturedRepoProps {
  fullName: string;
  description: string | null;
  hasReadme: boolean;
  url: string;
  stars: number;
  language: string | null;
  createdAt: string;
  ownerUsername: string;
  ownerAvatarUrl: string;
  locale: Locale;
  t: (typeof translations)[Locale];
  onGenerateWrap: (username: string) => void;
}

interface Summary { pitch: string; highlights: string[] }
type SummaryState = { key: string; status: 'done'; data: Summary } | { key: string; status: 'error' };

/**
 * Destaque do primeiro colocado do Trending. O resumo da IA é buscado à parte
 * (e não junto com a lista) para a lista aparecer rápido mesmo se a IA demorar.
 */
export function FeaturedRepo(props: FeaturedRepoProps) {
  const { fullName, locale, t } = props;
  const [summary, setSummary] = useState<SummaryState | null>(null);
  const [isReadmeOpen, setIsReadmeOpen] = useState(false);
  const closeReadme = useCallback(() => setIsReadmeOpen(false), []);

  // A chave liga o resultado ao repo + idioma atuais: se algum mudar,
  // o resultado antigo é ignorado e o card volta para "carregando" sozinho.
  const summaryKey = `${fullName}:${locale}`;
  const currentSummary = summary?.key === summaryKey ? summary : null;

  useEffect(() => {
    if (!props.hasReadme) return;
    const controller = new AbortController();
    const params = new URLSearchParams({ summary: fullName, locale });
    fetch(`/.netlify/functions/trending?${params.toString()}`, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error('Summary request failed');
        const data: Summary = await response.json();
        setSummary({ key: summaryKey, status: 'done', data });
      })
      .catch(() => {
        if (!controller.signal.aborted) setSummary({ key: summaryKey, status: 'error' });
      });
    return () => controller.abort();
  }, [fullName, locale, props.hasReadme, summaryKey]);

  return (
    <article className="featured-repo" aria-labelledby="featured-repo-title">
      <div className="featured-repo-top">
        <span className="featured-repo-badge">
          <span className="material-symbols-rounded filled" aria-hidden="true">trophy</span>
          {t.featuredBadge}
        </span>
        <span className="featured-repo-stars">
          <span className="material-symbols-rounded filled" aria-hidden="true">star</span>
          {formatStars(props.stars)}
          <span className="featured-repo-age">· {t.featuredCreated(daysSince(props.createdAt))}</span>
        </span>
      </div>

      <div className="featured-repo-grid">
        <div className="featured-repo-main">
          <h3 id="featured-repo-title" className="featured-repo-name">{fullName}</h3>
          <div className="featured-repo-meta">
            {props.language && (
              <span className="featured-repo-lang">
                <span style={{ background: getLangColor(props.language) }} aria-hidden="true" />
                {props.language}
              </span>
            )}
            <img src={props.ownerAvatarUrl} alt="" />
            <span>@{props.ownerUsername}</span>
          </div>
          <p className="featured-repo-desc">
            {currentSummary?.status === 'done' ? currentSummary.data.pitch : props.description}
          </p>
          <div className="featured-repo-actions">
            {props.hasReadme && (
              <button type="button" className="trending-btn trending-btn-primary" onClick={() => setIsReadmeOpen(true)} aria-haspopup="dialog">
                <span className="material-symbols-rounded" aria-hidden="true">menu_book</span>{t.featuredRead}
              </button>
            )}
            <a href={props.url} target="_blank" rel="noopener noreferrer" className="trending-btn trending-btn-secondary">
              <span className="material-symbols-rounded" aria-hidden="true">open_in_new</span>Repo
            </a>
            <button type="button" className="trending-btn trending-btn-secondary" onClick={() => props.onGenerateWrap(props.ownerUsername)}>
              <span className="material-symbols-rounded" aria-hidden="true">auto_awesome</span>Wrap
            </button>
          </div>
        </div>

        {props.hasReadme && (
          <aside className="featured-repo-ai" aria-live="polite">
            <div className="featured-repo-ai-title">
              <span className="material-symbols-rounded" aria-hidden="true">auto_awesome</span>
              {t.featuredAiSummary}
            </div>
            {!currentSummary && (
              <div className="featured-repo-skeleton" aria-label={t.featuredSummaryLoading}>
                <span /><span /><span />
              </div>
            )}
            {currentSummary?.status === 'error' && <p className="featured-repo-ai-muted">{t.featuredSummaryError}</p>}
            {currentSummary?.status === 'done' && (
              <ul>
                {currentSummary.data.highlights.map((item) => <li key={item}>{item}</li>)}
              </ul>
            )}
          </aside>
        )}
      </div>

      {isReadmeOpen && <ReadmeModal fullName={fullName} url={props.url} locale={locale} t={t} onClose={closeReadme} />}
    </article>
  );
}
