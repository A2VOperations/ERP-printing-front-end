"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";
import Image from "next/image";
import { api } from "@/lib/api";
import { normalizeRole } from "@/lib/rbacGuard";
import { getNavSections, isRouteActive } from "@/lib/navigationConfig";

export default function Sidebar({ isMobileOpen = false, onCloseMobile = null } = {}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [inboxCount, setInboxCount] = useState(0);

  const [userRole] = useState(() => {
    if (typeof window === "undefined") return "sales";
    let r = localStorage.getItem("userRole");
    if (!r) {
      try {
        const u = JSON.parse(localStorage.getItem("user") || "{}");
        r = u.roleSlug || u.role || "";
      } catch {}
    }
    if (!r) {
      if (pathname?.startsWith("/dashboard/data-operator")) r = "data_operator";
      else if (pathname?.startsWith("/dashboard/admin")) r = "admin";
      else if (pathname?.startsWith("/dashboard/manager")) r = "manager";
      else r = "sales";
    }
    return r.toLowerCase();
  });

  const isSalesPerson = normalizeRole(userRole) === "sales";
  const currentFilter = searchParams?.get("filter") || "";
  const currentView = searchParams?.get("view") || "";

  const [collapsed, setCollapsed] = useState(() =>
    typeof window !== "undefined"
      ? localStorage.getItem("sidebar_collapsed") === "true"
      : false,
  );

  const toggleCollapsed = useCallback(() => {
    setCollapsed((prev) => {
      const next = !prev;
      if (typeof window !== "undefined") {
        localStorage.setItem("sidebar_collapsed", String(next));
      }
      return next;
    });
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    window.addEventListener("toggle-sidebar", toggleCollapsed);
    return () => window.removeEventListener("toggle-sidebar", toggleCollapsed);
  }, [toggleCollapsed]);

  const hasFetchedInboxRef = useRef(false);

  useEffect(() => {
    let isMounted = true;
    const fetchPendingInbox = async () => {
      try {
        const token =
          typeof window !== "undefined"
            ? localStorage.getItem("token") || localStorage.getItem("auth_token")
            : null;
        if (!token || !isSalesPerson) return;

        const res = await api.get("/leads?acceptanceStatus=PENDING&limit=1", { silent: true });
        if (!isMounted) return;
        if (res?.data?.pagination) {
          setInboxCount(res.data.pagination.totalRecords || 0);
        } else if (Array.isArray(res?.data)) {
          setInboxCount(res.data.length);
        }
      } catch {}
    };

    if (!hasFetchedInboxRef.current && isSalesPerson) {
      hasFetchedInboxRef.current = true;
      fetchPendingInbox();
    }

    const handleRefresh = (e) => {
      setTimeout(() => {
        if (!isMounted) return;
        if (!isSalesPerson) {
          setInboxCount(0);
          return;
        }
        if (e?.detail?.count !== undefined) {
          setInboxCount(Number(e.detail.count) || 0);
        }
      }, 0);
    };

    window.addEventListener("refresh-inbox-count", handleRefresh);
    window.addEventListener("lead-assigned", handleRefresh);

    return () => {
      isMounted = false;
      window.removeEventListener("refresh-inbox-count", handleRefresh);
      window.removeEventListener("lead-assigned", handleRefresh);
    };
  }, [isSalesPerson]);

  const navSections = getNavSections(userRole);

  const renderNavSections = (isCompact, onItemClick) => (
    <div className="flex-1 py-4 space-y-5 overflow-y-auto">
      {navSections.map((section, sIdx) => (
        <div key={section.title || `sec-${sIdx}`} className="space-y-1">
          {isCompact ? (
            <div className="h-px bg-slate-800 my-2 mx-2" />
          ) : (
            section.title && (
              <span className="px-3 text-xs font-semibold uppercase tracking-wider text-slate-500 block mb-1.5 truncate">
                {section.title}
              </span>
            )
          )}
          {section.items.map((item) => {
            const Icon = item.icon;
            const isActive = isRouteActive(item, pathname, currentView, currentFilter);
            const showInboxBadge =
              item.href === "/dashboard/leads/inbox" && isSalesPerson && inboxCount > 0;

            return (
              <Link
                key={item.name + item.href}
                href={item.href}
                title={isCompact ? item.name : undefined}
                onClick={onItemClick}
                className={`relative group flex items-center text-sm font-medium transition-colors ${
                  isCompact
                    ? "justify-center p-2.5 mx-1.5 rounded-md"
                    : "gap-3 px-3 py-2 mx-2 rounded-md"
                } ${
                  isActive
                    ? "bg-[#F95721] text-white"
                    : "text-slate-400 hover:text-slate-100 hover:bg-slate-800"
                }`}
              >
                <Icon
                  className={`w-5 h-5 shrink-0 ${
                    isActive ? "text-white" : "text-slate-400 group-hover:text-slate-100"
                  }`}
                />
                {!isCompact && <span className="truncate">{item.name}</span>}

                {!isCompact && showInboxBadge && (
                  <span
                    className="ml-auto bg-red-600 text-white font-semibold text-xs px-2 py-0.5 rounded-full"
                    title={`${inboxCount} lead${inboxCount > 1 ? "s" : ""} assigned to you`}
                  >
                    {inboxCount}
                  </span>
                )}

                {isCompact && showInboxBadge && (
                  <span className="absolute top-1 right-1 w-2.5 h-2.5 bg-red-600 rounded-full" />
                )}

                {isCompact && (
                  <div className="absolute left-full ml-2 px-2.5 py-1 bg-slate-900 text-white text-xs font-medium rounded-md border border-slate-700 whitespace-nowrap opacity-0 pointer-events-none group-hover:opacity-100 transition-opacity z-50 flex items-center gap-2">
                    <span>{item.name}</span>
                    {showInboxBadge && (
                      <span className="bg-red-600 text-white text-[10px] font-semibold px-1.5 py-0.5 rounded-full">
                        {inboxCount}
                      </span>
                    )}
                  </div>
                )}
              </Link>
            );
          })}
        </div>
      ))}
    </div>
  );

  return (
    <>
      {isMobileOpen && (
        <div
          onClick={() => onCloseMobile?.()}
          className="fixed inset-0 bg-black/60 z-50 flex justify-start md:hidden cursor-pointer"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-72 max-w-[85vw] bg-[#0F172A] text-slate-300 h-full flex flex-col border-r border-slate-800 cursor-default overflow-hidden select-none"
          >
            <div className="h-16 flex items-center justify-between border-b border-slate-800 px-4 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <Image
                  src="/logo/A2V  Groups Logo.png"
                  alt="A2V Prints logo"
                  width={44}
                  height={44}
                  style={{ width: "auto", height: "auto" }}
                  className="shrink-0"
                />
                <span className="font-semibold text-lg text-white truncate">A2V PRINTS</span>
              </div>
              <button
                type="button"
                onClick={() => onCloseMobile?.()}
                className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
                aria-label="Close navigation menu"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
            </div>
            {renderNavSections(false, () => onCloseMobile?.())}
          </div>
        </div>
      )}

      <aside
        className={`hidden md:flex flex-col shrink-0 bg-[#0F172A] text-slate-300 border-r border-slate-800 select-none transition-all duration-200 sticky top-0 h-screen z-20 ${
          collapsed ? "w-20" : "w-64"
        }`}
      >
        <div
          className={`h-16 flex items-center border-b border-slate-800 shrink-0 ${
            collapsed ? "px-0 justify-center" : "px-5 gap-3"
          }`}
        >
          <button
            type="button"
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            onClick={toggleCollapsed}
            className="flex items-center justify-center shrink-0 cursor-pointer"
          >
            <Image
              src="/logo/A2V  Groups Logo.png"
              alt="A2V Prints logo"
              width={48}
              height={48}
              style={{ width: "auto", height: "auto" }}
              className="shrink-0"
            />
          </button>
          {!collapsed && (
            <span className="font-semibold text-lg text-white truncate">A2V PRINTS</span>
          )}
        </div>

        {renderNavSections(collapsed)}

        <div className="p-3 border-t border-slate-800 shrink-0">
          <button
            type="button"
            onClick={toggleCollapsed}
            className={`w-full flex items-center ${
              collapsed ? "justify-center p-2" : "justify-between px-3 py-2"
            } rounded-md text-xs font-medium text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer`}
            title={collapsed ? "Expand Sidebar" : "Collapse Sidebar"}
            aria-label={collapsed ? "Expand Sidebar" : "Collapse Sidebar"}
          >
            {!collapsed && <span>Collapse Sidebar</span>}
            {collapsed ? (
              <ChevronRight className="w-4 h-4" />
            ) : (
              <ChevronLeft className="w-4 h-4" />
            )}
          </button>
        </div>
      </aside>
    </>
  );
}
