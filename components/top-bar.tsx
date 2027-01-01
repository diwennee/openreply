"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { Dialog } from "@base-ui/react/dialog";
import { Popover } from "@base-ui/react/popover";
import {
  Bell,
  CaretDown,
  Check,
  InstagramLogo,
  List,
  MagnifyingGlass,
  Plus,
  SidebarSimple,
  UsersThree,
  X,
} from "@phosphor-icons/react";
import type { AccountOption } from "./account-select";
import LanguageSwitcher from "./language-switcher";
import { useI18n } from "@/lib/i18n/provider";
import { navigation } from "./sidebar";
import { useProfileScope } from "./dashboard-shell";

interface ProfileInfo {
  name: string | null;
  username: string;
  profilePictureUrl: string | null;
}

export function ProfileIdentity({ account }: { account: AccountOption }) {
  const [info, setInfo] = useState<ProfileInfo | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const abort = new AbortController();
    fetch("/api/instagram/profile?" + new URLSearchParams({ instagramAccountId: account.id }), {
      signal: abort.signal,
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((payload) => {
        if (payload?.success && !abort.signal.aborted) setInfo(payload.data);
      })
      .catch(() => {
        /* Keep the stored identity when permissions expire. */
      });
    return () => abort.abort();
  }, [account.id]);
  const name = info?.name || account.name || account.username;
  const src = info?.profilePictureUrl;
  return (
    <>
      <span className="ig-avatar">
        {src && !failed ? (
          // Instagram avatars are temporary signed CDN resources.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={src} alt="" onError={() => setFailed(true)} referrerPolicy="no-referrer" />
        ) : (
          name.slice(0, 1).toUpperCase()
        )}
        <i>
          <InstagramLogo size={12} weight="bold" />
        </i>
      </span>
      <span className="profile-text">
        <strong>{name}</strong>
        <small>@{info?.username || account.username}</small>
      </span>
    </>
  );
}

function ProfileMenu() {
  const { t } = useI18n();
  const { accounts, accountId, choose, allowAll } = useProfileScope();
  const [open, toggle] = useState(false);
  const current = accounts.find((a) => a.id === accountId);
  if (!accounts.length)
    return (
      <a href="/api/instagram/connect" className="action primary">
        <InstagramLogo size={18} />
        {t("Connect")}
      </a>
    );
  return (
    <Popover.Root open={open} onOpenChange={toggle}>
      <Popover.Trigger
        className="profile-pill"
        aria-label={
          t("Instagram account") + (current ? " @" + current.username : " · " + t("All accounts"))
        }
      >
        {current ? (
          <ProfileIdentity key={current.id} account={current} />
        ) : (
          <>
            <UsersThree size={23} />
            {t("All accounts")}
          </>
        )}
        <CaretDown size={14} />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner align="end" sideOffset={9} className="z-50">
          <Popover.Popup className="or-menu">
            <h2>{t("Instagram account")}</h2>
            {allowAll && (
              <button
                onClick={() => {
                  choose("all");
                  toggle(false);
                }}
              >
                <UsersThree size={23} />
                {t("All accounts")}
                {!current && <Check />}
              </button>
            )}
            {accounts.map((a) => (
              <button
                key={a.id}
                onClick={() => {
                  choose(a.id);
                  toggle(false);
                }}
                aria-pressed={accountId === a.id}
              >
                <ProfileIdentity account={a} />
                {a.id === accountId && <Check size={18} weight="bold" />}
              </button>
            ))}
            <Link href="/settings" onClick={() => toggle(false)}>
              <Plus size={18} />
              {t("Connect Instagram")}
            </Link>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

function QuickSearch() {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [q, setQuery] = useState("");
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen(true);
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  const choices = [...navigation, ["New Campaign", "/campaigns/new", Plus] as const].filter(([k]) =>
    t(k).toLowerCase().includes(q.trim().toLowerCase())
  );
  return (
    <Dialog.Root
      open={open}
      onOpenChange={(v) => {
        setOpen(v);
        setQuery("");
      }}
    >
      <Dialog.Trigger className="icon-btn gap-2 text-muted" aria-label={t("Search")}>
        <MagnifyingGlass size={18} />
        <span className="hidden md:block">{t("Search")}</span>
        <kbd className="hidden md:block">⌘ K</kbd>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-50 bg-black/30" />
        <Dialog.Popup className="or-menu or-search">
          <div className="flex items-center justify-between">
            <Dialog.Title>{t("Search")}</Dialog.Title>
            <Dialog.Close aria-label={t("Close")}>
              <X size={18} />
            </Dialog.Close>
          </div>
          <input
            value={q}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("Search")}
            aria-label={t("Search")}
          />
          {choices.map(([key, href, Icon]) => (
            <Link
              key={href}
              href={href}
              onClick={() => {
                setOpen(false);
                setQuery("");
              }}
            >
              <Icon size={18} />
              {t(key)}
            </Link>
          ))}
          {!choices.length && <p className="p-3">{t("No results")}</p>}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export default function TopBar({
  onMenuClick,
  onCollapse,
}: {
  onMenuClick: () => void;
  onCollapse: () => void;
}) {
  const { t } = useI18n();
  const path = usePathname();
  const title = path.endsWith("/edit")
    ? "Edit campaign"
    : path === "/campaigns/new"
      ? "New Campaign"
      : path === "/campaigns/import"
        ? "Import campaigns"
        : path.startsWith("/campaigns/")
          ? "Campaign details"
          : (navigation.find(([, href]) => href === path)?.[0] ?? "Dashboard");
  // An existing campaign has its own account, and a new editor may contain
  // unsaved input. Keep its account selector inside the form.
  const fixedCampaign = path.startsWith("/campaigns/");
  const workspacePage = ["/diagnostics", "/integrations", "/settings"].includes(path);
  return (
    <header className="workspace-top">
      <button onClick={onMenuClick} aria-label={t("Toggle sidebar")} className="icon-btn lg:hidden">
        <List size={22} />
      </button>
      <button
        onClick={onCollapse}
        aria-label={t("Toggle sidebar")}
        className="icon-btn hidden lg:inline-flex"
      >
        <SidebarSimple size={20} />
      </button>
      <span className="crumb">{t(title)}</span>
      <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-3">
        <QuickSearch />
        <Link
          className="icon-btn hidden sm:inline-flex"
          href="/diagnostics"
          aria-label={t("Diagnostics")}
          title={t("Diagnostics")}
        >
          <Bell size={19} />
        </Link>
        <LanguageSwitcher compact />
        {workspacePage ? (
          <span className="hidden items-center gap-2 text-muted md:flex">
            <UsersThree size={18} />
            {t("Workspace")}
          </span>
        ) : (
          !fixedCampaign && <ProfileMenu key={path} />
        )}
      </div>
    </header>
  );
}
