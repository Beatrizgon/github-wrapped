// lib/gemini.ts

interface WrappedStats {
  username: string;
  publicRepos: number;
  totalCommits: number;
  topLanguages: { language: string; percentage: number }[];
  peakHour: string;
  longestStreak: number;
  mostActiveRepo: string;
  mostActiveRepoEvents: number;
}

interface GeminiOptions {
  temperature?: number;
  maxOutputTokens?: number;
  /** Mantém o markdown da resposta (usado na tradução de README). */
  keepFormatting?: boolean;
  model?: string;
}

async function callGemini(prompt: string, apiKey: string, options: GeminiOptions = {}): Promise<string> {
  const { temperature = 0.7, maxOutputTokens = 2048, keepFormatting = false, model = 'gemini-3.6-flash' } = options;
  const body = {
    contents: [
      {
        parts: [{ text: prompt }],
      },
    ],
    generationConfig: {
      temperature,
      maxOutputTokens,
    },
  };

  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }
  );

  if (!response.ok) {
    const errorBody = await response.text();
    throw new Error(`Gemini API error: ${response.status} — ${errorBody}`);
  }

  const data = await response.json();
  console.log(
    'Gemini finish:',
    data?.candidates?.[0]?.finishReason,
    '| text tokens:',
    data?.usageMetadata?.candidatesTokenCount,
    '| thought tokens:',
    data?.usageMetadata?.thoughtsTokenCount
  );

  const text =
    data?.candidates?.[0]?.content?.parts?.[0]?.text || '';

  if (!text) {
    throw new Error('Gemini returned empty response');
  }

  if (keepFormatting) return text.trim();

  return text
    .trim()
    .replace(/\*\*/g, '')
    .replace(/\*/g, '')
    .replace(/^#+\s/gm, '')
    .replace(/^[-•]\s/gm, '')
    .trim();
}

async function withRetry(
  fn: () => Promise<string>,
  retries: number = 2,
  delayMs: number = 1500
): Promise<string> {
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      console.error(`Gemini attempt ${attempt + 1} failed:`, err);
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, delayMs));
      } else {
        throw err;
      }
    }
  }
  throw new Error('All retries failed');
}

function buildPrompt(stats: WrappedStats, locale: string): string {
  const langs = stats.topLanguages
    .map((l) => `${l.language} (${l.percentage}%)`)
    .join(', ');

  if (locale === 'en') {
    return `A GitHub user named ${stats.username} has ${stats.publicRepos} public repos, ${stats.totalCommits} recent commits, codes mostly at ${stats.peakHour}, had a streak of ${stats.longestStreak} consecutive days, their most active repo is ${stats.mostActiveRepo}, and their favorite languages are ${langs}.

Write exactly 4 complete sentences about this developer. Be friendly, positive and encouraging. Mention their main focus, their favorite coding time, and something motivating. Write plain text only, no formatting, no bullet points, no titles. End every sentence with a period.`;
  }

  return `Um usuário do GitHub chamado ${stats.username} tem ${stats.publicRepos} repositórios públicos, ${stats.totalCommits} commits recentes, programa mais às ${stats.peakHour}, teve uma sequência de ${stats.longestStreak} dias consecutivos, seu repositório mais ativo é o ${stats.mostActiveRepo}, e suas linguagens favoritas são ${langs}.

Escreva exatamente 4 frases completas sobre esse desenvolvedor. Seja amigável, positivo e encorajador. Fale sobre o foco principal, o horário favorito de programar, e algo motivador. Escreva apenas texto corrido, sem formatação, sem bullet points, sem títulos. Termine cada frase com ponto final.`;
}

export async function generateNarrative(
  stats: WrappedStats,
  apiKey: string,
  locale: string = 'pt'
): Promise<string> {
  const prompt = buildPrompt(stats, locale);
  return withRetry(() => callGemini(prompt, apiKey));
}
/** Limite de caracteres enviados para tradução (README muito grande custa tokens e tempo). */
export const README_TRANSLATION_LIMIT = 10000;

