import { describe, expect, it } from "vitest";
import {
  allDates,
  csvText,
  inDates,
  logDates,
  mediaFormat,
  rankPosts,
  recentDays,
} from "../lib/workspace-views";

describe("workspace filters", () => {
  it("uses inclusive local calendar days for both lists and server pagination", () => {
    const dates = recentDays(7, new Date(2026, 0, 3, 19));
    expect(dates).toEqual({ from: "2025-12-28", to: "2026-01-03" });
    const params = logDates(dates);
    expect(params.get("from")).toEqual(new Date(2025, 11, 28).toISOString());
    expect(params.get("until")).toEqual(new Date(2026, 0, 4).toISOString());
    expect(inDates(new Date(2026, 0, 3, 23, 59, 59).toISOString(), dates)).toBe(true);
    expect(inDates(new Date(2026, 0, 4).toISOString(), dates)).toBe(false);
    expect(inDates(new Date(2001, 0, 1).toISOString(), allDates)).toBe(true);
    expect(logDates(allDates).size).toBe(0);
  });

  it("distinguishes carousels and photos even when both have the FEED product", () => {
    expect(mediaFormat("FEED", "CAROUSEL_ALBUM")).toBe("Carousels");
    expect(mediaFormat("FEED", "IMAGE")).toBe("Photos");
    expect(mediaFormat("REELS", "VIDEO")).toBe("Reels");
    expect(mediaFormat(undefined, "VIDEO")).toBe("Reels");
    expect(mediaFormat()).toBe("Post");
  });

  it("omits missing insights, keeps real zeroes and leaves the source order intact", () => {
    const posts = [0, null, 880, 11].map((views) => ({
      views,
      likes: 0,
      saved: 0,
      shares: 0,
      reach: 0,
      comments: 0,
    }));
    expect(rankPosts(posts, "views").map((p) => p.views)).toEqual([880, 11, 0]);
    expect(posts.map((p) => p.views)).toEqual([0, null, 880, 11]);
    expect(rankPosts(posts, "likes")).toHaveLength(3);
  });

  it("escapes quotes and formula-like values from messages in CSV exports", () => {
    expect(
      csvText([
        ['A, "B"', "first\nsecond", null],
        [" =SUM(2,3)", "@contact", -1],
      ])
    ).toBe('"A, ""B""","first\nsecond",""\r\n"\' =SUM(2,3)","\'@contact","-1"');
  });
});
