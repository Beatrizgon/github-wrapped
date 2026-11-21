// src/components/TrendingCard.tsx
import { useCallback, useState } from 'react';
import type { Locale, translations } from '../i18n/translations';
import { formatStars, getLangColor } from '../utils/repo';
import { ReadmeModal } from './ReadmeModal';
import './TrendingCard.css';

interface TrendingCardProps {
  fullName: string; description: string | null; readmePreview?: string | null;
  hasReadme: boolean;
  url: string; stars: number; language: string | null;
  ownerUsername: string; ownerAvatarUrl: string; locale: Locale;
  t: (typeof translations)[Locale];
  onGenerateWrap: (username: string) => void;
}

export function TrendingCard(props: TrendingCardProps) {
  const l = { pt: { repo: 'Repo', wrap: 'Wrap', by: 'por' }, en: { repo: 'Repo', wrap: 'Wrap', by: 'by' } }[props.locale];
  const langColor = getLangColor(props.language);
  const previewText = props.readmePreview || props.description;
  const [isReadmeOpen, setIsReadmeOpen] = useState(false);
  const closeReadme = useCallback(() => setIsReadmeOpen(false), []);

  return (
    <div className="trending-card">
      {previewText && (
        props.hasReadme ? (
          <button
            type="button"
            className="trending-card-readme"
            onClick={() => setIsReadmeOpen(true)}
            aria-haspopup="dialog"
            aria-expanded={isReadmeOpen}
            aria-label={`${props.fullName}: ${props.t.readmeOpen}`}
          >
            <span><strong>README · </strong>{previewText}</span>
            <span className="trending-card-readme-hint">{props.t.readmeOpen} · {props.t.readmeCardHint}</span>
          </button>
        ) : (
          <div className="trending-card-readme">{previewText}</div>
        )
      )}
      <div className="trending-card-body">
        <div className="trending-card-head">
          <span className="trending-card-name">{props.fullName}</span>
          <span className="trending-card-stars">
            <span className="material-symbols-rounded" style={{ fontSize: '14px' }}>star</span>
            {formatStars(props.stars)}
          </span>
        </div>
        <div className="trending-card-meta">
          {props.language && (
            <span style={{ display: 'flex', alignItems: 'center', gap: '5px', color: 'var(--text-muted)' }}>
              <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: langColor }} />
              {props.language}
            </span>
          )}
          <img src={props.ownerAvatarUrl} alt="" style={{ width: '18px', height: '18px', borderRadius: '50%' }} />
          <span style={{ color: 'var(--text-muted)' }}>
            {l.by} <strong style={{ color: 'var(--text-primary)', fontWeight: 600 }}>@{props.ownerUsername}</strong>
          </span>
        </div>
        <div style={{ display: 'flex', gap: '8px' }}>
          <a href={props.url} target="_blank" rel="noopener noreferrer" className="trending-btn trending-btn-secondary">
            <span className="material-symbols-rounded" style={{ fontSize: '14px' }}>open_in_new</span>{l.repo}
          </a>
          <button onClick={() => props.onGenerateWrap(props.ownerUsername)} className="trending-btn trending-btn-primary">
            <span className="material-symbols-rounded filled" style={{ fontSize: '14px' }}>auto_awesome</span>{l.wrap}
          </button>
        </div>
      </div>
      {isReadmeOpen && (
        <ReadmeModal fullName={props.fullName} url={props.url} locale={props.locale} t={props.t} onClose={closeReadme} />
      )}
    </div>
  );
}
