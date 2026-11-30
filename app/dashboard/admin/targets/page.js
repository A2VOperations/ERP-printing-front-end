"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import Sidebar from "@/app/components/sidebar";
import Navbar from "@/app/components/navbar";
import { api } from "@/lib/api";
import {
  TrendingUp,
  Users,
  CheckCircle2,
  RefreshCw,
  Edit2,
  Trash2,
  Target,
  Sparkles,
  Check,
  X,
  Search,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Award,
} from "lucide-react";

const getTodayDateString = () => {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const formatDateYMD = (d) => {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const getPeriodBounds = (periodType, dateStr) => {
  const parts = (dateStr || getTodayDateString()).split("-");
  const ref = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));

  if (periodType === "WEEKLY") {
    const day = ref.getDay();
    const diff = ref.getDate() - day + (day === 0 ? -6 : 1);
    const start = new Date(ref.getFullYear(), ref.getMonth(), diff, 0, 0, 0, 0);
    const end = new Date(start);
    end.setDate(start.getDate() + 6);
    end.setHours(23, 59, 59, 999);
    const startLabel = start.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
    const endLabel = end.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
    return {
      pStart: start.toISOString(),
      pEnd: end.toISOString(),
      displayLabel: `${startLabel} - ${endLabel}`,
      periodLabel: "Weekly",
      unitSuffix: "/ week",
    };
  }

  if (periodType === "MONTHLY") {
    const start = new Date(ref.getFullYear(), ref.getMonth(), 1, 0, 0, 0, 0);
    const end = new Date(ref.getFullYear(), ref.getMonth() + 1, 0, 23, 59, 59, 999);
    const monthLabel = start.toLocaleDateString("en-IN", { month: "long", year: "numeric" });
    return {
      pStart: start.toISOString(),
      pEnd: end.toISOString(),
      displayLabel: monthLabel,
      periodLabel: "Monthly",
      unitSuffix: "/ month",
    };
  }

  // DAILY
  const start = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate(), 0, 0, 0, 0);
  const end = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate(), 23, 59, 59, 999);
  const isToday = formatDateYMD(ref) === getTodayDateString();
  const dateLabel = start.toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
  return {
    pStart: start.toISOString(),
    pEnd: end.toISOString(),
    displayLabel: isToday ? `Today (${dateLabel})` : dateLabel,
    periodLabel: "Daily",
    unitSuffix: "/ day",
  };
};

