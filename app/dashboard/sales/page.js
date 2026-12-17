"use client";
import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import Sidebar from "@/app/components/sidebar";
import Navbar from "@/app/components/navbar";
import { api } from "@/lib/api";

const LIMITS = { leads: 250, followups: 200, quotations: 200, orders: 200 };
const inr = (n) => "₹" + Math.round(n || 0).toLocaleString("en-IN");
const money = (x) =>
  x.grandTotalPaise
    ? x.grandTotalPaise / 100
    : Number(x.grandTotal || x.totalAmount) || 0;
const id = (v) => String(v?._id || v || "");
const fmt = (d) =>
  d
    ? new Date(d).toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
      })
    : "—";
const nameOf = (l) =>
  l?.businessName ||
  l?.companyName ||
  l?.contactName ||
  l?.customerName ||
  "Unnamed lead";
const dayStart = (d = new Date()) =>
  new Date(d.getFullYear(), d.getMonth(), d.getDate());

const STAGES = [
  ["NEW", "New", "bg-blue-600"],
  ["FOLLOW", "Follow-up", "bg-amber-500"],
  ["QUOT", "Quotation", "bg-violet-600"],
  ["NEGOTIAT", "Negotiation", "bg-orange-500"],
  ["WON", "Won", "bg-emerald-600"],
  ["LOST", "Lost", "bg-slate-500"],
];
const stageOf = (l) => {
  const s = String(l.status || "").toUpperCase();
  if (/WON|ORDER|CONVERTED/.test(s)) return "WON";
  if (/LOST|REJECT|DROPPED/.test(s)) return "LOST";
  return STAGES.find(([k]) => s.includes(k))?.[0] || "NEW";
};

function rangeFor(period, month) {
  const t = dayStart();
  const tomorrow = new Date(t.getFullYear(), t.getMonth(), t.getDate() + 1);
  if (period === "today") return [t, tomorrow];
  if (period === "all") return [new Date(2000, 0), tomorrow];
  let y = t.getFullYear(),
    m = t.getMonth();
  if (period === "last") m -= 1;
  if (period === "month" && month)
    [y, m] = [Number(month.slice(0, 4)), Number(month.slice(5)) - 1];
  return [new Date(y, m, 1), new Date(y, m + 1, 1)];
}

const Box = ({ title, note, children }) => (
  <section className="bg-white border border-slate-300 rounded-md">
    <header className="px-4 py-3 border-b border-slate-200">
      <h2 className="font-semibold text-slate-900">{title}</h2>
      {note && <p className="text-xs text-slate-500">{note}</p>}
    </header>
    {children}
  </section>
);

const Call = ({ phone }) =>
  phone ? (
    <a
      href={`tel:${phone}`}
      className="shrink-0 px-3 py-1.5 rounded bg-emerald-600 text-white text-sm"
    >
      Call
    </a>
  ) : (
    <span className="text-xs text-slate-400">No phone</span>
  );

