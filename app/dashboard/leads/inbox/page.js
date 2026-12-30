"use client";
/* eslint-disable @next/next/no-img-element */

import React, { useState, useEffect, useCallback, useMemo } from "react";
import Link from "next/link";
import Sidebar from "@/app/components/sidebar";
import Navbar from "@/app/components/navbar";
import { api } from "@/lib/api";

export default function LeadInboxPage() {
  const [leads, setLeads] = useState([]);
  const [areas, setAreas] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeTab, setActiveTab] = useState("ALL"); // ALL, DATA_OPERATOR, TODAY
  const [selectedArea, setSelectedArea] = useState("ALL");
  const [selectedZone, setSelectedZone] = useState("ALL");

  const [processingId, setProcessingId] = useState(null);
  const [acceptedLead, setAcceptedLead] = useState(null);
  const [previewPhoto, setPreviewPhoto] = useState(null);
  const [toast, setToast] = useState({ show: false, message: "", type: "success" });

  const showToast = (message, type = "success") => {
    setToast({ show: true, message, type });
    setTimeout(() => {
      setToast({ show: false, message: "", type: "success" });
    }, 4000);
  };

  const loadInboxData = useCallback(async () => {
    try {
      const [res, areasRes] = await Promise.all([
        api.get("/leads?acceptanceStatus=PENDING&limit=100&sortBy=createdAt&sortOrder=desc"),
        api.get("/areas").catch(() => null),
      ]);

      const raw = res?.data;
      const list = Array.isArray(raw) ? raw : raw?.leads || raw?.data || [];
      setLeads(list);

      if (areasRes?.data) {
        const areaList = Array.isArray(areasRes.data) ? areasRes.data : areasRes.data.areas || [];
        setAreas(areaList);
      }

      if (typeof window !== "undefined") {
        setTimeout(() => {
          window.dispatchEvent(
            new CustomEvent("refresh-inbox-count", { detail: { count: list.length } }),
          );
        }, 0);
      }
    } catch (err) {
      console.error("Failed to load lead inbox:", err);
      showToast("Could not load incoming leads.", "error");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadInboxData();
  }, [loadInboxData]);

  const handleAcceptLead = async (lead) => {
    if (!lead || processingId) return;
    setProcessingId(lead._id);

    try {
      await api.post(`/leads/${lead._id}/accept`, {});

      setLeads((prev) => prev.filter((item) => item._id !== lead._id));
      if (typeof window !== "undefined") {
        setTimeout(() => {
          window.dispatchEvent(
            new CustomEvent("refresh-inbox-count", {
              detail: { count: Math.max(0, leads.length - 1) },
            }),
          );
          window.dispatchEvent(
            new CustomEvent("lead-accepted", { detail: { leadId: lead._id } }),
          );
        }, 0);
      }
      setAcceptedLead(lead);
      showToast(`Accepted "${lead.businessName || lead.contactName || "Lead"}".`, "success");
    } catch (err) {
      console.error("Failed to accept lead:", err);
      const msg = err?.response?.data?.message || err?.message || "Failed to accept lead";
      showToast(msg, "error");
    } finally {
      setProcessingId(null);
    }
  };

  const getLeadTerritory = useCallback((lead) => {
    if (!lead) return { area: "", zone: "", display: "Area not set" };
    const areaName = (typeof lead.areaId === "object" ? lead.areaId?.name : lead.area) || "";
    const rawZone = (lead.zone || "").trim();

    if (rawZone && rawZone.includes("/")) {
      const [inferredArea, inferredZone] = rawZone.split("/").map((s) => s.trim());
      const finalArea = areaName || inferredArea;
      return {
        area: finalArea,
        zone: inferredZone,
        display: finalArea ? `${finalArea} / ${inferredZone}` : inferredZone,
      };
    }

    if (areaName && rawZone) return { area: areaName, zone: rawZone, display: `${areaName} / ${rawZone}` };
    if (rawZone) return { area: "", zone: rawZone, display: rawZone };
    if (areaName) return { area: areaName, zone: "", display: areaName };
    return { area: "", zone: "", display: "Area not set" };
  }, []);

  const areaCounts = useMemo(() => {
    const counts = {};
    leads.forEach((l) => {
      const terr = getLeadTerritory(l);
      if (terr.area) {
        const key = terr.area.toLowerCase();
        counts[key] = (counts[key] || 0) + 1;
      }
    });
    return counts;
  }, [leads, getLeadTerritory]);

  const availableAreas = useMemo(() => {
    const areaMap = new Map();
    areas.forEach((a) => {
      if (a?.name) areaMap.set(a.name.trim().toLowerCase(), a.name.trim());
    });
    leads.forEach((l) => {
      const terr = getLeadTerritory(l);
      if (terr.area) areaMap.set(terr.area.toLowerCase(), terr.area);
    });
    return Array.from(areaMap.values()).sort((a, b) => a.localeCompare(b));
  }, [areas, leads, getLeadTerritory]);

  const zoneCounts = useMemo(() => {
    const counts = {};
    leads.forEach((l) => {
      const terr = getLeadTerritory(l);
      if (terr.zone) {
        const key = terr.zone.toLowerCase();
        counts[key] = (counts[key] || 0) + 1;
      }
    });
    return counts;
  }, [leads, getLeadTerritory]);

  const availableZones = useMemo(() => {
    const zoneMap = new Map();
    if (selectedArea === "ALL") {
      areas.forEach((a) => {
        if (Array.isArray(a.zones)) {
          a.zones.forEach((z) => {
            const zName = typeof z === "string" ? z : z?.name;
            if (zName) zoneMap.set(zName.trim().toLowerCase(), zName.trim());
          });
        }
      });
      leads.forEach((l) => {
        const terr = getLeadTerritory(l);
        if (terr.zone) zoneMap.set(terr.zone.toLowerCase(), terr.zone);
      });
    } else {
      const selAreaLower = selectedArea.toLowerCase();
      const matchedArea = areas.find((a) => a.name?.toLowerCase() === selAreaLower);
      if (matchedArea && Array.isArray(matchedArea.zones)) {
        matchedArea.zones.forEach((z) => {
          const zName = typeof z === "string" ? z : z?.name;
          if (zName) zoneMap.set(zName.trim().toLowerCase(), zName.trim());
        });
      }
      leads.forEach((l) => {
        const terr = getLeadTerritory(l);
        if (terr.area && terr.area.toLowerCase() === selAreaLower && terr.zone) {
          zoneMap.set(terr.zone.toLowerCase(), terr.zone);
        }
      });
    }
    return Array.from(zoneMap.values()).sort((a, b) => a.localeCompare(b));
  }, [areas, leads, selectedArea, getLeadTerritory]);

  const filteredLeads = useMemo(() => {
    const todayDate = new Date().toDateString();
    return leads.filter((lead) => {
      if (activeTab === "DATA_OPERATOR" && lead.source !== "DATA_OPERATOR") return false;
      if (activeTab === "TODAY" && new Date(lead.createdAt || 0).toDateString() !== todayDate) {
        return false;
      }

      const terr = getLeadTerritory(lead);

      if (selectedArea !== "ALL") {
        const selAreaLower = selectedArea.toLowerCase();
        const leadAreaLower = terr.area.toLowerCase();
        const leadZoneLower = (lead.zone || "").toLowerCase();
        const directMatch = leadAreaLower === selAreaLower;
        const zonePrefixMatch =
          leadZoneLower.startsWith(selAreaLower + "/") || leadZoneLower === selAreaLower;
        const matchedAreaObj = areas.find((a) => a.name?.toLowerCase() === selAreaLower);
        const inAreaZones = matchedAreaObj?.zones?.some((z) => {
          const zName = typeof z === "string" ? z : z?.name;
          return (
            zName &&
            (leadZoneLower === zName.toLowerCase() || leadZoneLower.includes(zName.toLowerCase()))
          );
        });
        if (!directMatch && !zonePrefixMatch && !inAreaZones) return false;
      }

      if (selectedZone !== "ALL") {
        const selZoneLower = selectedZone.toLowerCase();
        const leadZoneLower = (lead.zone || "").toLowerCase();
        const resolvedZoneLower = terr.zone.toLowerCase();
        const matchExact = leadZoneLower === selZoneLower || resolvedZoneLower === selZoneLower;
        const matchIncludes = leadZoneLower.includes(selZoneLower);
        const matchSlash =
          leadZoneLower.endsWith("/" + selZoneLower) ||
          leadZoneLower.startsWith(selZoneLower + "/");
        if (!matchExact && !matchIncludes && !matchSlash) return false;
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const fields = [
          lead.businessName,
          lead.contactName,
          lead.phone,
          lead.leadNumber,
          lead.zone,
          lead.areaId?.name,
          lead.area,
          terr.display,
          lead.businessCategory,
        ];
        if (!fields.some((f) => (f || "").toLowerCase().includes(q))) return false;
      }

      return true;
    });
  }, [leads, activeTab, selectedArea, selectedZone, searchQuery, areas, getLeadTerritory]);

  const hasActiveFilters =
    selectedArea !== "ALL" || selectedZone !== "ALL" || searchQuery.trim().length > 0;

  const handleResetFilters = () => {
    setSelectedArea("ALL");
    setSelectedZone("ALL");
    setSearchQuery("");
  };

  const dataOperatorCount = useMemo(
    () => leads.filter((l) => l.source === "DATA_OPERATOR").length,
    [leads],
  );

  const todayCount = useMemo(() => {
    const today = new Date().toDateString();
    return leads.filter((l) => new Date(l.createdAt || 0).toDateString() === today).length;
  }, [leads]);

  const btn = "px-3 py-1.5 rounded border text-sm cursor-pointer";
  const plain = `${btn} bg-white border-slate-300 hover:bg-slate-50`;
  const input = "border border-slate-300 rounded px-2 py-1.5 text-sm bg-white";

  return (
    <div className="flex bg-[#F8FAFC] min-h-screen text-slate-800 font-sans antialiased">
      {toast.show && (
        <div
          className={`fixed top-5 right-5 z-50 px-4 py-2.5 rounded-md border text-sm font-medium ${
            toast.type === "error"
              ? "bg-red-50 border-red-300 text-red-800"
              : "bg-emerald-50 border-emerald-300 text-emerald-800"
          }`}
        >
          {toast.message}
        </div>
      )}

      <Sidebar />

      <main className="flex-1 flex flex-col min-w-0 overflow-y-auto">
        <Navbar />

        <div className="p-4 lg:p-6 space-y-4 max-w-[1500px] mx-auto w-full">
          <div className="flex flex-wrap justify-between items-center gap-3">
            <div>
              <h1 className="text-2xl font-semibold text-slate-900">
                Lead Inbox {leads.length > 0 ? `(${leads.length})` : ""}
              </h1>
              <p className="text-sm text-slate-600">
                Review assigned leads and accept them into your active pipeline.
              </p>
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => {
                  setLoading(true);
                  loadInboxData();
                }}
                disabled={loading}
                className={plain}
              >
                {loading ? "Refreshing..." : "Refresh"}
              </button>
              <Link href="/dashboard/leads" className={`${btn} bg-slate-800 border-slate-800 text-white`}>
                My Leads
              </Link>
            </div>
          </div>

          {acceptedLead && (
            <div className="bg-emerald-50 border border-emerald-300 rounded-md px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-sm">
              <span className="text-emerald-900">
                <b>{acceptedLead.businessName || acceptedLead.contactName || acceptedLead.leadNumber}</b>{" "}
                moved to My Leads.
              </span>
              <div className="flex items-center gap-2">
                <Link
                  href={`/dashboard/leads/${acceptedLead._id}`}
                  className="px-3 py-1 rounded bg-emerald-700 text-white text-xs font-medium"
                >
                  Open lead
                </Link>
                <button
                  onClick={() => setAcceptedLead(null)}
                  className="text-xs text-emerald-800 underline cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            </div>
          )}

          <div className="bg-white border border-slate-300 rounded-md p-3 flex flex-wrap items-center gap-2">
            {[
              ["ALL", `All (${leads.length})`],
              ["DATA_OPERATOR", `Data Operator (${dataOperatorCount})`],
              ["TODAY", `Today (${todayCount})`],
            ].map(([id, label]) => (
              <button
                key={id}
                onClick={() => setActiveTab(id)}
                className={`${btn} ${
                  activeTab === id
                    ? "bg-slate-800 border-slate-800 text-white"
                    : "border-slate-300 bg-white"
                }`}
              >
                {label}
              </button>
            ))}

            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search name, phone, area or zone"
              className={`${input} flex-1 min-w-52`}
            />

            <select
              aria-label="Filter by area"
              value={selectedArea}
              onChange={(e) => {
                setSelectedArea(e.target.value);
                setSelectedZone("ALL");
              }}
              className={input}
            >
              <option value="ALL">All areas ({availableAreas.length})</option>
              {availableAreas.map((areaName) => {
                const cnt = areaCounts[areaName.toLowerCase()] || 0;
                return (
                  <option key={areaName} value={areaName}>
                    {areaName} {cnt > 0 ? `(${cnt})` : ""}
                  </option>
                );
              })}
            </select>

            <select
              aria-label="Filter by zone"
              value={selectedZone}
              onChange={(e) => setSelectedZone(e.target.value)}
              className={input}
            >
              <option value="ALL">
                {selectedArea === "ALL"
                  ? `All zones (${availableZones.length})`
                  : `All zones in ${selectedArea} (${availableZones.length})`}
              </option>
              {availableZones.map((zoneName) => {
                const cnt = zoneCounts[zoneName.toLowerCase()] || 0;
                return (
                  <option key={zoneName} value={zoneName}>
                    {zoneName} {cnt > 0 ? `(${cnt})` : ""}
                  </option>
                );
              })}
            </select>

            {hasActiveFilters && (
              <button onClick={handleResetFilters} className={plain}>
                Reset
              </button>
            )}
          </div>

          <p className="text-sm text-slate-600">
            Showing <b>{filteredLeads.length}</b> of {leads.length} incoming leads
          </p>

          {loading ? (
            <div className="bg-white border border-slate-300 rounded-md p-10 text-center text-sm text-slate-500">
              Loading incoming leads…
            </div>
          ) : filteredLeads.length === 0 ? (
            <div className="bg-white border border-slate-300 rounded-md p-10 text-center space-y-3">
              <p className="font-semibold text-slate-900">
                {hasActiveFilters ? "No leads match your filters." : "No pending leads in your inbox."}
              </p>
              {hasActiveFilters ? (
                <button onClick={handleResetFilters} className={plain}>
                  Reset filters
                </button>
              ) : (
                <Link href="/dashboard/leads" className={`${plain} inline-block`}>
                  Go to My Leads
                </Link>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredLeads.map((lead) => {
                const isOperating = processingId === lead._id;
                const photo =
                  lead.shopImageUrl ||
                  lead.documents?.find((d) => d.category === "PHOTO")?.fileUrl ||
                  "";
                const territory = getLeadTerritory(lead);
                const createdLabel = lead.createdAt
                  ? new Date(lead.createdAt).toLocaleString([], {
                      month: "short",
                      day: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    })
                  : "";

                return (
                  <div
                    key={lead._id}
                    className="bg-white border border-slate-300 rounded-md flex flex-col justify-between overflow-hidden"
                  >
                    <div>
                      <div className="px-3.5 py-2 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-xs text-slate-600">
                        <span>
                          <b className="font-mono text-slate-900">{lead.leadNumber || "NEW"}</b>
                          {createdLabel ? ` • ${createdLabel}` : ""}
                        </span>
                        <span className="flex items-center gap-1.5">
                          {lead.assignedById?.name &&
                          String(lead.assignedById?._id || lead.assignedById) !==
                            String(lead.createdById?._id || lead.createdById) ? (
                            <span className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 font-semibold">
                              From {lead.assignedById.name}
                            </span>
                          ) : (
                            <span>{lead.source === "DATA_OPERATOR" ? "Data Operator" : lead.source || "Assigned"}</span>
                          )}
                          {lead.priority === "URGENT" && (
                            <span className="px-1.5 py-0.5 rounded bg-red-100 text-red-800 font-semibold">
                              Urgent
                            </span>
                          )}
                        </span>
                      </div>

                      {photo && (
                        <button
                          type="button"
                          onClick={() => setPreviewPhoto(photo)}
                          className="block w-full h-40 bg-slate-100 overflow-hidden cursor-pointer border-b border-slate-200"
                        >
                          <img
                            src={photo}
                            alt={lead.businessName || "Shop"}
                            className="w-full h-full object-cover"
                          />
                        </button>
                      )}

                      <div className="p-3.5 space-y-2 text-sm">
                        <div>
                          <h2 className="font-semibold text-base text-slate-900">
                            {lead.businessName || "Unnamed Business"}
                          </h2>
                          <p className="text-xs text-slate-600">
                            {lead.contactName || "Owner / Manager"}
                            {lead.subCategory ? ` • ${lead.subCategory}` : ""}
                          </p>
                        </div>

                        <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50 p-2 rounded border border-slate-200">
                          <div>
                            <span className="text-slate-500 block">Category</span>
                            <span className="font-medium text-slate-800 truncate block">
                              {lead.businessCategory || "General"}
                            </span>
                          </div>
                          <div>
                            <span className="text-slate-500 block">Area / Zone</span>
                            <button
                              type="button"
                              onClick={() => {
                                if (territory.area) {
                                  setSelectedArea(territory.area);
                                  if (territory.zone) setSelectedZone(territory.zone);
                                } else if (territory.zone) {
                                  setSelectedZone(territory.zone);
                                }
                              }}
                              className="font-medium text-blue-700 hover:underline truncate block text-left w-full cursor-pointer"
                            >
                              {territory.display}
                            </button>
                          </div>
                        </div>

                        {lead.notes && (
                          <div className="bg-amber-50 border border-amber-200 rounded p-2 text-xs text-amber-950">
                            <span className="font-semibold block text-amber-800">Note:</span>
                            <p className="line-clamp-2">{lead.notes}</p>
                          </div>
                        )}

                        {lead.phone && (
                          <a
                            href={`tel:${lead.phone}`}
                            className="block text-xs font-medium text-blue-700 hover:underline"
                          >
                            {lead.phone}
                          </a>
                        )}
                      </div>
                    </div>

                    <div className="p-3.5 pt-0">
                      <button
                        onClick={() => handleAcceptLead(lead)}
                        disabled={isOperating}
                        className="w-full py-2 px-3 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium cursor-pointer disabled:opacity-50"
                      >
                        {isOperating ? "Accepting..." : "Accept lead"}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </main>

      {previewPhoto && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
          onClick={() => setPreviewPhoto(null)}
        >
          <div
            className="relative max-w-4xl max-h-[90vh] bg-white rounded-md p-2"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() => setPreviewPhoto(null)}
              className="absolute top-3 right-3 px-2.5 py-1 rounded bg-slate-900 text-white text-xs cursor-pointer"
            >
              Close
            </button>
            <img
              src={previewPhoto}
              alt="Shop preview"
              className="w-full h-auto max-h-[82vh] object-contain"
            />
          </div>
        </div>
      )}
    </div>
  );
}
