// lib/github-client.ts

export const GITHUB_API = 'https://api.github.com';

/** Erro da API do GitHub com o status HTTP, para a function decidir a resposta certa. */
export class GitHubApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'GitHubApiError';
    this.status = status;
  }
}

/**
 * Lembra, enquanto a instância da function estiver "quente", que o token foi recusado.
 * Assim só a primeira requisição paga o 401 extra; as seguintes já vão sem token.
 */
let tokenRejected = false;

function buildHeaders(token: string, accept: string): HeadersInit {
  const headers: Record<string, string> = { Accept: accept };
  // Só manda Authorization se houver token: "Bearer " vazio também é recusado.
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

/**
 * fetch para a API do GitHub com fallback: se o token for recusado (401: vencido,
 * revogado ou digitado errado), tenta de novo sem autenticação. O app continua
 * funcionando, só que no limite de requisições anônimo (60/h em vez de 5.000/h).
 */
export async function githubFetch(
  url: string,
  token: string,
  accept = 'application/vnd.github.v3+json'
): Promise<Response> {
  const useToken = Boolean(token) && !tokenRejected;
  const response = await fetch(url, { headers: buildHeaders(useToken ? token : '', accept) });

  if (response.status === 401 && useToken) {
    if (!tokenRejected) {
      console.warn('GITHUB_TOKEN recusado pelo GitHub (401). Seguindo sem token; renove a variável no Netlify.');
    }
    tokenRejected = true;
    return fetch(url, { headers: buildHeaders('', accept) });
  }

  return response;
}

/** Só para testes: volta ao estado inicial (token ainda não recusado). */
export function resetGitHubClientState(): void {
  tokenRejected = false;
}
