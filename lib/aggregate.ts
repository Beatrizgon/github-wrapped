// lib/aggregate.ts

export interface GitHubRepo {
  name: string;
  language: string | null;
  stargazers_count: number;
  fork: boolean;
  updated_at: string;
  description?: string | null;
}

export interface GitHubEvent {
  type: string;
  created_at: string;
  repo: { name: string };
}

export interface LanguageStat {
  language: string;
  percentage: number;
}

export interface TopRepo {
  name: string;
  events: number;
}

export interface WrappedStats {
  publicRepos: number;
  totalCommits: number;
  totalStars: number;
  topLanguages: LanguageStat[];
  peakHour: string;
  longestStreak: number;
  topRepos: TopRepo[];
  weekActivity: number[];
}

export function calcTopLanguages(repos: GitHubRepo[], limit = 5): LanguageStat[] {
  const ownRepos = repos.filter((r) => !r.fork);

  const langCount: Record<string, number> = {};
  ownRepos.forEach((r) => {
    if (r.language) {
      langCount[r.language] = (langCount[r.language] || 0) + 1;
    }
  });

  const total = Object.values(langCount).reduce((a, b) => a + b, 0);

  if (total === 0) return [];

  return Object.entries(langCount)
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([language, count]) => ({
      language,
      percentage: Math.round((count / total) * 100),
    }));
}

export function calcTotalCommits(events: GitHubEvent[]): number {
  return events.filter((e) => e.type === 'PushEvent').length;
}

export function calcTotalStars(repos: GitHubRepo[]): number {
  return repos
    .filter((r) => !r.fork)
    .reduce((sum, r) => sum + r.stargazers_count, 0);
}

/**
 * Retorna hora, dia da semana e data (YYYY-MM-DD) de um timestamp ISO
 * no fuso informado. Necessário porque a função roda na Netlify em UTC:
 * Date#getHours() lá devolveria a hora UTC, não a do usuário.
 */
export function getLocalParts(iso: string, timeZone = 'UTC') {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    weekday: 'short',
  }).formatToParts(new Date(iso));

  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  return {
    hour: Number(get('hour')),
    weekday: weekdays.indexOf(get('weekday')),
    date: `${get('year')}-${get('month')}-${get('day')}`,
  };
}

export function isValidTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export function calcPeakHour(events: GitHubEvent[], timeZone = 'UTC'): string {
  const pushEvents = events.filter((e) => e.type === 'PushEvent');

  if (pushEvents.length === 0) return 'N/A';

  const hourCount: Record<number, number> = {};
  pushEvents.forEach((e) => {
    const { hour } = getLocalParts(e.created_at, timeZone);
    hourCount[hour] = (hourCount[hour] || 0) + 1;
  });

  const peak = Object.entries(hourCount)
    .sort((a, b) => Number(b[1]) - Number(a[1]))[0];

  return peak ? `${peak[0]}h` : 'N/A';
}

export function calcTopRepos(
  events: GitHubEvent[],
  limit = 2
): TopRepo[] {
  if (events.length === 0) return [];

  const repoCount: Record<string, number> = {};
  events.forEach((e) => {
    const name = e.repo.name.split('/')[1] || e.repo.name;
    repoCount[name] = (repoCount[name] || 0) + 1;
  });

  return Object.entries(repoCount)
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([name, events]) => ({ name, events }));
}

export function calcWeekActivity(events: GitHubEvent[], timeZone = 'UTC'): number[] {
  const pushEvents = events.filter((e) => e.type === 'PushEvent');
  // [dom, seg, ter, qua, qui, sex, sab]
  const days = [0, 0, 0, 0, 0, 0, 0];

  pushEvents.forEach((e) => {
    const { weekday } = getLocalParts(e.created_at, timeZone);
    if (weekday >= 0) days[weekday]++;
  });

  return days;
}

export function calcLongestStreak(events: GitHubEvent[], timeZone = 'UTC'): number {
  const pushEvents = events.filter((e) => e.type === 'PushEvent');

  if (pushEvents.length === 0) return 0;

  const uniqueDays = [
    ...new Set(pushEvents.map((e) => getLocalParts(e.created_at, timeZone).date)),
  ].sort();

  let longest = 1;
  let current = 1;

  for (let i = 1; i < uniqueDays.length; i++) {
    const prev = new Date(uniqueDays[i - 1]);
    const curr = new Date(uniqueDays[i]);
    const diffMs = curr.getTime() - prev.getTime();
    const diffDays = diffMs / (1000 * 60 * 60 * 24);

    if (diffDays === 1) {
      current++;
      longest = Math.max(longest, current);
    } else {
      current = 1;
    }
  }

  return longest;
}

export function aggregateStats(
  repos: GitHubRepo[],
  events: GitHubEvent[],
  timeZone = 'UTC'
): WrappedStats {
  const ownRepos = repos.filter((r) => !r.fork);

  return {
    publicRepos: ownRepos.length,
    totalCommits: calcTotalCommits(events),
    totalStars: calcTotalStars(repos),
    topLanguages: calcTopLanguages(repos),
    peakHour: calcPeakHour(events, timeZone),
    longestStreak: calcLongestStreak(events, timeZone),
    topRepos: calcTopRepos(events, 2),
    weekActivity: calcWeekActivity(events, timeZone),
  };
}
