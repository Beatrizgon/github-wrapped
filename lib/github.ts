import { GITHUB_API, GitHubApiError, githubFetch } from './github-client.js';

interface GitHubRepo {
  name: string;
  language: string | null;
  stargazers_count: number;
  fork: boolean;
  updated_at: string;
}

interface GitHubEvent {
  type: string;
  created_at: string;
  repo: { name: string };
}

export async function fetchUserRepos(
  username: string,
  token: string
): Promise<GitHubRepo[]> {
  const response = await githubFetch(
    `${GITHUB_API}/users/${encodeURIComponent(username)}/repos?per_page=100&sort=updated`,
    token
  );

  if (!response.ok) {
    throw new GitHubApiError(response.status, `GitHub repos error: ${response.status}`);
  }

  return response.json();
}

export async function fetchUserEvents(
  username: string,
  token: string
): Promise<GitHubEvent[]> {
  const allEvents: GitHubEvent[] = [];

  for (let page = 1; page <= 3; page++) {
    const response = await githubFetch(
      `${GITHUB_API}/users/${encodeURIComponent(username)}/events/public?per_page=100&page=${page}`,
      token
    );

    if (!response.ok) {
      console.warn(`GitHub events error (page ${page}): ${response.status}`);
      break;
    }

    const events: GitHubEvent[] = await response.json();
    if (events.length === 0) break;

    allEvents.push(...events);
  }

  return allEvents;
}

export async function fetchUserProfile(username: string, token: string) {
  const response = await githubFetch(`${GITHUB_API}/users/${encodeURIComponent(username)}`, token);

  if (!response.ok) {
    throw new GitHubApiError(response.status, `GitHub profile error: ${response.status}`);
  }

  return response.json();
}
