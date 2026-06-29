import React, { useState } from "react";
import { 
  Layers, PlusCircle, Trash2, Edit2, CheckCircle2, AlertTriangle, 
  XCircle, Play, Info, Search, Filter, Server, Network, Shield, Hash, RefreshCw, X, Plus
} from "lucide-react";
import { Stack, Asset, Log } from "../types";
import { motion, AnimatePresence } from "motion/react";

interface StacksManagerProps {
  stacks: Stack[];
  assets: Asset[];
  onAddStack: (stack: Omit<Stack, "id" | "createdAt" | "updatedAt">) => Promise<void>;
  onUpdateStack: (stackId: string, updates: Partial<Stack>) => Promise<void>;
  onDeleteStack: (stackId: string) => Promise<void>;
  onAddLog: (log: Omit<Log, "id" | "timestamp">) => Promise<void>;
  onAddAsset?: (asset: Omit<Asset, "id" | "lastSeen" | "ping" | "latency" | "ports">) => Promise<void>;
}

export default function StacksManager({
  stacks,
  assets,
  onAddStack,
  onUpdateStack,
  onDeleteStack,
  onAddLog,
  onAddAsset
}: StacksManagerProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [filterType, setFilterType] = useState<string>("all");
  const [filterStatus, setFilterStatus] = useState<string>("all");
  
  // Selected stack for detailed inspect view
  const [selectedStackId, setSelectedStackId] = useState<string | null>(
    stacks.length > 0 ? stacks[0].id : null
  );

  // Form states
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingStack, setEditingStack] = useState<Stack | null>(null);
  
  // Input fields
  const [formName, setFormName] = useState("");
  const [formType, setFormType] = useState<Stack["type"]>("switch_stack");
  const [formDescription, setFormDescription] = useState("");
  const [formIp, setFormIp] = useState("");
  const [formStatus, setFormStatus] = useState<Stack["status"]>("healthy");
  const [formVlan, setFormVlan] = useState<number>(10);
  const [formLocation, setFormLocation] = useState("");
  const [formMembers, setFormMembers] = useState<string[]>([]);

  // Local UX feedback
  const [isActionLoading, setIsActionLoading] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; type: "success" | "error" } | null>(null);

  const showToast = (message: string, type: "success" | "error" = "success") => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 4000);
  };

  const selectedStack = stacks.find(s => s.id === (selectedStackId || (stacks.length > 0 ? stacks[0].id : "")));

  // Filter stacks
  const filteredStacks = stacks.filter(s => {
    const matchesSearch = s.name.toLowerCase().includes(searchQuery.toLowerCase()) || 
                          s.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
                          s.ipAddress.includes(searchQuery);
    const matchesType = filterType === "all" || s.type === filterType;
    const matchesStatus = filterStatus === "all" || s.status === filterStatus;
    return matchesSearch && matchesType && matchesStatus;
  });

  const handleAddManualSwitch = async () => {
    if (!onAddAsset) return;
    try {
      const switchNum = assets.filter(a => a.type === "network_device" || a.name.toLowerCase().includes("switch")).length + 1;
      const switchName = `Switch-${switchNum.toString().padStart(2, "0")}`;
      const switchIp = `192.168.1.${10 + Math.floor(Math.random() * 80)}`;
      const switchMac = `00:14:22:B2:${Math.floor(10 + Math.random() * 89).toString(16).toUpperCase()}:${Math.floor(10 + Math.random() * 89).toString(16).toUpperCase()}`;
      
      await onAddAsset({
        name: switchName,
        type: "network_device",
        status: "active",
        serial: `SN-SW-${Math.floor(1000 + Math.random() * 9000)}`,
        ipAddress: switchIp,
        macAddress: switchMac,
        location: "HQ Server Rack A",
        assignedTo: "admin@company.com",
        acceptanceStatus: "accepted",
        // @ts-ignore
        vlanId: 1,
        batteryLevel: 100,
        ispName: "Core Backbone",
        networkSpeed: "10000 Mbps Full Duplex"
      });

      showToast(`Successfully registered switch: ${switchName} (${switchIp})`);

      await onAddLog({
        type: "diagnostic",
        severity: "info",
        message: `Registered Switch: ${switchName}`,
        details: `Manually registered network switch asset under Switch & Device Stacks management.`
      });
    } catch (err) {
      console.error("Failed to add manual switch", err);
      showToast("Failed to register switch.", "error");
    }
  };

  // Handle Form open for Create
  const handleOpenCreate = () => {
    setEditingStack(null);
    setFormName("");
    setFormType("switch_stack");
    setFormDescription("");
    setFormIp("");
    setFormStatus("healthy");
    setFormVlan(10);
    setFormLocation("");
    setFormMembers([]);
    setIsFormOpen(true);
  };

  // Handle Form open for Edit
  const handleOpenEdit = (stack: Stack) => {
    setEditingStack(stack);
    setFormName(stack.name);
    setFormType(stack.type);
    setFormDescription(stack.description);
    setFormIp(stack.ipAddress);
    setFormStatus(stack.status);
    setFormVlan(stack.vlanId || 10);
    setFormLocation(stack.location);
    setFormMembers(stack.memberAssetIds || []);
    setIsFormOpen(true);
  };

  // Submit Form (Create or Update)
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim()) {
      showToast("Stack name is required", "error");
      return;
    }

    setIsActionLoading("submitting");
    try {
      if (editingStack) {
        // Update
        await onUpdateStack(editingStack.id, {
          name: formName,
          type: formType,
          description: formDescription,
          ipAddress: formIp,
          status: formStatus,
          vlanId: Number(formVlan),
          location: formLocation,
          memberAssetIds: formMembers,
          updatedAt: new Date().toISOString()
        });
        showToast(`Stack "${formName}" successfully updated in the database!`);
        await onAddLog({
          type: "diagnostic",
          severity: "info",
          message: `Stack configuration updated: ${formName}`,
          details: `System operators updated stack variables. Active members: ${formMembers.length}.`
        });
      } else {
        // Create
        await onAddStack({
          name: formName,
          type: formType,
          description: formDescription,
          ipAddress: formIp,
          status: formStatus,
          vlanId: Number(formVlan),
          location: formLocation,
          memberAssetIds: formMembers
        });
        showToast(`New stack "${formName}" added successfully to Firestore!`);
        await onAddLog({
          type: "diagnostic",
          severity: "info",
          message: `New Stack Registered: ${formName}`,
          details: `Assigned IP: ${formIp || "Unassigned"}. Type: ${formType}. Location: ${formLocation || "N/A"}`
        });
      }
      setIsFormOpen(false);
    } catch (error) {
      console.error(error);
      showToast("Operation failed. Try again.", "error");
    } finally {
      setIsActionLoading(null);
    }
  };

  // Delete Stack
  const handleDelete = async (stackId: string, stackName: string) => {
    if (!window.confirm(`Are you sure you want to delete the stack "${stackName}"?`)) return;

    setIsActionLoading(`deleting_${stackId}`);
    try {
      await onDeleteStack(stackId);
      showToast(`Stack "${stackName}" deleted from database.`);
      
      // Select another stack
      const remaining = stacks.filter(s => s.id !== stackId);
      if (remaining.length > 0) {
        setSelectedStackId(remaining[0].id);
      } else {
        setSelectedStackId(null);
      }

      await onAddLog({
        type: "security_alert",
        severity: "warning",
        message: `Stack Deallocated: ${stackName}`,
        details: `The core stack registry entry was deleted by administrative request.`
      });
    } catch (error) {
      console.error(error);
      showToast("Deletion failed.", "error");
    } finally {
      setIsActionLoading(null);
    }
  };

  // Diagnostic Test Action: Ping all stack members and update statuses
  const handleDiagnoseStack = async (stack: Stack) => {
    setIsActionLoading(`diagnosing_${stack.id}`);
    try {
      // Simulate real-time diagnostic
      await new Promise(resolve => setTimeout(resolve, 1500));

      const memberAssets = assets.filter(a => stack.memberAssetIds.includes(a.id));
      const activeMembers = memberAssets.filter(a => a.status === "active").length;
      
      let nextStatus: Stack["status"] = "healthy";
      if (memberAssets.length === 0) {
        nextStatus = "maintenance";
      } else if (activeMembers === 0) {
        nextStatus = "offline";
      } else if (activeMembers < memberAssets.length) {
        nextStatus = "degraded";
      }

      await onUpdateStack(stack.id, {
        status: nextStatus,
        updatedAt: new Date().toISOString()
      });

      showToast(`Diagnostics complete: Stack is reporting "${nextStatus.toUpperCase()}"`);
      await onAddLog({
        type: "diagnostic",
        severity: nextStatus === "healthy" ? "info" : nextStatus === "degraded" ? "warning" : "critical",
        message: `Stack Diagnostics Run: ${stack.name}`,
        details: `Diagnostic pings sent to ${memberAssets.length} cluster node members. Received active replies from ${activeMembers}/${memberAssets.length}. Status resolved to: ${nextStatus}.`
      });
    } catch (e) {
      console.error(e);
      showToast("Diagnostics run failed.", "error");
    } finally {
      setIsActionLoading(null);
    }
  };

  // Toggle member selection
  const handleToggleMember = (assetId: string) => {
    setFormMembers(prev => 
      prev.includes(assetId) ? prev.filter(id => id !== assetId) : [...prev, assetId]
    );
  };

  // Helpers
  const getStatusIcon = (status: Stack["status"]) => {
    switch (status) {
      case "healthy": return <CheckCircle2 className="h-4 w-4 text-emerald-400" />;
      case "degraded": return <AlertTriangle className="h-4 w-4 text-amber-400" />;
      case "offline": return <XCircle className="h-4 w-4 text-rose-500" />;
      case "maintenance": return <RefreshCw className="h-4 w-4 text-slate-400 animate-spin" style={{ animationDuration: '6s' }} />;
    }
  };

  const getStatusBadgeClass = (status: Stack["status"]) => {
    switch (status) {
      case "healthy": return "bg-emerald-500/10 border-emerald-500/20 text-emerald-400";
      case "degraded": return "bg-amber-500/10 border-amber-500/20 text-amber-400";
      case "offline": return "bg-rose-500/10 border-rose-500/20 text-rose-400";
      case "maintenance": return "bg-slate-500/10 border-slate-500/20 text-slate-400";
    }
  };

  return (
    <div className="space-y-6">
      {/* Toast Alert */}
      <AnimatePresence>
        {toast && (
          <motion.div 
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className={`fixed top-4 right-4 z-50 px-4 py-3 rounded-lg border shadow-xl flex items-center space-x-2 text-xs font-mono font-bold ${
              toast.type === "success" 
                ? "bg-[#0c1a14] border-emerald-500/30 text-emerald-400" 
                : "bg-[#251215] border-rose-500/30 text-rose-400"
            }`}
          >
            <span className="w-2 h-2 rounded-full animate-pulse bg-current"></span>
            <span>{toast.message}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Ribbon Header */}
      <div className="border-b border-white/5 pb-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-white uppercase tracking-tight flex items-center space-x-2">
            <Layers className="h-5 w-5 text-indigo-400" />
            <span>Core Stack Systems Control Panel</span>
          </h2>
          <p className="text-xs text-slate-500 font-mono">
            Stack and operate physical network hardware switches & clusters as singular logical network matrix units.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start md:self-auto">
          {onAddAsset && (
            <button
              onClick={handleAddManualSwitch}
              className="bg-emerald-600 hover:bg-emerald-500 text-white px-3.5 py-2 rounded-xl text-xs font-mono font-bold flex items-center space-x-2 transition cursor-pointer shadow-sm h-9"
            >
              <Plus className="h-4 w-4" />
              <span>ADD SWITCH</span>
            </button>
          )}
          <button
            onClick={handleOpenCreate}
            className="bg-indigo-600 hover:bg-indigo-500 text-white px-3.5 py-2 rounded-xl text-xs font-mono font-bold flex items-center space-x-2 transition cursor-pointer shadow-sm h-9"
          >
            <PlusCircle className="h-4 w-4" />
            <span>PROVISION NEW STACK</span>
          </button>
        </div>
      </div>

      {/* Quick Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 font-mono text-xs">
        <div className="bg-[#0A0A0A] border border-white/5 p-4 rounded-xl">
          <p className="text-slate-500 text-[10px] uppercase">TOTAL LOGICAL STACKS</p>
          <p className="text-xl font-bold text-white mt-1">{stacks.length}</p>
        </div>
        <div className="bg-[#0A0A0A] border border-white/5 p-4 rounded-xl">
          <p className="text-slate-500 text-[10px] uppercase">HEALTHY</p>
          <p className="text-xl font-bold text-emerald-400 mt-1">
            {stacks.filter(s => s.status === "healthy").length}
          </p>
        </div>
        <div className="bg-[#0A0A0A] border border-white/5 p-4 rounded-xl">
          <p className="text-slate-500 text-[10px] uppercase">DEGRADED / OFFLINE</p>
          <p className="text-xl font-bold text-rose-400 mt-1">
            {stacks.filter(s => s.status === "degraded" || s.status === "offline").length}
          </p>
        </div>
        <div className="bg-[#0A0A0A] border border-white/5 p-4 rounded-xl">
          <p className="text-slate-500 text-[10px] uppercase">COHERENT NODES ENROLLED</p>
          <p className="text-xl font-bold text-indigo-400 mt-1">
            {stacks.reduce((acc, s) => acc + (s.memberAssetIds?.length || 0), 0)} devices
          </p>
        </div>
      </div>

      {/* Form Dialog Slider / Card */}
      <AnimatePresence>
        {isFormOpen && (
          <motion.div 
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="bg-[#080808] border border-white/10 rounded-xl p-5 overflow-hidden"
          >
            <div className="flex justify-between items-center border-b border-white/5 pb-3 mb-4">
              <h3 className="text-xs font-bold text-white uppercase flex items-center space-x-2 font-mono">
                <Shield className="h-4 w-4 text-indigo-400" />
                <span>{editingStack ? "Update Stack Parameters" : "Provision Next Logical Stack System"}</span>
              </h3>
              <button 
                onClick={() => setIsFormOpen(false)}
                className="text-slate-500 hover:text-white transition"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4 text-xs font-mono">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {/* Stack Name */}
                <div className="space-y-1.5">
                  <label className="text-slate-500 uppercase tracking-wider block text-[10px]">Stack Label / Ident</label>
                  <input
                    type="text"
                    required
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    placeholder="e.g. CORE-SWITCH-STACK-A"
                    className="w-full bg-black/40 border border-white/10 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-indigo-500 transition"
                  />
                </div>

                {/* Stack Type */}
                <div className="space-y-1.5">
                  <label className="text-slate-500 uppercase tracking-wider block text-[10px]">Logical Stack Type</label>
                  <select
                    value={formType}
                    onChange={(e) => setFormType(e.target.value as Stack["type"])}
                    className="w-full bg-black/40 border border-white/10 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-indigo-500 transition"
                  >
                    <option value="switch_stack">Switch Stack (VSF / IRF)</option>
                    <option value="server_cluster">Server High-Availability Cluster</option>
                    <option value="router_stack">Router Load-Balancer Stack</option>
                    <option value="storage_array">Storage Redundancy Array (RAID)</option>
                  </select>
                </div>

                {/* IP Address */}
                <div className="space-y-1.5">
                  <label className="text-slate-500 uppercase tracking-wider block text-[10px]">Assigned Cluster IP</label>
                  <input
                    type="text"
                    value={formIp}
                    onChange={(e) => setFormIp(e.target.value)}
                    placeholder="e.g. 10.0.1.10"
                    className="w-full bg-black/40 border border-white/10 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-indigo-500 transition"
                  />
                </div>

                {/* VLAN ID */}
                <div className="space-y-1.5">
                  <label className="text-slate-500 uppercase tracking-wider block text-[10px]">Segment VLAN ID</label>
                  <input
                    type="number"
                    value={formVlan}
                    onChange={(e) => setFormVlan(Number(e.target.value))}
                    className="w-full bg-black/40 border border-white/10 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-indigo-500 transition"
                  />
                </div>

                {/* Location */}
                <div className="space-y-1.5">
                  <label className="text-slate-500 uppercase tracking-wider block text-[10px]">Physical Location</label>
                  <input
                    type="text"
                    value={formLocation}
                    onChange={(e) => setFormLocation(e.target.value)}
                    placeholder="e.g. Server Room A - Cab 2"
                    className="w-full bg-black/40 border border-white/10 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-indigo-500 transition"
                  />
                </div>

                {/* Initial Status */}
                <div className="space-y-1.5">
                  <label className="text-slate-500 uppercase tracking-wider block text-[10px]">Initial Operating Status</label>
                  <select
                    value={formStatus}
                    onChange={(e) => setFormStatus(e.target.value as Stack["status"])}
                    className="w-full bg-black/40 border border-white/10 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-indigo-500 transition"
                  >
                    <option value="healthy">HEALTHY - Active Sync</option>
                    <option value="degraded">DEGRADED - Node Loss</option>
                    <option value="offline">OFFLINE - Handshake Timeout</option>
                    <option value="maintenance">MAINTENANCE - Diagnostic Lock</option>
                  </select>
                </div>
              </div>

              {/* Description */}
              <div className="space-y-1.5">
                <label className="text-slate-500 uppercase tracking-wider block text-[10px]">Functional Purpose Description</label>
                <textarea
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  placeholder="Summarize the core operating objectives and network segments managed by this logical stack assembly..."
                  rows={2}
                  className="w-full bg-black/40 border border-white/10 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-indigo-500 transition resize-none"
                />
              </div>

              {/* Member Hardware Assocation */}
              <div className="space-y-2">
                <label className="text-slate-500 uppercase tracking-wider block text-[10px]">
                  Associate Physical Hardware Nodes ({formMembers.length} selected)
                </label>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2 max-h-40 overflow-y-auto bg-black/30 border border-white/5 p-3 rounded-xl scrollbar-thin">
                  {assets.map((asset) => {
                    const isSelected = formMembers.includes(asset.id);
                    return (
                      <button
                        type="button"
                        key={asset.id}
                        onClick={() => handleToggleMember(asset.id)}
                        className={`text-left px-3 py-2 rounded-lg border transition flex items-center justify-between cursor-pointer ${
                          isSelected 
                            ? "bg-indigo-500/10 border-indigo-500/40 text-indigo-400 font-bold" 
                            : "bg-transparent border-white/5 text-slate-400 hover:bg-white/5"
                        }`}
                      >
                        <div className="truncate pr-2">
                          <p className="font-semibold truncate text-[11px]">{asset.name}</p>
                          <p className="text-[9px] text-slate-500 truncate capitalize">{asset.type} • {asset.ipAddress}</p>
                        </div>
                        <span className={`w-3.5 h-3.5 rounded flex items-center justify-center border text-[9px] font-bold ${
                          isSelected ? "bg-indigo-500 border-indigo-400 text-white" : "border-slate-600"
                        }`}>
                          {isSelected && "✓"}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Form Actions */}
              <div className="flex justify-end space-x-3 pt-2">
                <button
                  type="button"
                  onClick={() => setIsFormOpen(false)}
                  className="bg-white/5 hover:bg-white/10 text-slate-300 border border-white/5 px-4 py-2 rounded-xl text-xs font-mono font-bold transition cursor-pointer"
                >
                  CANCEL
                </button>
                <button
                  type="submit"
                  disabled={isActionLoading === "submitting"}
                  className="bg-indigo-600 hover:bg-indigo-500 text-white px-5 py-2 rounded-xl text-xs font-mono font-bold transition cursor-pointer flex items-center space-x-2 shadow-md"
                >
                  {isActionLoading === "submitting" ? (
                    <>
                      <RefreshCw className="h-3 w-3 animate-spin" />
                      <span>PROVISIONING...</span>
                    </>
                  ) : (
                    <span>{editingStack ? "COMMIT PARAMETERS" : "INITIALIZE ASSEMBLY"}</span>
                  )}
                </button>
              </div>
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Content: Split layout (Left: Stack List, Right: Selected Stack Detail) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Side: Stacks Registry List (7 Cols) */}
        <div className="lg:col-span-7 space-y-4">
          <div className="bg-[#0A0A0A] border border-white/5 rounded-xl p-4 shadow-sm">
            {/* Filter Ribbons */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 justify-between mb-4">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-500" />
                <input
                  type="text"
                  placeholder="Search stacks by name, IP, purpose..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full bg-black/30 border border-white/5 rounded-xl pl-9 pr-3 py-2 text-xs text-white focus:outline-none focus:border-indigo-500 transition font-mono"
                />
              </div>

              <div className="flex items-center gap-2 font-mono text-xs">
                {/* Type Filter */}
                <select
                  value={filterType}
                  onChange={(e) => setFilterType(e.target.value)}
                  className="bg-black/30 border border-white/5 rounded-xl px-2.5 py-2 text-slate-300 focus:outline-none"
                >
                  <option value="all">All Types</option>
                  <option value="switch_stack">Switch Stack</option>
                  <option value="server_cluster">Server Cluster</option>
                  <option value="router_stack">Router Stack</option>
                  <option value="storage_array">Storage Stack</option>
                </select>

                {/* Status Filter */}
                <select
                  value={filterStatus}
                  onChange={(e) => setFilterStatus(e.target.value)}
                  className="bg-black/30 border border-white/5 rounded-xl px-2.5 py-2 text-slate-300 focus:outline-none"
                >
                  <option value="all">All Statuses</option>
                  <option value="healthy">Healthy</option>
                  <option value="degraded">Degraded</option>
                  <option value="offline">Offline</option>
                  <option value="maintenance">Maintenance</option>
                </select>
              </div>
            </div>

            {/* List container */}
            <div className="space-y-2">
              {filteredStacks.length === 0 ? (
                <div className="text-center py-12 text-slate-500 font-mono space-y-2 bg-black/10 border border-dashed border-white/5 rounded-xl">
                  <Layers className="h-8 w-8 mx-auto text-slate-600 animate-pulse" />
                  <p className="text-xs">No logical stack assemblies resolved matching active parameters.</p>
                </div>
              ) : (
                filteredStacks.map((stack) => {
                  const isSelected = selectedStackId === stack.id;
                  const memberCount = stack.memberAssetIds?.length || 0;

                  return (
                    <div
                      key={stack.id}
                      onClick={() => setSelectedStackId(stack.id)}
                      className={`text-left p-4 rounded-xl border transition cursor-pointer flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 ${
                        isSelected 
                          ? "bg-white/5 border-indigo-500/30 shadow-lg" 
                          : "bg-transparent border-white/5 hover:bg-white/5"
                      }`}
                    >
                      <div className="space-y-1 min-w-0 flex-1">
                        <div className="flex items-center space-x-2">
                          <span className={`px-2 py-0.5 rounded text-[9px] font-bold uppercase tracking-wide border ${getStatusBadgeClass(stack.status)}`}>
                            {stack.status}
                          </span>
                          <span className="text-[10px] uppercase text-slate-500 font-mono">
                            VLAN {stack.vlanId || 10}
                          </span>
                        </div>
                        <h4 className="font-semibold text-white truncate text-sm">{stack.name}</h4>
                        <p className="text-[11px] text-slate-500 truncate max-w-sm font-mono leading-relaxed">
                          {stack.description || "No logical description registered."}
                        </p>
                      </div>

                      <div className="flex items-center space-x-4 shrink-0 font-mono text-right text-xs">
                        <div>
                          <p className="text-sky-400 font-bold">{stack.ipAddress || "NO_IP"}</p>
                          <p className="text-[10px] text-slate-500 uppercase">{memberCount} member hardware</p>
                        </div>

                        {/* Control Actions directly on row */}
                        <div className="flex items-center space-x-1.5" onClick={(e) => e.stopPropagation()}>
                          <button
                            onClick={() => handleDiagnoseStack(stack)}
                            disabled={isActionLoading === `diagnosing_${stack.id}`}
                            title="Run diagnosis diagnostic log"
                            className="p-1.5 bg-[#111111] hover:bg-indigo-500/10 hover:text-indigo-400 text-slate-500 rounded border border-white/5 hover:border-indigo-500/20 transition cursor-pointer"
                          >
                            <Play className={`h-3.5 w-3.5 ${isActionLoading === `diagnosing_${stack.id}` ? 'animate-spin text-indigo-400' : ''}`} />
                          </button>
                          <button
                            onClick={() => handleOpenEdit(stack)}
                            title="Edit configurations"
                            className="p-1.5 bg-[#111111] hover:bg-emerald-500/10 hover:text-emerald-400 text-slate-500 rounded border border-white/5 hover:border-emerald-500/20 transition cursor-pointer"
                          >
                            <Edit2 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => handleDelete(stack.id, stack.name)}
                            disabled={isActionLoading === `deleting_${stack.id}`}
                            title="Deallocate stack"
                            className="p-1.5 bg-[#111111] hover:bg-rose-500/10 hover:text-rose-400 text-slate-500 rounded border border-white/5 hover:border-rose-500/20 transition cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* Right Side: Detailed Inspect View (5 Cols) */}
        <div className="lg:col-span-5">
          <AnimatePresence mode="wait">
            {selectedStack ? (
              <motion.div
                key={selectedStack.id}
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                className="bg-[#0A0A0A] border border-indigo-500/10 rounded-xl p-5 shadow-sm space-y-5 text-xs font-mono"
              >
                {/* Header info */}
                <div className="border-b border-white/5 pb-3">
                  <div className="flex justify-between items-start mb-2">
                    <div className="flex items-center space-x-2">
                      {getStatusIcon(selectedStack.status)}
                      <span className="font-bold text-white tracking-tight uppercase text-sm">
                        {selectedStack.name}
                      </span>
                    </div>
                    <span className="text-slate-500 text-[10px]">
                      ID: {selectedStack.id.substring(0, 10)}...
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400 leading-relaxed mb-1.5">
                    {selectedStack.description || "No administrative description provided for this logical hardware assembly."}
                  </p>
                  <div className="flex flex-wrap gap-2 text-[9px] uppercase font-bold mt-2">
                    <span className="bg-indigo-500/10 text-indigo-400 border border-indigo-500/15 px-2 py-0.5 rounded">
                      {selectedStack.type.replace("_", " ")}
                    </span>
                    <span className="bg-white/5 text-slate-400 border border-white/5 px-2 py-0.5 rounded">
                      IP: {selectedStack.ipAddress}
                    </span>
                    <span className="bg-white/5 text-slate-400 border border-white/5 px-2 py-0.5 rounded">
                      VLAN {selectedStack.vlanId || 10}
                    </span>
                  </div>
                </div>

                {/* Properties list */}
                <div className="bg-black/30 border border-white/5 p-3 rounded-xl space-y-2 leading-relaxed">
                  <div className="flex justify-between">
                    <span className="text-slate-500">CAB LOCATION</span>
                    <span className="text-white font-semibold">{selectedStack.location || "N/A"}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">VIRTUAL FABRIC LINK</span>
                    <span className="text-emerald-400 font-bold">STABLE SYNC</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">INITIAL DEPLOYED</span>
                    <span className="text-slate-400">
                      {selectedStack.createdAt ? new Date(selectedStack.createdAt).toLocaleDateString() : "N/A"}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">LAST OPERATIONAL CHECK</span>
                    <span className="text-indigo-400">
                      {selectedStack.updatedAt ? new Date(selectedStack.updatedAt).toLocaleTimeString() : "N/A"}
                    </span>
                  </div>
                </div>

                {/* Member Hardware list */}
                <div className="space-y-3">
                  <div className="flex justify-between items-center text-[10px] text-slate-500 uppercase tracking-wider font-semibold">
                    <span>ASSOCIATED MEMBER DEVICES</span>
                    <span>{selectedStack.memberAssetIds?.length || 0} TOTAL</span>
                  </div>

                  {(!selectedStack.memberAssetIds || selectedStack.memberAssetIds.length === 0) ? (
                    <div className="text-center py-6 text-slate-600 bg-black/10 border border-dashed border-white/5 rounded-xl">
                      No associated hardware members enrolled. Add assets to configure routing replication.
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-56 overflow-y-auto scrollbar-thin">
                      {assets
                        .filter(a => selectedStack.memberAssetIds.includes(a.id))
                        .map((asset) => (
                          <div 
                            key={asset.id} 
                            className="bg-black/40 border border-white/5 rounded-xl p-3 flex items-center justify-between"
                          >
                            <div className="space-y-1 min-w-0 pr-2">
                              <p className="font-bold text-white truncate">{asset.name}</p>
                              <p className="text-[10px] text-slate-500 truncate capitalize">
                                {asset.type.replace("_", " ")} • Serial: {asset.serial}
                              </p>
                              <p className="text-[10px] text-sky-400 font-mono truncate">{asset.ipAddress}</p>
                            </div>
                            <div className="text-right shrink-0">
                              <span className={`px-2 py-0.5 rounded text-[9px] font-bold uppercase ${
                                asset.status === "active" 
                                  ? "bg-emerald-500/10 border border-emerald-500/20 text-emerald-400" 
                                  : "bg-rose-500/10 border border-rose-500/20 text-rose-400"
                              }`}>
                                {asset.status}
                              </span>
                              <p className="text-[10px] text-slate-500 font-mono mt-1">Ping: {asset.ping}ms</p>
                            </div>
                          </div>
                        ))}
                    </div>
                  )}
                </div>

                {/* Quick actions bar */}
                <div className="border-t border-white/5 pt-4 flex gap-2">
                  <button
                    onClick={() => handleDiagnoseStack(selectedStack)}
                    disabled={isActionLoading === `diagnosing_${selectedStack.id}`}
                    className="flex-1 bg-indigo-600 hover:bg-indigo-500 text-white py-2 rounded-xl text-xs font-mono font-bold transition flex items-center justify-center space-x-2 cursor-pointer"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${isActionLoading === `diagnosing_${selectedStack.id}` ? 'animate-spin' : ''}`} />
                    <span>RUN DIAGNOSTIC PING</span>
                  </button>
                  <button
                    onClick={() => handleOpenEdit(selectedStack)}
                    className="bg-white/5 hover:bg-white/10 text-slate-300 border border-white/5 px-4 py-2 rounded-xl text-xs font-mono font-bold transition cursor-pointer"
                  >
                    EDIT Stack
                  </button>
                </div>
              </motion.div>
            ) : (
              <div className="bg-[#0A0A0A] border border-white/5 rounded-xl p-10 text-center font-mono text-xs text-slate-500 space-y-2">
                <Info className="h-8 w-8 text-slate-600 mx-auto animate-pulse" />
                <p>Select a Logical Stack assembly to view detailed member matrix, ping statistics, and routing logs.</p>
              </div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
