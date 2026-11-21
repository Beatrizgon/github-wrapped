import { fetchRepoReadme, fetchTrendingRepos } from '../../lib/github-trending.js';
import type { TrendingPeriod } from '../../lib/github-trending.js';
import { summarizeRepo, translateReadme } from '../../lib/gemini.js';
import type { RepoSummary } from '../../lib/gemini.js';

/**
 * Cache simples em memória: vive enquanto a instância da function estiver "quente".
 * Evita pagar o Gemini de novo quando várias pessoas pedem o mesmo README/resumo.
 * Ao passar do limite, descarta a entrada mais antiga (Map mantém a ordem de inserção).
 */
function createCache<T>(max = 50) {
  const store = new Map<string, T>();
  return {
    get: (key: string) => store.get(key),
    set: (key: string, value: T) => {
      if (store.size >= max) {
        const oldestKey = store.keys().next().value;
        if (oldestKey !== undefined) store.delete(oldestKey);
      }
      store.set(key, value);
    },
  };
}

const translationCache = createCache<{ text: string; truncated: boolean }>();
const summaryCache = createCache<RepoSummary>();

const REPO_NAME = /^[A-Za-z0-9][A-Za-z0-9-]{0,38}\/[A-Za-z0-9_.-]{1,100}$/;
const ONE_DAY = 86400;

function jsonResponse(data: unknown, status = 200, maxAge = 300): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': status === 200 ? `public, max-age=${maxAge}` : 'no-store',
    },
  });
}

export default async (req: Request) => {
  const url = new URL(req.url);
  const language = url.searchParams.get('language') || undefined;
  const periodParam = url.searchParams.get('period') || 'week';
  const readmeRepo = url.searchParams.get('readme');
  const summaryRepo = url.searchParams.get('summary');
  const shouldTranslate = url.searchParams.get('translate') === '1';
  const locale = url.searchParams.get('locale') === 'en' ? 'en' : 'pt';

  // Validar período
  const validPeriods: TrendingPeriod[] = ['day', 'week', 'month'];
  const period = validPeriods.includes(periodParam as TrendingPeriod)
    ? (periodParam as TrendingPeriod)
    : 'week';

  const githubToken = Netlify.env.get('GITHUB_TOKEN') || '';
  const geminiKey = Netlify.env.get('GEMINI_API_KEY') || '';

  try {
    // ?summary=owner/repo → resumo do "Repo do dia" feito pela IA
    if (summaryRepo !== null) {
      if (!REPO_NAME.test(summaryRepo)) return jsonResponse({ error: 'Invalid repository name.' }, 400);
      if (!geminiKey) return jsonResponse({ error: 'AI is not configured.' }, 503);

      const cacheKey = `${summaryRepo.toLowerCase()}:${locale}`;
      let summary = summaryCache.get(cacheKey);
      if (!summary) {
        const readme = await fetchRepoReadme(summaryRepo, githubToken);
        if (!readme) return jsonResponse({ error: 'README not found.' }, 404);
        summary = await summarizeRepo(summaryRepo, null, readme, geminiKey, locale);
        summaryCache.set(cacheKey, summary);
      }
      return jsonResponse(summary, 200, ONE_DAY);
    }

    // ?readme=owner/repo[&translate=1] → README original ou traduzido
    if (readmeRepo !== null) {
      if (!REPO_NAME.test(readmeRepo)) return jsonResponse({ error: 'Invalid repository name.' }, 400);

      const readme = await fetchRepoReadme(readmeRepo, githubToken);
      if (!readme) return jsonResponse({ error: 'README not found.' }, 404);
      if (!shouldTranslate) return jsonResponse({ readme });

      if (!geminiKey) return jsonResponse({ error: 'Translation is not configured.' }, 503);

      const cacheKey = `${readmeRepo.toLowerCase()}:${locale}`;
      let translation = translationCache.get(cacheKey);
      if (!translation) {
        translation = await translateReadme(readme, geminiKey, locale);
        translationCache.set(cacheKey, translation);
      }

      // Tradução muda pouco: deixa o CDN/navegador guardar por 1 dia.
      return jsonResponse({ readme: translation.text, translated: true, truncated: translation.truncated }, 200, ONE_DAY);
    }

    const repos = await fetchTrendingRepos(githubToken, language, period);

    return jsonResponse({
      period,
      language: language || null,
      count: repos.length,
      repos,
    });
  } catch (error) {
    console.error('Trending error:', error);
    return jsonResponse({ error: 'Não foi possível buscar os repositórios em alta.' }, 500);
  }
};