export default function SalesDashboardPage() {
  const [data, setData] = useState({
    leads: [],
    followups: [],
    quotations: [],
    orders: [],
  });
  const [me, setMe] = useState("");
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState([]);
  const [period, setPeriod] = useState("this");
  const [month, setMonth] = useState("");
  const [stage, setStage] = useState("ALL");
  const [search, setSearch] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    const keys = Object.keys(LIMITS);
    const [user, ...res] = await Promise.allSettled([
      api.get("/auth/me", { silent: true }),
      ...keys.map((k) => api.get(`/${k}?limit=${LIMITS[k]}`, { silent: true })),
    ]);
    setMe(user.value?.data?.user?.name?.split(" ")[0] || "");
    const next = {},
      bad = [];
    res.forEach((r, i) => {
      const raw = r.value?.data,
        k = keys[i];
      const list = Array.isArray(raw) ? raw : raw?.[k] || raw?.records;
      if (list) next[k] = list;
      else bad.push(k);
    });
    setData((old) => ({ ...old, ...next }));
    setFailed(bad);
    setLoading(false);
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const { leads, followups, quotations, orders } = data;
  const [from, to] = rangeFor(period, month);
  const inRange = (d) => new Date(d) >= from && new Date(d) < to;
  const today = dayStart();
  const tomorrow = new Date(
    today.getFullYear(),
    today.getMonth(),
    today.getDate() + 1,
  );

  const added = leads.filter((l) => inRange(l.createdAt));
  const quotes = quotations.filter((q) => inRange(q.createdAt));
  const sales = orders.filter(
    (o) => o.orderStatus !== "CANCELLED" && inRange(o.createdAt),
  );
  const salesValue = sales.reduce((s, o) => s + money(o), 0);
  const wonCount = added.filter((l) => stageOf(l) === "WON").length;
  const conversion = added.length
    ? Math.round((wonCount / added.length) * 100)
    : 0;

  // Today's work
  const leadFor = (f) =>
    leads.find((l) => id(l) === id(f.leadId)) ||
    (typeof f.leadId === "object" ? f.leadId : f);
  const due = followups
    .filter(
      (f) =>
        !["COMPLETED", "CANCELLED"].includes(f.status) &&
        new Date(f.scheduledAt || f.dueDate) < tomorrow,
    )
    .sort(
      (a, b) =>
        new Date(a.scheduledAt || a.dueDate) -
        new Date(b.scheduledAt || b.dueDate),
    );
  const overdue = due.filter(
    (f) => new Date(f.scheduledAt || f.dueDate) < today,
  ).length;
  const fresh = leads.filter((l) => stageOf(l) === "NEW");

  // Daily sales for the chart (monthly when showing all time)
  const chart = {};
  [...sales]
    .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt))
    .forEach((o) => {
      const key = new Date(o.createdAt).toLocaleDateString(
        "en-IN",
        period === "all"
          ? { month: "short", year: "2-digit" }
          : { day: "numeric", month: "short" },
      );
      chart[key] = (chart[key] || 0) + money(o);
    });
  const peak = Math.max(1, ...Object.values(chart));

  const q = search.trim().toLowerCase();
  const list = added
    .filter(
      (l) =>
        (stage === "ALL" || stageOf(l) === stage) &&
        (!q ||
          `${nameOf(l)} ${l.contactName} ${l.phone}`.toLowerCase().includes(q)),
    )
    .sort(
      (a, b) =>
        new Date(b.updatedAt || b.createdAt) -
        new Date(a.updatedAt || a.createdAt),
    );

  const capped = Object.keys(LIMITS).filter((k) => data[k].length >= LIMITS[k]);
  const btn = "px-3 py-1.5 text-sm rounded border";

  return (
    <div className="flex min-h-screen bg-slate-100 text-slate-800">
      <Sidebar />
      <main className="flex-1 min-w-0">
        <Navbar />
        <div className="p-4 lg:p-6 space-y-4 max-w-[1400px] mx-auto">
          <div className="flex flex-wrap justify-between items-center gap-3">
            <div>
              <h1 className="text-2xl font-semibold">
                {me ? `${me}’s sales desk` : "My sales desk"}
              </h1>
              <p className="text-sm text-slate-600">
                {due.length} follow-ups to do ({overdue} overdue) and{" "}
                {fresh.length} new leads to call.
              </p>
            </div>
            <div className="flex gap-2">
              <button
                onClick={load}
                disabled={loading}
                className={`${btn} bg-white border-slate-300`}
              >
                {loading ? "Loading…" : "Refresh"}
              </button>
              <Link
                href="/dashboard/leads"
                className={`${btn} bg-orange-500 border-orange-500 text-white`}
              >
                Add lead
              </Link>
            </div>
          </div>

          {(failed.length > 0 || capped.length > 0) && (
            <p
              role="alert"
              className="bg-amber-50 border border-amber-400 rounded-md px-4 py-2 text-sm"
            >
              {failed.length > 0 &&
                `Could not load: ${failed.join(", ")}. Press Refresh. `}
              {capped.length > 0 &&
                `Figures may be incomplete for: ${capped.join(", ")}.`}
            </p>
          )}

          <div className="grid lg:grid-cols-2 gap-4">
            <Box
              title="Follow-ups for today"
              note="Oldest first. Red means overdue."
            >
              <ul className="max-h-72 overflow-y-auto divide-y divide-slate-200">
                {due.map((f) => {
                  const l = leadFor(f),
                    when = f.scheduledAt || f.dueDate,
                    late = new Date(when) < today;
                  return (
                    <li
                      key={id(f)}
                      className={`flex justify-between items-center gap-3 px-4 py-2 border-l-4 ${late ? "border-l-red-600" : "border-l-amber-500"}`}
                    >
                      <Link
                        href={`/dashboard/leads/${id(l)}`}
                        className="min-w-0"
                      >
                        <b className="block text-sm truncate">{nameOf(l)}</b>
                        <span className="text-xs text-slate-500">
                          {f.title || "Follow-up"}, {fmt(when)}
                        </span>
                      </Link>
                      <Call phone={l.phone} />
                    </li>
                  );
                })}
                {!due.length && (
                  <li className="p-6 text-center text-sm text-slate-500">
                    No follow-ups due. Call a new lead next.
                  </li>
                )}
              </ul>
            </Box>
            <Box
              title="New leads to call"
              note="Leads still marked New, from any date."
            >
              <ul className="max-h-72 overflow-y-auto divide-y divide-slate-200">
                {fresh.map((l) => (
                  <li
                    key={id(l)}
                    className="flex justify-between items-center gap-3 px-4 py-2"
                  >
                    <Link
                      href={`/dashboard/leads/${id(l)}`}
                      className="min-w-0"
                    >
                      <b className="block text-sm truncate">{nameOf(l)}</b>
                      <span className="text-xs text-slate-500">
                        {l.phone}, added {fmt(l.createdAt)}
                      </span>
                    </Link>
                    <Call phone={l.phone} />
                  </li>
                ))}
                {!fresh.length && (
                  <li className="p-6 text-center text-sm text-slate-500">
                    No new leads waiting.
                  </li>
                )}
              </ul>
            </Box>
          </div>

          <div className="flex flex-wrap items-center gap-2 bg-white border border-slate-300 rounded-md p-3">
            <b className="text-sm mr-2">My progress</b>
            {[
              ["today", "Today"],
              ["this", "This month"],
              ["last", "Last month"],
              ["all", "All time"],
            ].map(([k, label]) => (
              <button
                key={k}
                aria-pressed={period === k}
                onClick={() => setPeriod(k)}
                className={`${btn} ${period === k ? "bg-slate-800 border-slate-800 text-white" : "border-slate-300"}`}
              >
                {label}
              </button>
            ))}
            <input
              type="month"
              aria-label="Choose month"
              value={month}
              onChange={(e) => {
                setMonth(e.target.value);
                setPeriod("month");
              }}
              className="border border-slate-300 rounded px-2 py-1.5 text-sm"
            />
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              [
                "Sales value",
                inr(salesValue),
                `${sales.length} orders`,
                "border-t-emerald-600",
              ],
              [
                "Leads added",
                added.length,
                "in this period",
                "border-t-blue-600",
              ],
              [
                "Quotations made",
                quotes.length,
                inr(quotes.reduce((s, x) => s + money(x), 0)),
                "border-t-violet-600",
              ],
              [
                "Leads won",
                `${conversion}%`,
                `${wonCount} of ${added.length} leads`,
                "border-t-orange-500",
              ],
            ].map(([label, value, note, color]) => (
              <div
                key={label}
                className={`bg-white border border-slate-300 border-t-4 rounded-md p-4 ${color}`}
              >
                <p className="text-sm text-slate-600">{label}</p>
                <p className="text-2xl font-bold tabular-nums">{value}</p>
                <p className="text-xs text-slate-500">{note}</p>
              </div>
            ))}
          </div>

          <div className="grid lg:grid-cols-2 gap-4">
            <Box
              title="Where my leads stand"
              note="Click a stage to filter the list below."
            >
              <div className="p-3 space-y-1">
                {STAGES.map(([k, label, color]) => {
                  const n = added.filter((l) => stageOf(l) === k).length;
                  return (
                    <button
                      key={k}
                      aria-pressed={stage === k}
                      onClick={() => setStage(stage === k ? "ALL" : k)}
                      className={`w-full flex items-center gap-3 p-1.5 rounded text-sm ${stage === k ? "bg-slate-200" : "hover:bg-slate-100"}`}
                    >
                      <span className="w-24 text-left">{label}</span>
                      <span className="flex-1 h-4 bg-slate-100">
                        <span
                          className={`block h-full ${color}`}
                          style={{
                            width: `${added.length ? (n / added.length) * 100 : 0}%`,
                          }}
                        />
                      </span>
                      <b className="w-8 text-right">{n}</b>
                    </button>
                  );
                })}
              </div>
            </Box>
            <Box title="My sales" note="Hover or tap a bar for the amount.">
              <div className="flex items-end gap-1 h-56 p-4 overflow-x-auto">
                {Object.entries(chart).map(([label, v]) => (
                  <div
                    key={label}
                    tabIndex={0}
                    title={`${label}: ${inr(v)}`}
                    className="group flex-1 min-w-[32px] max-w-16 h-full flex flex-col justify-end items-center"
                  >
                    <span className="text-[10px] font-semibold opacity-0 group-hover:opacity-100 group-focus:opacity-100 whitespace-nowrap">
                      {inr(v)}
                    </span>
                    <span
                      className="w-full bg-emerald-600"
                      style={{ height: `${(v / peak) * 75}%` }}
                    />
                    <span className="text-[10px] text-slate-500 whitespace-nowrap">
                      {label}
                    </span>
                  </div>
                ))}
                {!sales.length && (
                  <p className="m-auto text-sm text-slate-500">
                    No orders in this period.
                  </p>
                )}
              </div>
            </Box>
          </div>

          <Box title={`My leads (${list.length})`}>
            <div className="p-3 flex flex-wrap gap-2">
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name or phone"
                className="border border-slate-300 rounded px-3 py-1.5 text-sm flex-1 min-w-48"
              />
              {stage !== "ALL" && (
                <button
                  onClick={() => setStage("ALL")}
                  className={`${btn} border-slate-300`}
                >
                  Show all stages
                </button>
              )}
            </div>
            <div className="overflow-auto max-h-96">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-100 sticky top-0">
                  <tr>
                    {[
                      "Client",
                      "Phone",
                      "Requirement",
                      "Stage",
                      "Updated",
                      "",
                    ].map((h) => (
                      <th key={h} className="px-4 py-2 font-medium">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {list.map((l) => (
                    <tr key={id(l)} className="hover:bg-orange-50">
                      <td className="px-4 py-2">
                        <Link
                          href={`/dashboard/leads/${id(l)}`}
                          className="text-blue-700 font-medium"
                        >
                          {nameOf(l)}
                        </Link>
                      </td>
                      <td className="px-4 py-2 whitespace-nowrap">
                        {l.phone || "—"}
                      </td>
                      <td className="px-4 py-2 max-w-xs truncate">
                        {l.requirement?.title || l.requirement || "—"}
                      </td>
                      <td className="px-4 py-2">
                        {STAGES.find(([k]) => k === stageOf(l))[1]}
                      </td>
                      <td className="px-4 py-2 whitespace-nowrap">
                        {fmt(l.updatedAt || l.createdAt)}
                      </td>
                      <td className="px-4 py-2">
                        <Call phone={l.phone} />
                      </td>
                    </tr>
                  ))}
                  {!list.length && (
                    <tr>
                      <td
                        colSpan={6}
                        className="p-8 text-center text-slate-500"
                      >
                        No leads here. Change the period or stage.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </Box>
        </div>
      </main>
    </div>
  );
}
