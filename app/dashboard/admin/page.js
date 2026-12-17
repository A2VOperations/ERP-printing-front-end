"use client";
import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import Sidebar from "@/app/components/sidebar";
import Navbar from "@/app/components/navbar";
import { api } from "@/lib/api";
import { DashboardSkeleton } from "@/app/components/ui/skeleton";

const LIMITS = {
  leads: 250,
  followups: 200,
  orders: 200,
  payments: 200,
  quotations: 500,
  users: Infinity,
  activities: 100,
};
const inr = (n) => "₹" + Math.round(n || 0).toLocaleString("en-IN");
const id = (v) => String(v?._id || v?.id || v || "");
const amt = (x, paise, ...keys) =>
  x[paise] ? x[paise] / 100 : Number(keys.map((k) => x[k]).find(Boolean)) || 0;
const orderAmt = (o) => amt(o, "grandTotalPaise", "grandTotal", "totalAmount");
const payAmt = (p) => amt(p, "amountPaise", "amount");
const paid = (p) => ["CONFIRMED", "COMPLETED"].includes(p.status);
const pending = (p) => ["PENDING", "VERIFICATION_PENDING"].includes(p.status);
const sum = (list, fn) => list.reduce((s, x) => s + fn(x), 0);
const day = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const ymd = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const fmt = (d) =>
  d
    ? new Date(d).toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "—";
const made = (x) => x.createdAt;
const payDate = (p) => p.paymentDate || p.createdAt;

// Returns the chosen range [from, to) and the range to compare it with
function getRange(mode, month, custom) {
  const now = new Date(),
    t = day(now),
    add = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
  if (mode === "today")
    return { from: t, to: add(t, 1), prev: [add(t, -1), t], vs: "yesterday" };
  if (mode === "custom" && custom.from && custom.to) {
    const from = new Date(custom.from + "T00:00"),
      to = add(new Date(custom.to + "T00:00"), 1);
    const n = Math.round((to - from) / 864e5);
    return { from, to, prev: [add(from, -n), from], vs: "previous period" };
  }
  if (mode === "all") return { from: new Date(2000, 0), to: add(t, 1) };
  let [y, m] = [t.getFullYear(), t.getMonth()];
  if (mode === "last") m -= 1;
  if (mode === "month" && month)
    [y, m] = [Number(month.slice(0, 4)), Number(month.slice(5)) - 1];
  const from = new Date(y, m, 1),
    to = new Date(y, m + 1, 1),
    prevFrom = new Date(y, m - 1, 1);
  // A running month is compared with the same number of days of the month before
  const running = now >= from && now < to;
  const prevTo = running
    ? new Date(Math.min(new Date(y, m - 1, t.getDate() + 1), from))
    : from;
  return {
    from,
    to,
    prev: [prevFrom, prevTo],
    vs: running ? "same days last month" : "month before",
  };
}
const within = (list, date, from, to) =>
  list.filter((x) => {
    const d = new Date(date(x));
    return d >= from && d < to;
  });

const Card = ({ title, children, right }) => (
  <section className="bg-white border border-slate-300 rounded-md">
    <header className="flex flex-wrap justify-between gap-2 px-4 py-3 border-b border-slate-200">
      <h2 className="font-semibold text-slate-900">{title}</h2>
      {right}
    </header>
    {children}
  </section>
);

const Table = ({ head, rows, onRow }) => (
  <div className="overflow-auto max-h-96">
    <table className="w-full text-sm text-left">
      <thead className="bg-slate-100 sticky top-0">
        <tr>
          {head.map((h) => (
            <th
              key={h}
              className="px-4 py-2 font-medium text-slate-600 whitespace-nowrap"
            >
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr
            key={r.key}
            onClick={() => onRow?.(r)}
            className={`border-t border-slate-200 ${onRow ? "cursor-pointer hover:bg-orange-50" : ""}`}
          >
            {r.cells.map((c, i) => (
              <td key={i} className="px-4 py-2 whitespace-nowrap">
                {i === 0 && onRow ? (
                  <button className="font-medium text-blue-700 underline-offset-2 hover:underline">
                    {c}
                  </button>
                ) : (
                  c
                )}
              </td>
            ))}
          </tr>
        ))}
        {!rows.length && (
          <tr>
            <td
              colSpan={head.length}
              className="px-4 py-8 text-center text-slate-500"
            >
              Nothing for this period. Try another month or All time.
            </td>
          </tr>
        )}
      </tbody>
    </table>
  </div>
);

