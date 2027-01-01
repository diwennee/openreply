"use client";

import { useState, type ReactNode } from "react";
import { Popover } from "@base-ui/react/popover";
import { Dialog } from "@base-ui/react/dialog";
import {
  CalendarBlank,
  CaretDown,
  CaretLeft,
  CaretRight,
  DownloadSimple,
  Plus,
  X,
  type Icon,
} from "@phosphor-icons/react";
import Link from "next/link";
import { useI18n } from "@/lib/i18n/provider";
import { allDates, csvText, dayKey, recentDays, type DateRange } from "@/lib/workspace-views";

export function NewCampaign() {
  const { t } = useI18n();
  return (
    <Link className="action primary" href="/campaigns/new">
      <Plus weight="bold" size={17} />
      {t("New campaign")}
    </Link>
  );
}
export function MetricTile({
  label,
  value,
  icon: Icon,
  onClick,
}: {
  label: string;
  value: ReactNode;
  icon: Icon;
  onClick?: () => void;
}) {
  const Element = onClick ? "button" : "div";
  return (
    <Element className="or-metric" onClick={onClick}>
      <span>
        <i className="or-tile">
          <Icon size={18} weight="duotone" />
        </i>
        {label}
      </span>
      <strong>{value}</strong>
    </Element>
  );
}
export function DateFilter({
  label,
  value,
  change,
}: {
  label: string;
  value: DateRange;
  change: (r: DateRange) => void;
}) {
  const { t, locale } = useI18n();
  const [open, setOpen] = useState(false);
  function apply(range: DateRange) {
    change(range);
    setOpen(false);
  }
  function date(s: string) {
    return new Date(s + "T12:00:00").toLocaleDateString(locale, {
      day: "numeric",
      month: "short",
      year: "2-digit",
    });
  }
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger
        className="action"
        title={label}
        aria-label={label + (value.from ? " " + date(value.from) + " – " + date(value.to) : "")}
      >
        <CalendarBlank size={17} />
        {value.from ? date(value.from) + " – " + date(value.to) : label}
        <CaretDown size={14} />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner align="end" sideOffset={7} className="z-50">
          <Popover.Popup className="or-menu">
            <h2>{label}</h2>
            <div className="flex flex-wrap justify-between gap-1 px-1">
              {[7, 30, 90].map((n) => (
                <button key={n} className="action !px-2" onClick={() => apply(recentDays(n))}>
                  {t("{count} days", { count: n })}
                </button>
              ))}
            </div>
            <form
              className="space-y-3 p-2 pt-4"
              onSubmit={(e) => {
                e.preventDefault();
                const form = new FormData(e.currentTarget);
                apply({ from: String(form.get("from")), to: String(form.get("to")) });
              }}
            >
              <label className="flex items-center justify-between">
                {t("From")}
                <input
                  required
                  name="from"
                  type="date"
                  max={dayKey(new Date())}
                  defaultValue={value.from || recentDays(30).from}
                  className="action"
                  onChange={(e) => {
                    const until = e.currentTarget.form?.elements.namedItem("to");
                    if (until instanceof HTMLInputElement) until.min = e.currentTarget.value;
                  }}
                />
              </label>
              <label className="flex items-center justify-between">
                {t("To")}
                <input
                  required
                  name="to"
                  type="date"
                  min={value.from || recentDays(30).from}
                  max={dayKey(new Date())}
                  defaultValue={value.to || dayKey(new Date())}
                  className="action"
                />
              </label>
              <div className="flex justify-between">
                <button type="button" onClick={() => apply(allDates)} className="action">
                  {t("All dates")}
                </button>
                <button className="action primary">{t("Apply")}</button>
              </div>
            </form>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
export function Pagination({
  page,
  total,
  change,
}: {
  page: number;
  total: number;
  change: (n: number) => void;
}) {
  const { t } = useI18n();
  return (
    <div className="or-actions">
      <button
        className="icon-btn"
        disabled={page <= 1}
        onClick={() => change(page - 1)}
        aria-label={t("Previous")}
      >
        <CaretLeft />
      </button>
      <span>
        {page} / {total}
      </span>
      <button
        className="icon-btn"
        disabled={page >= total}
        onClick={() => change(page + 1)}
        aria-label={t("Next")}
      >
        <CaretRight />
      </button>
    </div>
  );
}

export function Details({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const { t } = useI18n();
  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-50 bg-black/25" />
        <Dialog.Popup className="or-drawer">
          <div className="card-title">
            <Dialog.Title>{title}</Dialog.Title>
            <Dialog.Close className="icon-btn" aria-label={t("Close")}>
              <X size={19} />
            </Dialog.Close>
          </div>
          {children}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export function ExportCsv({
  file,
  rows,
  label,
}: {
  file: string;
  rows: (string | number | null)[][];
  label?: string;
}) {
  const { t } = useI18n();
  return (
    <button
      disabled={rows.length <= 1}
      className="action"
      onClick={() => {
        const url = URL.createObjectURL(
          new Blob(["\ufeff" + csvText(rows)], { type: "text/csv;charset=utf-8" })
        );
        const a = document.createElement("a");
        a.href = url;
        a.download = file + ".csv";
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }}
    >
      <DownloadSimple size={16} />
      {label ?? t("Export CSV")}
    </button>
  );
}
