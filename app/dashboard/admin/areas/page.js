'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Sidebar from '@/app/components/sidebar';
import Navbar from '@/app/components/navbar';
import { api } from '@/lib/api';
import {
  MapPin,
  Plus,
  Search,
  Edit,
  Trash2,
  RefreshCw,
  X,
  Compass,
  CheckCircle2,
  Users,
  AlertCircle,
  Layers,
  Building2,
} from 'lucide-react';

const REP_BADGE_PALETTE = [
  { bg: 'bg-teal-50', text: 'text-teal-700', border: 'border-teal-200', avatar: 'bg-teal-600' },
  { bg: 'bg-indigo-50', text: 'text-indigo-700', border: 'border-indigo-200', avatar: 'bg-indigo-600' },
  { bg: 'bg-amber-50', text: 'text-amber-800', border: 'border-amber-200', avatar: 'bg-amber-500' },
  { bg: 'bg-rose-50', text: 'text-rose-700', border: 'border-rose-200', avatar: 'bg-rose-600' },
  { bg: 'bg-sky-50', text: 'text-sky-700', border: 'border-sky-200', avatar: 'bg-sky-600' },
  { bg: 'bg-violet-50', text: 'text-violet-700', border: 'border-violet-200', avatar: 'bg-violet-600' },
];

function getRepBadgeStyle(name = '') {
  const key = name.trim().toLowerCase();
  if (!key) return null;
  let hash = 0;
  for (let i = 0; i < key.length; i++) {
    hash = (hash * 31 + key.charCodeAt(i)) % REP_BADGE_PALETTE.length;
  }
  return REP_BADGE_PALETTE[hash];
}

function formatZoneLabel(zoneName = '', areaName = '') {
  const raw = zoneName.trim();
  const prefix = `${areaName.trim().toLowerCase()}/`;
  const stripped = raw.toLowerCase().startsWith(prefix) ? raw.slice(prefix.length) : raw;
  return stripped
    .split(' ')
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(' ');
}

