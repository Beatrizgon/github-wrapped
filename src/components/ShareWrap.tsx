// src/components/ShareWrap.tsx
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Locale, translations } from '../i18n/translations';
import { getNickname } from '../utils/nickname';
import './ShareWrap.css';

interface ShareWrapProps {
  username: string;
  avatarUrl: string;
  totalCommits: number;
  longestStreak: number;
  peakHour: string;
  totalStars: number;
  topLanguages: { language: string; percentage: number }[];
  locale: Locale;
  t: (typeof translations)[Locale];
}

// Cores fixas (não seguem o tema): a imagem baixada fica igual no light e no dark.
const LANG_SHADES = ['#C4B5FD', '#A78BFA', '#8B5CF6', '#7C3AED', '#6D28D9'];
// 360×450 na tela × 3 = 1080×1350 px, o tamanho 4:5 ideal para o feed.
const EXPORT_PIXEL_RATIO = 3;

export function ShareWrap(props: ShareWrapProps) {
  const { t } = props;
  const cardRef = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<'idle' | 'generating' | 'error'>('idle');
  const [copied, setCopied] = useState(false);

  const shareUrl = `${window.location.origin}/?u=${encodeURIComponent(props.username)}`;
  const fileName = `gitwrapped-${props.username}.png`;
  const nickname = getNickname(props.peakHour, t.nicknames);
  const langs = props.topLanguages.slice(0, 3);
  const year = new Date().getFullYear();

  // Web Share API com arquivo existe principalmente no celular
  const canNativeShare = useMemo(() => {
    if (typeof navigator.canShare !== 'function') return false;
    return navigator.canShare({ files: [new File([''], fileName, { type: 'image/png' })] });
  }, [fileName]);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const renderImage = async (): Promise<Blob> => {
    if (!cardRef.current) throw new Error('Card not mounted');
    // Import dinâmico: a lib só é baixada quando a pessoa pede a imagem.
    const { toBlob } = await import('html-to-image');
    const blob = await toBlob(cardRef.current, {
      pixelRatio: EXPORT_PIXEL_RATIO,
      cacheBust: true,
      // No celular o card aparece reduzido (scale); na imagem ele sai sempre no tamanho cheio.
      style: { transform: 'none', margin: '0' },
    });
    if (!blob) throw new Error('Empty image');
    return blob;
  };

  const handleDownload = async () => {
    setStatus('generating');
    try {
      const blob = await renderImage();
      const href = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = href;
      link.download = fileName;
      link.click();
      URL.revokeObjectURL(href);
      setStatus('idle');
    } catch (err) {
      console.error('Share image error:', err);
      setStatus('error');
    }
  };

  const handleNativeShare = async () => {
    setStatus('generating');
    try {
      const blob = await renderImage();
      const file = new File([blob], fileName, { type: 'image/png' });
      setStatus('idle');
      await navigator.share({ files: [file], title: 'GitWrapped', url: shareUrl });
    } catch (err) {
      // AbortError = a pessoa fechou a janela de compartilhar; não é erro.
      if ((err as Error).name !== 'AbortError') setStatus('error');
      else setStatus('idle');
    }
  };

  const handleLinkedIn = () => {
    const url = `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(shareUrl)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
    } catch {
      window.prompt(t.shareCopy, shareUrl);
    }
  };

  const isGenerating = status === 'generating';

  return (
    <section className="share-wrap" aria-labelledby="share-wrap-title">
      <div className="share-wrap-preview">
        {/* Este é o nó que vira PNG. */}
        <div className="share-card" ref={cardRef}>
          <div className="share-card-glow" aria-hidden="true" />
          <div className="share-card-top">
            <span className="share-card-brand">Git<span>Wrapped</span></span>
            <span className="share-card-year">{year}</span>
          </div>

          <div className="share-card-profile">
            <img src={props.avatarUrl} alt="" crossOrigin="anonymous" />
            <div>
              <div className="share-card-user">@{props.username}</div>
              <div className="share-card-nickname">{nickname}</div>
            </div>
          </div>

          <div className="share-card-stats">
            <div><span>{t.shareStats.commits}</span><strong>{props.totalCommits}</strong></div>
            <div><span>{t.shareStats.streak}</span><strong>{props.longestStreak} <small>{t.shareStats.days}</small></strong></div>
            <div><span>{t.shareStats.peak}</span><strong>{props.peakHour}</strong></div>
            <div><span>{t.shareStats.stars}</span><strong>{props.totalStars}</strong></div>
          </div>

          {langs.length > 0 && (
            <div className="share-card-langs">
              <div className="share-card-bar">
                {langs.map((lang, i) => (
                  <span key={lang.language} style={{ flexGrow: lang.percentage, background: LANG_SHADES[i] }} />
                ))}
              </div>
              <div className="share-card-legend">
                {langs.map((lang, i) => (
                  <span key={lang.language}>
                    <i style={{ background: LANG_SHADES[i] }} />{lang.language} {lang.percentage}%
                  </span>
                ))}
              </div>
            </div>
          )}

          <div className="share-card-footer">{window.location.host}</div>
        </div>
      </div>

      <div className="share-wrap-panel">
        <h3 id="share-wrap-title">{t.shareTitle}</h3>
        <p>{t.shareDesc}</p>

        <div className="share-wrap-actions">
          <button type="button" className="share-btn share-btn-primary" onClick={handleDownload} disabled={isGenerating}>
            <span className="material-symbols-rounded" aria-hidden="true">{isGenerating ? 'progress_activity' : 'download'}</span>
            {isGenerating ? t.shareGenerating : t.shareDownload}
          </button>
          {canNativeShare && (
            <button type="button" className="share-btn" onClick={handleNativeShare} disabled={isGenerating}>
              <span className="material-symbols-rounded" aria-hidden="true">ios_share</span>{t.shareNative}
            </button>
          )}
          <button type="button" className="share-btn" onClick={handleLinkedIn}>
            <span className="share-btn-in" aria-hidden="true">in</span>{t.shareLinkedIn}
          </button>
          <button type="button" className="share-btn" onClick={handleCopy}>
            <span className="material-symbols-rounded" aria-hidden="true">{copied ? 'check' : 'link'}</span>
            {copied ? t.shareCopied : t.shareCopy}
          </button>
        </div>

        <p className="share-wrap-feedback" role="status">
          {status === 'error' ? t.shareError : ''}
        </p>
      </div>
    </section>
  );
}
