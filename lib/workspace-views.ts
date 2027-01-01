export type DateRange = { from: string; to: string };
export const allDates: DateRange = { from: "", to: "" };

export function dayKey(d: Date) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return [d.getFullYear(), pad(d.getMonth() + 1), pad(d.getDate())].join("-");
}

export function recentDays(days: number, end = new Date()): DateRange {
  const start = new Date(end);
  start.setDate(start.getDate() - days + 1);
  return { from: dayKey(start), to: dayKey(end) };
}

// Use the viewer's calendar, including the full final day across DST changes.
export function inDates(value: string, { from, to }: DateRange) {
  if (!from && !to) return true;
  const day = dayKey(new Date(value));
  return (!from || day >= from) && (!to || day <= to);
}

export function logDates({ from, to }: DateRange) {
  const params = new URLSearchParams();
  if (from) params.set("from", new Date(from + "T00:00:00").toISOString());
  if (to) {
    const end = new Date(to + "T00:00:00");
    end.setDate(end.getDate() + 1);
    params.set("until", end.toISOString());
  }
  return params;
}

export const formats = ["All posts", "Reels", "Carousels", "Photos"] as const;
export type Format = (typeof formats)[number];

export function mediaFormat(product?: string | null, media?: string | null) {
  if (media === "CAROUSEL_ALBUM" || product === "CAROUSEL_ALBUM") return "Carousels";
  if (product === "REELS" || product === "VIDEO" || media === "VIDEO") return "Reels";
  if (media === "IMAGE" || product === "IMAGE") return "Photos";
  return "Post";
}

export const metrics = ["views", "reach", "likes", "comments", "saved", "shares"] as const;
export type Metric = (typeof metrics)[number];

export function rankPosts<T extends Record<Metric, number | null>>(posts: T[], key: Metric) {
  return posts
    .filter((p) => p[key] !== null)
    .sort((a, b) => (b[key] ?? 0) - (a[key] ?? 0))
    .slice(0, 3);
}

export function csvText(rows: (string | number | null)[][]) {
  return rows
    .map((row) =>
      row
        .map((cell) => {
          const value = String(cell ?? "");
          const escaped =
            typeof cell === "string" && /^[\s]*[=+@-]|^[\t\r\n]/.test(value) ? "'" + value : value;
          return '"' + escaped.replaceAll('"', '""') + '"';
        })
        .join(",")
    )
    .join("\r\n");
}
