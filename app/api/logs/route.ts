import { NextRequest, NextResponse } from "next/server";
import { getCurrentWorkspaceId } from "@/lib/auth";
import { prisma } from "@/lib/db/client";
import { DmStatus, type Prisma } from "@/app/generated/prisma/client";

export async function GET(request: NextRequest) {
  const workspaceId = await getCurrentWorkspaceId();
  if (!workspaceId) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  const searchParams = request.nextUrl.searchParams;
  const page = Math.min(
    1_000_000,
    Math.max(1, Number.parseInt(searchParams.get("page") ?? "", 10) || 1)
  );
  const limit = Math.min(50, Math.max(1, Number.parseInt(searchParams.get("limit") ?? "20", 10) || 20));
  const q = searchParams.get("q")?.trim().slice(0, 150);
  const automationId = searchParams.get("campaign");
  const from = searchParams.get("from");
  const until = searchParams.get("until");
  const start = from ? new Date(from) : undefined;
  const end = until ? new Date(until) : undefined;
  if (
    (start && !Number.isFinite(start.getTime())) ||
    (end && !Number.isFinite(end.getTime())) ||
    (start && end && start >= end)
  ) {
    return NextResponse.json({ success: false, error: "Invalid date range" }, { status: 400 });
  }
  const status = searchParams.get("status");
  const instagramAccountId = searchParams.get("instagramAccountId");
  const skip = (page - 1) * limit;
  const parsedStatus =
    status && Object.values(DmStatus).includes(status as DmStatus) ? (status as DmStatus) : null;

  const scope = {
    workspaceId,
    ...(instagramAccountId && instagramAccountId !== "all" ? { instagramAccountId } : {}),
  };

  // Treat the search box as literal text, including Instagram handles with underscores.
  const contains = { contains: q?.replace(/[\\%_]/g, (c) => "\\" + c), mode: "insensitive" as const };
  const filtered: Prisma.DmLogWhereInput = {
    ...scope,
    ...(automationId ? { automationId } : {}),
    ...(start || end ? { createdAt: { gte: start, lt: end } } : {}),
    ...(q
      ? {
          OR: [
            { commenterName: contains },
            { commentText: contains },
            { matchedKeyword: contains },
            { automation: { name: contains } },
          ],
        }
      : {}),
  };
  const where = parsedStatus ? { ...filtered, status: parsedStatus } : filtered;
  const [logs, groups, campaigns] = await Promise.all([
    prisma.dmLog.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip,
      take: limit,
      include: {
        automation: { select: { name: true, keywords: true } },
        instagramAccount: { select: { username: true } },
      },
    }),
    prisma.dmLog.groupBy({ by: ["status"], where: filtered, _count: { _all: true } }),
    prisma.automation.findMany({
      where: scope,
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
  ]);
  const counts = Object.fromEntries(groups.map((row) => [row.status, row._count._all]));
  counts.ALL = groups.reduce((sum, row) => sum + row._count._all, 0);
  const total = counts[parsedStatus ?? "ALL"] ?? 0;

  return NextResponse.json({
    success: true,
    data: {
      logs,
      counts,
      campaigns,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    },
  });
}
