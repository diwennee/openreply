"use client";

import { useEffect, useRef } from "react";
import {
  CirclesFour,
  ChartLineUp,
  ChatsCircle,
  Lightning,
  PaperPlaneTilt,
  PlugsConnected,
  Pulse,
  GearSix,
  Stack,
  CaretRight,
  X,
} from "@phosphor-icons/react";
import { useI18n } from "@/lib/i18n/provider";
import Link from "next/link";
import Image from "next/image";
import { zernioLink } from "@/lib/zernio-links";
import { usePathname } from "next/navigation";

export const navigation = [
  ["Dashboard", "/dashboard", CirclesFour],
  ["Overview", "/overview", ChartLineUp],
  ["Inbox", "/inbox", ChatsCircle],
  ["Campaigns", "/campaigns", Lightning],
  ["DM Logs", "/logs", PaperPlaneTilt],
  ["API & MCP", "/integrations", PlugsConnected],
  ["Diagnostics", "/diagnostics", Pulse],
  ["Settings", "/settings", GearSix],
] as const;

export default function Sidebar({
  isOpen,
  onClose,
  workspaceName,
}: {
  isOpen: boolean;
  onClose: () => void;
  workspaceName: string;
}) {
  const { t } = useI18n();
  const path = usePathname();
  const closeButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!isOpen) return;
    const focus = document.activeElement;
    closeButton.current?.focus();
    function escape(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("keydown", escape);
      if (focus instanceof HTMLElement) focus.focus();
    };
  }, [isOpen, onClose]);

  return (
    <>
      {isOpen && (
        <button
          className="fixed inset-0 z-40 bg-black/35 lg:hidden"
          aria-label={t("Close")}
          onClick={onClose}
        />
      )}
      <aside className={"rail " + (isOpen ? "flex" : "hidden lg:flex")}>
        <div className="rail-head">
          <Link href="/dashboard" onClick={onClose}>
            <Image
              src="/brand/openreply-lockup-ink.svg"
              className="wide-logo"
              alt="OpenReply"
              width={149}
              height={26}
              priority
            />
            <Image
              src="/brand/openreply-symbol-ink.svg"
              className="small-logo"
              alt="OpenReply"
              width={32}
              height={32}
            />
          </Link>
          <button
            className="icon-btn lg:hidden"
            ref={closeButton}
            onClick={onClose}
            aria-label={t("Close")}
          >
            <X size={20} />
          </button>
        </div>
        <nav className="flex-1 overflow-y-auto px-3 pb-6">
          {[navigation.slice(0, 5), navigation.slice(5)].map((items, i) => (
            <div key={i} className="nav-group">
              <p className="rail-label">{t(i ? "Manage" : "Workspace")}</p>
              {items.map(([label, href, Icon]) => {
                const active = path === href || path.startsWith(href + "/");
                return (
                  <Link
                    key={href}
                    href={href}
                    aria-current={active ? "page" : undefined}
                    title={t(label)}
                    aria-label={t(label)}
                    onClick={onClose}
                    className="nav-link"
                  >
                    <Icon size={20} weight={active ? "fill" : "regular"} />
                    <span>{t(label)}</span>
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>
        <div className="rail-foot">
          <a
            href={zernioLink({ placement: "sidebar" })}
            target="_blank"
            rel="sponsored noopener noreferrer"
            aria-label={t("Supported by") + " Zernio"}
            className="my-1 flex min-h-[42px] flex-wrap items-center justify-center gap-2 rounded-[10px] border border-border p-1 text-xs font-medium text-muted hover:bg-surface hover:text-foreground"
          >
            <span>{t("Supported by")}</span>
            <Image src="/brand/zernio-primary.svg" alt="Zernio" width={78} height={16} className="h-auto" />
          </a>
          <Link
            href="/settings"
            className="rail-workspace"
            onClick={onClose}
            aria-label={t("Workspace")}
          >
            <Stack size={21} weight="duotone" />
            <span className="min-w-0 flex-1">
              <strong className="block truncate">{workspaceName}</strong>
              <small>{t("Self-hosted")}</small>
            </span>
            <CaretRight size={14} />
          </Link>
        </div>
      </aside>
    </>
  );
}
