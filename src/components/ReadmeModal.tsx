// src/components/ReadmeModal.tsx
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Locale, translations } from '../i18n/translations';

// react-markdown + plugins pesam ~350 kB: só baixamos quando alguém abre um README.
const ReadmeMarkdown = lazy(() => import('./ReadmeMarkdown'));
import './TrendingCard.css';
import './ReadmeModal.css';

interface ReadmeModalProps {
  fullName: string;
  url: string;
  locale: Locale;
  t: (typeof translations)[Locale];
  onClose: () => void;
}

type LoadState<T> = { status: 'loading' } | { status: 'error' } | { status: 'done'; data: T };
interface Translation { locale: Locale; text: string; truncated: boolean }

/**
 * Modal do README. Só é montado quando está aberto, então cada abertura
 * começa com estado limpo (sem precisar "resetar" nada manualmente).
 */
export function ReadmeModal({ fullName, url, locale, t, onClose }: ReadmeModalProps) {
  const [readme, setReadme] = useState<LoadState<string>>({ status: 'loading' });
  // Tradução sob demanda: só chama a IA quando a pessoa pede (custa tempo e tokens).
  const [translation, setTranslation] = useState<Translation | null>(null);
  const [translateStatus, setTranslateStatus] = useState<'idle' | 'loading' | 'error'>('idle');
  const [showTranslated, setShowTranslated] = useState(false);
  const translateAbortRef = useRef<AbortController | null>(null);
  const modalRef = useRef<HTMLElement>(null);
  const titleId = `readme-title-${fullName.replace(/[^a-zA-Z0-9_-]/g, '-')}`;

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({ readme: fullName });
    fetch(`/.netlify/functions/trending?${params.toString()}`, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error('README request failed');
        const data: { readme: string } = await response.json();
        setReadme({ status: 'done', data: data.readme });
      })
      .catch(() => {
        if (!controller.signal.aborted) setReadme({ status: 'error' });
      });
    return () => {
      controller.abort();
      translateAbortRef.current?.abort();
    };
  }, [fullName]);

  // Trava o scroll da página e fecha com Esc
  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  const hasTranslation = translation?.locale === locale;
  const isShowingTranslation = showTranslated && hasTranslation;

  const handleTranslateClick = async () => {
    if (isShowingTranslation) { setShowTranslated(false); return; }
    if (hasTranslation) { setShowTranslated(true); return; }

    translateAbortRef.current?.abort();
    const controller = new AbortController();
    translateAbortRef.current = controller;
    const requestLocale = locale;
    setTranslateStatus('loading');

    try {
      const params = new URLSearchParams({ readme: fullName, locale: requestLocale, translate: '1' });
      const response = await fetch(`/.netlify/functions/trending?${params.toString()}`, { signal: controller.signal });
      if (!response.ok) throw new Error('Translation request failed');
      const data: { readme: string; truncated?: boolean } = await response.json();
      setTranslation({ locale: requestLocale, text: data.readme, truncated: Boolean(data.truncated) });
      setShowTranslated(true);
      setTranslateStatus('idle');
    } catch {
      if (!controller.signal.aborted) setTranslateStatus('error');
    }
  };

  // Mantém o foco do teclado dentro do modal (acessibilidade)
  const handleModalKeyDown = (event: React.KeyboardEvent<HTMLElement>) => {
    if (event.key !== 'Tab') return;
    const focusable = modalRef.current?.querySelectorAll<HTMLElement>(
      'button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'
    );
    if (!focusable?.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  return createPortal(
    <div className="readme-modal-backdrop" onClick={onClose}>
      <section
        className="readme-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        ref={modalRef}
        onClick={(event) => event.stopPropagation()}
        onKeyDown={handleModalKeyDown}
      >
        <header className="readme-modal-header">
          <div>
            <span className="readme-modal-eyebrow">README</span>
            <h2 id={titleId}>{fullName}</h2>
          </div>
          <button type="button" className="readme-modal-close" onClick={onClose} aria-label={`${t.readmeClose} README`} autoFocus>
            <span className="material-symbols-rounded">close</span>
          </button>
        </header>

        <div className="readme-modal-content" aria-live="polite">
          {readme.status === 'error' && <p className="readme-modal-message">{t.readmeError}</p>}
          {readme.status === 'loading' && <p className="readme-modal-message">{t.readmeLoading}</p>}
          {readme.status === 'done' && (
            <>
              <div className="readme-toolbar">
                <p className="readme-original-notice">
                  {isShowingTranslation ? t.readmeTranslatedNotice : t.readmeOriginal}
                </p>
                <button
                  type="button"
                  className="readme-translate-btn"
                  onClick={handleTranslateClick}
                  disabled={translateStatus === 'loading'}
                  aria-pressed={isShowingTranslation}
                >
                  <span
                    className="material-symbols-rounded"
                    style={translateStatus === 'loading' ? { animation: 'spin 1s linear infinite' } : undefined}
                    aria-hidden="true"
                  >
                    {translateStatus === 'loading' ? 'progress_activity' : isShowingTranslation ? 'undo' : 'translate'}
                  </span>
                  {isShowingTranslation ? t.readmeShowOriginal : t.readmeTranslate}
                </button>
              </div>
              {translateStatus === 'loading' && <p className="readme-status">{t.readmeTranslating}</p>}
              {translateStatus === 'error' && <p className="readme-status readme-status-error">{t.readmeTranslateError}</p>}
              {isShowingTranslation && translation?.truncated && <p className="readme-status">{t.readmeTruncated}</p>}
              <div lang={isShowingTranslation ? locale : undefined}>
                <Suspense fallback={<p className="readme-modal-message">{t.readmeLoading}</p>}>
                  <ReadmeMarkdown
                    fullName={fullName}
                    markdown={isShowingTranslation && translation ? translation.text : readme.data}
                  />
                </Suspense>
              </div>
            </>
          )}
        </div>

        <footer className="readme-modal-footer">
          <a href={url} target="_blank" rel="noopener noreferrer" className="trending-btn trending-btn-primary">
            <span className="material-symbols-rounded" style={{ fontSize: '16px' }} aria-hidden="true">open_in_new</span>
            {t.readmeOpenGithub}
          </a>
        </footer>
      </section>
    </div>,
    document.body
  );
}
