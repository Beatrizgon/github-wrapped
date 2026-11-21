// src/utils/repo.ts
// Helpers compartilhados entre os cards do Trending.

export const langColors: Record<string, string> = {
  TypeScript: '#8B5CF6', JavaScript: '#A78BFA', Python: '#7C3AED',
  Java: '#6D28D9', Go: '#C4B5FD', Rust: '#5B21B6', Ruby: '#8B5CF6',
  PHP: '#A78BFA', Swift: '#7C3AED', Kotlin: '#6D28D9',
  'C++': '#C4B5FD', 'C#': '#5B21B6', C: '#8B5CF6', HTML: '#A78BFA', CSS: '#7C3AED',
};

export function getLangColor(language: string | null): string {
  return language ? langColors[language] || 'var(--accent)' : 'var(--text-muted)';
}

export function formatStars(n: number): string {
  return n >= 1000 ? (n / 1000).toFixed(1).replace('.0', '') + 'k' : String(n);
}

/** Dias inteiros desde uma data ISO (mínimo 1, para não mostrar "há 0 dias"). */
export function daysSince(iso: string, now: number = Date.now()): number {
  return Math.max(1, Math.round((now - new Date(iso).getTime()) / 86_400_000));
}
