"use client";

import { createContext, useCallback, useContext, useState } from "react";
import { usePathname } from "next/navigation";
import Sidebar from "@/components/sidebar";
import TopBar from "@/components/top-bar";
import type { AccountOption } from "@/components/account-select";

interface Scope {
  accounts: AccountOption[];
  accountId: string;
  choose: (id: string) => void;
  allowAll: boolean;
}

const ProfileContext = createContext<Scope | null>(null);

export function useProfileScope() {
  const value = useContext(ProfileContext);
  if (!value) throw new Error("Missing workspace");
  return value;
}

export default function DashboardShell({
  children,
  workspaceName,
  accounts,
  initialAccountId,
}: {
  children: React.ReactNode;
  workspaceName: string;
  accounts: AccountOption[];
  initialAccountId: string;
}) {
  const [open, setOpen] = useState(false);
  const closeSidebar = useCallback(() => setOpen(false), []);
  const [compact, setCompact] = useState(false);
  const [selection, setSelection] = useState(initialAccountId);
  const path = usePathname();
  const allowAll = accounts.length > 1 && ["/dashboard", "/logs", "/campaigns"].includes(path);
  // Inbox and insights always belong to one profile. Never carry a previous
  // account's rows, message draft or pending requests into the new context.
  const accountId =
    (selection === "all" && allowAll) || accounts.some((a) => a.id === selection)
      ? selection
      : (accounts[0]?.id ?? "");
  function choose(id: string) {
    if (!(allowAll && id === "all") && !accounts.some((a) => a.id === id)) return;
    document.cookie = "openreply-profile=" + encodeURIComponent(id) + "; Path=/; SameSite=Lax";
    setSelection(id);
  }

  return (
    <ProfileContext.Provider value={{ accounts, accountId, allowAll, choose }}>
      <div className={"workspace-ui flex h-dvh overflow-hidden" + (compact ? " slim" : "")}>
        <Sidebar isOpen={open} onClose={closeSidebar} workspaceName={workspaceName} />
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
          <TopBar onMenuClick={() => setOpen(true)} onCollapse={() => setCompact(!compact)} />
          <main
            key={path + ":" + accountId}
            className="min-w-0 flex-1 overflow-x-hidden overflow-y-auto"
          >
            <div className="mx-auto max-w-[1540px] px-4 py-5 pb-12 sm:px-6 lg:px-8 lg:pt-7">
              {children}
            </div>
          </main>
        </div>
      </div>
    </ProfileContext.Provider>
  );
}
