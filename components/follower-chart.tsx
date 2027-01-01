"use client";

/**
 * Followers Over Time
 *
 * Single-series line chart over stored daily snapshots. Deliberately separate
 * from the Overview stat tiles: those sum the selected posts, while this is an
 * account-level total that ignores the post range.
 *
 * History depth is limited by what has been snapshotted — Instagram only serves
 * ~30 days of account insights, so earlier days exist only if this instance was
 * already running then.
 */

import type { Locale } from "@/lib/i18n";
import { useI18n } from "@/lib/i18n/provider";
import { useMemo, useState } from "react";
import { AreaChart, Area, Grid, ChartTooltip, XAxis, YAxis, Bar, BarChart, BarXAxis } from "@bklit/ui";
import { ChartLineUp, Table } from "@phosphor-icons/react";

export interface FollowerChartPoint {
  date: string;
  followers: number;
  delta: number | null;
}

const orange = "#c4490c";
const grid = (
  <Grid
    horizontal
    vertical={false}
    stroke="#dedbd5"
    strokeDasharray="3 4"
    fadeHorizontal={false}
    numTicksRows={4}
  />
);

function Period({ days, change }: { days: number; change: (days: number) => void }) {
  const { t } = useI18n();
  return (
    <div className="segmented dense">
      {[7, 14, 30].map((n) => (
        <button
          key={n}
          aria-label={t("{count} days", { count: n })}
          aria-pressed={days === n}
          onClick={() => change(n)}
        >
          {n}D
        </button>
      ))}
    </div>
  );
}

