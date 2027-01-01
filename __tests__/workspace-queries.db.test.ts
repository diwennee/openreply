import { randomBytes } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { Client } from "pg";
import { PrismaPg } from "@prisma/adapter-pg";
import { NextRequest } from "next/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { PrismaClient } from "../app/generated/prisma/client";

const state = vi.hoisted(() => ({
  db: undefined as unknown as import("../app/generated/prisma/client").PrismaClient,
}));
vi.mock("@/lib/db/client", () => ({
  get prisma() {
    return state.db;
  },
}));
vi.mock("@/lib/auth", () => ({
  getCurrentWorkspaceId: async () => "studio",
  getCurrentUserId: async () => "owner",
}));
import { GET as logs } from "../app/api/logs/route";
import { GET as stats } from "../app/api/dashboard/stats/route";

const connectionString = process.env.TEST_DATABASE_URL;
const schema = "workspace_" + randomBytes(5).toString("hex");
const request = (query: string) => new NextRequest("http://localhost/api/logs?" + query);

describe.skipIf(!connectionString)("workspace reporting on PostgreSQL", () => {
  let sql: Client;
  beforeAll(async () => {
    sql = new Client({ connectionString });
    await sql.connect();
    await sql.query('CREATE SCHEMA "' + schema + '"');
    await sql.query('SET search_path TO "' + schema + '"');
    const root = path.join(__dirname, "..", "prisma", "migrations");
    const dirs = readdirSync(root, { withFileTypes: true })
      .filter((dir) => dir.isDirectory())
      .map((dir) => dir.name)
      .sort();
    for (const dir of dirs) await sql.query(readFileSync(path.join(root, dir, "migration.sql"), "utf8"));
    // Raw dashboard queries and generated Prisma queries must use the same isolated schema.
    const adapter = new PrismaPg({ connectionString, options: "-c search_path=" + schema }, { schema });
    const db = (state.db = new PrismaClient({ adapter }));
    await db.user.create({ data: { id: "owner", email: "workspace@example.test" } });
    for (const id of ["studio", "other"])
      await db.workspace.create({ data: { id, name: id, ownerId: "owner" } });
    for (const account of ["north", "south", "outside"]) {
      const workspaceId = account === "outside" ? "other" : "studio";
      await db.instagramAccount.create({
        data: {
          id: account,
          workspaceId,
          instagramId: account,
          username: account,
          accessToken: "fixture",
        },
      });
      await db.automation.create({
        data: {
          id: account,
          workspaceId,
          instagramAccountId: account,
          name: "Journal " + account,
          keywords: ["INFO"],
          dmMessage: "Welcome",
        },
      });
      for (const [i, commenterName] of ["jane_doe", "janexdoe", "sam", "alex"].entries()) {
        await db.dmLog.create({
          data: {
            instagramAccountId: account,
            workspaceId,
            automationId: account,
            commentId: String(i),
            commenterName,
            commenterId: commenterName,
            commentText: i === 2 ? "50%" : "INFO",
            matchedKeyword: "INFO",
            status: i === 1 ? "FAILED" : "SENT",
            createdAt: i === 3 ? new Date() : new Date(Date.UTC(2021, 1, 16 + i)),
          },
        });
      }
    }
  }, 60000);
  afterAll(async () => {
    await state.db?.$disconnect();
    if (sql) {
      await sql.query('DROP SCHEMA IF EXISTS "' + schema + '" CASCADE');
      await sql.end();
    }
  });

  it("isolates rows, totals and campaign choices before applying pagination", async () => {
    const { data } = await (await logs(request("limit=1&status=SENT&instagramAccountId=north"))).json();
    expect(data.logs).toHaveLength(1);
    expect(data.logs[0].instagramAccountId).toBe("north");
    expect(data.counts).toMatchObject({ ALL: 4, FAILED: 1, SENT: 3 });
    expect(data.campaigns.map((c: { id: string }) => c.id)).toEqual(["north"]);
    expect(data.pagination).toMatchObject({ total: 3, totalPages: 3 });
    const other = await (await logs(request("campaign=outside"))).json();
    expect(other.data.logs).toEqual([]);
    expect(other.data.counts.ALL).toBe(0);
    expect(other.data.campaigns).toHaveLength(2);
  });

  it("searches case-insensitively with literal underscores and percent signs", async () => {
    const handles = await (await logs(request("q=JANE_DOE"))).json();
    expect(handles.data.counts.ALL).toBe(2);
    expect(handles.data.counts.FAILED).toBeUndefined();
    const percent = await (await logs(request("q=%25"))).json();
    expect(percent.data.counts.ALL).toBe(2);
  });

  it("includes the first instant and excludes the end instant", async () => {
    const { data } = await (
      await logs(request("campaign=north&from=2021-02-16T00:00:00Z&until=2021-02-18T00:00:00Z"))
    ).json();
    expect(data.counts).toMatchObject({ ALL: 2, SENT: 1, FAILED: 1 });
    expect((await logs(request("from=invalid"))).status).toBe(400);
    expect((await logs(request("from=2021-02-18&until=2021-02-17"))).status).toBe(400);
  });

  it("zero-fills daily counts and preserves the original seven-day response", async () => {
    for (const [account, sends] of [
      ["north", 1],
      ["all", 2],
    ] as const) {
      const { data } = await (
        await stats(
          new NextRequest(
            "http://localhost/api/dashboard/stats?history=30&instagramAccountId=" + account
          )
        )
      ).json();
      expect(data.dailyDMs).toHaveLength(7);
      expect(data.trend).toHaveLength(30);
      expect(data.trend.reduce((n: number, r: { count: number }) => n + r.count, 0)).toBe(sends);
      expect(data.trend.at(-1).count).toBe(sends);
    }
  });
});
