import type { Context } from '@netlify/functions';
import {
  fetchUserRepos,
  fetchUserEvents,
  fetchUserProfile,
} from '../../lib/github.js';
import { aggregateStats, isValidTimeZone } from '../../lib/aggregate.js';
import { generateNarrative } from '../../lib/gemini.js';
import { GitHubApiError } from '../../lib/github-client.js';

export default async (req: Request, context: Context) => {
  const url = new URL(req.url);
  const username = url.searchParams.get('username');
  const locale = url.searchParams.get('locale') || 'pt';
  // Fuso do navegador do usuário; sem ele (ou inválido) cai em Brasília.
  const tzParam = url.searchParams.get('tz') || '';
  const timeZone = isValidTimeZone(tzParam) ? tzParam : 'America/Sao_Paulo';

  if (!username) {
    return new Response(
      JSON.stringify({ error: 'Parâmetro username é obrigatório' }),
      { status: 400, headers: { 'Content-Type': 'application/json' } }
    );
  }

  const githubToken = Netlify.env.get('GITHUB_TOKEN') || '';
  const geminiKey = Netlify.env.get('GEMINI_API_KEY') || '';

  try {
    const [profile, repos, events] = await Promise.all([
      fetchUserProfile(username, githubToken),
      fetchUserRepos(username, githubToken),
      fetchUserEvents(username, githubToken),
    ]);

    const stats = aggregateStats(repos, events, timeZone);

    // Gerar narrativa com IA (se a chave existir)
    let narrative = '';
    if (geminiKey) {
      try {
        narrative = await generateNarrative(
          { username, ...stats },
          geminiKey,
          locale
        );
      } catch (err) {
        console.error('Gemini error:', err);
        narrative =
          locale === 'en'
            ? 'Narrative could not be generated at this time.'
            : 'A narrativa não pôde ser gerada neste momento.';
      }
    }

    const result = {
      username,
      avatarUrl: profile.avatar_url,
      ...stats,
      narrative,
    };

    return new Response(JSON.stringify(result), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
      },
    });
  } catch (error) {
    // Só culpa o username quando o GitHub disse que ele não existe (404).
    const status = error instanceof GitHubApiError ? error.status : 0;
    console.error('Wrapped error:', error);

    if (status === 404) {
      return new Response(
        JSON.stringify({ error: 'Usuário não encontrado. Verifique o username.' }),
        { status: 404, headers: { 'Content-Type': 'application/json' } }
      );
    }

    // 403/429: limite de requisições do GitHub; o resto: falha do GitHub ou nossa.
    const rateLimited = status === 403 || status === 429;
    return new Response(
      JSON.stringify({
        error: rateLimited
          ? 'Limite de requisições do GitHub atingido. Tente novamente em alguns minutos.'
          : 'Não foi possível buscar os dados no GitHub agora.',
      }),
      { status: rateLimited ? 503 : 502, headers: { 'Content-Type': 'application/json' } }
    );
  }
};