export function DeliveryChart({ history }: { history: { date: string; count: number }[] }) {
  const { t, locale } = useI18n();
  const [days, change] = useState(14);
  const data = useMemo(
    () => history.slice(-days).map((p) => ({ name: formatDay(p.date, locale), value: p.count })),
    [history, days, locale]
  );
  return (
    <section className="card">
      <div className="card-title">
        <h2>{t("DMs Sent")}</h2>
        <Period days={days} change={change} />
      </div>
      {data.every((p) => !p.value) ? (
        <div className="or-empty">{t("No activity yet")}</div>
      ) : (
        <div className="chart-shell bars">
          <BarChart
            data={data}
            barGap={0.34}
            animationDuration={400}
            aspectRatio="auto"
            className="h-full"
            margin={{ left: 42, right: 14, bottom: 32, top: 15 }}
          >
            {grid}
            <Bar dataKey="value" fill={orange} stroke={orange} lineCap={5} />
            <BarXAxis maxLabels={6} />
            <YAxis
              orientation="left"
              numTicks={4}
              formatValue={(v) => (Number.isInteger(v) ? v.toLocaleString(locale) : "")}
            />
            <ChartTooltip
              datePillAnimation="static"
              rows={(p) => [
                { label: t("DMs Sent"), color: orange, value: Number(p.value).toLocaleString(locale) },
              ]}
            />
          </BarChart>
        </div>
      )}
      <table className="sr-only">
        <tbody>
          {data.map((p) => (
            <tr key={p.name}>
              <th>{p.name}</th>
              <td>{p.value}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function formatDay(iso: string, locale: Locale): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString(locale, {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

function formatSigned(n: number, locale: Locale): string {
  return `${n > 0 ? "+" : ""}${n.toLocaleString(locale)}`;
}

export default function FollowerChart({
  data: history,
  followers,
}: {
  data: FollowerChartPoint[];
  followers: number | null;
}) {
  const { t, locale } = useI18n();
  const [showTable, setShowTable] = useState(false);

  const [days, change] = useState(30);
  const data = useMemo(() => {
    const last = history.at(-1);
    if (!last) return [];
    const first = new Date(last.date + "T00:00:00Z");
    first.setUTCDate(first.getUTCDate() - days + 1);
    return history.filter((p) => p.date >= first.toISOString().slice(0, 10));
  }, [history, days]);
  // Bklit starts filled series at zero. Restore absolute counts on both
  // the y-axis and the tooltip so small changes stay legible.
  const base = data.length ? Math.max(0, Math.min(...data.map((p) => p.followers)) - 3) : 0;
  const plot = useMemo(
    () => data.map((p) => ({ ...p, date: new Date(p.date + "T12:00:00"), offset: p.followers - base })),
    [data, base]
  );
  const current = followers ?? data.at(-1)?.followers ?? null;

  // Net change across the whole visible window, shown once in the header rather
  // than labelling every point.
  const net = data.length > 1 ? data[data.length - 1].followers - data[0].followers : null;

  return (
    <div className="card">
      <div className="card-title">
        <h2>{t("Followers over time")}</h2>
        <div className="or-actions">
          <Period days={days} change={change} />
          {history.length > 1 && (
            <button
              className="icon-btn"
              onClick={() => setShowTable(!showTable)}
              aria-label={t(showTable ? "Show chart" : "Show table")}
              title={t(showTable ? "Show chart" : "Show table")}
            >
              {showTable ? <ChartLineUp size={18} /> : <Table size={18} />}
            </button>
          )}
        </div>
      </div>
      <div className="or-actions">
        <strong className="text-2xl font-semibold tracking-tight">
          {current === null ? t("Follower count unavailable") : current.toLocaleString(locale)}
        </strong>
        {net !== null && (
          <>
            <span className={net >= 0 ? "text-emerald-700" : "text-red-700"}>
              {formatSigned(net, locale)}
            </span>
            <small className="text-muted">
              {t("over {count} days", {
                count:
                  Math.round((Date.parse(data.at(-1)!.date) - Date.parse(data[0].date)) / 86400000) + 1,
              })}
            </small>
          </>
        )}
      </div>
      {data.length < 2 ? (
        <div className="mt-6 rounded border border-border bg-surface/60 p-6 text-center">
          <p className="text-sm text-foreground">{t("Collecting follower history")}</p>
          <p className="mt-1 text-sm text-muted">
            {data.length === 0 ? t("No snapshots recorded yet.") : t("One day recorded so far.")}{" "}
            {t("A point is added daily — the chart appears once there are at least two.")}
          </p>
        </div>
      ) : showTable ? (
        <div className="mt-4 max-h-72 overflow-y-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-zinc-500">
                <th className="py-2 pr-4 font-medium">{t("Date")}</th>
                <th className="py-2 px-3 font-medium text-right">{t("Followers")}</th>
                <th className="py-2 pl-3 font-medium text-right">{t("Change")}</th>
              </tr>
            </thead>
            <tbody>
              {[...data].reverse().map((p) => (
                <tr key={p.date} className="border-b border-border last:border-0">
                  <td className="py-2 pr-4 text-foreground">{formatDay(p.date, locale)}</td>
                  <td className="py-2 px-3 text-right text-muted">
                    {p.followers.toLocaleString(locale)}
                  </td>
                  <td className="py-2 pl-3 text-right text-muted">
                    {p.delta === null ? "—" : formatSigned(p.delta, locale)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="chart-shell">
          <AreaChart
            data={plot}
            xDataKey="date"
            animationDuration={420}
            style={{ height: "100%", aspectRatio: "auto" }}
            margin={{ top: 10, left: 52, bottom: 28, right: 26 }}
          >
            {grid}
            <Area
              dataKey="offset"
              strokeWidth={2.6}
              stroke={orange}
              fill={orange}
              fillOpacity={0.19}
              gradientToOpacity={0.01}
              fadeEdges={false}
            />
            <XAxis numTicks={5} />
            <YAxis
              orientation="left"
              numTicks={4}
              formatValue={(x) => (Number.isInteger(x) ? (x + base).toLocaleString(locale) : "")}
            />
            <ChartTooltip
              indicatorColor={orange}
              dotColor={orange}
              datePillAnimation="static"
              rows={(p) => [
                {
                  label: t("Followers"),
                  value: Number(p.followers).toLocaleString(locale),
                  color: orange,
                },
                ...(p.delta == null
                  ? []
                  : [
                      {
                        label: t("Change"),
                        value: formatSigned(Number(p.delta), locale),
                        color: "#6b6963",
                      },
                    ]),
              ]}
            />
          </AreaChart>
        </div>
      )}
    </div>
  );
}
