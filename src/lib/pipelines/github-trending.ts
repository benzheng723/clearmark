export interface TrendingRepo {
  title: string;
  summary: string;
  sourceUrl: string;
  stars: number;
  language: string;
  tags: string;
}

/**
 * Fetch trending repositories from GitHub Search API.
 * Approximates "trending" by searching repos created recently, sorted by stars.
 */
export async function fetchGitHubTrending(
  language?: string,
  since: string = "weekly"
): Promise<TrendingRepo[]> {
  const daysMap: Record<string, number> = {
    daily: 1,
    weekly: 7,
    monthly: 30,
  };
  const days = daysMap[since] || 7;

  const dateThreshold = new Date();
  dateThreshold.setDate(dateThreshold.getDate() - days);
  const dateStr = dateThreshold.toISOString().split("T")[0];

  let query = `created:>${dateStr}`;
  if (language) {
    query += ` language:${encodeURIComponent(language)}`;
  }

  const url = `https://api.github.com/search/repositories?q=${encodeURIComponent(query)}&sort=stars&order=desc&per_page=20`;

  const response = await fetch(url, {
    headers: {
      Accept: "application/vnd.github.v3+json",
      "User-Agent": "ClearMark/1.0",
    },
  });

  if (!response.ok) {
    throw new Error(`GitHub API returned ${response.status}`);
  }

  const data = await response.json();

  return (data.items || []).map((repo: GitHubRepoResponse) => ({
    title: repo.full_name,
    summary: repo.description || `${repo.full_name} - ${repo.stargazers_count} stars`,
    sourceUrl: repo.html_url,
    stars: repo.stargazers_count,
    language: repo.language || "",
    tags: (repo.topics || []).slice(0, 5).join(","),
  }));
}

interface GitHubRepoResponse {
  full_name: string;
  description: string | null;
  html_url: string;
  stargazers_count: number;
  language: string | null;
  topics: string[];
}