export default function AdminOverviewPage() {
  const router = useRouter();
  const [data, setData] = useState({
    leads: [],
    followups: [],
    orders: [],
    payments: [],
    quotations: [],
    users: [],
    activities: [],
  });
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState([]);
  const [mode, setMode] = useState("this");
  const [month, setMonth] = useState("");
  const [custom, setCustom] = useState({ from: "", to: "" });
  const [view, setView] = useState("orders");
  const [search, setSearch] = useState("");
  const [person, setPerson] = useState(null);

  const load = useCallback(async () => {
    setBusy(true);
    const keys = Object.keys(LIMITS);
    const res = await Promise.allSettled(
      keys.map((k) =>
        api.get(k === "users" ? "/users" : `/${k}?limit=${LIMITS[k]}`),
      ),
    );
    const next = {},
      bad = [];
    res.forEach((r, i) => {
      const raw = r.value?.data,
        k = keys[i];
      const list = Array.isArray(raw)
        ? raw
        : raw?.[k] || raw?.records || raw?.data;
      if (r.status === "fulfilled" && list) next[k] = list;
      else bad.push(k);
    });
    setData((old) => ({ ...old, ...next }));
    setFailed(bad);
    setLoading(false);
    setBusy(false);
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const { leads, followups, orders, payments, quotations, users, activities } =
    data;
  const range = getRange(mode, month, custom);
  const { from, to, prev } = range;
  const liveOrders = orders.filter((o) => o.orderStatus !== "CANCELLED");
  const received = payments.filter(paid);
  const pOrders = within(liveOrders, made, from, to);
  const pPays = within(received, payDate, from, to);
  const pLeads = within(leads, made, from, to);
  const today = getRange("today");
  const todaySales = sum(
    within(liveOrders, made, today.from, today.to),
    orderAmt,
  );
  const todayCash = sum(
    within(received, payDate, today.from, today.to),
    payAmt,
  );
  const outstanding = Math.max(
    0,
    sum(liveOrders, orderAmt) - sum(received, payAmt),
  );
  const change = (now, list, date, fn) => {
    if (!prev) return "All records";
    const before = sum(within(list, date, ...prev), fn);
    if (!before) return `No figure for ${range.vs}`;
    const p = Math.round(((now - before) / before) * 100);
    return `${p >= 0 ? "▲" : "▼"} ${Math.abs(p)}% vs ${range.vs}`;
  };

  const leadOf = (v) =>
    leads.find((l) => id(l) === id(v)) || (typeof v === "object" ? v : null);
  const client = (o) => {
    const l = leadOf(o.leadId);
    return (
      o.customerName ||
      o.clientName ||
      o.customer?.name ||
      l?.businessName ||
      l?.contactName ||
      l?.name ||
      "Unnamed client"
    );
  };

  const sales = sum(pOrders, orderAmt),
    cash = sum(pPays, payAmt);
  const kpis = [
    {
      key: "orders",
      label: "Sales booked",
      value: inr(sales),
      note: change(sales, liveOrders, made, orderAmt),
      color: "border-t-blue-600",
    },
    {
      key: "payments",
      label: "Money received",
      value: inr(cash),
      note: change(cash, received, payDate, payAmt),
      color: "border-t-emerald-600",
    },
    {
      key: "leads",
      label: "New leads",
      value: pLeads.length,
      note: change(pLeads.length, leads, made, () => 1),
      color: "border-t-orange-500",
    },
    {
      key: "due",
      label: "Balance to collect",
      value: inr(outstanding),
      note: "All time, not filtered",
      color: "border-t-red-600",
    },
  ];

  // Chart: one bar group per day, or per month for long ranges
  const span = [...pOrders.map(made), ...pPays.map(payDate)].map(
    (d) => new Date(d),
  );
  const start = mode === "all" ? new Date(Math.min(...span, today.from)) : from;
  const byMonth = to - start > 62 * 864e5;
  const buckets = [];
  for (
    let d = byMonth
      ? new Date(start.getFullYear(), start.getMonth(), 1)
      : start;
    d < to && d <= new Date();
  ) {
    const end = byMonth
      ? new Date(d.getFullYear(), d.getMonth() + 1, 1)
      : new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1);
    buckets.push({
      d,
      label: d.toLocaleDateString(
        "en-IN",
        byMonth ? { month: "short", year: "2-digit" } : { day: "numeric" },
      ),
      s: sum(within(liveOrders, made, d, end), orderAmt),
      c: sum(within(received, payDate, d, end), payAmt),
    });
    d = end;
  }
  const peak = Math.max(1, ...buckets.flatMap((b) => [b.s, b.c]));
  const pickBar = (d) => {
    if (byMonth) {
      setMode("month");
      setMonth(ymd(d).slice(0, 7));
    } else {
      setMode("custom");
      setCustom({ from: ymd(d), to: ymd(d) });
    }
  };

  // Team performance for the period
  const team = users
    .filter((u) => !/admin/i.test(u.roleSlug || u.role || ""))
    .map((u) => {
      const operator = /operator/i.test(u.roleSlug || u.role || "");
      const mine = (l) =>
        operator
          ? id(l.createdById || l.createdBy) === id(u)
          : id(l.assignedToId || l.assignedTo || l.salesRepId) === id(u);
      const allIds = new Set(leads.filter(mine).map(id));
      const list = pLeads.filter(mine);
      const won = within(
        quotations.filter(
          (q) =>
            q.status === "ACCEPTED" &&
            (allIds.has(id(q.leadId)) ||
              id(q.assignedSalesId || q.salesRepId) === id(u)),
        ),
        (q) => q.updatedAt || q.createdAt,
        from,
        to,
      );
      const overdue = followups.filter(
        (f) =>
          !["COMPLETED", "CANCELLED"].includes(f.status) &&
          new Date(f.scheduledAt || f.dueDate) < new Date() &&
          (id(f.assignedToId || f.userId) === id(u) ||
            allIds.has(id(f.leadId))),
      ).length;
      return {
        key: id(u),
        name: u.name,
        role: operator ? "Data operator" : u.roleSlug || u.role,
        list,
        won: won.length,
        value: sum(won, orderAmt),
        overdue,
        phone: u.phone,
      };
    })
    .sort((a, b) => b.value - a.value || b.list.length - a.list.length);

  const clients = Object.entries(
    pOrders.reduce((m, o) => {
      const n = client(o);
      m[n] ||= { n: 0, v: 0 };
      m[n].n++;
      m[n].v += orderAmt(o);
      return m;
    }, {}),
  ).sort((a, b) => b[1].v - a[1].v);

  const leadRows = (list) =>
    list.map((l) => {
      const file = l.shopImageUrl || l.attachments?.[0]?.url;
      return {
        key: id(l),
        cells: [
          l.businessName || l.contactName || l.name || "Inquiry",
          l.phone || "—",
          l.status || "NEW",
          fmt(l.createdAt),
          file ? (
            <a
              href={file}
              target="_blank"
              rel="noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="text-blue-700 underline"
            >
              Open file
            </a>
          ) : (
            "—"
          ),
        ],
      };
    });
  const leadHead = ["Client", "Phone", "Status", "Added", "File"];

  const balance = (o) =>
    Math.max(0, orderAmt(o) - amt(o, "totalPaidPaise", "paidAmount"));
  const details = {
    orders: [
      "Orders",
      ["Client", "Amount", "Status", "Booked"],
      pOrders.map((o) => ({
        key: id(o),
        cells: [
          client(o),
          inr(orderAmt(o)),
          o.orderStatus || "—",
          fmt(o.createdAt),
        ],
      })),
      "/dashboard/orders",
    ],
    payments: [
      "Payments received",
      ["Mode", "Amount", "Status", "Date"],
      pPays.map((p) => ({
        key: id(p),
        cells: [
          p.paymentMode || "Payment",
          inr(payAmt(p)),
          p.status,
          fmt(payDate(p)),
        ],
      })),
      "/dashboard/payments",
    ],
    leads: ["Leads", leadHead, leadRows(pLeads), "/dashboard/leads"],
    due: [
      "Orders with balance",
      ["Client", "Balance", "Order value", "Booked"],
      liveOrders
        .filter((o) => balance(o) > 0)
        .map((o) => ({
          key: id(o),
          cells: [
            client(o),
            inr(balance(o)),
            inr(orderAmt(o)),
            fmt(o.createdAt),
          ],
        })),
      "/dashboard/payments",
    ],
  }[view];
  const q = search.toLowerCase();
  const rows = details[2].filter((r) =>
    r.cells.some(
      (c) => typeof c !== "object" && String(c).toLowerCase().includes(q),
    ),
  );

  const attention = [
    [
      "Overdue follow-ups",
      followups.filter(
        (f) =>
          !["COMPLETED", "CANCELLED"].includes(f.status) &&
          new Date(f.scheduledAt || f.dueDate) < new Date(),
      ).length,
      "/dashboard/followups",
    ],
    [
      "Payments to verify",
      payments.filter(pending).length,
      "/dashboard/payments",
    ],
    [
      "Quotes awaiting reply",
      quotations.filter((x) =>
        ["SENT", "PENDING", "AWAITING_APPROVAL"].includes(x.status),
      ).length,
      "/dashboard/quotations",
    ],
    [
      "Late deliveries",
      liveOrders.filter(
        (o) =>
          o.orderStatus !== "DELIVERED" &&
          o.deliveryDate &&
          new Date(o.deliveryDate) < today.from,
      ).length,
      "/dashboard/orders",
    ],
  ];
  const capped = Object.keys(LIMITS).filter((k) => data[k].length >= LIMITS[k]);
  const chosen = team.find((m) => m.key === person);
  const btn =
    "px-3 py-1.5 text-sm border rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600";
  const input = "border border-slate-300 rounded px-2 py-1.5 text-sm bg-white";

  return (
    <div className="flex min-h-screen bg-slate-100 text-slate-800">
      <Sidebar />
      <main className="flex-1 min-w-0">
        <Navbar />
        {loading ? (
          <div className="p-6">
            <DashboardSkeleton />
          </div>
        ) : (
          <div className="p-4 lg:p-6 space-y-4 max-w-[1500px] mx-auto">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-2xl font-semibold text-slate-900">
                  Business overview
                </h1>
                <p className="text-sm text-slate-600">
                  Today: <b>{inr(todaySales)}</b> sales, <b>{inr(todayCash)}</b>{" "}
                  received
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={load}
                  disabled={busy}
                  className={`${btn} bg-white border-slate-300`}
                >
                  {busy ? "Refreshing…" : "Refresh"}
                </button>
                <button
                  onClick={() => router.push("/dashboard/leads")}
                  className={`${btn} bg-orange-500 border-orange-500 text-white`}
                >
                  Go to leads
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 bg-white border border-slate-300 rounded-md p-3">
              {[
                ["today", "Today"],
                ["this", "This month"],
                ["last", "Last month"],
                ["all", "All time"],
              ].map(([k, l]) => (
                <button
                  key={k}
                  aria-pressed={mode === k}
                  onClick={() => setMode(k)}
                  className={`${btn} ${mode === k ? "bg-slate-800 border-slate-800 text-white" : "border-slate-300"}`}
                >
                  {l}
                </button>
              ))}
              <label className="text-sm">
                Month{" "}
                <input
                  type="month"
                  className={input}
                  value={month}
                  onChange={(e) => {
                    setMonth(e.target.value);
                    setMode("month");
                  }}
                />
              </label>
              {["from", "to"].map((k) => (
                <label key={k} className="text-sm capitalize">
                  {k}{" "}
                  <input
                    type="date"
                    className={input}
                    value={custom[k]}
                    onChange={(e) => {
                      const c = { ...custom, [k]: e.target.value };
                      setCustom(c);
                      if (c.from && c.to) setMode("custom");
                    }}
                  />
                </label>
              ))}
              <span className="ml-auto text-sm font-medium">
                {mode === "all"
                  ? "All time"
                  : `${fmt(from)} to ${fmt(new Date(to - 1))}`}
              </span>
            </div>

            {(failed.length > 0 || capped.length > 0) && (
              <p
                role="alert"
                className="border border-amber-400 bg-amber-50 rounded-md px-4 py-2 text-sm"
              >
                {failed.length > 0 &&
                  `Could not load: ${failed.join(", ")}. Press Refresh. `}
                {capped.length > 0 &&
                  `Totals may be incomplete: ${capped.join(", ")} reached the fetch limit.`}
              </p>
            )}

            <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-3">
              {kpis.map((k) => (
                <button
                  key={k.key}
                  onClick={() => {
                    setView(k.key);
                    setSearch("");
                  }}
                  aria-pressed={view === k.key}
                  className={`text-left bg-white border border-t-4 rounded-md p-4 ${k.color} ${view === k.key ? "ring-2 ring-slate-800" : "border-slate-300"}`}
                >
                  <span className="block text-sm text-slate-600">
                    {k.label}
                  </span>
                  <span className="block text-2xl font-bold tabular-nums">
                    {k.value}
                  </span>
                  <span className="block text-xs text-slate-500">{k.note}</span>
                </button>
              ))}
            </div>

            <Card
              title={details[0]}
              right={
                <div className="flex gap-2">
                  <input
                    className={input}
                    placeholder="Search this list"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                  <button
                    className={`${btn} border-slate-300`}
                    onClick={() => router.push(details[3])}
                  >
                    Open page
                  </button>
                </div>
              }
            >
              <Table head={details[1]} rows={rows} />
            </Card>

            <div className="grid xl:grid-cols-3 gap-4">
              <div className="xl:col-span-2">
                <Card
                  title="Sales and collections"
                  right={
                    <span className="text-xs flex gap-3 items-center">
                      <i className="w-3 h-3 bg-blue-600 inline-block" />
                      Sales
                      <i className="w-3 h-3 bg-emerald-600 inline-block" />
                      Received
                    </span>
                  }
                >
                  <p className="px-4 pt-3 text-xs text-slate-500">
                    Highest bar: {inr(peak > 1 ? peak : 0)}. Click a bar to open
                    that {byMonth ? "month" : "day"}.
                  </p>
                  <div className="flex items-end gap-1 h-56 px-4 pb-2 overflow-x-auto">
                    {buckets.map((b) => (
                      <button
                        key={+b.d}
                        onClick={() => pickBar(b.d)}
                        title={`${fmt(b.d)}\nSales ${inr(b.s)}\nReceived ${inr(b.c)}`}
                        className="flex-1 min-w-[18px] max-w-20 h-full flex flex-col justify-end hover:bg-slate-100"
                      >
                        <span className="flex items-end gap-px h-[85%]">
                          <span
                            className="flex-1 bg-blue-600"
                            style={{ height: `${(b.s / peak) * 100}%` }}
                          />
                          <span
                            className="flex-1 bg-emerald-600"
                            style={{ height: `${(b.c / peak) * 100}%` }}
                          />
                        </span>
                        <span className="text-[10px] text-slate-500">
                          {b.label}
                        </span>
                      </button>
                    ))}
                  </div>
                </Card>
              </div>
              <Card title="Needs your attention">
                {attention.map(([label, n, path]) => (
                  <button
                    key={label}
                    onClick={() => router.push(path)}
                    className="w-full flex justify-between px-4 py-3 border-b border-slate-200 text-sm hover:bg-slate-50"
                  >
                    <span>{label}</span>
                    <b className={n ? "text-red-600" : "text-emerald-600"}>
                      {n}
                    </b>
                  </button>
                ))}
              </Card>
            </div>

            <Card
              title="Team performance"
              right={
                <span className="text-xs text-slate-500">
                  Click a name to see their clients
                </span>
              }
            >
              <Table
                head={[
                  "Name",
                  "Role",
                  "Leads",
                  "Deals won",
                  "Won value",
                  "Overdue follow-ups",
                ]}
                onRow={(r) => setPerson(r.key)}
                rows={team.map((m) => ({
                  key: m.key,
                  cells: [
                    m.name,
                    m.role,
                    m.list.length,
                    m.won,
                    inr(m.value),
                    <b key="o" className={m.overdue ? "text-red-600" : ""}>
                      {m.overdue}
                    </b>,
                  ],
                }))}
              />
            </Card>
            {chosen && (
              <Card
                title={`${chosen.name}: leads in this period`}
                right={
                  <div className="flex gap-2">
                    {chosen.phone && (
                      <a
                        className={`${btn} border-slate-300`}
                        href={`tel:${chosen.phone}`}
                      >
                        Call
                      </a>
                    )}
                    <button
                      className={`${btn} border-slate-300`}
                      onClick={() =>
                        router.push(
                          `/dashboard/admin/user-dashboards?userId=${chosen.key}`,
                        )
                      }
                    >
                      Full dashboard
                    </button>
                    <button
                      className={`${btn} border-slate-300`}
                      onClick={() => setPerson(null)}
                    >
                      Close
                    </button>
                  </div>
                }
              >
                <Table head={leadHead} rows={leadRows(chosen.list)} />
              </Card>
            )}

            <div className="grid xl:grid-cols-2 gap-4">
              <Card title="Top clients">
                <Table
                  head={["Client", "Orders", "Value"]}
                  rows={clients
                    .slice(0, 10)
                    .map(([n, c]) => ({ key: n, cells: [n, c.n, inr(c.v)] }))}
                />
              </Card>
              <Card
                title="Recent activity"
                right={
                  <button
                    className="text-sm text-blue-700"
                    onClick={() => router.push("/dashboard/admin/audit")}
                  >
                    Audit log
                  </button>
                }
              >
                <Table
                  head={["What happened", "By", "Date"]}
                  rows={within(
                    activities,
                    (a) => a.occurredAt || a.createdAt,
                    from,
                    to,
                  )
                    .slice(0, 15)
                    .map((a, i) => ({
                      key: a._id || i,
                      cells: [
                        a.summary || a.description || a.action,
                        a.actorName || "—",
                        fmt(a.occurredAt || a.createdAt),
                      ],
                    }))}
                />
              </Card>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
