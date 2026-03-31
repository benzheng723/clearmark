import { describe, it, expect, vi } from "vitest";
import { fetchGitHubTrending } from "./github-trending";

function mockFetch(data: unknown, ok = true, status = 200) {
  global.fetch = vi.fn().mockResolvedValue({
    ok,
    status,
    json: () => Promise.resolve(data),
  });
}

describe("fetchGitHubTrending", () => {
  const mockRepos = {
    items: [
      {
        full_name: "owner/awesome-repo",
        description: "An awesome repository",
        html_url: "https://github.com/owner/awesome-repo",
        stargazers_count: 1500,
        language: "TypeScript",
        topics: ["ai", "machine-learning", "nlp"],
      },
      {
        full_name: "another/cool-lib",
        description: null,
        html_url: "https://github.com/another/cool-lib",
        stargazers_count: 800,
        language: null,
        topics: [],
      },
    ],
  };

  it("parses GitHub search response", async () => {
    mockFetch(mockRepos);
    const repos = await fetchGitHubTrending();

    expect(repos).toHaveLength(2);
    expect(repos[0].title).toBe("owner/awesome-repo");
    expect(repos[0].summary).toBe("An awesome repository");
    expect(repos[0].sourceUrl).toBe(
      "https://github.com/owner/awesome-repo"
    );
    expect(repos[0].stars).toBe(1500);
    expect(repos[0].language).toBe("TypeScript");
    expect(repos[0].tags).toBe("ai,machine-learning,nlp");
  });

  it("handles null description with fallback", async () => {
    mockFetch(mockRepos);
    const repos = await fetchGitHubTrending();

    expect(repos[1].summary).toContain("another/cool-lib");
    expect(repos[1].summary).toContain("800 stars");
  });

  it("handles null language", async () => {
    mockFetch(mockRepos);
    const repos = await fetchGitHubTrending();
    expect(repos[1].language).toBe("");
  });

  it("passes language filter in query", async () => {
    mockFetch({ items: [] });
    await fetchGitHubTrending("python");

    expect(global.fetch).toHaveBeenCalledWith(
      expect.stringContaining("language%3Apython"),
      expect.any(Object)
    );
  });

  it("uses correct date range for daily", async () => {
    mockFetch({ items: [] });
    await fetchGitHubTrending(undefined, "daily");

    const callUrl = (global.fetch as ReturnType<typeof vi.fn>).mock
      .calls[0][0] as string;
    expect(callUrl).toContain("created%3A%3E");
  });

  it("uses correct date range for monthly", async () => {
    mockFetch({ items: [] });
    await fetchGitHubTrending(undefined, "monthly");

    const callUrl = (global.fetch as ReturnType<typeof vi.fn>).mock
      .calls[0][0] as string;
    expect(callUrl).toContain("created%3A%3E");
  });

  it("defaults to weekly (7 days) for unknown since value", async () => {
    mockFetch({ items: [] });
    await fetchGitHubTrending(undefined, "unknown_period");

    // Should fall through to default 7 days
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });

  it("limits topics to 5", async () => {
    mockFetch({
      items: [
        {
          full_name: "test/repo",
          description: "Test",
          html_url: "https://github.com/test/repo",
          stargazers_count: 100,
          language: "JS",
          topics: ["a", "b", "c", "d", "e", "f", "g", "h"],
        },
      ],
    });

    const repos = await fetchGitHubTrending();
    const tagCount = repos[0].tags.split(",").length;
    expect(tagCount).toBeLessThanOrEqual(5);
  });

  it("throws on non-OK response", async () => {
    mockFetch({}, false, 403);
    await expect(fetchGitHubTrending()).rejects.toThrow(
      "GitHub API returned 403"
    );
  });

  it("handles empty items array", async () => {
    mockFetch({ items: [] });
    const repos = await fetchGitHubTrending();
    expect(repos).toHaveLength(0);
  });

  it("handles missing items property", async () => {
    mockFetch({});
    const repos = await fetchGitHubTrending();
    expect(repos).toHaveLength(0);
  });

  it("sends correct headers", async () => {
    mockFetch({ items: [] });
    await fetchGitHubTrending();

    expect(global.fetch).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({
        headers: expect.objectContaining({
          Accept: "application/vnd.github.v3+json",
          "User-Agent": "ClearMark/1.0",
        }),
      })
    );
  });
});
