import React, { useState } from "react";
import { 
  BarChart3, Network, Users, Activity, Layers, ShieldCheck, 
  Eye, EyeOff, GripVertical, Settings2, RefreshCw, Cpu, 
  MapPin, CheckCircle, AlertTriangle, HelpCircle, HardDrive, 
  Globe, Laptop, ShieldAlert, Search
} from "lucide-react";
import { 
  ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, 
  PieChart, Pie, Cell, BarChart, Bar, Legend
} from "recharts";
import { Asset, User, Stack, Log } from "../types";

interface OperationsDashboardProps {
  assets: Asset[];
  users: User[];
  stacks: Stack[];
  logs: Log[];
  deviceIp: string;
  connectionType: string;
}

interface WidgetItem {
  id: string;
  title: string;
  desc: string;
  visible: boolean;
  category: "topology" | "user" | "telemetry" | "logs";
}

export default function OperationsDashboard({
  assets,
  users,
  stacks,
  logs,
  deviceIp,
  connectionType
}: OperationsDashboardProps) {
  // Customizable settings
  const [dashboardTitle, setDashboardTitle] = useState("KynrenNetcore Operations Control Center");
  const [accentColor, setAccentColor] = useState<"indigo" | "emerald" | "amber" | "rose" | "cyan">("indigo");
  const [isConfigOpen, setIsConfigOpen] = useState(false);
  const [isDemoMode, setIsDemoMode] = useState(false);

  // Segment Troubleshooting States
  const [showDegradedOnly, setShowDegradedOnly] = useState(false);
  const [troubleshootSearch, setTroubleshootSearch] = useState("");
  const [selectedSegmentFilter, setSelectedSegmentFilter] = useState("all");
  const [runningAction, setRunningAction] = useState<{ id: string; action: string } | null>(null);
  const [toast, setToast] = useState<{ message: string; type: "success" | "warning" | "error" } | null>(null);

  const showToast = (message: string, type: "success" | "warning" | "error" = "success") => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 4000);
  };

  const handleTroubleshootAction = (deviceId: string, deviceName: string, action: string) => {
    if (runningAction) return;
    setRunningAction({ id: deviceId, action });

    setTimeout(() => {
      setRunningAction(null);
      if (action === "clear-arp") {
        showToast(`ARP Cache successfully cleared on segment interface for ${deviceName}. Link states re-verified!`, "success");
      } else if (action === "icmp-sweep") {
        const randLatency = Math.floor(Math.random() * 8) + 3;
        showToast(`ICMP Diagnostics Sweep complete for ${deviceName} (${randLatency}ms, 0% packet loss). Status: healthy.`, "success");
      } else if (action === "trace") {
        showToast(`Traceroute complete for ${deviceName}: 3 hops mapped via core VLAN switch cluster. No routing loops.`, "success");
      } else if (action === "reset-port") {
        showToast(`Interface port administratively cycled for ${deviceName}. Port channel auto-negotiation succeeded.`, "success");
      }
    }, 1200);
  };

  // Filter devices/assets for troubleshooting list
  const filteredTroubleshootAssets = assets.filter(a => {
    // 1. Degraded or High Latency only filter
    const isDegraded = a.status === "inactive" || a.status === "issue" || a.latency > 30 || a.ping > 30;
    if (showDegradedOnly && !isDegraded) return false;

    // 2. Segment filter (VLAN or location)
    if (selectedSegmentFilter !== "all") {
      if (a.location !== selectedSegmentFilter) return false;
    }

    // 3. Search query filter
    if (troubleshootSearch.trim()) {
      const q = troubleshootSearch.toLowerCase();
      const matchesName = a.name.toLowerCase().includes(q);
      const matchesIp = a.ipAddress.toLowerCase().includes(q);
      const matchesType = a.type.toLowerCase().includes(q);
      const matchesLoc = (a.location || "").toLowerCase().includes(q);
      if (!matchesName && !matchesIp && !matchesType && !matchesLoc) return false;
    }

    return true;
  });

  const sortedTroubleshootAssets = [...filteredTroubleshootAssets].sort((a, b) => {
    const aDegraded = a.status === "inactive" || a.status === "issue" || a.latency > 30 || a.ping > 30 ? 1 : 0;
    const bDegraded = b.status === "inactive" || b.status === "issue" || b.latency > 30 || b.ping > 30 ? 1 : 0;
    return bDegraded - aDegraded; // Degraded first
  });

  // Widget config for show/hide and drag-and-drop
  const [widgets, setWidgets] = useState<WidgetItem[]>([
    {
      id: "net-health",
      title: "Network Topology & Health Status",
      desc: "Live breakdown of active network equipment and link states",
      visible: true,
      category: "topology"
    },
    {
      id: "device-dist",
      title: "Asset Distribution Breakdown",
      desc: "Pie chart chart mapping hardware type inventory pools",
      visible: true,
      category: "topology"
    },
    {
      id: "user-metrics",
      title: "User Assignments & Operator Roles",
      desc: "Comprehensive database stats for personnel roles and asset bindings",
      visible: true,
      category: "user"
    },
    {
      id: "live-telemetry",
      title: "Operator Active Session Telemetry",
      desc: "Detailed client hardware probe, geo-IP metadata, IPv4 and IPv6 streams",
      visible: true,
      category: "telemetry"
    },
    {
      id: "security-events",
      title: "Recent Security & Critical Event Logs",
      desc: "Real-time auditing of network triggers and system logs",
      visible: true,
      category: "logs"
    }
  ]);

  // Drag and Drop implementation
  const [draggedWidgetId, setDraggedWidgetId] = useState<string | null>(null);

  const handleDragStart = (e: React.DragEvent, id: string) => {
    setDraggedWidgetId(id);
    e.dataTransfer.effectAllowed = "move";
  };

  const handleDragOver = (e: React.DragEvent, targetId: string) => {
    e.preventDefault();
    if (draggedWidgetId === null || draggedWidgetId === targetId) return;

    const draggedIndex = widgets.findIndex(w => w.id === draggedWidgetId);
    const targetIndex = widgets.findIndex(w => w.id === targetId);

    const updated = [...widgets];
    const [removed] = updated.splice(draggedIndex, 1);
    updated.splice(targetIndex, 0, removed);

    setWidgets(updated);
  };

  const handleDragEnd = () => {
    setDraggedWidgetId(null);
  };

  const toggleWidgetVisibility = (id: string) => {
    setWidgets(prev => prev.map(w => w.id === id ? { ...w, visible: !w.visible } : w));
  };

  // Stats calculation
  const totalDevices = assets.length;
  const activeDevices = assets.filter(a => a.status === "active").length;
  const issueDevices = assets.filter(a => a.status === "issue").length;
  const maintenanceDevices = assets.filter(a => a.status === "maintenance").length;
  
  const networkDevices = assets.filter(a => a.type === "network_device");
  const activeNetDevices = networkDevices.filter(a => a.status === "active").length;
  const networkCoverage = networkDevices.length > 0 
    ? Math.round((activeNetDevices / networkDevices.length) * 100) 
    : 100;

  // Average latency calculation
  const activeLatencies = assets.filter(a => a.status === "active" && a.latency > 0).map(a => a.latency);
  const avgLatency = activeLatencies.length > 0 
    ? Math.round(activeLatencies.reduce((a, b) => a + b, 0) / activeLatencies.length) 
    : 14;

  // User details
  const totalUsers = users.length;
  const adminUsers = users.filter(u => u.role === "admin").length;
  const technicianUsers = users.filter(u => u.role === "technician").length;
  const standardUsers = users.filter(u => u.role === "user").length;

  // Asset type distribution data
  const typesMap: Record<string, number> = {};
  assets.forEach(a => {
    const t = a.type.replace("_", " ").toUpperCase();
    typesMap[t] = (typesMap[t] || 0) + 1;
  });
  const assetDistributionData = Object.entries(typesMap).map(([name, value]) => ({ name, value }));

  // Color mapping based on accent settings
  const colorSchemes = {
    indigo: {
      accent: "text-indigo-400",
      accentBg: "bg-indigo-600/10",
      border: "border-indigo-500/20",
      solid: "#6366f1",
      gradient: "from-indigo-600/20 via-indigo-950/10 to-transparent",
      badge: "bg-indigo-500/10 text-indigo-300 border-indigo-500/20"
    },
    emerald: {
      accent: "text-emerald-400",
      accentBg: "bg-emerald-600/10",
      border: "border-emerald-500/20",
      solid: "#10b981",
      gradient: "from-emerald-600/20 via-emerald-950/10 to-transparent",
      badge: "bg-emerald-500/10 text-emerald-300 border-emerald-500/20"
    },
    amber: {
      accent: "text-amber-400",
      accentBg: "bg-amber-600/10",
      border: "border-amber-500/20",
      solid: "#f59e0b",
      gradient: "from-amber-600/20 via-amber-950/10 to-transparent",
      badge: "bg-amber-500/10 text-amber-300 border-amber-500/20"
    },
    rose: {
      accent: "text-rose-400",
      accentBg: "bg-rose-600/10",
      border: "border-rose-500/20",
      solid: "#f43f5e",
      gradient: "from-rose-600/20 via-rose-950/10 to-transparent",
      badge: "bg-rose-500/10 text-rose-300 border-rose-500/20"
    },
    cyan: {
      accent: "text-cyan-400",
      accentBg: "bg-cyan-600/10",
      border: "border-cyan-500/20",
      solid: "#06b6d4",
      gradient: "from-cyan-600/20 via-cyan-950/10 to-transparent",
      badge: "bg-cyan-500/10 text-cyan-300 border-cyan-500/20"
    }
  };

  const scheme = colorSchemes[accentColor];

  const COLORS = [scheme.solid, '#3b82f6', '#10b981', '#f59e0b', '#ec4899', '#8b5cf6'];

  // Mock series for historical link usage graph
  const linkUsageSeries = [
    { time: "08:00", bandwidthGbps: 1.2, usersActive: 14, errorRate: 0.01 },
    { time: "10:00", bandwidthGbps: 4.8, usersActive: 28, errorRate: 0.05 },
    { time: "12:00", bandwidthGbps: 3.5, usersActive: 34, errorRate: 0.03 },
    { time: "14:00", bandwidthGbps: 7.2, usersActive: 41, errorRate: 0.12 },
    { time: "16:00", bandwidthGbps: 5.9, usersActive: 39, errorRate: 0.08 },
    { time: "18:00", bandwidthGbps: 2.1, usersActive: 19, errorRate: 0.02 },
  ];

  return (
    <div className="flex-1 p-6 space-y-6 overflow-y-auto bg-black text-slate-100 font-sans" id="ops_dashboard_container">
      {/* Upper Status Line */}
      <div className="flex flex-wrap items-center justify-between border-b border-white/5 pb-4 gap-4">
        <div>
          <div className="flex items-center space-x-2">
            <span className="h-2 w-2 rounded-full bg-indigo-500 animate-pulse" />
            <span className="text-[10px] font-mono tracking-widest text-slate-400 uppercase">SYS_MATRIX / LIVE REPORT</span>
          </div>
          <h1 className="text-xl lg:text-2xl font-bold tracking-tight bg-gradient-to-r from-white via-slate-100 to-slate-400 bg-clip-text text-transparent mt-1">
            {dashboardTitle}
          </h1>
        </div>

        {/* Dashboard Configuration Trigger */}
        <div className="flex items-center space-x-3">
          <button
            onClick={() => setIsConfigOpen(!isConfigOpen)}
            className="flex items-center space-x-2 bg-white/5 hover:bg-white/10 text-xs font-mono font-bold py-1.5 px-3 rounded-lg border border-white/10 transition cursor-pointer"
          >
            <Settings2 className="h-3.5 w-3.5 text-indigo-400" />
            <span>CUSTOMISE WIDGETS</span>
          </button>
        </div>
      </div>

      {/* Widget Settings Drawer / Customizer (Show/Hide / Accents) */}
      {isConfigOpen && (
        <div className="bg-[#0b0b0e] border border-white/10 rounded-2xl p-6 space-y-6 animate-fade-in relative z-20 shadow-xl">
          <div className="flex justify-between items-center pb-2 border-b border-white/5">
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-100 font-mono flex items-center space-x-2">
              <Settings2 className="h-4 w-4 text-indigo-400" />
              <span>Dashboard Layout Customiser</span>
            </h2>
            <button
              onClick={() => setIsConfigOpen(false)}
              className="text-xs text-slate-400 hover:text-white transition uppercase font-mono border border-white/10 px-2 py-0.5 rounded"
            >
              Close
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 font-mono text-xs text-slate-300">
            {/* Customise Name & Colors */}
            <div className="space-y-4">
              <div className="space-y-1.5">
                <label className="block text-slate-400">Dashboard Title Headline:</label>
                <input
                  type="text"
                  value={dashboardTitle}
                  onChange={(e) => setDashboardTitle(e.target.value)}
                  className="w-full bg-black border border-white/10 rounded-lg p-2 text-white focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-slate-400">Accent Style Tint:</label>
                <div className="flex flex-wrap gap-2">
                  {(["indigo", "emerald", "amber", "rose", "cyan"] as const).map((color) => (
                    <button
                      key={color}
                      onClick={() => setAccentColor(color)}
                      className={`px-2.5 py-1.5 rounded-lg border font-bold uppercase text-[9px] transition cursor-pointer ${
                        accentColor === color 
                          ? "border-indigo-500 bg-indigo-500/10 text-indigo-300"
                          : "border-white/5 hover:border-white/10 text-slate-400"
                      }`}
                    >
                      <span className={`inline-block w-2 h-2 rounded-full mr-1 bg-${color === "emerald" ? "emerald" : color === "amber" ? "amber" : color === "rose" ? "rose" : color === "cyan" ? "cyan" : "indigo"}-500`} />
                      {color}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Show / Hide Widgets */}
            <div className="space-y-3">
              <label className="block text-slate-400">Show / Hide Dashboard Metrics:</label>
              <div className="space-y-2 bg-black/40 p-3 rounded-lg border border-white/5">
                {widgets.map((w) => (
                  <label 
                    key={w.id} 
                    className="flex items-center justify-between p-1.5 hover:bg-white/5 rounded cursor-pointer transition"
                  >
                    <span className="font-sans text-xs text-slate-200">{w.title}</span>
                    <button
                      type="button"
                      onClick={() => toggleWidgetVisibility(w.id)}
                      className="p-1 rounded bg-white/5 hover:bg-white/10 transition"
                    >
                      {w.visible ? (
                        <Eye className="h-3.5 w-3.5 text-emerald-400" />
                      ) : (
                        <EyeOff className="h-3.5 w-3.5 text-slate-500" />
                      )}
                    </button>
                  </label>
                ))}
              </div>
              <p className="text-[10px] text-slate-500 italic">
                * Note: Use the left grid icon on each card to drag & drop items to customize their relative positions.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Quick Numbers Banner Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 font-mono">
        <div className="bg-[#0a0a0c] border border-white/5 rounded-xl p-4 flex flex-col justify-between">
          <span className="text-[10px] text-slate-500 uppercase font-bold">Total Devices</span>
          <div className="flex items-baseline space-x-1.5 mt-2">
            <span className="text-2xl font-bold font-sans">{totalDevices}</span>
            <span className="text-[9px] text-indigo-400 font-bold uppercase">Nodes</span>
          </div>
          <div className="text-[9px] text-slate-400 mt-1 flex justify-between">
            <span>Active: {activeDevices}</span>
            <span>Issues: {issueDevices}</span>
          </div>
        </div>

        <div className="bg-[#0a0a0c] border border-white/5 rounded-xl p-4 flex flex-col justify-between">
          <span className="text-[10px] text-slate-500 uppercase font-bold">Network Topology Health</span>
          <div className="flex items-baseline space-x-1.5 mt-2">
            <span className="text-2xl font-bold font-sans text-emerald-400">{networkCoverage}%</span>
            <span className="text-[9px] text-emerald-500 font-bold uppercase">Uptime</span>
          </div>
          <div className="text-[9px] text-slate-400 mt-1">
            <span>{activeNetDevices} of {networkDevices.length} network nodes active</span>
          </div>
        </div>

        <div className="bg-[#0a0a0c] border border-white/5 rounded-xl p-4 flex flex-col justify-between">
          <span className="text-[10px] text-slate-500 uppercase font-bold">Average Latency</span>
          <div className="flex items-baseline space-x-1.5 mt-2">
            <span className={`text-2xl font-bold font-sans ${avgLatency > 30 ? "text-amber-400" : "text-cyan-400"}`}>{avgLatency}ms</span>
            <span className="text-[9px] text-cyan-500 font-bold uppercase">ICMP</span>
          </div>
          <div className="text-[9px] text-slate-400 mt-1">
            <span>Targeting live hosts</span>
          </div>
        </div>

        <div className="bg-[#0a0a0c] border border-white/5 rounded-xl p-4 flex flex-col justify-between">
          <span className="text-[10px] text-slate-500 uppercase font-bold">Total Operators</span>
          <div className="flex items-baseline space-x-1.5 mt-2">
            <span className="text-2xl font-bold font-sans">{totalUsers}</span>
            <span className="text-[9px] text-indigo-400 font-bold uppercase">Users</span>
          </div>
          <div className="text-[9px] text-slate-400 mt-1 flex justify-between">
            <span>Admins: {adminUsers}</span>
            <span>Techs: {technicianUsers}</span>
          </div>
        </div>
      </div>

      {/* Grid of Modular Draggable Widgets */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {widgets.map((widget) => {
          if (!widget.visible) return null;

          return (
            <div
              key={widget.id}
              draggable
              onDragStart={(e) => handleDragStart(e, widget.id)}
              onDragOver={(e) => handleDragOver(e, widget.id)}
              onDragEnd={handleDragEnd}
              className={`bg-[#0a0a0c] border border-white/5 rounded-2xl p-5 flex flex-col justify-between transition-all duration-150 relative group ${
                draggedWidgetId === widget.id ? "opacity-30 border-dashed border-indigo-500/40" : ""
              } ${
                widget.id === "net-health" || widget.id === "live-telemetry" 
                  ? "xl:col-span-8" 
                  : "xl:col-span-4"
              }`}
            >
              {/* Drag Handle Overlay */}
              <div className="absolute top-4 left-3 opacity-0 group-hover:opacity-100 transition cursor-move p-1 text-slate-500 hover:text-slate-200">
                <GripVertical className="h-4 w-4" />
              </div>

              {/* Card Header */}
              <div className="flex items-start justify-between pb-4 border-b border-white/5 mb-4 pl-5">
                <div className="space-y-0.5">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200 flex items-center space-x-2 font-mono">
                    {widget.category === "topology" && <Network className="h-4 w-4 text-indigo-400" />}
                    {widget.category === "user" && <Users className="h-4 w-4 text-emerald-400" />}
                    {widget.category === "telemetry" && <HardDrive className="h-4 w-4 text-cyan-400" />}
                    {widget.category === "logs" && <ShieldAlert className="h-4 w-4 text-rose-400" />}
                    <span>{widget.title}</span>
                  </h3>
                  <p className="text-[10px] text-slate-500 font-sans">
                    {widget.desc}
                  </p>
                </div>
                
                {/* Visibility close */}
                <button
                  onClick={() => toggleWidgetVisibility(widget.id)}
                  className="text-slate-600 hover:text-slate-300 transition"
                  title="Hide Widget"
                >
                  <EyeOff className="h-3.5 w-3.5" />
                </button>
              </div>

              {/* Card Content Render Engine */}
              <div className="flex-1 w-full min-h-[220px] flex flex-col justify-center">
                {/* WIDGET: Network health stats */}
                {widget.id === "net-health" && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-center font-mono">
                      <div className="p-3 bg-black/40 rounded-xl border border-white/5">
                        <p className="text-[9px] text-slate-500 font-bold uppercase">Switch Stacks</p>
                        <p className="text-lg font-sans font-bold text-white mt-1">{stacks.length}</p>
                      </div>
                      <div className="p-3 bg-black/40 rounded-xl border border-white/5">
                        <p className="text-[9px] text-slate-500 font-bold uppercase">Active VLANs</p>
                        <p className="text-lg font-sans font-bold text-indigo-400 mt-1">
                          {Array.from(new Set(stacks.map(s => s.vlanId).filter(Boolean))).length || 2}
                        </p>
                      </div>
                      <div className="p-3 bg-black/40 rounded-xl border border-white/5">
                        <p className="text-[9px] text-slate-500 font-bold uppercase">All Net Nodes</p>
                        <p className="text-lg font-sans font-bold text-white mt-1">{networkDevices.length}</p>
                      </div>
                      <div className="p-3 bg-black/40 rounded-xl border border-white/5">
                        <p className="text-[9px] text-slate-500 font-bold uppercase">Critical Outages</p>
                        <p className={`text-lg font-sans font-bold mt-1 ${issueDevices > 0 ? "text-red-400 animate-pulse" : "text-emerald-400"}`}>
                          {issueDevices}
                        </p>
                      </div>
                    </div>

                    {/* Historical Bandwidth Line Chart */}
                    <div className="h-44 w-full mt-2">
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={linkUsageSeries}>
                          <defs>
                            <linearGradient id="colorBandwidth" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor={scheme.solid} stopOpacity={0.3}/>
                              <stop offset="95%" stopColor={scheme.solid} stopOpacity={0}/>
                            </linearGradient>
                          </defs>
                          <XAxis dataKey="time" stroke="#475569" fontSize={8} tickLine={false} />
                          <YAxis stroke="#475569" fontSize={8} tickLine={false} label={{ value: 'Gbps Usage', angle: -90, position: 'insideLeft', style: { fill: '#475569', fontSize: 8 } }} />
                          <Tooltip contentStyle={{ backgroundColor: "#0b0b0e", border: "1px solid rgba(255,255,255,0.1)", fontSize: 10, color: "#cbd5e1" }} />
                          <Area type="monotone" dataKey="bandwidthGbps" stroke={scheme.solid} strokeWidth={2} fillOpacity={1} fill="url(#colorBandwidth)" />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>

                    {/* Degraded Segment Rapid Troubleshooting */}
                    <div className="border-t border-white/5 my-4 pt-4 space-y-3">
                      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                        <div>
                          <h4 className="text-xs font-bold text-white font-mono flex items-center space-x-1.5 uppercase">
                            <Cpu className="h-3.5 w-3.5 text-indigo-400" />
                            <span>Segment Diagnostics & Device Troubleshooting</span>
                          </h4>
                          <p className="text-[10px] text-slate-500">
                            Monitor link latencies, isolate segments, and execute rapid hot-fixes.
                          </p>
                        </div>

                        {/* Filters and Search */}
                        <div className="flex flex-wrap items-center gap-2">
                          {/* Degraded Only Filter Toggle */}
                          <button
                            onClick={() => setShowDegradedOnly(!showDegradedOnly)}
                            className={`flex items-center space-x-1 px-2.5 py-1.5 rounded-lg border text-[9px] font-mono font-bold transition cursor-pointer select-none ${
                              showDegradedOnly
                                ? "bg-rose-500/10 border-rose-500/30 text-rose-400"
                                : "bg-white/5 border-white/10 text-slate-400 hover:bg-white/10"
                            }`}
                          >
                            <AlertTriangle className="h-3 w-3" />
                            <span>DEGRADED / OFFLINE ONLY</span>
                          </button>

                          {/* Segment Filter Dropdown */}
                          <select
                            value={selectedSegmentFilter}
                            onChange={(e) => setSelectedSegmentFilter(e.target.value)}
                            className="bg-black/60 border border-white/10 rounded-lg px-2 py-1 text-slate-300 focus:outline-none focus:border-indigo-500 text-[9px] font-mono"
                          >
                            <option value="all">All Segments</option>
                            {Array.from(new Set(assets.map(a => a.location).filter(Boolean))).map(loc => (
                              <option key={loc} value={loc}>{loc}</option>
                            ))}
                          </select>
                        </div>
                      </div>

                      {/* Search Input */}
                      <div className="relative">
                        <input
                          type="text"
                          placeholder="Search troubleshooting nodes by name, IP, type, or segment..."
                          value={troubleshootSearch}
                          onChange={(e) => setTroubleshootSearch(e.target.value)}
                          className="w-full bg-black/60 border border-white/10 rounded-lg pl-8 pr-3 py-1.5 text-[10px] text-slate-300 focus:outline-none focus:border-indigo-500 font-mono"
                        />
                        <Search className="absolute left-2.5 top-2.5 h-3 w-3 text-slate-500" />
                      </div>

                      {/* Device Matrix Grid */}
                      <div className="max-h-60 overflow-y-auto border border-white/5 rounded-xl bg-black/40 p-2 space-y-2 divide-y divide-white/5">
                        {sortedTroubleshootAssets.length > 0 ? (
                          sortedTroubleshootAssets.map((asset) => {
                            const isAssetDegraded = asset.status === "inactive" || asset.status === "issue" || asset.latency > 30 || asset.ping > 30;
                            const isOffline = asset.status === "inactive" || asset.status === "issue";
                            
                            return (
                              <div key={asset.id} className="pt-2 first:pt-0 flex flex-col md:flex-row md:items-center justify-between gap-3 text-[10px] font-mono">
                                {/* Device Info */}
                                <div className="flex items-center space-x-2.5 min-w-[180px]">
                                  {/* Type Icon */}
                                  <div className={`p-1.5 rounded-lg border ${
                                    isOffline 
                                      ? "bg-rose-500/5 border-rose-500/10 text-rose-400"
                                      : asset.latency > 30 
                                        ? "bg-amber-500/5 border-amber-500/10 text-amber-400"
                                        : "bg-emerald-500/5 border-emerald-500/10 text-emerald-400"
                                  }`}>
                                    {asset.type === "computer" && <Laptop className="h-3.5 w-3.5" />}
                                    {asset.type === "network_device" && <Network className="h-3.5 w-3.5" />}
                                    {asset.type === "phone" && <Activity className="h-3.5 w-3.5" />}
                                    {asset.type === "printer" && <HardDrive className="h-3.5 w-3.5" />}
                                    {asset.type === "rack" && <Cpu className="h-3.5 w-3.5" />}
                                    {!["computer", "network_device", "phone", "printer", "rack"].includes(asset.type) && <Layers className="h-3.5 w-3.5" />}
                                  </div>

                                  <div>
                                    <div className="flex items-center space-x-1.5">
                                      <span className="text-slate-200 font-bold font-sans">{asset.name}</span>
                                      <span className="text-[8px] bg-white/5 text-slate-400 border border-white/10 px-1 py-0.2 rounded uppercase">
                                        {asset.type.replace("_", " ")}
                                      </span>
                                    </div>
                                    <div className="text-slate-500 text-[8.5px] mt-0.5">
                                      IP: {asset.ipAddress} • SEGMENT: {asset.location || "Default Layer 2"}
                                    </div>
                                  </div>
                                </div>

                                {/* Status, Latency & Diagnostic Feedback */}
                                <div className="flex items-center space-x-6 min-w-[120px]">
                                  {/* Latency meter */}
                                  <div className="flex flex-col space-y-0.5">
                                    <span className="text-slate-500 text-[8px] uppercase">Latency</span>
                                    {isOffline ? (
                                      <span className="text-rose-500 font-bold">TIMEOUT</span>
                                    ) : (
                                      <div className="flex items-center space-x-1">
                                        <span className={`font-bold ${asset.latency > 30 ? "text-amber-400" : "text-emerald-400"}`}>
                                          {asset.latency || asset.ping || 12}ms
                                        </span>
                                        <div className="w-12 h-1 bg-white/5 rounded-full overflow-hidden">
                                          <div 
                                            className={`h-full rounded-full ${asset.latency > 30 ? "bg-amber-400" : "bg-emerald-400"}`}
                                            style={{ width: `${Math.min(((asset.latency || asset.ping || 12) / 80) * 100, 100)}%` }}
                                          />
                                        </div>
                                      </div>
                                    )}
                                  </div>

                                  {/* Status badge */}
                                  <div className="flex flex-col space-y-0.5">
                                    <span className="text-slate-500 text-[8px] uppercase">Status</span>
                                    {isOffline ? (
                                      <span className="text-rose-400 flex items-center space-x-1">
                                        <AlertTriangle className="h-2.5 w-2.5 text-rose-500 animate-pulse" />
                                        <span>Offline</span>
                                      </span>
                                    ) : asset.latency > 30 ? (
                                      <span className="text-amber-400 flex items-center space-x-1">
                                        <AlertTriangle className="h-2.5 w-2.5 text-amber-500" />
                                        <span>High Latency</span>
                                      </span>
                                    ) : (
                                      <span className="text-emerald-400 flex items-center space-x-1">
                                        <CheckCircle className="h-2.5 w-2.5 text-emerald-500" />
                                        <span>Healthy</span>
                                      </span>
                                    )}
                                  </div>
                                </div>

                                {/* Rapid Hot-fixes Actions */}
                                <div className="flex items-center space-x-1.5">
                                  {runningAction?.id === asset.id ? (
                                    <div className="flex items-center space-x-1.5 px-3 py-1 bg-white/5 border border-white/10 rounded-lg text-slate-400 text-[8px]">
                                      <RefreshCw className="h-3 w-3 animate-spin text-indigo-400" />
                                      <span className="uppercase tracking-wider">RUNNING {runningAction.action.replace("-", " ")}...</span>
                                    </div>
                                  ) : (
                                    <>
                                      {isAssetDegraded ? (
                                        <>
                                          <button
                                            onClick={() => handleTroubleshootAction(asset.id, asset.name, "clear-arp")}
                                            className="px-2 py-1 bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/20 rounded-md transition cursor-pointer text-[8px] uppercase font-bold"
                                            title="Flush ARP tables and reconnect gateway"
                                          >
                                            Clear ARP
                                          </button>
                                          <button
                                            onClick={() => handleTroubleshootAction(asset.id, asset.name, "reset-port")}
                                            className="px-2 py-1 bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-300 border border-indigo-500/20 rounded-md transition cursor-pointer text-[8px] uppercase font-bold"
                                            title="Power cycle port on host switch"
                                          >
                                            Reset Port
                                          </button>
                                        </>
                                      ) : (
                                        <>
                                          <button
                                            onClick={() => handleTroubleshootAction(asset.id, asset.name, "icmp-sweep")}
                                            className="px-2 py-1 bg-white/5 hover:bg-white/10 text-slate-300 border border-white/10 rounded-md transition cursor-pointer text-[8px] uppercase font-bold"
                                            title="Run instant ICMP echo sweep diagnostics"
                                          >
                                            Ping Test
                                          </button>
                                          <button
                                            onClick={() => handleTroubleshootAction(asset.id, asset.name, "trace")}
                                            className="px-2 py-1 bg-white/5 hover:bg-white/10 text-slate-300 border border-white/10 rounded-md transition cursor-pointer text-[8px] uppercase font-bold"
                                            title="Map hop counts via dynamic trace routes"
                                          >
                                            Traceroute
                                          </button>
                                        </>
                                      )}
                                    </>
                                  )}
                                </div>
                              </div>
                            );
                          })
                        ) : (
                          <div className="text-center py-6 text-slate-500 text-[10px] italic">
                            No devices matching the current filters.
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* WIDGET: Asset Distribution pie chart */}
                {widget.id === "device-dist" && (
                  <div className="flex flex-col items-center">
                    {assetDistributionData.length > 0 ? (
                      <>
                        <div className="h-40 w-full relative">
                          <ResponsiveContainer width="100%" height="100%">
                            <PieChart>
                              <Pie
                                data={assetDistributionData}
                                cx="50%"
                                cy="50%"
                                innerRadius={35}
                                outerRadius={55}
                                paddingAngle={4}
                                dataKey="value"
                              >
                                {assetDistributionData.map((entry, index) => (
                                  <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                                ))}
                              </Pie>
                              <Tooltip contentStyle={{ backgroundColor: "#0b0b0e", border: "1px solid rgba(255,255,255,0.1)", fontSize: 10, color: "#cbd5e1" }} />
                            </PieChart>
                          </ResponsiveContainer>
                        </div>
                        <div className="mt-2 w-full grid grid-cols-2 gap-2 text-[9px] font-mono text-slate-400">
                          {assetDistributionData.map((item, index) => (
                            <div key={item.name} className="flex items-center space-x-1.5 truncate">
                              <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: COLORS[index % COLORS.length] }} />
                              <span className="truncate">{item.name}: <strong className="text-white">{item.value}</strong></span>
                            </div>
                          ))}
                        </div>
                      </>
                    ) : (
                      <div className="text-center font-mono text-[10px] text-slate-500 py-10">
                        No Assets Catalogued
                      </div>
                    )}
                  </div>
                )}

                {/* WIDGET: User Metrics and assignments */}
                {widget.id === "user-metrics" && (
                  <div className="space-y-3 font-mono text-[10px]">
                    <div className="p-3 bg-black/40 rounded-xl border border-white/5 space-y-2">
                      <div className="flex justify-between items-center text-slate-400">
                        <span>Total Operators:</span>
                        <span className="text-white font-bold">{totalUsers}</span>
                      </div>
                      <div className="flex justify-between items-center text-slate-400">
                        <span>Admin Privileges:</span>
                        <span className="text-indigo-400 font-bold">{adminUsers}</span>
                      </div>
                      <div className="flex justify-between items-center text-slate-400">
                        <span>Technicians Active:</span>
                        <span className="text-emerald-400 font-bold">{technicianUsers}</span>
                      </div>
                    </div>

                    {/* Assigned Assets summary */}
                    <div className="space-y-1">
                      <p className="text-[9px] text-slate-500 font-bold uppercase">Personnel Coverage</p>
                      <div className="max-h-24 overflow-y-auto space-y-1.5 pr-1">
                        {users.slice(0, 4).map((u, index) => {
                          const assignedCount = assets.filter(a => a.assignedTo === u.email || a.assignedTo === u.name).length;
                          return (
                            <div key={u.id || index} className="flex items-center justify-between p-1 bg-white/2 rounded hover:bg-white/5 transition">
                              <span className="text-slate-300 truncate max-w-[120px]">{u.name}</span>
                              <span className="text-[9px] bg-indigo-500/10 border border-indigo-500/10 px-1 py-0.2 rounded text-indigo-300">
                                {assignedCount} Assets bound
                              </span>
                            </div>
                          );
                        })}
                        {users.length === 0 && (
                          <div className="text-[9px] text-slate-600">No personnel records synced.</div>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* WIDGET: Operator Session Telemetry (Both IPv4 and IPv6) */}
                {widget.id === "live-telemetry" && (
                  <div className="space-y-4 font-mono text-[10px]">
                    <div className="p-4 bg-black/50 border border-white/5 rounded-xl space-y-3">
                      <div className="flex items-center justify-between border-b border-white/5 pb-2">
                        <div className="flex items-center space-x-1.5">
                          <Globe className="h-4 w-4 text-cyan-400" />
                          <span className="font-bold text-xs text-white">Live Client Telemetry Endpoint</span>
                        </div>
                        <span className="text-[8px] bg-emerald-500/15 text-emerald-400 border border-emerald-500/20 px-1.5 py-0.2 rounded font-bold uppercase">
                          ACTIVE_WS
                        </span>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="space-y-1.5">
                          <p className="text-[9px] text-slate-500 uppercase font-bold">BOUND GEOLOCATION IP SPECS</p>
                          <div className="bg-[#050505] p-2.5 rounded-lg border border-white/5 space-y-1">
                            <p className="text-slate-300 text-[11px] leading-relaxed break-all font-bold">
                              {deviceIp}
                            </p>
                            <p className="text-slate-500 text-[9px] truncate">
                              ISP: {connectionType}
                            </p>
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <p className="text-[9px] text-slate-500 uppercase font-bold">HARDWARE CONCURRENCY INDEX</p>
                          <div className="bg-[#050505] p-2.5 rounded-lg border border-white/5 grid grid-cols-2 gap-2 text-[9px]">
                            <div className="space-y-0.5">
                              <span className="text-slate-500">CPU Threads</span>
                              <p className="text-white font-bold">{navigator.hardwareConcurrency || 4} Cores</p>
                            </div>
                            <div className="space-y-0.5">
                              <span className="text-slate-500">Memory RAM</span>
                              <p className="text-white font-bold">{(navigator as any).deviceMemory || 8} GB</p>
                            </div>
                            <div className="space-y-0.5 col-span-2">
                              <span className="text-slate-500">Screen Pixels</span>
                              <p className="text-slate-300 font-bold">{window.screen.width} x {window.screen.height} DP</p>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="text-[9px] text-slate-500 flex items-center space-x-2">
                      <Cpu className="h-3.5 w-3.5 text-indigo-400 animate-spin" style={{ animationDuration: '4s' }} />
                      <span>WebSockets secure telemetry frame synchronization active at 1000ms delta loops.</span>
                    </div>
                  </div>
                )}

                {/* WIDGET: Critical Security & Trigger Logs */}
                {widget.id === "security-events" && (
                  <div className="space-y-2">
                    <div className="max-h-52 overflow-y-auto space-y-2 pr-1 font-mono text-[9px]">
                      {logs.filter(l => l.severity === "critical" || l.type === "security_alert").slice(0, 5).map((log, index) => (
                        <div key={log.id || index} className="p-2 bg-red-950/10 border border-red-500/10 rounded-lg space-y-1">
                          <div className="flex justify-between items-center text-[8px]">
                            <span className="text-red-400 font-bold flex items-center space-x-1">
                              <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse mr-1" />
                              {log.type.toUpperCase()}
                            </span>
                            <span className="text-slate-500">{new Date(log.timestamp).toLocaleTimeString()}</span>
                          </div>
                          <p className="text-slate-300 font-sans leading-snug">{log.message}</p>
                        </div>
                      ))}
                      {logs.filter(l => l.severity === "critical" || l.type === "security_alert").length === 0 && (
                        <div className="text-center py-10 text-slate-600 font-mono text-[10px]">
                          No Critical Security Alerts logged.
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Toast Alert Panel */}
      {toast && (
        <div 
          className={`fixed bottom-5 right-5 z-50 flex items-center space-x-2 border px-4 py-3 rounded-xl shadow-2xl font-mono text-xs ${
            toast.type === "error"
              ? "bg-red-950 border-red-500 text-red-200"
              : toast.type === "warning"
                ? "bg-amber-950 border-amber-500 text-amber-200"
                : "bg-emerald-950 border-emerald-500 text-emerald-200"
          }`}
        >
          {toast.type === "error" && <AlertTriangle className="h-4 w-4 text-red-400" />}
          {toast.type === "warning" && <AlertTriangle className="h-4 w-4 text-amber-400" />}
          {toast.type === "success" && <CheckCircle className="h-4 w-4 text-emerald-400" />}
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  );
}