export default function AdminTargetsPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [targetsData, setTargetsData] = useState([]);
  const [usersList, setUsersList] = useState([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [filterStatus, setFilterStatus] = useState("ALL"); // ALL, SET, NOT_SET

  // Active Target Period & Reference Date
  const [periodType, setPeriodType] = useState("DAILY"); // DAILY, WEEKLY, MONTHLY
  const [selectedDate, setSelectedDate] = useState(getTodayDateString);

  // Modal State
  const [showModal, setShowModal] = useState(false);
  const [modalMode, setModalMode] = useState("BATCH"); // BATCH, CREATE, EDIT
  const [selectedUser, setSelectedUser] = useState(null);
  const [targetForm, setTargetForm] = useState({
    applyToAll: true,
    userId: "ALL",
    periodType: "DAILY",
    targetAmount: 10000,
    incentiveAmount: 1000,
    notes: "",
  });

  const [notification, setNotification] = useState(null);

  const showNotification = (msg, type = "success") => {
    setNotification({ msg, type });
    setTimeout(() => setNotification(null), 4000);
  };

  const periodInfo = useMemo(
    () => getPeriodBounds(periodType, selectedDate),
    [periodType, selectedDate],
  );

  // Period Navigation Helpers
  const handlePrevPeriod = () => {
    const parts = selectedDate.split("-");
    const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    if (periodType === "MONTHLY") {
      d.setMonth(d.getMonth() - 1);
    } else if (periodType === "WEEKLY") {
      d.setDate(d.getDate() - 7);
    } else {
      d.setDate(d.getDate() - 1);
    }
    setSelectedDate(formatDateYMD(d));
  };

  const handleNextPeriod = () => {
    const parts = selectedDate.split("-");
    const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    if (periodType === "MONTHLY") {
      d.setMonth(d.getMonth() + 1);
    } else if (periodType === "WEEKLY") {
      d.setDate(d.getDate() + 7);
    } else {
      d.setDate(d.getDate() + 1);
    }
    setSelectedDate(formatDateYMD(d));
  };

  const handleCurrentPeriod = () => {
    setSelectedDate(getTodayDateString());
  };

  const loadTargets = useCallback(async () => {
    try {
      setLoading(true);
      const { pStart, pEnd } = getPeriodBounds(periodType, selectedDate);
      const res = await api.get(
        `/targets?date=${selectedDate}&periodType=${periodType}&periodStart=${encodeURIComponent(pStart)}&periodEnd=${encodeURIComponent(pEnd)}`,
      );
      if (res && res.data) {
        const rawList = res.data.targets || [];
        const salesTargets = rawList.filter((t) => {
          const role = String(
            t.user?.roleSlug || t.user?.role || "",
          ).toLowerCase();
          const name = String(t.user?.name || "").toLowerCase();
          const email = String(t.user?.email || "").toLowerCase();
          if (
            role.includes("admin") ||
            role === "manager" ||
            role === "designer" ||
            role === "customer" ||
            role === "operator" ||
            role === "delivery" ||
            name.includes("admin") ||
            email.includes("admin")
          ) {
            return false;
          }
          return role === "sales" || role === "employee";
        });
        setTargetsData(salesTargets);
      }
    } catch (err) {
      console.error("Failed to load targets:", err);
      showNotification("Failed to load sales targets", "error");
    } finally {
      setLoading(false);
    }
  }, [selectedDate, periodType]);

  const loadUsers = useCallback(async () => {
    try {
      const res = await api.get("/users");
      if (res && res.data) {
        const list = Array.isArray(res.data)
          ? res.data
          : res.data.records || [];
        const salesOnly = list.filter((u) => {
          const role = String(u.roleSlug || u.role || "").toLowerCase();
          const name = String(u.name || "").toLowerCase();
          const email = String(u.email || "").toLowerCase();
          if (
            role.includes("admin") ||
            role === "manager" ||
            role === "designer" ||
            role === "customer" ||
            role === "operator" ||
            role === "delivery" ||
            name.includes("admin") ||
            email.includes("admin") ||
            u.isActive === false ||
            u.status === "DISABLED" ||
            u.status === "INACTIVE"
          ) {
            return false;
          }
          return role === "sales" || role === "employee";
        });
        setUsersList(salesOnly);
      }
    } catch (err) {
      console.error("Failed to load users:", err);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      loadTargets();
      loadUsers();
    });
    return () => {
      active = false;
    };
  }, [loadTargets, loadUsers]);

  // Summary Metrics
  const summary = useMemo(() => {
    const totalReps = targetsData.length;
    const repsWithTarget = targetsData.filter((t) => t.hasTarget).length;
    const totalTarget = targetsData.reduce(
      (sum, t) => sum + (t.targetRupees || 0),
      0,
    );
    const totalAchieved = targetsData.reduce(
      (sum, t) => sum + (t.achievedRupees || 0),
      0,
    );
    const totalIncentivePool = targetsData.reduce(
      (sum, t) => sum + (t.incentiveRupees || 0),
      0,
    );
    const totalEarnedIncentive = targetsData.reduce(
      (sum, t) => sum + (t.earnedIncentiveRupees || 0),
      0,
    );
    const achievedRepsCount = targetsData.filter(
      (t) => t.hasTarget && t.isAchieved,
    ).length;
    const progressPercent =
      totalTarget > 0 ? ((totalAchieved / totalTarget) * 100).toFixed(1) : 0;

    return {
      totalReps,
      repsWithTarget,
      totalTarget,
      totalAchieved,
      totalIncentivePool,
      totalEarnedIncentive,
      achievedRepsCount,
      progressPercent,
    };
  }, [targetsData]);

  // Filtered List
  const filteredTargets = useMemo(() => {
    return targetsData.filter((t) => {
      const name = t.user?.name || "";
      const email = t.user?.email || "";
      const matchesSearch =
        name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        email.toLowerCase().includes(searchQuery.toLowerCase());

      if (!matchesSearch) return false;
      if (filterStatus === "SET") return t.hasTarget;
      if (filterStatus === "NOT_SET") return !t.hasTarget;
      return true;
    });
  }, [targetsData, searchQuery, filterStatus]);

  // Open Edit Modal for Single Rep
  const handleOpenEdit = (item) => {
    setModalMode(item.hasTarget ? "EDIT" : "CREATE");
    setSelectedUser(item.user);
    setTargetForm({
      applyToAll: false,
      userId: item.user._id,
      periodType,
      targetAmount:
        item.targetRupees > 0
          ? item.targetRupees
          : periodType === "MONTHLY"
            ? 250000
            : periodType === "WEEKLY"
              ? 60000
              : 10000,
      incentiveAmount: item.incentiveRupees > 0 ? item.incentiveRupees : 1000,
      notes: item.notes || "",
    });
    setShowModal(true);
  };

  // Open Set Target for All Modal
  const handleOpenSetAll = () => {
    setModalMode("BATCH");
    setSelectedUser(null);
    setTargetForm({
      applyToAll: true,
      userId: "ALL",
      periodType,
      targetAmount:
        periodType === "MONTHLY"
          ? 250000
          : periodType === "WEEKLY"
            ? 60000
            : 10000,
      incentiveAmount:
        periodType === "MONTHLY"
          ? 5000
          : periodType === "WEEKLY"
            ? 2000
            : 1000,
      notes: "",
    });
    setShowModal(true);
  };

  // Save Target Form
  const handleSaveTarget = async (e) => {
    e.preventDefault();
    try {
      setSaving(true);
      const modalPeriod = targetForm.periodType || periodType;
      const { pStart, pEnd, displayLabel, periodLabel } = getPeriodBounds(
        modalPeriod,
        selectedDate,
      );

      if (targetForm.applyToAll || targetForm.userId === "ALL") {
        await api.post("/targets", {
          applyToAll: true,
          userId: "ALL",
          targetAmount: Number(targetForm.targetAmount),
          incentiveAmount: Number(targetForm.incentiveAmount || 0),
          periodType: modalPeriod,
          periodStart: pStart,
          periodEnd: pEnd,
          notes: targetForm.notes,
        });
        showNotification(
          `Applied ${periodLabel.toLowerCase()} target & incentive to all ${usersList.length} sales persons (${displayLabel})!`,
        );
      } else {
        if (!targetForm.userId) {
          showNotification("Please select a sales representative", "error");
          return;
        }

        await api.post("/targets", {
          userId: targetForm.userId,
          targetAmount: Number(targetForm.targetAmount),
          incentiveAmount: Number(targetForm.incentiveAmount || 0),
          periodType: modalPeriod,
          periodStart: pStart,
          periodEnd: pEnd,
          notes: targetForm.notes,
        });

        showNotification(
          `${periodLabel} target configured for ${selectedUser?.name || "Representative"} (${displayLabel})!`,
        );
      }

      if (modalPeriod !== periodType) {
        setPeriodType(modalPeriod);
      } else {
        loadTargets();
      }
      setShowModal(false);
    } catch (err) {
      console.error("Failed to save target:", err);
      showNotification(err.message || "Failed to save sales target", "error");
    } finally {
      setSaving(false);
    }
  };

  // Delete Target
  const handleDeleteTarget = async (item) => {
    if (!item.targetId) return;
    if (
      !window.confirm(
        `Are you sure you want to remove the ${periodInfo.periodLabel.toLowerCase()} target for ${item.user.name}?`,
      )
    )
      return;

    try {
      await api.delete(`/targets/${item.targetId}`);
      showNotification(
        `${periodInfo.periodLabel} target removed for ${item.user.name}`,
      );
      loadTargets();
    } catch (err) {
      console.error("Failed to delete target:", err);
      showNotification("Failed to remove sales target", "error");
    }
  };

  const modalPeriodInfo = useMemo(
    () => getPeriodBounds(targetForm.periodType || periodType, selectedDate),
    [targetForm.periodType, periodType, selectedDate],
  );

  return (
    <div className="flex bg-[#F8FAFC] min-h-screen text-slate-800 font-sans antialiased">
      <Sidebar />

      <main className="flex-1 flex flex-col min-w-0">
        <Navbar />

        <div className="p-6 md:p-8 space-y-6 mx-auto w-full">
          {/* Notification Toast */}
          {notification && (
            <div
              className={`p-4 rounded-md flex items-center justify-between text-xs font-bold transition-all shadow-md ${
                notification.type === "error"
                  ? "bg-rose-50 text-rose-700 border border-rose-200"
                  : "bg-emerald-50 text-emerald-700 border border-emerald-200"
              }`}
            >
              <span>{notification.msg}</span>
              <button
                onClick={() => setNotification(null)}
                className="p-1 hover:opacity-75"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Header Row */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-orange-100 text-orange-700 flex items-center justify-center font-bold shadow-xs shrink-0">
                <Target className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-2xl font-black text-slate-900 tracking-tight">
                  Sales Targets &amp; Incentives
                </h1>
                <p className="text-xs text-slate-500 font-medium">
                  Set Daily, Weekly, or Monthly sales targets for all sales
                  persons and reward target achievement with incentives.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5 flex-wrap">
              {/* Period Type Switcher: Daily / Weekly / Monthly */}
              <div className="flex items-center bg-white border border-slate-200 rounded-xl p-1 shadow-xs text-xs font-bold">
                {[
                  { id: "DAILY", label: "Daily" },
                  { id: "WEEKLY", label: "Weekly" },
                  { id: "MONTHLY", label: "Monthly" },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setPeriodType(tab.id)}
                    className={`px-3 py-1.5 rounded-lg transition-all ${
                      periodType === tab.id
                        ? "bg-[#F95721] text-white shadow-xs"
                        : "text-slate-600 hover:text-slate-900 hover:bg-slate-50"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {/* Period Date Selector */}
              <div className="flex items-center bg-white border border-slate-200 rounded-xl p-1 shadow-xs">
                <button
                  type="button"
                  onClick={handlePrevPeriod}
                  className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
                  title={`Previous ${periodInfo.periodLabel}`}
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>

                <div className="flex items-center gap-1.5 px-2">
                  <Calendar className="w-3.5 h-3.5 text-[#F95721]" />
                  {periodType === "DAILY" ? (
                    <input
                      type="date"
                      value={selectedDate}
                      onChange={(e) => setSelectedDate(e.target.value)}
                      className="bg-transparent text-xs font-bold text-slate-800 focus:outline-none cursor-pointer"
                    />
                  ) : (
                    <span className="text-xs font-bold text-slate-800 whitespace-nowrap px-1">
                      {periodInfo.displayLabel}
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={handleNextPeriod}
                  className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
                  title={`Next ${periodInfo.periodLabel}`}
                >
                  <ChevronRight className="w-4 h-4" />
                </button>

                {selectedDate !== getTodayDateString() && (
                  <button
                    type="button"
                    onClick={handleCurrentPeriod}
                    className="ml-1 px-2 py-1 rounded-lg bg-orange-50 text-[#F95721] text-[10px] font-black hover:bg-orange-100 transition-colors"
                  >
                    Current
                  </button>
                )}
              </div>

              <button
                onClick={loadTargets}
                disabled={loading}
                className="p-2 rounded-xl bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 shadow-xs"
                title="Refresh live targets"
              >
                <RefreshCw
                  className={`w-4 h-4 ${loading ? "animate-spin text-[#F95721]" : ""}`}
                />
              </button>

              <button
                onClick={handleOpenSetAll}
                className="px-4 py-2 rounded-xl bg-[#F95721] hover:bg-[#e84915] text-white text-xs font-bold shadow-md shadow-orange-500/20 transition-all flex items-center gap-1.5"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Set Target for All
              </button>
            </div>
          </div>

          {/* KPI Summary Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {/* Total Team Target */}
            <div className="bg-white p-5 rounded-md border border-slate-200 shadow-xs space-y-1">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                Team {periodInfo.periodLabel} Target
              </span>
              <div className="flex items-center justify-between">
                <span className="text-xl font-black text-slate-900">
                  ₹
                  {summary.totalTarget.toLocaleString("en-IN", {
                    maximumFractionDigits: 0,
                  })}
                  <span className="text-xs font-normal text-slate-400 ml-1">
                    {periodInfo.unitSuffix}
                  </span>
                </span>
                <div className="w-8 h-8 rounded-xl bg-orange-50 text-[#F95721] flex items-center justify-center font-bold text-xs">
                  <Target className="w-4 h-4" />
                </div>
              </div>
              <span className="text-[11px] text-slate-500 block">
                {periodInfo.displayLabel}
              </span>
            </div>

            {/* Total Achieved */}
            <div className="bg-white p-5 rounded-md border border-slate-200 shadow-xs space-y-1">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                Achieved ({periodInfo.periodLabel})
              </span>
              <div className="flex items-center justify-between">
                <span className="text-xl font-black text-emerald-600">
                  ₹
                  {summary.totalAchieved.toLocaleString("en-IN", {
                    maximumFractionDigits: 0,
                  })}
                </span>
                <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold text-xs">
                  <CheckCircle2 className="w-4 h-4" />
                </div>
              </div>
              <span className="text-[11px] text-slate-500 block">
                {summary.achievedRepsCount} of {summary.repsWithTarget} targeted reps met goal
              </span>
            </div>

            {/* Overall Team Achievement % */}
            <div className="bg-white p-5 rounded-md border border-slate-200 shadow-xs space-y-1">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                {periodInfo.periodLabel} Quota Progress
              </span>
              <div className="flex items-center justify-between">
                <span className="text-xl font-black text-purple-600">
                  {summary.progressPercent}%
                </span>
                <div className="w-8 h-8 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center font-bold text-xs">
                  <TrendingUp className="w-4 h-4" />
                </div>
              </div>
              <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden mt-1">
                <div
                  className="bg-purple-600 h-full rounded-full transition-all"
                  style={{
                    width: `${Math.min(100, summary.progressPercent)}%`,
                  }}
                />
              </div>
            </div>

            {/* Incentive & Coverage */}
            <div className="bg-white p-5 rounded-md border border-slate-200 shadow-xs space-y-1">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                Incentive Earned / Pool
              </span>
              <div className="flex items-center justify-between">
                <span className="text-xl font-black text-amber-600">
                  ₹
                  {summary.totalEarnedIncentive.toLocaleString("en-IN", {
                    maximumFractionDigits: 0,
                  })}
                </span>
                <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center font-bold text-xs">
                  <Award className="w-4 h-4" />
                </div>
              </div>
              <span className="text-[11px] text-slate-500 block">
                Pool: ₹{summary.totalIncentivePool.toLocaleString("en-IN")} ·{" "}
                {summary.repsWithTarget}/{summary.totalReps} reps set
              </span>
            </div>
          </div>

          {/* Main Targets Table Card */}
          <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-xs space-y-4">
            {/* Table Filter Toolbar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search sales representative by name or email..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium text-slate-800 placeholder-slate-400 focus:outline-none focus:border-[#F95721] focus:bg-white transition-all"
                />
              </div>

              <div className="flex items-center gap-2">
                <div className="flex items-center bg-slate-100 rounded-xl p-1 text-xs font-bold text-slate-600">
                  <button
                    onClick={() => setFilterStatus("ALL")}
                    className={`px-3 py-1 rounded-lg transition-colors ${
                      filterStatus === "ALL"
                        ? "bg-white text-slate-900 shadow-2xs"
                        : "hover:text-slate-900"
                    }`}
                  >
                    All Reps ({targetsData.length})
                  </button>
                  <button
                    onClick={() => setFilterStatus("SET")}
                    className={`px-3 py-1 rounded-lg transition-colors ${
                      filterStatus === "SET"
                        ? "bg-white text-emerald-700 shadow-2xs"
                        : "hover:text-slate-900"
                    }`}
                  >
                    Target Set ({summary.repsWithTarget})
                  </button>
                  <button
                    onClick={() => setFilterStatus("NOT_SET")}
                    className={`px-3 py-1 rounded-lg transition-colors ${
                      filterStatus === "NOT_SET"
                        ? "bg-white text-amber-700 shadow-2xs"
                        : "hover:text-slate-900"
                    }`}
                  >
                    Pending ({summary.totalReps - summary.repsWithTarget})
                  </button>
                </div>
              </div>
            </div>

            {/* Representative Quota Table */}
            <div className="overflow-x-auto">
              {loading ? (
                <div className="py-16 text-center text-slate-400 text-xs flex flex-col items-center justify-center gap-2">
                  <RefreshCw className="w-6 h-6 animate-spin text-[#F95721]" />
                  <span>
                    Loading {periodInfo.periodLabel.toLowerCase()} targets and
                    live achievement...
                  </span>
                </div>
              ) : filteredTargets.length === 0 ? (
                <div className="py-16 text-center text-slate-400 text-xs space-y-2">
                  <Target className="w-8 h-8 text-slate-300 mx-auto" />
                  <p className="font-bold text-slate-700">
                    No representatives found
                  </p>
                  <p className="text-slate-400">
                    Try changing your search or filter options.
                  </p>
                </div>
              ) : (
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="text-[10px] font-bold text-slate-400 uppercase tracking-wider border-b border-slate-100">
                      <th className="pb-3">Sales Representative</th>
                      <th className="pb-3">{periodInfo.periodLabel} Target</th>
                      <th className="pb-3">Achieved</th>
                      <th className="pb-3">Progress</th>
                      <th className="pb-3">Incentive Amount</th>
                      <th className="pb-3">Status</th>
                      <th className="pb-3">Notes</th>
                      <th className="pb-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredTargets.map((item) => {
                      const rep = item.user;
                      const hasTarget = item.hasTarget;
                      const pct = Number(item.achievementPercent || 0);
                      const incentiveAmt = Number(item.incentiveRupees || 0);

                      return (
                        <tr
                          key={rep._id}
                          className="hover:bg-slate-50/80 transition-colors group"
                        >
                          {/* User Details */}
                          <td className="py-3.5">
                            <div className="flex items-center gap-3">
                              <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#F95721] to-indigo-600 text-white font-bold flex items-center justify-center text-[11px] shadow-2xs shrink-0">
                                {(rep.name || "SR").slice(0, 2).toUpperCase()}
                              </div>
                              <div>
                                <strong className="text-slate-900 font-bold block text-[13px]">
                                  {rep.name}
                                </strong>
                                <span className="text-[11px] text-slate-400 block font-medium">
                                  {rep.email} ·{" "}
                                  <span className="capitalize">
                                    {rep.role || "Sales Rep"}
                                  </span>
                                </span>
                              </div>
                            </div>
                          </td>

                          {/* Target Quota */}
                          <td className="py-3.5">
                            {hasTarget ? (
                              <div>
                                <span className="font-black text-slate-900 text-sm block">
                                  ₹
                                  {item.targetRupees.toLocaleString("en-IN", {
                                    maximumFractionDigits: 0,
                                  })}
                                  <span className="text-slate-400 font-normal text-xs ml-1">
                                    {periodInfo.unitSuffix}
                                  </span>
                                </span>
                              </div>
                            ) : (
                              <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200 inline-block">
                                No Target Set
                              </span>
                            )}
                          </td>

                          {/* Achieved */}
                          <td className="py-3.5">
                            <span className="font-black text-emerald-600 text-sm block">
                              ₹
                              {item.achievedRupees.toLocaleString("en-IN", {
                                maximumFractionDigits: 0,
                              })}
                            </span>
                          </td>

                          {/* Progress */}
                          <td className="py-3.5 min-w-[140px] px-3">
                            <div className="space-y-1">
                              <div className="flex items-center justify-between text-[11px]">
                                <span
                                  className={`font-black ${
                                    pct >= 100
                                      ? "text-emerald-600"
                                      : pct >= 50
                                        ? "text-[#F95721]"
                                        : pct > 0
                                          ? "text-amber-600"
                                          : "text-slate-400"
                                  }`}
                                >
                                  {pct.toFixed(1)}%
                                </span>
                                <span className="text-[10px] text-slate-400">
                                  {hasTarget
                                    ? item.remainingRupees > 0
                                      ? `₹${item.remainingRupees.toLocaleString("en-IN", { maximumFractionDigits: 0 })} left`
                                      : "Met!"
                                    : "-"}
                                </span>
                              </div>
                              <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                                <div
                                  className={`h-full rounded-full transition-all duration-500 ${
                                    pct >= 100
                                      ? "bg-emerald-500"
                                      : pct >= 50
                                        ? "bg-[#F95721]"
                                        : pct > 0
                                          ? "bg-amber-500"
                                          : "bg-slate-200"
                                  }`}
                                  style={{ width: `${Math.min(100, pct)}%` }}
                                />
                              </div>
                            </div>
                          </td>

                          {/* Incentive Amount */}
                          <td className="py-3.5">
                            {hasTarget && incentiveAmt > 0 ? (
                              <div>
                                <span
                                  className={`font-black text-sm block ${
                                    item.isAchieved
                                      ? "text-emerald-600"
                                      : "text-amber-600"
                                  }`}
                                >
                                  ₹
                                  {incentiveAmt.toLocaleString("en-IN", {
                                    maximumFractionDigits: 0,
                                  })}
                                </span>
                                <span
                                  className={`text-[10px] font-bold ${
                                    item.isAchieved
                                      ? "text-emerald-600"
                                      : "text-slate-400"
                                  }`}
                                >
                                  {item.isAchieved
                                    ? "Incentive Earned ✓"
                                    : "On Target Achievement"}
                                </span>
                              </div>
                            ) : (
                              <span className="text-slate-300 text-xs">-</span>
                            )}
                          </td>

                          {/* Status */}
                          <td className="py-3.5">
                            {hasTarget && item.remainingRupees > 0 ? (
                              <div>
                                <span className="font-bold text-slate-800 text-xs block">
                                  ₹
                                  {item.remainingRupees.toLocaleString("en-IN", {
                                    maximumFractionDigits: 0,
                                  })}{" "}
                                  to go
                                </span>
                                <span className="text-[10px] text-slate-400">
                                  Target: ₹
                                  {item.targetRupees.toLocaleString("en-IN")}{" "}
                                  {periodInfo.unitSuffix}
                                </span>
                              </div>
                            ) : hasTarget && item.remainingRupees <= 0 ? (
                              <span className="text-[10px] font-black text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                                Target Achieved! 🎯
                              </span>
                            ) : (
                              <span className="text-slate-300">-</span>
                            )}
                          </td>

                          {/* Notes */}
                          <td className="py-3.5 max-w-[160px]">
                            <span
                              className="text-[11px] text-slate-500 block truncate"
                              title={item.notes || "No remarks"}
                            >
                              {item.notes || (
                                <span className="text-slate-300 italic">
                                  No notes
                                </span>
                              )}
                            </span>
                          </td>

                          {/* Actions */}
                          <td className="py-3.5 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                onClick={() => handleOpenEdit(item)}
                                className="px-3 py-1.5 rounded-xl bg-orange-50 text-orange-700 hover:bg-orange-100 font-bold text-xs transition-colors flex items-center gap-1 shadow-2xs"
                              >
                                <Edit2 className="w-3 h-3" />
                                {hasTarget ? "Edit" : "Set Target"}
                              </button>

                              {hasTarget && (
                                <button
                                  onClick={() => handleDeleteTarget(item)}
                                  className="p-1.5 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                                  title={`Remove ${periodInfo.periodLabel.toLowerCase()} target`}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      </main>

      {/* Set / Edit Target Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 space-y-5 shadow-2xl border border-slate-100">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <div className="w-9 h-9 rounded-md bg-orange-100 text-orange-700 flex items-center justify-center font-bold">
                  <Target className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-base">
                    {targetForm.applyToAll
                      ? `Set ${modalPeriodInfo.periodLabel} Target for All Sales Persons`
                      : modalMode === "EDIT"
                        ? `Edit ${modalPeriodInfo.periodLabel} Target for ${selectedUser?.name}`
                        : `Set ${modalPeriodInfo.periodLabel} Target`}
                  </h3>
                  <p className="text-xs text-slate-400">
                    Period:{" "}
                    <strong className="text-slate-700">
                      {modalPeriodInfo.displayLabel}
                    </strong>
                  </p>
                </div>
              </div>

              <button
                onClick={() => setShowModal(false)}
                className="p-2 rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveTarget} className="space-y-4">
              {/* Target Period Selector */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 block">
                  Target Period
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: "DAILY", label: "Daily" },
                    { id: "WEEKLY", label: "Weekly" },
                    { id: "MONTHLY", label: "Monthly" },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() =>
                        setTargetForm((prev) => ({
                          ...prev,
                          periodType: opt.id,
                        }))
                      }
                      className={`py-2 px-3 rounded-xl text-xs font-bold border transition-all ${
                        targetForm.periodType === opt.id
                          ? "bg-[#F95721] text-white border-[#F95721] shadow-xs"
                          : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Apply to All Sales Persons Toggle / Representative Select */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 block">
                  Assign To
                </label>
                <div className="grid grid-cols-2 gap-2 mb-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedUser(null);
                      setTargetForm((prev) => ({
                        ...prev,
                        applyToAll: true,
                        userId: "ALL",
                      }));
                    }}
                    className={`py-2 px-3 rounded-xl text-xs font-bold border transition-all flex items-center justify-center gap-1.5 ${
                      targetForm.applyToAll
                        ? "bg-slate-900 text-white border-slate-900"
                        : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                    }`}
                  >
                    <Users className="w-3.5 h-3.5" />
                    All Sales Persons ({usersList.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const fallbackUser = selectedUser || usersList[0] || null;
                      setSelectedUser(fallbackUser);
                      setTargetForm((prev) => ({
                        ...prev,
                        applyToAll: false,
                        userId: fallbackUser?._id || "",
                      }));
                    }}
                    className={`py-2 px-3 rounded-xl text-xs font-bold border transition-all ${
                      !targetForm.applyToAll
                        ? "bg-slate-900 text-white border-slate-900"
                        : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                    }`}
                  >
                    Specific Sales Person
                  </button>
                </div>

                {!targetForm.applyToAll && (
                  <select
                    value={targetForm.userId}
                    onChange={(e) => {
                      const u = usersList.find(
                        (usr) => usr._id === e.target.value,
                      );
                      setSelectedUser(u);
                      setTargetForm((prev) => ({
                        ...prev,
                        userId: e.target.value,
                      }));
                    }}
                    required
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-800 focus:outline-none focus:border-[#F95721] focus:bg-white"
                  >
                    <option value="">-- Select Sales Representative --</option>
                    {usersList.map((usr) => (
                      <option key={usr._id} value={usr._id}>
                        {usr.name} ({usr.email})
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {/* Target Revenue Amount */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 block">
                  {modalPeriodInfo.periodLabel} Target Amount (₹{" "}
                  {modalPeriodInfo.unitSuffix})
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-sm">
                    ₹
                  </span>
                  <input
                    type="number"
                    min="0"
                    step="500"
                    required
                    value={targetForm.targetAmount}
                    onChange={(e) =>
                      setTargetForm((prev) => ({
                        ...prev,
                        targetAmount: e.target.value,
                      }))
                    }
                    className="w-full pl-8 pr-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-sm font-black text-slate-900 focus:outline-none focus:border-[#F95721] focus:bg-white"
                    placeholder="10000"
                  />
                </div>

                <div className="flex items-center gap-1.5 flex-wrap pt-1">
                  <span className="text-[10px] text-slate-400 font-bold uppercase mr-1">
                    Quick Target:
                  </span>
                  {(targetForm.periodType === "MONTHLY"
                    ? [50000, 100000, 250000, 500000, 1000000]
                    : targetForm.periodType === "WEEKLY"
                      ? [25000, 50000, 75000, 100000, 150000]
                      : [5000, 10000, 25000, 50000, 100000]
                  ).map((amt) => (
                    <button
                      type="button"
                      key={amt}
                      onClick={() =>
                        setTargetForm((prev) => ({
                          ...prev,
                          targetAmount: amt,
                        }))
                      }
                      className={`px-2 py-0.5 rounded-lg text-[10px] font-bold border transition-colors ${
                        Number(targetForm.targetAmount) === amt
                          ? "bg-[#F95721] text-white border-[#F95721]"
                          : "bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200"
                      }`}
                    >
                      ₹{amt.toLocaleString("en-IN")}
                    </button>
                  ))}
                </div>

                {targetForm.periodType === "WEEKLY" &&
                  Number(targetForm.targetAmount) > 0 && (
                    <div className="mt-2 px-3 py-2 rounded-xl bg-orange-50/70 border border-orange-200/80 text-[11px] font-semibold text-orange-900 flex items-center justify-between gap-2">
                      <span>Auto-sets Daily &amp; Monthly:</span>
                      <span className="font-black">
                        ₹
                        {Math.round(
                          Number(targetForm.targetAmount) / 7,
                        ).toLocaleString("en-IN")}
                        /day · ₹
                        {Math.round(
                          (Number(targetForm.targetAmount) / 7) *
                            new Date(
                              Number(selectedDate.split("-")[0]),
                              Number(selectedDate.split("-")[1]),
                              0,
                            ).getDate(),
                        ).toLocaleString("en-IN")}
                        /month
                      </span>
                    </div>
                  )}
              </div>

              {/* Incentive Amount on Target Achievement */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 block">
                  Incentive Amount After Achieving Target (₹)
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-amber-500 font-bold text-sm">
                    ₹
                  </span>
                  <input
                    type="number"
                    min="0"
                    step="100"
                    required
                    value={targetForm.incentiveAmount}
                    onChange={(e) =>
                      setTargetForm((prev) => ({
                        ...prev,
                        incentiveAmount: e.target.value,
                      }))
                    }
                    className="w-full pl-8 pr-3 py-2 rounded-xl bg-amber-50/40 border border-amber-200 text-sm font-black text-slate-900 focus:outline-none focus:border-[#F95721] focus:bg-white"
                    placeholder="1000"
                  />
                </div>

                <div className="flex items-center gap-1.5 flex-wrap pt-1">
                  <span className="text-[10px] text-slate-400 font-bold uppercase mr-1">
                    Quick Incentive:
                  </span>
                  {[500, 1000, 2000, 5000, 10000].map((inc) => (
                    <button
                      type="button"
                      key={inc}
                      onClick={() =>
                        setTargetForm((prev) => ({
                          ...prev,
                          incentiveAmount: inc,
                        }))
                      }
                      className={`px-2 py-0.5 rounded-lg text-[10px] font-bold border transition-colors ${
                        Number(targetForm.incentiveAmount) === inc
                          ? "bg-amber-500 text-white border-amber-500"
                          : "bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200"
                      }`}
                    >
                      ₹{inc.toLocaleString("en-IN")}
                    </button>
                  ))}
                </div>
              </div>

              {/* Notes / Remarks */}
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700 block">
                  Remarks (Optional)
                </label>
                <textarea
                  rows={2}
                  value={targetForm.notes}
                  onChange={(e) =>
                    setTargetForm((prev) => ({
                      ...prev,
                      notes: e.target.value,
                    }))
                  }
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium text-slate-800 focus:outline-none focus:border-[#F95721] focus:bg-white"
                  placeholder="e.g., Focus on catalog renewals and high-value orders..."
                />
              </div>

              {/* Modal Action Buttons */}
              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-all"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl bg-[#F95721] hover:bg-[#e84915] text-white text-xs font-bold shadow-md shadow-orange-500/20 transition-all flex items-center gap-1.5"
                >
                  {saving ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      Saving...
                    </>
                  ) : (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      {targetForm.applyToAll
                        ? `Save for All (${usersList.length})`
                        : `Save ${modalPeriodInfo.periodLabel} Target`}
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