/**
 * Modelo "lite" primeiro: tradução é tarefa simples e ele responde mais rápido
 * (a Netlify Function tem limite de tempo). Se estiver sobrecarregado (503),
 * tenta o próximo da lista.
 */
const TRANSLATION_MODELS = ['gemini-3.5-flash-lite', 'gemini-3.6-flash'];

/**
 * Traduz um README em markdown para o idioma do site, preservando
 * a estrutura (títulos, listas, links e blocos de código).
 */
export async function translateReadme(
  markdown: string,
  apiKey: string,
  locale: string = 'pt'
): Promise<{ text: string; truncated: boolean }> {
  const truncated = markdown.length > README_TRANSLATION_LIMIT;
  const source = truncated ? markdown.slice(0, README_TRANSLATION_LIMIT) : markdown;
  const target = locale === 'en' ? 'English' : 'Brazilian Portuguese (pt-BR)';

  const prompt = `Translate the following GitHub README into ${target}.

Rules:
- Translate EVERY piece of natural-language text: all headings, paragraphs, list items, quotes, table cells and image alt texts. No sentence outside code may remain in the original language.
- Keep the original Markdown structure exactly: headings, lists, tables, links and line breaks.
- Do NOT translate fenced code blocks, inline code, commands, URLs, file paths, package names or HTML tags.
- Keep proper nouns and technical terms that are usually left in English (e.g. "deploy", "framework").
- If a part is already in ${target}, keep it as is.
- Return ONLY the translated Markdown, with no comments before or after.

README:
<<<
${source}
>>>`;

  let lastError: unknown;
  for (const model of TRANSLATION_MODELS) {
    try {
      const text = await callGemini(prompt, apiKey, {
        model,
        temperature: 0.2,
        maxOutputTokens: 16384,
        keepFormatting: true,
      });
      return { text: stripMarkdownFence(text), truncated };
    } catch (err) {
      console.error(`Translation with ${model} failed:`, err);
      lastError = err;
    }
  }
  throw lastError;
}

/** Às vezes o modelo devolve tudo dentro de ```markdown ... ```; removemos esse invólucro. */
export function stripMarkdownFence(text: string): string {
  const match = text.match(/^```(?:markdown|md)?\s*\n([\s\S]*?)\n```\s*$/i);
  return match ? match[1] : text;
}

export interface RepoSummary {
  pitch: string;
  highlights: string[];
}

/**
 * Resumo curto de um repositório para o destaque "Repo do dia":
 * uma frase de apresentação + até 3 tópicos. Pede JSON para não depender
 * de parsear texto livre.
 */
export async function summarizeRepo(
  fullName: string,
  description: string | null,
  readme: string,
  apiKey: string,
  locale: string = 'pt'
): Promise<RepoSummary> {
  const target = locale === 'en' ? 'English' : 'Brazilian Portuguese (pt-BR)';
  const prompt = `You are summarizing the GitHub repository "${fullName}" for developers browsing trending projects.
Description: ${description || '(none)'}

README (may be truncated, may be in any language):
<<<
${readme.slice(0, 6000)}
>>>

Answer in ${target}. Return ONLY a JSON object, no code fences, with this shape:
{"pitch": "one sentence (max 25 words) saying what the project does", "highlights": ["3 short bullet points (max 8 words each) about features or who it is for"]}`;

  let lastError: unknown;
  for (const model of TRANSLATION_MODELS) {
    try {
      const raw = await callGemini(prompt, apiKey, { model, temperature: 0.3, maxOutputTokens: 1024, keepFormatting: true });
      const json = raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1);
      const parsed = JSON.parse(json) as Partial<RepoSummary>;
      if (typeof parsed.pitch !== 'string' || !parsed.pitch.trim()) throw new Error('Summary without pitch');
      return {
        pitch: parsed.pitch.trim(),
        highlights: Array.isArray(parsed.highlights)
          ? parsed.highlights.filter((h): h is string => typeof h === 'string' && h.trim() !== '').slice(0, 3)
          : [],
      };
    } catch (err) {
      console.error(`Summary with ${model} failed:`, err);
      lastError = err;
    }
  }
  throw lastError;
}