export default function AreasTerritoriesPage() {
  const router = useRouter();
  const [areas, setAreas] = useState([]);
  const [assignableUsers, setAssignableUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedRepFilter, setSelectedRepFilter] = useState('ALL');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);

  // Form State
  const [newArea, setNewArea] = useState({
    name: '',
    code: '',
    city: 'Delhi NCR',
    state: 'Delhi',
    managerId: '',
    zones: [],
  });
  const [isCodeManual, setIsCodeManual] = useState(false);

  const [createZoneInput, setCreateZoneInput] = useState('');
  const [createZoneRep, setCreateZoneRep] = useState('');

  const [selectedArea, setSelectedArea] = useState(null);
  const [editZoneInput, setEditZoneInput] = useState('');
  const [editZoneRep, setEditZoneRep] = useState('');

  // Quick inline zone add state
  const [quickZoneAreaId, setQuickZoneAreaId] = useState(null);
  const [quickZoneName, setQuickZoneName] = useState('');
  const [quickZoneRep, setQuickZoneRep] = useState('');
  const [isSubmittingQuickZone, setIsSubmittingQuickZone] = useState(false);

  const fetchAreasData = async () => {
    try {
      setLoading(true);
      const [aRes, uRes] = await Promise.allSettled([
        api.get('/areas'),
        api.get('/users'),
      ]);

      if (aRes.status === 'fulfilled' && aRes.value?.data) {
        setAreas(aRes.value.data);
      }
      if (uRes.status === 'fulfilled' && uRes.value?.data) {
        const rawUsers = Array.isArray(uRes.value.data) ? uRes.value.data : [];
        setAssignableUsers(rawUsers.filter((u) => u.status !== 'INACTIVE' && u.isActive !== false));
      }
    } catch (err) {
      console.error('Failed to fetch areas:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let ignore = false;
    async function load() {
      try {
        const [aRes, uRes] = await Promise.allSettled([
          api.get('/areas'),
          api.get('/users'),
        ]);
        if (!ignore) {
          if (aRes.status === 'fulfilled' && aRes.value?.data) {
            setAreas(aRes.value.data);
          }
          if (uRes.status === 'fulfilled' && uRes.value?.data) {
            const rawUsers = Array.isArray(uRes.value.data) ? uRes.value.data : [];
            setAssignableUsers(rawUsers.filter((u) => u.status !== 'INACTIVE' && u.isActive !== false));
          }
        }
      } catch (err) {
        console.error('Failed to load initial areas:', err);
      } finally {
        if (!ignore) {
          setLoading(false);
        }
      }
    }
    load();
    return () => {
      ignore = true;
    };
  }, []);

  const handleApplyBurariBabaTemplate = () => {
    const tanyaUser = assignableUsers.find(
      (u) =>
        (u.name || '').toLowerCase().includes('tanya') ||
        (u.email || '').toLowerCase().includes('tanya')
    );
    setNewArea({
      name: 'Burari',
      code: 'BURA',
      city: 'Delhi NCR',
      state: 'Delhi',
      managerId: '',
      zones: [
        {
          name: 'Baba colony',
          code: 'BABA',
          assignedSalesId: tanyaUser?._id || null,
          assignedSalesUser: tanyaUser ? { name: tanyaUser.name, email: tanyaUser.email } : null,
        },
        {
          name: 'Sant nagar',
          code: 'SANT',
          assignedSalesId: null,
        },
      ],
    });
    setIsCodeManual(true);
  };

  const handleAddZoneToNew = () => {
    if (!createZoneInput.trim()) return;
    let repId = createZoneRep;
    if (!repId && createZoneInput.toLowerCase().includes('baba')) {
      const tanya = assignableUsers.find((u) => (u.name || '').toLowerCase().includes('tanya') || (u.email || '').toLowerCase().includes('tanya'));
      if (tanya) repId = tanya._id;
    }
    const repUser = assignableUsers.find((u) => u._id === repId);
    const newZoneItem = {
      name: createZoneInput.trim(),
      code: createZoneInput.trim().slice(0, 4).toUpperCase(),
      assignedSalesId: repId || null,
      assignedSalesUser: repUser ? { name: repUser.name, email: repUser.email } : null,
    };
    setNewArea((prev) => ({
      ...prev,
      zones: [...(prev.zones || []), newZoneItem],
    }));
    setCreateZoneInput('');
    setCreateZoneRep('');
  };

  const handleRemoveZoneFromNew = (index) => {
    setNewArea((prev) => ({
      ...prev,
      zones: prev.zones.filter((_, idx) => idx !== index),
    }));
  };

  const handleAddZoneToEdit = () => {
    if (!editZoneInput.trim() || !selectedArea) return;
    let repId = editZoneRep;
    if (!repId && editZoneInput.toLowerCase().includes('baba')) {
      const tanya = assignableUsers.find((u) => (u.name || '').toLowerCase().includes('tanya') || (u.email || '').toLowerCase().includes('tanya'));
      if (tanya) repId = tanya._id;
    }
    const repUser = assignableUsers.find((u) => u._id === repId);
    const newZoneItem = {
      name: editZoneInput.trim(),
      code: editZoneInput.trim().slice(0, 4).toUpperCase(),
      assignedSalesId: repId || null,
      assignedSalesUser: repUser ? { name: repUser.name, email: repUser.email } : null,
    };
    setSelectedArea((prev) => ({
      ...prev,
      zones: [...(prev.zones || []), newZoneItem],
    }));
    setEditZoneInput('');
    setEditZoneRep('');
  };

  const handleRemoveZoneFromEdit = (index) => {
    if (!selectedArea) return;
    setSelectedArea((prev) => ({
      ...prev,
      zones: (prev.zones || []).filter((_, idx) => idx !== index),
    }));
  };

  const handleCreateArea = async (e) => {
    e.preventDefault();
    const trimmedName = newArea.name.trim();
    if (trimmedName.length < 2) {
      alert('Area name must be at least 2 characters');
      return;
    }

    try {
      let code = (newArea.code || '').trim().toUpperCase();
      if (code.length < 2) {
        const cleanName = trimmedName.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
        code = (cleanName.slice(0, 4) || 'AR').padEnd(2, '0');
      }

      // Collect all zones plus any pending zone input
      const combinedZones = [...(newArea.zones || [])];
      if (createZoneInput.trim()) {
        combinedZones.push({
          name: createZoneInput.trim(),
          code: createZoneInput.trim().slice(0, 4).toUpperCase(),
          assignedSalesId: createZoneRep || null,
        });
      }

      const validZones = combinedZones
        .map((z) => ({
          name: (z.name || '').trim(),
          code: (z.code || '').trim() || (z.name || '').slice(0, 4).toUpperCase(),
          assignedSalesId:
            (typeof z.assignedSalesId === 'object' ? z.assignedSalesId?._id : z.assignedSalesId) || null,
        }))
        .filter((z) => z.name.length > 0);

      await api.post('/areas', {
        name: trimmedName,
        code,
        city: (newArea.city || 'Delhi NCR').trim(),
        state: (newArea.state || 'Delhi').trim(),
        managerId: newArea.managerId && newArea.managerId !== '' ? newArea.managerId : null,
        zones: validZones,
      });

      setShowCreateModal(false);
      setIsCodeManual(false);
      setNewArea({ name: '', code: '', city: 'Delhi NCR', state: 'Delhi', managerId: '', zones: [] });
      setCreateZoneInput('');
      setCreateZoneRep('');
      fetchAreasData();
    } catch (err) {
      alert(err.message || 'Failed to create area');
    }
  };

  const handleUpdateArea = async (e) => {
    e.preventDefault();
    if (!selectedArea) return;
    const trimmedName = (selectedArea.name || '').trim();
    if (trimmedName.length < 2) {
      alert('Area name must be at least 2 characters');
      return;
    }

    try {
      let code = selectedArea.code ? selectedArea.code.trim().toUpperCase() : undefined;
      if (code && code.length < 2) {
        code = code.padEnd(2, '0');
      }

      const combinedZones = [...(selectedArea.zones || [])];
      if (editZoneInput.trim()) {
        combinedZones.push({
          name: editZoneInput.trim(),
          code: editZoneInput.trim().slice(0, 4).toUpperCase(),
          assignedSalesId: editZoneRep || null,
        });
      }

      const validZones = combinedZones
        .map((z) => ({
          _id: z._id || undefined,
          name: (z.name || '').trim(),
          code: (z.code || '').trim() || (z.name || '').slice(0, 4).toUpperCase(),
          assignedSalesId:
            (typeof z.assignedSalesId === 'object' ? z.assignedSalesId?._id : z.assignedSalesId) || null,
        }))
        .filter((z) => z.name.length > 0);

      await api.patch(`/areas/${selectedArea._id}`, {
        name: trimmedName,
        code,
        city: (selectedArea.city || 'Delhi NCR').trim(),
        state: (selectedArea.state || 'Delhi').trim(),
        managerId: selectedArea.managerId && selectedArea.managerId !== '' ? selectedArea.managerId : null,
        zones: validZones,
      });

      setShowEditModal(false);
      setSelectedArea(null);
      setEditZoneInput('');
      setEditZoneRep('');
      fetchAreasData();
    } catch (err) {
      alert(err.message || 'Failed to update area');
    }
  };

  const handleQuickAddZone = async (areaId) => {
    if (!quickZoneName.trim()) return;
    try {
      setIsSubmittingQuickZone(true);
      await api.post(`/areas/${areaId}/zones`, {
        name: quickZoneName.trim(),
        code: quickZoneName.trim().slice(0, 4).toUpperCase(),
        assignedSalesId: quickZoneRep || null,
      });
      setQuickZoneAreaId(null);
      setQuickZoneName('');
      setQuickZoneRep('');
      fetchAreasData();
    } catch (err) {
      alert(err.message || 'Failed to add zone');
    } finally {
      setIsSubmittingQuickZone(false);
    }
  };

  const handleDeleteArea = async (id) => {
    if (!confirm('Are you sure you want to delete this territory?')) return;
    try {
      await api.delete(`/areas/${id}`);
      fetchAreasData();
    } catch (err) {
      alert(err.message || 'Failed to delete area');
    }
  };

  const resolveZoneRepName = (z) => {
    if (z?.assignedSalesId && typeof z.assignedSalesId === 'object' && z.assignedSalesId.name) {
      return z.assignedSalesId.name;
    }
    if (typeof z?.assignedSalesId === 'string') {
      const found = assignableUsers.find((u) => u._id === z.assignedSalesId);
      return found?.name || '';
    }
    return '';
  };

  // Summary metrics & rep distribution for filter chips
  const summaryStats = (() => {
    let totalZones = 0;
    let assignedZones = 0;
    const repCounts = {};
    areas.forEach((a) => {
      const zList = Array.isArray(a.zones) ? a.zones : [];
      totalZones += zList.length;
      zList.forEach((z) => {
        const rep = resolveZoneRepName(z);
        if (rep) {
          assignedZones += 1;
          repCounts[rep] = (repCounts[rep] || 0) + 1;
        }
      });
    });
    const unassignedZones = Math.max(0, totalZones - assignedZones);
    const coveragePct = totalZones > 0 ? Math.round((assignedZones / totalZones) * 100) : 0;
    const repEntries = Object.entries(repCounts).sort((a, b) => b[1] - a[1]);
    return { totalZones, assignedZones, unassignedZones, coveragePct, repEntries };
  })();

  const filteredAreas = areas.filter((a) => {
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      (a.name || '').toLowerCase().includes(q) ||
      (a.city || '').toLowerCase().includes(q) ||
      (a.code || '').toLowerCase().includes(q) ||
      (Array.isArray(a.zones) &&
        a.zones.some((z) => {
          const rep = resolveZoneRepName(z);
          return (
            (z.name || '').toLowerCase().includes(q) ||
            rep.toLowerCase().includes(q)
          );
        }));
    if (!matchesSearch) return false;
    if (selectedRepFilter === 'ALL') return true;
    const zList = Array.isArray(a.zones) ? a.zones : [];
    if (selectedRepFilter === 'UNASSIGNED') {
      return zList.some((z) => !resolveZoneRepName(z));
    }
    return zList.some((z) => resolveZoneRepName(z) === selectedRepFilter);
  });

  return (
    <div className="flex bg-[#F8FAFC] min-h-screen text-slate-800 font-sans antialiased">
      <Sidebar />

      <main className="flex-1 flex flex-col min-w-0">
        <Navbar />

        <div className="p-5 md:p-8 space-y-6 max-w-[1600px] mx-auto w-full">
          {/* Header Row */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="w-11 h-11 rounded-2xl bg-teal-600 text-white flex items-center justify-center shadow-md shadow-teal-600/20 shrink-0">
                <MapPin className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
                  Areas & Zones
                </h1>
                <p className="text-xs text-slate-500 mt-0.5 font-medium">
                  Manage areas, zones, and assigned sales reps
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                onClick={fetchAreasData}
                disabled={loading}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900 text-xs font-semibold shadow-2xs transition-colors cursor-pointer"
                title="Refresh territories"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-teal-600' : ''}`} />
                <span className="hidden sm:inline">Refresh</span>
              </button>

              <button
                onClick={() => {
                  setIsCodeManual(false);
                  setNewArea({ name: '', code: '', city: 'Delhi NCR', state: 'Delhi', managerId: '', zones: [] });
                  setCreateZoneInput('');
                  setCreateZoneRep('');
                  setShowCreateModal(true);
                }}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold shadow-sm shadow-teal-600/25 transition-all cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Add Area & Zones
              </button>
            </div>
          </div>

          {/* Summary KPI Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-2xs flex items-center gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-teal-50 text-teal-600 flex items-center justify-center shrink-0">
                <Building2 className="w-5 h-5" />
              </div>
              <div>
                <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">Total Areas</div>
                <div className="text-2xl font-black text-slate-900 leading-tight">{areas.length}</div>
              </div>
            </div>

            <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-2xs flex items-center gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                <Layers className="w-5 h-5" />
              </div>
              <div>
                <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">Total Zones</div>
                <div className="text-2xl font-black text-slate-900 leading-tight">{summaryStats.totalZones}</div>
              </div>
            </div>

            <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-2xs flex items-center gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-5 h-5" />
              </div>
              <div>
                <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">Assigned Zones</div>
                <div className="flex items-baseline gap-1.5">
                  <span className="text-2xl font-black text-slate-900 leading-tight">{summaryStats.assignedZones}</span>
                  <span className="text-[11px] font-bold text-emerald-600">{summaryStats.coveragePct}%</span>
                </div>
              </div>
            </div>

            <div className={`rounded-2xl p-4 border shadow-2xs flex items-center gap-3.5 ${
              summaryStats.unassignedZones > 0
                ? 'bg-amber-50/60 border-amber-200'
                : 'bg-white border-slate-200/80'
            }`}>
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                summaryStats.unassignedZones > 0
                  ? 'bg-amber-100 text-amber-700'
                  : 'bg-slate-100 text-slate-500'
              }`}>
                <AlertCircle className="w-5 h-5" />
              </div>
              <div>
                <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">Unassigned</div>
                <div className="text-2xl font-black text-slate-900 leading-tight">{summaryStats.unassignedZones}</div>
              </div>
            </div>
          </div>

          {/* Search & Rep Filter Toolbar */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-white p-3.5 rounded-2xl border border-slate-200/80 shadow-2xs">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Search area, code, zone, city, or rep..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-8 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:bg-white focus:border-teal-500 transition-colors"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  aria-label="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mr-1 flex items-center gap-1">
                <Users className="w-3 h-3" /> Rep:
              </span>
              <button
                type="button"
                onClick={() => setSelectedRepFilter('ALL')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                  selectedRepFilter === 'ALL'
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                All ({summaryStats.totalZones})
              </button>
              {summaryStats.repEntries.map(([rep, count]) => {
                const style = getRepBadgeStyle(rep);
                const active = selectedRepFilter === rep;
                return (
                  <button
                    key={rep}
                    type="button"
                    onClick={() => setSelectedRepFilter(active ? 'ALL' : rep)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                      active
                        ? `${style.avatar} text-white border-transparent shadow-2xs`
                        : `${style.bg} ${style.text} ${style.border} hover:opacity-90`
                    }`}
                  >
                    <span>{rep}</span>
                    <span className={`text-[10px] px-1 rounded ${active ? 'bg-white/25' : 'bg-white/70'}`}>
                      {count}
                    </span>
                  </button>
                );
              })}
              {summaryStats.unassignedZones > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    setSelectedRepFilter(selectedRepFilter === 'UNASSIGNED' ? 'ALL' : 'UNASSIGNED')
                  }
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                    selectedRepFilter === 'UNASSIGNED'
                      ? 'bg-amber-600 text-white border-transparent'
                      : 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
                  }`}
                >
                  Unassigned ({summaryStats.unassignedZones})
                </button>
              )}
            </div>
          </div>

          {/* Territory Cards */}
          {loading && areas.length === 0 ? (
            <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-2xs animate-pulse space-y-4">
              <div className="h-12 bg-slate-100 rounded-xl w-1/3" />
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {Array.from({ length: 8 }).map((_, i) => (
                  <div key={i} className="h-14 bg-slate-100 rounded-xl" />
                ))}
              </div>
            </div>
          ) : filteredAreas.length > 0 ? (
            <div className="space-y-4">
              {filteredAreas.map((a) => {
                const allZones = Array.isArray(a.zones) ? a.zones : [];
                const visibleZones = allZones.filter((z) => {
                  const rep = resolveZoneRepName(z);
                  if (selectedRepFilter === 'UNASSIGNED') return !rep;
                  if (selectedRepFilter !== 'ALL') return rep === selectedRepFilter;
                  if (searchQuery.trim()) {
                    const q = searchQuery.trim().toLowerCase();
                    const areaMatches =
                      (a.name || '').toLowerCase().includes(q) ||
                      (a.code || '').toLowerCase().includes(q) ||
                      (a.city || '').toLowerCase().includes(q);
                    if (!areaMatches) {
                      return (
                        (z.name || '').toLowerCase().includes(q) ||
                        rep.toLowerCase().includes(q)
                      );
                    }
                  }
                  return true;
                });

                const managerObj =
                  a.managerId && typeof a.managerId === 'object' && a.managerId.name
                    ? a.managerId
                    : assignableUsers.find(
                        (u) =>
                          u._id === (typeof a.managerId === 'object' ? a.managerId?._id : a.managerId)
                      ) || null;

                return (
                  <div
                    key={a._id}
                    className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden"
                  >
                    {/* Card Header */}
                    <div className="px-5 py-4 bg-slate-50/60 border-b border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                      <div className="flex items-center gap-3.5 min-w-0">
                        <span className="w-11 h-11 rounded-xl bg-teal-600 text-white flex items-center justify-center font-black text-sm shadow-sm shadow-teal-600/20 shrink-0">
                          {(a.name || 'AR').slice(0, 2).toUpperCase()}
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h2 className="text-base font-bold text-slate-900 truncate">
                              {a.name}
                            </h2>
                            <span className="px-2 py-0.5 rounded-md bg-teal-50 border border-teal-200 text-teal-700 font-mono text-[10px] font-bold">
                              {a.code || 'TERR'}
                            </span>
                            <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-bold border border-emerald-200">
                              ACTIVE
                            </span>
                          </div>
                          <div className="flex items-center gap-2 text-xs text-slate-500 mt-0.5 flex-wrap">
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="w-3 h-3 text-slate-400" />
                              {a.city || 'Delhi'}, {a.state || 'Delhi'}
                            </span>
                            <span className="text-slate-300">•</span>
                            <span className="font-semibold text-slate-700">
                              {allZones.length} {allZones.length === 1 ? 'zone' : 'zones'}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-between lg:justify-end gap-3 flex-wrap">
                        {/* Area Manager Pill */}
                        {managerObj ? (
                          <div className="flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-white border border-slate-200/90 shadow-2xs">
                            <div className="w-7 h-7 rounded-full bg-slate-900 text-white font-bold text-[11px] flex items-center justify-center shrink-0">
                              {(managerObj.name || 'M').slice(0, 1).toUpperCase()}
                            </div>
                            <div className="leading-tight min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="text-xs font-bold text-slate-900 truncate">
                                  {managerObj.name}
                                </span>
                                <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-slate-100 text-slate-600 uppercase">
                                  {(managerObj.roleSlug || managerObj.role || 'Manager').replace(/_/g, ' ')}
                                </span>
                              </div>
                              <div className="text-[10px] text-slate-400 truncate max-w-[190px]">
                                {managerObj.email}
                              </div>
                            </div>
                          </div>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-500 bg-slate-100 px-3 py-1.5 rounded-xl border border-slate-200">
                            No manager assigned
                          </span>
                        )}

                        {/* Actions */}
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            onClick={() => {
                              setQuickZoneAreaId(quickZoneAreaId === a._id ? null : a._id);
                              setQuickZoneName('');
                              setQuickZoneRep('');
                            }}
                            className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold shadow-2xs transition-colors cursor-pointer"
                            title="Add a new zone to this area"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Add Zone</span>
                          </button>
                          <button
                            onClick={() => {
                              setSelectedArea({
                                ...a,
                                managerId:
                                  a.managerId?._id ||
                                  (typeof a.managerId === 'string' ? a.managerId : '') ||
                                  '',
                                zones: Array.isArray(a.zones) ? [...a.zones] : [],
                              });
                              setEditZoneInput('');
                              setEditZoneRep('');
                              setShowEditModal(true);
                            }}
                            className="p-2 rounded-xl bg-white border border-slate-200 hover:border-teal-300 hover:bg-teal-50 text-slate-600 hover:text-teal-700 transition-colors cursor-pointer"
                            title="Edit Area & Zones"
                          >
                            <Edit className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleDeleteArea(a._id)}
                            className="p-2 rounded-xl bg-white border border-rose-200 hover:bg-rose-50 text-rose-600 transition-colors cursor-pointer"
                            title="Delete Area"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Inline Quick Add Zone Bar */}
                    {quickZoneAreaId === a._id && (
                      <div className="px-5 py-3 bg-teal-50/60 border-b border-teal-100 flex flex-col sm:flex-row sm:items-center gap-2.5">
                        <input
                          type="text"
                          placeholder={`New zone in ${a.name} (e.g. Baba Colony)`}
                          value={quickZoneName}
                          onChange={(e) => {
                            const val = e.target.value;
                            setQuickZoneName(val);
                            if (val.toLowerCase().includes('baba') && !quickZoneRep) {
                              const tanya = assignableUsers.find(
                                (u) =>
                                  (u.name || '').toLowerCase().includes('tanya') ||
                                  (u.email || '').toLowerCase().includes('tanya')
                              );
                              if (tanya) setQuickZoneRep(tanya._id);
                            }
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleQuickAddZone(a._id);
                            }
                          }}
                          className="flex-1 px-3 py-2 text-xs rounded-xl border border-teal-300 bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                          autoFocus
                        />
                        <select
                          value={quickZoneRep}
                          onChange={(e) => setQuickZoneRep(e.target.value)}
                          className="sm:w-48 px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-teal-500"
                        >
                          <option value="">Assign Rep (Optional)</option>
                          {assignableUsers.map((u) => (
                            <option key={u._id} value={u._id}>
                              {u.name}
                            </option>
                          ))}
                        </select>
                        <div className="flex items-center gap-1.5">
                          <button
                            onClick={() => handleQuickAddZone(a._id)}
                            disabled={isSubmittingQuickZone || !quickZoneName.trim()}
                            className="px-4 py-2 text-xs bg-teal-600 text-white font-semibold rounded-xl hover:bg-teal-700 disabled:opacity-50 cursor-pointer"
                          >
                            {isSubmittingQuickZone ? 'Adding...' : 'Save Zone'}
                          </button>
                          <button
                            onClick={() => setQuickZoneAreaId(null)}
                            className="p-2 text-slate-500 hover:text-slate-800 hover:bg-white rounded-xl cursor-pointer"
                            aria-label="Cancel"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Zones Grid */}
                    <div className="p-5">
                      {visibleZones.length > 0 ? (
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5">
                          {visibleZones.map((z, zIdx) => {
                            const repName = resolveZoneRepName(z);
                            const repStyle = getRepBadgeStyle(repName);
                            const displayLabel = formatZoneLabel(z.name || '', a.name || '');
                            const fullPath = (z.name || '').toLowerCase().startsWith((a.name || '').toLowerCase() + '/')
                              ? (z.name || '').toLowerCase()
                              : `${(a.name || '').toLowerCase()}/${(z.name || '').toLowerCase()}`;

                            return (
                              <div
                                key={z._id || zIdx}
                                title={`${fullPath}${repName ? ` — Assigned to ${repName}` : ' — Unassigned'}`}
                                className="group flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl bg-slate-50/70 hover:bg-white border border-slate-200/80 hover:border-teal-300 hover:shadow-xs transition-all"
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  <Compass className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                                  <div className="min-w-0">
                                    <div className="text-xs font-bold text-slate-800 truncate">
                                      {displayLabel || z.name}
                                    </div>
                                    <div className="text-[10px] font-mono text-slate-400 truncate">
                                      {z.code || displayLabel.slice(0, 4).toUpperCase()}
                                    </div>
                                  </div>
                                </div>

                                {repName && repStyle ? (
                                  <span
                                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border shrink-0 ${repStyle.bg} ${repStyle.text} ${repStyle.border}`}
                                  >
                                    <span className={`w-3.5 h-3.5 rounded-full ${repStyle.avatar} text-white text-[8px] font-bold flex items-center justify-center`}>
                                      {repName.slice(0, 1).toUpperCase()}
                                    </span>
                                    <span>{repName}</span>
                                  </span>
                                ) : (
                                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 shrink-0">
                                    Unassigned
                                  </span>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        <div className="py-6 text-center text-xs text-slate-400">
                          {allZones.length === 0
                            ? 'No zones yet. Click "Add Zone" to add one.'
                            : 'No zones match the selected filter.'}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="bg-white rounded-2xl p-12 border border-slate-200/80 shadow-2xs text-center space-y-2">
              <MapPin className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="text-sm font-bold text-slate-700">No areas found</p>
              <p className="text-xs text-slate-400">
                Clear the search or click &quot;Add Area &amp; Zones&quot; to create one.
              </p>
            </div>
          )}
        </div>
      </main>

      {/* Create Area & Zones Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-3xl w-full max-w-lg p-6 space-y-4 shadow-2xl animate-scale-up max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-base font-bold text-slate-900">Add Area & Zones</h3>
                <p className="text-[11px] text-slate-500">Add an area and its zones</p>
              </div>
              <button onClick={() => setShowCreateModal(false)} className="text-slate-400 hover:text-slate-700 cursor-pointer">✕</button>
            </div>

            {/* Quick Template Preset for burari/baba colony */}
            <div className="p-3 bg-gradient-to-r from-teal-50 via-emerald-50 to-teal-50 rounded-2xl border border-teal-200/80 flex items-center justify-between gap-3 shadow-2xs">
              <div className="min-w-0">
                <div className="text-xs font-bold text-teal-900 flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                  <span>Preset: <strong className="font-mono text-teal-700">burari/baba colony</strong></span>
                </div>
                <p className="text-[10px] text-teal-700/90 mt-0.5 truncate">
                  Burari with Baba Colony assigned to Tanya
                </p>
              </div>
              <button
                type="button"
                onClick={handleApplyBurariBabaTemplate}
                className="px-3 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-[11px] shadow-xs cursor-pointer shrink-0 transition-transform active:scale-95"
              >
                Use Template
              </button>
            </div>

            <form onSubmit={handleCreateArea} className="space-y-4 text-xs">
              <div>
                <label className="text-slate-700 font-semibold block mb-1">Area / Territory Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Burari, burari/baba colony, Rohini"
                  value={newArea.name}
                  onChange={(e) => {
                    const name = e.target.value;
                    const autoCode = name
                      .replace(/[^A-Za-z0-9]/g, '')
                      .slice(0, 4)
                      .toUpperCase();
                    setNewArea((prev) => ({
                      ...prev,
                      name,
                      code: isCodeManual ? prev.code : autoCode,
                    }));
                  }}
                  className="w-full px-3.5 py-2 rounded-xl bg-slate-50 border border-slate-200 text-slate-800 focus:outline-none focus:border-teal-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-slate-700 font-semibold block mb-1">Territory Code *</label>
                  <input
                    type="text"
                    required
                    placeholder="BUR"
                    value={newArea.code}
                    onChange={(e) => {
                      setIsCodeManual(true);
                      setNewArea((prev) => ({ ...prev, code: e.target.value.toUpperCase() }));
                    }}
                    className="w-full px-3.5 py-2 rounded-xl bg-slate-50 border border-slate-200 text-slate-800 focus:outline-none focus:border-teal-500 font-mono"
                  />
                </div>
                <div>
                  <label className="text-slate-700 font-semibold block mb-1">City *</label>
                  <input
                    type="text"
                    required
                    value={newArea.city}
                    onChange={(e) => setNewArea((prev) => ({ ...prev, city: e.target.value }))}
                    className="w-full px-3.5 py-2 rounded-xl bg-slate-50 border border-slate-200 text-slate-800 focus:outline-none focus:border-teal-500"
                  />
                </div>
              </div>

              <div>
                <label className="text-slate-700 font-semibold block mb-1">State</label>
                <input
                  type="text"
                  value={newArea.state}
                  onChange={(e) => setNewArea({ ...newArea, state: e.target.value })}
                  placeholder="e.g. Delhi, Haryana, UP"
                  className="w-full px-3.5 py-2 rounded-xl bg-slate-50 border border-slate-200 text-slate-800 focus:outline-none focus:border-teal-500"
                />
              </div>

              <div>
                <label className="text-slate-700 font-semibold block mb-1">Area Manager (Optional)</label>
                <select
                  value={newArea.managerId}
                  onChange={(e) => setNewArea({ ...newArea, managerId: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl bg-slate-50 border border-slate-200 text-slate-800 focus:outline-none focus:border-teal-500"
                >
                  <option value="">-- Unassigned (None) --</option>
                  {assignableUsers.map((u) => (
                    <option key={u._id} value={u._id}>
                      {u.name} ({(u.roleSlug || u.role || 'sales').toUpperCase()}) - {u.email}
                    </option>
                  ))}
                </select>
              </div>

              {/* Zones Configuration Section */}
              <div className="pt-2 border-t border-slate-100 space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="text-slate-800 font-bold flex items-center gap-1.5">
                    <Compass className="w-4 h-4 text-teal-600" />
                    Zones
                  </label>
                  <span className="text-[10px] text-slate-400 font-medium">
                    {(newArea.zones || []).length} added
                  </span>
                </div>
                <p className="text-[11px] text-slate-500">
                  Operators pick from these zones when creating leads. Assign a sales rep to each zone if needed.
                </p>

                <div className="space-y-1">
                  <div className="flex gap-2">
                    <input
                      type="text"
                      placeholder="Enter zone name (e.g. Baba Colony, Sector 3)"
                      value={createZoneInput}
                      onChange={(e) => {
                        const val = e.target.value;
                        setCreateZoneInput(val);
                        if (val.toLowerCase().includes('baba') && !createZoneRep) {
                          const tanya = assignableUsers.find((u) => (u.name || '').toLowerCase().includes('tanya') || (u.email || '').toLowerCase().includes('tanya'));
                          if (tanya) setCreateZoneRep(tanya._id);
                        }
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddZoneToNew();
                        }
                      }}
                      className="flex-1 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-800 text-xs focus:outline-none focus:border-teal-500"
                    />
                    <select
                      value={createZoneRep}
                      onChange={(e) => setCreateZoneRep(e.target.value)}
                      className="w-36 px-2 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-800 text-[11px] focus:outline-none"
                    >
                      <option value="">Assign Rep</option>
                      {assignableUsers.map((u) => (
                        <option key={u._id} value={u._id}>
                          {u.name}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={handleAddZoneToNew}
                      className="px-3 py-1.5 rounded-xl bg-teal-600 text-white font-semibold hover:bg-teal-700 cursor-pointer"
                    >
                      Add
                    </button>
                  </div>
                  {createZoneInput.trim() && (
                    <div className="text-[10px] text-teal-700 font-mono pl-1">
                      Preview: {(newArea.name || 'burari').toLowerCase()}/{createZoneInput.trim().toLowerCase()}
                    </div>
                  )}
                </div>

                {/* List of Added Zones */}
                <div className="flex flex-wrap gap-2 pt-1 max-h-36 overflow-y-auto">
                  {(newArea.zones || []).length > 0 ? (
                    newArea.zones.map((z, idx) => {
                      const repUser = assignableUsers.find((u) => u._id === z.assignedSalesId);
                      const fullPath = (z.name || '').toLowerCase().startsWith((newArea.name || '').toLowerCase() + '/')
                        ? (z.name || '').toLowerCase()
                        : `${(newArea.name || 'burari').toLowerCase()}/${(z.name || '').toLowerCase()}`;
                      const isTanya = repUser?.name?.toLowerCase()?.includes('tanya') || fullPath.includes('baba colony');
                      return (
                        <span
                          key={idx}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border ${
                            isTanya
                              ? 'bg-teal-50 text-teal-900 border-teal-300 font-semibold shadow-2xs'
                              : 'bg-teal-50 text-teal-800 border-teal-200'
                          }`}
                        >
                          <CheckCircle2 className="w-3 h-3 text-teal-600" />
                          <span className="font-mono">{fullPath}</span>
                          {repUser && (
                            <span className={`text-[10px] px-1 py-0.2 rounded font-normal ${
                              isTanya ? 'bg-teal-600 text-white' : 'text-teal-600'
                            }`}>
                              ({repUser.name})
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => handleRemoveZoneFromNew(idx)}
                            className="text-teal-400 hover:text-rose-600 cursor-pointer ml-1"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      );
                    })
                  ) : (
                    <span className="text-[11px] text-slate-400 italic">
                      No zones added yet. Type a zone name and click Add.
                    </span>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 rounded-xl text-slate-500 hover:bg-slate-100 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold shadow-md shadow-teal-600/20 cursor-pointer"
                >
                  Save Area & Zones
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Area & Zones Modal */}
      {showEditModal && selectedArea && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-3xl w-full max-w-lg p-6 space-y-4 shadow-2xl animate-scale-up max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-base font-bold text-slate-900">Edit Area & Zones</h3>
                <p className="text-[11px] text-slate-500">Update area details and zones</p>
              </div>
              <button onClick={() => setShowEditModal(false)} className="text-slate-400 hover:text-slate-700 cursor-pointer">✕</button>
            </div>

            <form onSubmit={handleUpdateArea} className="space-y-4 text-xs">
              <div>
                <label className="text-slate-700 font-semibold block mb-1">Territory Name *</label>
                <input
                  type="text"
                  required
                  value={selectedArea.name}
                  onChange={(e) => setSelectedArea({ ...selectedArea, name: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl bg-slate-50 border border-slate-200 text-slate-800 focus:outline-none focus:border-teal-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-slate-700 font-semibold block mb-1">Territory Code *</label>
                  <input
                    type="text"
                    required
                    value={selectedArea.code || ''}
                    onChange={(e) => setSelectedArea({ ...selectedArea, code: e.target.value })}
                    className="w-full px-3.5 py-2 rounded-xl bg-slate-50 border border-slate-200 text-slate-800 focus:outline-none focus:border-teal-500 font-mono"
                  />
                </div>
                <div>
                  <label className="text-slate-700 font-semibold block mb-1">City *</label>
                  <input
                    type="text"
                    required
                    value={selectedArea.city || ''}
                    onChange={(e) => setSelectedArea({ ...selectedArea, city: e.target.value })}
                    className="w-full px-3.5 py-2 rounded-xl bg-slate-50 border border-slate-200 text-slate-800 focus:outline-none focus:border-teal-500"
                  />
                </div>
              </div>

              <div>
                <label className="text-slate-700 font-semibold block mb-1">State</label>
                <input
                  type="text"
                  value={selectedArea.state || ''}
                  onChange={(e) => setSelectedArea({ ...selectedArea, state: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl bg-slate-50 border border-slate-200 text-slate-800 focus:outline-none focus:border-teal-500"
                />
              </div>

              <div>
                <label className="text-slate-700 font-semibold block mb-1">
                  Assigned Sales Representative / Manager
                </label>
                <select
                  value={selectedArea.managerId || ''}
                  onChange={(e) => setSelectedArea({ ...selectedArea, managerId: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl bg-slate-50 border border-slate-200 text-slate-800 focus:outline-none focus:border-teal-500"
                >
                  <option value="">-- Unassigned (None) --</option>
                  {assignableUsers.map((u) => (
                    <option key={u._id} value={u._id}>
                      {u.name} ({(u.roleSlug || u.role || 'sales').toUpperCase()}) - {u.email}
                    </option>
                  ))}
                </select>
              </div>

              {/* Zones Configuration in Edit Modal */}
              <div className="pt-2 border-t border-slate-100 space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="text-slate-800 font-bold flex items-center gap-1.5">
                    <Compass className="w-4 h-4 text-teal-600" />
                    Manage Zones / Sub-Localities
                  </label>
                  <span className="text-[10px] text-slate-400 font-medium">
                    {(selectedArea.zones || []).length} zone(s)
                  </span>
                </div>

                <div className="space-y-1">
                  <div className="flex gap-2">
                    <input
                      type="text"
                      placeholder="Add new zone (e.g. Baba Colony)"
                      value={editZoneInput}
                      onChange={(e) => {
                        const val = e.target.value;
                        setEditZoneInput(val);
                        if (val.toLowerCase().includes('baba') && !editZoneRep) {
                          const tanya = assignableUsers.find((u) => (u.name || '').toLowerCase().includes('tanya') || (u.email || '').toLowerCase().includes('tanya'));
                          if (tanya) setEditZoneRep(tanya._id);
                        }
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddZoneToEdit();
                        }
                      }}
                      className="flex-1 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-800 text-xs focus:outline-none focus:border-teal-500"
                    />
                    <select
                      value={editZoneRep}
                      onChange={(e) => setEditZoneRep(e.target.value)}
                      className="w-36 px-2 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-800 text-[11px] focus:outline-none"
                    >
                      <option value="">Assign Rep</option>
                      {assignableUsers.map((u) => (
                        <option key={u._id} value={u._id}>
                          {u.name}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={handleAddZoneToEdit}
                      className="px-3 py-1.5 rounded-xl bg-teal-600 text-white font-semibold hover:bg-teal-700 cursor-pointer"
                    >
                      Add
                    </button>
                  </div>
                  {editZoneInput.trim() && (
                    <div className="text-[10px] text-teal-700 font-mono pl-1">
                      Preview: {(selectedArea.name || 'burari').toLowerCase()}/{editZoneInput.trim().toLowerCase()}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap gap-2 pt-1 max-h-36 overflow-y-auto">
                  {(selectedArea.zones || []).length > 0 ? (
                    selectedArea.zones.map((z, idx) => {
                      const repId = typeof z.assignedSalesId === 'object' ? z.assignedSalesId?._id : z.assignedSalesId;
                      const repUser = assignableUsers.find((u) => u._id === repId) || (typeof z.assignedSalesId === 'object' ? z.assignedSalesId : null);
                      const fullPath = (z.name || '').toLowerCase().startsWith((selectedArea.name || '').toLowerCase() + '/')
                        ? (z.name || '').toLowerCase()
                        : `${(selectedArea.name || 'burari').toLowerCase()}/${(z.name || '').toLowerCase()}`;
                      const isTanya = repUser?.name?.toLowerCase()?.includes('tanya') || fullPath.includes('baba colony');
                      return (
                        <span
                          key={z._id || idx}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border ${
                            isTanya
                              ? 'bg-teal-50 text-teal-900 border-teal-300 font-semibold shadow-2xs'
                              : 'bg-teal-50 text-teal-800 border-teal-200'
                          }`}
                        >
                          <Compass className="w-3 h-3 text-teal-600" />
                          <span className="font-mono">{fullPath}</span>
                          {repUser?.name && (
                            <span className={`text-[10px] px-1 py-0.2 rounded font-normal ${
                              isTanya ? 'bg-teal-600 text-white' : 'text-teal-600'
                            }`}>
                              ({repUser.name})
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => handleRemoveZoneFromEdit(idx)}
                            className="text-teal-400 hover:text-rose-600 cursor-pointer ml-1"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      );
                    })
                  ) : (
                    <span className="text-[11px] text-slate-400 italic">
                      No zones configured yet.
                    </span>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowEditModal(false)}
                  className="px-4 py-2 rounded-xl text-slate-500 hover:bg-slate-100 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold shadow-md shadow-teal-600/20 cursor-pointer"
                >
                  Update Area & Zones
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
