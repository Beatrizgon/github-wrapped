// lib/github-client.test.ts
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { githubFetch, resetGitHubClientState } from './github-client';

const URL = 'https://api.github.com/users/octocat';

function authHeaderOf(call: unknown[]): string | undefined {
  const init = call[1] as { headers: Record<string, string> };
  return init.headers.Authorization;
}

describe('githubFetch', () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    resetGitHubClientState();
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('envia o token quando ele é válido', async () => {
    fetchMock.mockResolvedValueOnce(new Response('{}', { status: 200 }));

    const res = await githubFetch(URL, 'token-bom');

    expect(res.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(authHeaderOf(fetchMock.mock.calls[0])).toBe('Bearer token-bom');
  });

  it('não envia Authorization quando não há token', async () => {
    fetchMock.mockResolvedValueOnce(new Response('{}', { status: 200 }));

    await githubFetch(URL, '');

    expect(authHeaderOf(fetchMock.mock.calls[0])).toBeUndefined();
  });

  it('com token recusado (401), tenta de novo sem token', async () => {
    fetchMock
      .mockResolvedValueOnce(new Response('{}', { status: 401 }))
      .mockResolvedValueOnce(new Response('{}', { status: 200 }));

    const res = await githubFetch(URL, 'token-vencido');

    expect(res.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(authHeaderOf(fetchMock.mock.calls[1])).toBeUndefined();
  });

  it('depois de um 401, as próximas chamadas já saem sem token', async () => {
    fetchMock
      .mockResolvedValueOnce(new Response('{}', { status: 401 }))
      .mockResolvedValue(new Response('{}', { status: 200 }));

    await githubFetch(URL, 'token-vencido');
    await githubFetch(URL, 'token-vencido');

    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(authHeaderOf(fetchMock.mock.calls[2])).toBeUndefined();
  });

  it('não repete a chamada em outros erros (ex.: 404)', async () => {
    fetchMock.mockResolvedValueOnce(new Response('{}', { status: 404 }));

    const res = await githubFetch(URL, 'token-bom');

    expect(res.status).toBe(404);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
