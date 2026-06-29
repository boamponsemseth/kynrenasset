import React, { useState, useEffect } from "react";
import { 
  User, Mail, Shield, Activity, Cpu, Layers, Wifi, Smartphone, Laptop, 
  Printer, Radio, Play, Send, MessageSquare, CheckCircle2, AlertTriangle, 
  Palette, Check, Globe, MapPin, Battery, Terminal, Search, Lock, UserCheck, RefreshCw
} from "lucide-react";
import { Asset, User as DbUser, Log } from "../types";
import { getLocalIPAddress } from "../lib/ipDiscovery";


interface UserProfileCabinetProps {
  userProfile: {
    name: string;
    email: string;
    role: string;
    avatarSeed: string;
    status: string;
    operatorLevel: string;
  };
  setUserProfile: React.Dispatch<React.SetStateAction<{
    name: string;
    email: string;
    role: string;
    avatarSeed: string;
    status: string;
    operatorLevel: string;
  }>>;
  currentTheme: string;
  setCurrentTheme: (theme: string) => void;
  assets: Asset[];
  users: DbUser[];
  logs: Log[];
  onAddLog: (log: Omit<Log, "id" | "timestamp">) => void;
  deviceIp: string;
  setDeviceIp?: (ip: string) => void;
  connectionType: string;
  isLightMode?: boolean;
  setIsLightMode?: (val: boolean) => void;
}

export default function UserProfileCabinet({
  userProfile,
  setUserProfile,
  currentTheme,
  setCurrentTheme,
  assets,
  users,
  logs,
  onAddLog,
  deviceIp,
  setDeviceIp,
  connectionType,
  isLightMode: isLightModeProp,
  setIsLightMode: setIsLightModeProp
}: UserProfileCabinetProps) {
  // Local light mode sync fallback
  const [localIsLight, setLocalIsLight] = useState(() => {
    return localStorage.getItem("kynrennetcore_light_mode") === "true";
  });
  const isLightMode = isLightModeProp !== undefined ? isLightModeProp : localIsLight;
  const setIsLightMode = (val: boolean) => {
    if (setIsLightModeProp) {
      setIsLightModeProp(val);
    } else {
      setLocalIsLight(val);
      localStorage.setItem("kynrennetcore_light_mode", String(val));
    }
  };

  // Local states for editing profile
  const [isEditing, setIsEditing] = useState(false);
  const [editName, setEditName] = useState(userProfile.name);
  const [editEmail, setEditEmail] = useState(userProfile.email);
  const [editRole, setEditRole] = useState(userProfile.role);
  const [editAvatar, setEditAvatar] = useState(userProfile.avatarSeed);
  const [editDeviceIp, setEditDeviceIp] = useState(deviceIp);

  const [ipAddressing, setIpAddressing] = useState<"dhcp" | "static">(() => {
    return (localStorage.getItem("kynrennetcore_ip_addressing") as "dhcp" | "static") || "static";
  });
  const [editIpAddressing, setEditIpAddressing] = useState<"dhcp" | "static">(ipAddressing);

  const [luminescence, setLuminescence] = useState<"dark" | "light" | "system">(() => {
    return (localStorage.getItem("kynrennetcore_luminescence") as "dark" | "light" | "system") || "dark";
  });

  useEffect(() => {
    localStorage.setItem("kynrennetcore_luminescence", luminescence);
    const root = document.documentElement;

    const applyLuminescence = () => {
      let isLight = false;
      if (luminescence === "light") {
        isLight = true;
      } else if (luminescence === "system") {
        isLight = !window.matchMedia("(prefers-color-scheme: dark)").matches;
      }

      if (isLight) {
        root.classList.add("light");
        setIsLightMode(true);
      } else {
        root.classList.remove("light");
        setIsLightMode(false);
      }
    };

    applyLuminescence();

    if (luminescence === "system") {
      const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
      const listener = () => applyLuminescence();
      mediaQuery.addEventListener("change", listener);
      return () => mediaQuery.removeEventListener("change", listener);
    }
  }, [luminescence]);

  // Keep editDeviceIp in sync when deviceIp changes
  useEffect(() => {
    setEditDeviceIp(deviceIp);
  }, [deviceIp]);

  // Messaging States
  const [selectedRecipient, setSelectedRecipient] = useState<string>("all");
  const [customRecipientName, setCustomRecipientName] = useState("");
  const [messageText, setMessageText] = useState("");
  const [messagePriority, setMessagePriority] = useState<"low" | "standard" | "secure" | "critical">("standard");
  const [sentMessages, setSentMessages] = useState<Array<{
    id: string;
    sender: string;
    recipient: string;
    message: string;
    priority: string;
    timestamp: string;
  }>>([]);

  // Popup Modal state when message is sent
  const [showPopup, setShowPopup] = useState(false);
  const [popupDetails, setPopupDetails] = useState<{
    txId: string;
    sender: string;
    recipientName: string;
    message: string;
    priority: string;
    signalQuality: number;
    packetSize: number;
    encryption: string;
  } | null>(null);

  // Diagnostic states for assigned devices
  const [pingingAssetId, setPingingAssetId] = useState<string | null>(null);
  const [beaconAssetId, setBeaconAssetId] = useState<string | null>(null);
  const [diagnosticLogs, setDiagnosticLogs] = useState<string[]>([]);
  const [logFilter, setLogFilter] = useState<"all" | "info" | "warning" | "critical">("all");

  // Client telemetry specs simulated
  const [clientSpecs, setClientSpecs] = useState({
    cores: navigator.hardwareConcurrency || 8,
    memory: (navigator as any).deviceMemory || 16,
    browser: navigator.userAgent.split(" ").slice(-2).join(" "),
    platform: navigator.platform || "x86_64 Link",
    sessionUptime: 0
  });

  useEffect(() => {
    const timer = setInterval(() => {
      setClientSpecs(prev => ({ ...prev, sessionUptime: prev.sessionUptime + 1 }));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Filter assets assigned to this user
  const assignedAssets = assets.filter(
    asset => 
      asset.assignedTo && 
      (asset.assignedTo.toLowerCase() === userProfile.email.toLowerCase() || 
       asset.assignedTo.toLowerCase() === userProfile.name.toLowerCase() ||
       asset.assignedTo.toLowerCase() === "staff@company.com") // fallback / company default
  );

  // Local handler to save updated profile
  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    setUserProfile({
      ...userProfile,
      name: editName,
      email: editEmail,
      role: editRole,
      avatarSeed: editAvatar
    });
    localStorage.setItem("kynrennetcore_ip_addressing", editIpAddressing);
    setIpAddressing(editIpAddressing);
    if (setDeviceIp) {
      setDeviceIp(editDeviceIp);
      localStorage.setItem("nvr_device_ip", editDeviceIp);
    }
    setIsEditing(false);
    onAddLog({
      type: "active_session",
      severity: "info",
      message: "User Profile Updated",
      details: `Operator details saved: ${editName} (${editEmail}) [${editRole}] with device IP [${editDeviceIp}] (${editIpAddressing.toUpperCase()})`
    });
  };

  // Triggering device ping
  const handleExecutePing = (assetId: string, name: string) => {
    setPingingAssetId(assetId);
    setDiagnosticLogs(prev => [`[INFO] Establishing ICMP Socket to ${name}...`, ...prev]);
    
    setTimeout(() => {
      const pingMs = Math.floor(Math.random() * 15) + 3;
      setPingingAssetId(null);
      setDiagnosticLogs(prev => [
        `[SUCCESS] Response from ${name}: bytes=32 time=${pingMs}ms TTL=64`,
        ...prev
      ]);
      onAddLog({
        type: "diagnostic",
        severity: "info",
        message: `Device Ping Diagnostic: ${name}`,
        details: `Operator initiated direct ping to ${name}. Status: ALIVE. Latency: ${pingMs}ms.`
      });
    }, 1200);
  };

  // Triggering device beacon
  const handleTriggerBeacon = (assetId: string, name: string) => {
    setBeaconAssetId(assetId);
    setDiagnosticLogs(prev => [`[BEACON] Broadcasting visual hardware flash beacon to ${name}...`, ...prev]);
    
    setTimeout(() => {
      setBeaconAssetId(null);
      setDiagnosticLogs(prev => [`[SUCCESS] Hardware locator beacon successfully acknowledged by ${name}.`, ...prev]);
      onAddLog({
        type: "diagnostic",
        severity: "warning",
        message: `Beacon Pinpoint Transmitted: ${name}`,
        details: `Visual signaling indicator deployed on assigned device ${name}. Serial: ${assets.find(a => a.id === assetId)?.serial || "N/A"}.`
      });
    }, 3000);
  };

  // Messaging trigger & popup display
  const handleSendMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!messageText.trim()) return;

    let targetName = "";
    if (selectedRecipient === "all") {
      targetName = "All Active Personnel (Broadcast)";
    } else if (selectedRecipient === "custom") {
      targetName = customRecipientName.trim() || "Remote Staff";
    } else {
      const match = users.find(u => u.id === selectedRecipient);
      targetName = match ? `${match.name} (${match.role})` : selectedRecipient;
    }

    const txId = `TX-${Math.floor(100000 + Math.random() * 900000)}`;
    const newMsg = {
      id: txId,
      sender: userProfile.name,
      recipient: targetName,
      message: messageText,
      priority: messagePriority,
      timestamp: new Date().toISOString()
    };

    setSentMessages(prev => [newMsg, ...prev]);

    // Setup popup details
    setPopupDetails({
      txId,
      sender: userProfile.name,
      recipientName: targetName,
      message: messageText,
      priority: messagePriority.toUpperCase(),
      signalQuality: Math.floor(Math.random() * 24) + 76, // 76% - 99%
      packetSize: messageText.length * 2 + 128, // dummy byte size calculation
      encryption: "AES-256 GCM KynrenNetcore Shielded"
    });

    setShowPopup(true);
    setMessageText("");

    // Add log
    onAddLog({
      type: "active_session",
      severity: messagePriority === "critical" ? "warning" : "info",
      message: `Secure Message Sent to ${targetName}`,
      details: `Operator ${userProfile.name} dispatched secure cryptographic envelope [${txId}] to ${targetName}. Priority: ${messagePriority}.`
    });
  };

  // Format uptime
  const formatUptime = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}m ${s}s`;
  };

  // Filter logs relevant to the user's active name, email, or their assigned devices
  const filteredUserLogs = logs.filter(log => {
    const matchesKeyword = 
      log.message.toLowerCase().includes(userProfile.name.toLowerCase()) ||
      log.details.toLowerCase().includes(userProfile.name.toLowerCase()) ||
      log.details.toLowerCase().includes(userProfile.email.toLowerCase()) ||
      assignedAssets.some(a => log.message.toLowerCase().includes(a.name.toLowerCase()) || log.details.toLowerCase().includes(a.name.toLowerCase()));
    
    if (!matchesKeyword && log.type !== "active_session") return false;
    if (logFilter === "all") return true;
    return log.severity === logFilter;
  });

  return (
    <div className="space-y-6">
      {/* HUD HEADER PANEL */}
      <div className="bg-black/60 border border-white/5 rounded-2xl p-6 relative overflow-hidden backdrop-blur-md">
        <div className="absolute top-0 right-0 w-96 h-96 bg-indigo-500/5 rounded-full blur-3xl -z-10"></div>
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex items-center space-x-5">
            {/* Avatar block */}
            <div className="relative group shrink-0">
              <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-indigo-500 via-purple-500 to-pink-500 p-0.5 shadow-lg shadow-indigo-500/10 transition-transform group-hover:scale-105">
                <div className="w-full h-full rounded-2xl bg-[#09090b] flex items-center justify-center">
                  <User className="h-8 w-8 text-indigo-400" />
                </div>
              </div>
              <span className="absolute -bottom-1 -right-1 w-4 h-4 bg-emerald-500 rounded-full border-2 border-[#09090b] animate-pulse" title="Active Online State"></span>
            </div>

            <div>
              <div className="flex items-center space-x-2.5">
                <h1 className="text-lg font-bold text-white tracking-tight">{userProfile.name}</h1>
                <span className="bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 text-[9px] font-bold px-2 py-0.5 rounded uppercase tracking-wider">
                  {userProfile.operatorLevel}
                </span>
              </div>
              <p className="text-xs text-indigo-400 font-mono font-semibold mt-0.5">{userProfile.role}</p>
              <div className="flex items-center space-x-4 mt-2 text-[10px] text-slate-500 font-mono">
                <span className="flex items-center"><Mail className="h-3 w-3 mr-1 text-slate-400" /> {userProfile.email}</span>
                <span className="flex items-center"><Shield className="h-3 w-3 mr-1 text-slate-400" /> Status: {userProfile.status}</span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => {
                setEditName(userProfile.name);
                setEditEmail(userProfile.email);
                setEditRole(userProfile.role);
                setEditAvatar(userProfile.avatarSeed);
                setIsEditing(!isEditing);
              }}
              className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs px-4 py-2.5 rounded-xl transition flex items-center space-x-2 cursor-pointer border border-indigo-500/20 shadow-md shadow-indigo-600/10"
            >
              <UserCheck className="h-3.5 w-3.5" />
              <span>{isEditing ? "CLOSE SETTINGS" : "EDIT OPERATOR PARAMETERS"}</span>
            </button>
          </div>
        </div>

        {/* PROFILE EDIT FORM DRAWER */}
        {isEditing && (
          <form onSubmit={handleSaveProfile} className="mt-6 pt-6 border-t border-white/5 grid grid-cols-1 md:grid-cols-2 gap-4 font-mono text-xs">
            <div className="space-y-1.5">
              <label className="text-[10px] text-slate-400 uppercase font-bold block">Operator Handle</label>
              <input
                type="text"
                required
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="w-full bg-black/50 border border-white/10 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-indigo-500"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-[10px] text-slate-400 uppercase font-bold block">Secure Email Node</label>
              <input
                type="email"
                required
                value={editEmail}
                onChange={(e) => setEditEmail(e.target.value)}
                className="w-full bg-black/50 border border-white/10 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-indigo-500"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-[10px] text-slate-400 uppercase font-bold block">Staff Role &amp; Credentials</label>
              <select
                value={editRole}
                onChange={(e) => setEditRole(e.target.value)}
                className="w-full bg-black/50 border border-white/10 rounded-xl px-3 py-2 text-slate-300 focus:outline-none focus:border-indigo-500"
              >
                <option value="Lead Systems & Security Engineer">Lead Systems &amp; Security Engineer</option>
                <option value="Network Core Architect">Network Core Architect</option>
                <option value="IT Helpdesk Specialist">IT Helpdesk Specialist</option>
                <option value="Infrastructure Auditor">Infrastructure Auditor</option>
              </select>
            </div>
             <div className="space-y-1.5">
              <label className="text-[10px] text-slate-400 uppercase font-bold block">IP Allocation Mode</label>
              <select
                value={editIpAddressing}
                onChange={(e) => {
                  const mode = e.target.value as "dhcp" | "static";
                  setEditIpAddressing(mode);
                  if (mode === "dhcp") {
                    // Try to resolve host local private IP address using WebRTC
                    getLocalIPAddress().then((localIp) => {
                      setEditDeviceIp(localIp);
                    }).catch(() => {
                      setEditDeviceIp("192.168.1.100");
                    });
                  }
                }}
                className="w-full bg-black/50 border border-white/10 rounded-xl px-3 py-2 text-slate-300 focus:outline-none focus:border-indigo-500"
              >
                <option value="dhcp">DHCP (Auto Dynamic NIC)</option>
                <option value="static">Static (Manual Configuration)</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-[10px] text-slate-400 uppercase font-bold block">Operator IP Address</label>
              <input
                type="text"
                required
                disabled={editIpAddressing === "dhcp"}
                value={editDeviceIp}
                onChange={(e) => setEditDeviceIp(e.target.value)}
                className="w-full bg-black/50 border border-white/10 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed"
                placeholder="e.g. 192.168.1.100 or fe80::5c62:38ff:feca:51b0"
              />
            </div>
            <div className="md:col-span-2 flex justify-end space-x-2 pt-2">
              <button
                type="button"
                onClick={() => setIsEditing(false)}
                className="bg-white/5 hover:bg-white/10 text-slate-300 px-4 py-2 rounded-xl transition"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold px-5 py-2 rounded-xl transition"
              >
                Save Profile State
              </button>
            </div>
          </form>
        )}
      </div>

      {/* 2-COLUMN BENTO GRID */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* LEFT COMPACT MODULES: Themes, Client Telemetry, Assigned Topology */}
        <div className="lg:col-span-5 space-y-6">
          
          {/* THEME & COLOR PALETTE CONTROLLERS */}
          <div className="bg-black/40 border border-white/5 rounded-2xl p-5 space-y-4">
            <div className="flex items-center space-x-2 border-b border-white/5 pb-3">
              <Palette className="h-4 w-4 text-indigo-400" />
              <div>
                <h3 className="text-xs font-bold text-white uppercase tracking-wider">Display Theme &amp; Color Palette</h3>
                <p className="text-[10px] text-slate-500 font-mono">Re-calibrate immediate interface skin look &amp; feel attributes.</p>
              </div>
            </div>

            {/* Global Light / Dark / System Luminescence Selector */}
            <div className="flex flex-col space-y-2 p-3 rounded-xl border border-white/5 bg-black/40 font-mono text-xs">
              <div className="space-y-0.5">
                <span className="font-bold text-white block">System Luminescence</span>
                <span className="text-[9px] text-slate-500 block">Switch between light, dark or system-specific preference.</span>
              </div>
              <div className="grid grid-cols-3 gap-1 bg-black/60 p-1 rounded-xl border border-white/5">
                {(["dark", "light", "system"] as const).map((mode) => {
                  const isActive = luminescence === mode;
                  return (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => {
                        setLuminescence(mode);
                        onAddLog({
                          type: "active_session",
                          severity: "info",
                          message: "Luminescence mode switched",
                          details: `System luminescence target shifted to [${mode.toUpperCase()}].`
                        });
                      }}
                      className={`py-1.5 rounded-lg text-[9px] font-bold uppercase transition-all duration-150 cursor-pointer text-center ${
                        isActive
                          ? "bg-indigo-600 border border-indigo-500 text-white font-black shadow"
                          : "text-slate-400 hover:text-white bg-transparent border border-transparent"
                      }`}
                    >
                      {mode === "dark" && "🌙 Dark"}
                      {mode === "light" && "☀️ Light"}
                      {mode === "system" && "💻 System"}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 font-mono text-xs">
              <button
                onClick={() => {
                  setCurrentTheme("cyber-obsidian");
                  onAddLog({ type: "active_session", severity: "info", message: "Theme changed", details: "Active UI skin mapped to Cyber Obsidian Theme." });
                }}
                className={`p-3 rounded-xl border text-left flex flex-col justify-between transition cursor-pointer ${
                  currentTheme === "cyber-obsidian" 
                    ? "border-indigo-500 bg-indigo-950/20" 
                    : "border-white/5 bg-black/40 hover:border-white/10 hover:bg-white/[0.01]"
                }`}
              >
                <span className="font-bold text-[10px] text-white">Cyber Obsidian</span>
                <div className="flex space-x-1 mt-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-indigo-500"></span>
                  <span className="w-2.5 h-2.5 rounded-full bg-[#0a0a0a]"></span>
                </div>
              </button>

              <button
                onClick={() => {
                  setCurrentTheme("amber-crt");
                  onAddLog({ type: "active_session", severity: "info", message: "Theme changed", details: "Active UI skin mapped to Amber CRT Monochromatic Terminal." });
                }}
                className={`p-3 rounded-xl border text-left flex flex-col justify-between transition cursor-pointer ${
                  currentTheme === "amber-crt" 
                    ? "border-amber-500 bg-amber-950/30" 
                    : "border-white/5 bg-black/40 hover:border-white/10 hover:bg-white/[0.01]"
                }`}
              >
                <span className="font-bold text-[10px] text-amber-500">Amber CRT</span>
                <div className="flex space-x-1 mt-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-500"></span>
                  <span className="w-2.5 h-2.5 rounded-full bg-[#110a04]"></span>
                </div>
              </button>

              <button
                onClick={() => {
                  setCurrentTheme("matrix-green");
                  onAddLog({ type: "active_session", severity: "info", message: "Theme changed", details: "Active UI skin mapped to Digital Rain Matrix Green." });
                }}
                className={`p-3 rounded-xl border text-left flex flex-col justify-between transition cursor-pointer ${
                  currentTheme === "matrix-green" 
                    ? "border-emerald-500 bg-emerald-950/20" 
                    : "border-white/5 bg-black/40 hover:border-white/10 hover:bg-white/[0.01]"
                }`}
              >
                <span className="font-bold text-[10px] text-emerald-400">Matrix Green</span>
                <div className="flex space-x-1 mt-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500"></span>
                  <span className="w-2.5 h-2.5 rounded-full bg-[#030f05]"></span>
                </div>
              </button>

              <button
                onClick={() => {
                  setCurrentTheme("royal-steel");
                  onAddLog({ type: "active_session", severity: "info", message: "Theme changed", details: "Active UI skin mapped to Royal Navy Steel Palette." });
                }}
                className={`p-3 rounded-xl border text-left flex flex-col justify-between transition cursor-pointer ${
                  currentTheme === "royal-steel" 
                    ? "border-blue-500 bg-blue-950/20" 
                    : "border-white/5 bg-black/40 hover:border-white/10 hover:bg-white/[0.01]"
                }`}
              >
                <span className="font-bold text-[10px] text-blue-400">Royal Steel</span>
                <div className="flex space-x-1 mt-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-blue-500"></span>
                  <span className="w-2.5 h-2.5 rounded-full bg-slate-900"></span>
                </div>
              </button>
            </div>
          </div>

          {/* REAL-TIME CLIENT HARDWARE SPECTROMETER */}
          <div className="bg-black/40 border border-white/5 rounded-2xl p-5 space-y-4">
            <div className="flex items-center space-x-2 border-b border-white/5 pb-3">
              <Activity className="h-4 w-4 text-emerald-400" />
              <div>
                <h3 className="text-xs font-bold text-white uppercase tracking-wider">Client Diagnostic Node</h3>
                <p className="text-[10px] text-slate-500 font-mono">Live local machine hardware sockets &amp; coordinates.</p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 font-mono text-[10px] text-slate-400">
              <div className="bg-white/[0.01] border border-white/5 p-2.5 rounded-xl space-y-1 col-span-2">
                <span className="text-[8px] text-slate-500 uppercase font-bold block">Client IP Address &amp; Host Name</span>
                <span className="text-white font-bold block truncate">
                  {deviceIp} 
                  <span className="text-indigo-400 ml-1.5 font-mono text-[9px] bg-indigo-500/10 border border-indigo-500/20 px-1.5 py-0.5 rounded font-bold uppercase">
                    KYNREN-NETCORE-OP-L5
                  </span>
                  <span className="ml-1.5 text-emerald-400 font-mono text-[9px] bg-emerald-500/10 border border-emerald-500/20 px-1.5 py-0.5 rounded font-bold uppercase">
                    {ipAddressing === "dhcp" ? "DHCP" : "STATIC"}
                  </span>
                </span>
              </div>
              <div className="bg-white/[0.01] border border-white/5 p-2.5 rounded-xl space-y-1">
                <span className="text-[8px] text-slate-500 uppercase font-bold block">ISP &amp; Host Provider</span>
                <span className="text-white font-bold block truncate" title={connectionType}>{connectionType.substring(0, 18)}</span>
              </div>
              <div className="bg-white/[0.01] border border-white/5 p-2.5 rounded-xl space-y-1">
                <span className="text-[8px] text-slate-500 uppercase font-bold block">Logical CPU Cores</span>
                <span className="text-white font-bold block">{clientSpecs.cores} Physical Cores</span>
              </div>
              <div className="bg-white/[0.01] border border-white/5 p-2.5 rounded-xl space-y-1">
                <span className="text-[8px] text-slate-500 uppercase font-bold block">Host Virtual Memory</span>
                <span className="text-white font-bold block">~{clientSpecs.memory} GB System RAM</span>
              </div>
              <div className="bg-white/[0.01] border border-white/5 p-2.5 rounded-xl space-y-1">
                <span className="text-[8px] text-slate-500 uppercase font-bold block">Runtime Environment</span>
                <span className="text-indigo-400 font-bold block truncate">{clientSpecs.browser}</span>
              </div>
              <div className="bg-white/[0.01] border border-white/5 p-2.5 rounded-xl space-y-1">
                <span className="text-[8px] text-slate-500 uppercase font-bold block">Continuous Session Uptime</span>
                <span className="text-emerald-400 font-bold block">{formatUptime(clientSpecs.sessionUptime)}</span>
              </div>
            </div>
          </div>

          {/* DEDICATED ASSIGNED TOPOLOGY DIAGRAM */}
          <div className="bg-black/40 border border-white/5 rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between border-b border-white/5 pb-3">
              <div className="flex items-center space-x-2">
                <Layers className="h-4 w-4 text-indigo-400 animate-pulse" />
                <div>
                  <h3 className="text-xs font-bold text-white uppercase tracking-wider">Assigned Device Topology</h3>
                  <p className="text-[10px] text-slate-500 font-mono">Interactive logical loop map of owned nodes.</p>
                </div>
              </div>
              <span className="text-[9px] bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 font-bold px-2 py-0.5 rounded uppercase font-mono">
                {assignedAssets.length} Nodes
              </span>
            </div>

            {/* SVG Visual assigned device map */}
            <div className="h-[220px] bg-black/60 rounded-xl border border-white/5 relative flex items-center justify-center overflow-hidden">
              <div className="absolute top-2 left-2 text-[8px] font-mono text-slate-600 select-none uppercase">
                Logical Loop Schema [VLAN 10 Segment]
              </div>
              
              <svg className="w-full h-full p-4" viewBox="0 0 300 200">
                <defs>
                  <radialGradient id="ring-glow" cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor="#818cf8" stopOpacity="0.4" />
                    <stop offset="100%" stopColor="#818cf8" stopOpacity="0" />
                  </radialGradient>
                </defs>

                {/* Grid Dots */}
                <pattern id="grid-mini" width="12" height="12" patternUnits="userSpaceOnUse">
                  <circle cx="1" cy="1" r="0.6" fill="rgba(255,255,255,0.02)" />
                </pattern>
                <rect width="100%" height="100%" fill="url(#grid-mini)" />

                {/* Outer connections & Packet animations */}
                {assignedAssets.map((asset, index) => {
                  const angle = (index * 2 * Math.PI) / Math.max(assignedAssets.length, 1);
                  const radius = 65;
                  const targetX = 150 + radius * Math.cos(angle);
                  const targetY = 100 + radius * Math.sin(angle);

                  return (
                    <g key={`topo-link-${asset.id}`}>
                      {/* Connection cables */}
                      <line
                        x1="150"
                        y1="100"
                        x2={targetX}
                        y2={targetY}
                        stroke={asset.status === "active" ? "rgba(99,102,241,0.25)" : "rgba(239,68,68,0.25)"}
                        strokeWidth="1.5"
                        strokeDasharray={asset.status === "active" ? "" : "3 3"}
                      />
                      
                      {/* Live Data Packet flow dot */}
                      {asset.status === "active" && (
                        <circle r="2" fill="#818cf8">
                          <animateMotion
                            path={`M 150 100 L ${targetX} ${targetY}`}
                            dur={`${1.5 + (index % 3) * 0.4}s`}
                            repeatCount="indefinite"
                          />
                        </circle>
                      )}
                    </g>
                  );
                })}

                {/* Central active Operator Node */}
                <g transform="translate(150, 100)" className="cursor-help">
                  <circle r="26" fill="url(#ring-glow)" className="animate-pulse" />
                  <circle r="18" fill="#11111a" stroke="#6366f1" strokeWidth="2" />
                  <User className="h-4.5 w-4.5 text-indigo-400" style={{ transform: "translate(-9px, -9px)" }} />
                  <text textAnchor="middle" y="28" className="fill-indigo-300 font-mono text-[7px] font-bold uppercase tracking-wider">
                    OPERATOR
                  </text>
                </g>

                {/* Surrounding Assigned nodes */}
                {assignedAssets.map((asset, index) => {
                  const angle = (index * 2 * Math.PI) / Math.max(assignedAssets.length, 1);
                  const radius = 65;
                  const targetX = 150 + radius * Math.cos(angle);
                  const targetY = 100 + radius * Math.sin(angle);
                  
                  const isPinging = pingingAssetId === asset.id;
                  const isBeacon = beaconAssetId === asset.id;
                  const isOffline = asset.status !== "active";

                  return (
                    <g 
                      key={`topo-node-${asset.id}`} 
                      transform={`translate(${targetX}, ${targetY})`}
                      className="cursor-pointer group"
                      onClick={() => handleExecutePing(asset.id, asset.name)}
                    >
                      {/* Beacon locator ripple indicator */}
                      {isBeacon && (
                        <circle r="18" fill="none" stroke="#f59e0b" strokeWidth="1.5" className="animate-ping" />
                      )}
                      
                      {/* Live ping flash */}
                      {isPinging && (
                        <circle r="14" fill="none" stroke="#6366f1" strokeWidth="2" className="animate-pulse" />
                      )}

                      <circle 
                        r="11" 
                        fill="#0c0c11" 
                        stroke={isOffline ? "#ef4444" : isBeacon ? "#f59e0b" : "#6366f1"} 
                        strokeWidth="1.5"
                        className="transition-colors group-hover:stroke-white" 
                      />
                      
                      <g className="text-white">
                        {asset.type === "computer" && <Laptop className="h-2.5 w-2.5 text-slate-300" style={{ transform: "translate(-5px, -5px)" }} />}
                        {asset.type === "phone" && <Smartphone className="h-2.5 w-2.5 text-slate-300" style={{ transform: "translate(-5px, -5px)" }} />}
                        {asset.type === "printer" && <Printer className="h-2.5 w-2.5 text-slate-300" style={{ transform: "translate(-5px, -5px)" }} />}
                        {asset.type !== "computer" && asset.type !== "phone" && asset.type !== "printer" && (
                          <Radio className="h-2.5 w-2.5 text-slate-300" style={{ transform: "translate(-5px, -5px)" }} />
                        )}
                      </g>

                      {/* Mini Text details */}
                      <rect x="-24" y="16" width="48" height="9" rx="1.5" fill="rgba(0,0,0,0.8)" stroke="rgba(255,255,255,0.05)" strokeWidth="0.5" />
                      <text 
                        textAnchor="middle" 
                        y="23" 
                        className="fill-slate-300 font-mono text-[5.5px] font-bold uppercase truncate"
                      >
                        {asset.name.substring(0, 8)}
                      </text>
                    </g>
                  );
                })}

                {assignedAssets.length === 0 && (
                  <text textAnchor="middle" x="150" y="155" className="fill-slate-500 font-mono text-[8px] italic">
                    No hardware assets mapped to profile.
                  </text>
                )}
              </svg>
            </div>
            
            <span className="text-[8.5px] text-slate-500 font-mono italic block text-center">
              * Click any perimeter node above to execute an instant ICMP ping diagnostic sweep.
            </span>
          </div>

        </div>

        {/* RIGHT MODULES: Messaging, Assigned Assets List, Specific User Audit Logs */}
        <div className="lg:col-span-7 space-y-6">
          
          {/* SECURE TELEMETRY MESSAGING DECK */}
          <div className="bg-black/40 border border-white/5 rounded-2xl p-5 space-y-4">
            <div className="flex items-center space-x-2 border-b border-white/5 pb-3">
              <MessageSquare className="h-4 w-4 text-indigo-400" />
              <div>
                <h3 className="text-xs font-bold text-white uppercase tracking-wider">Sub-Net Cryptographic Envelope Deck</h3>
                <p className="text-[10px] text-slate-500 font-mono">Dispatch private messages or alerts to connected operators.</p>
              </div>
            </div>

            <form onSubmit={handleSendMessage} className="space-y-4 font-mono text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[9px] text-slate-500 uppercase font-bold block">Destination Node</label>
                  <select
                    value={selectedRecipient}
                    onChange={(e) => setSelectedRecipient(e.target.value)}
                    className="w-full bg-black/60 border border-white/10 rounded-xl px-3 py-2 text-slate-300 focus:outline-none focus:border-indigo-500"
                  >
                    <option value="all">BROADCAST (All Operators)</option>
                    <option value="custom">CUSTOM NODE (Input Below)</option>
                    {users
                      .filter(u => u.email !== userProfile.email)
                      .map(u => (
                        <option key={u.id} value={u.id}>
                          {u.name} [{u.role}]
                        </option>
                      ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[9px] text-slate-500 uppercase font-bold block">Envelope Transmission Priority</label>
                  <select
                    value={messagePriority}
                    onChange={(e) => setMessagePriority(e.target.value as any)}
                    className="w-full bg-black/60 border border-white/10 rounded-xl px-3 py-2 text-slate-300 focus:outline-none focus:border-indigo-500"
                  >
                    <option value="low">LOW PRIORITY (Routine Check)</option>
                    <option value="standard">STANDARD (Operational Message)</option>
                    <option value="secure">SECURE TUNNEL (Encrypted Dispatch)</option>
                    <option value="critical">CRITICAL ALARM (Urgent Attention)</option>
                  </select>
                </div>
              </div>

              {selectedRecipient === "custom" && (
                <div className="space-y-1">
                  <label className="text-[9px] text-slate-500 uppercase font-bold block">Custom Recipient Name/Email</label>
                  <input
                    type="text"
                    required
                    value={customRecipientName}
                    onChange={(e) => setCustomRecipientName(e.target.value)}
                    placeholder="e.g. NOC Supervisor / operator@company.com"
                    className="w-full bg-black/60 border border-white/10 rounded-xl px-3 py-1.5 text-white focus:outline-none focus:border-indigo-500"
                  />
                </div>
              )}

              <div className="space-y-1">
                <label className="text-[9px] text-slate-500 uppercase font-bold block">Decrypted Message Envelope Payload</label>
                <div className="relative">
                  <textarea
                    rows={2.5}
                    required
                    value={messageText}
                    onChange={(e) => setMessageText(e.target.value)}
                    placeholder="Type transmission packet text here..."
                    className="w-full bg-black/60 border border-white/10 rounded-xl pl-3 pr-10 py-2.5 text-white placeholder-slate-600 focus:outline-none focus:border-indigo-500 resize-none"
                  ></textarea>
                  <button
                    type="submit"
                    className="absolute right-2.5 bottom-3 p-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg transition cursor-pointer"
                  >
                    <Send className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </form>

            {/* MESSAGE TRANSMISSION RECENT HISTORY */}
            {sentMessages.length > 0 && (
              <div className="space-y-2 font-mono text-[10px]">
                <div className="text-[9px] text-slate-500 uppercase font-bold">Dispatched Envelope Packet History Log</div>
                <div className="max-h-[110px] overflow-y-auto divide-y divide-white/5 border border-white/5 rounded-xl bg-black/40 p-2.5 custom-scrollbar space-y-2">
                  {sentMessages.map(msg => (
                    <div key={msg.id} className="pt-2 first:pt-0 flex justify-between items-start">
                      <div>
                        <div className="flex items-center space-x-1.5">
                          <span className="text-indigo-400 font-bold">{msg.id}</span>
                          <span className="text-slate-500">→</span>
                          <span className="text-slate-300 font-semibold">{msg.recipient}</span>
                          <span className={`text-[7px] px-1 rounded uppercase font-extrabold ${
                            msg.priority === "critical" ? "bg-rose-500/15 text-rose-400 border border-rose-500/25" :
                            msg.priority === "secure" ? "bg-amber-500/15 text-amber-400 border border-amber-500/25" :
                            "bg-white/5 text-slate-400"
                          }`}>
                            {msg.priority}
                          </span>
                        </div>
                        <p className="text-slate-400 mt-0.5 truncate max-w-[340px] italic">"{msg.message}"</p>
                      </div>
                      <span className="text-slate-600 text-[8px]">{new Date(msg.timestamp).toLocaleTimeString()}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* HARDWARE REGISTRY: ASSIGNED DEVICES AND MANAGEMENT */}
          <div className="bg-black/40 border border-white/5 rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-white/5 pb-3">
              <div className="flex items-center space-x-2">
                <Laptop className="h-4 w-4 text-indigo-400" />
                <div>
                  <h3 className="text-xs font-bold text-white uppercase tracking-wider">Assigned Hardware Assets</h3>
                  <p className="text-[10px] text-slate-500 font-mono">Individual specs and manual diagnostics control desk.</p>
                </div>
              </div>
            </div>

            <div className="space-y-2">
              {assignedAssets.map((asset) => {
                const isPinging = pingingAssetId === asset.id;
                const isBeacon = beaconAssetId === asset.id;

                return (
                  <div 
                    key={asset.id} 
                    className="flex flex-col sm:flex-row sm:items-center justify-between p-3.5 bg-white/[0.01] border border-white/5 rounded-xl hover:bg-white/[0.02] transition font-mono text-[10px]"
                  >
                    <div className="flex items-start space-x-3">
                      <span className={`p-2 rounded-lg shrink-0 ${
                        asset.status === "active" 
                          ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20" 
                          : "bg-rose-500/10 text-rose-400 border border-rose-500/20"
                      }`}>
                        {asset.type === "computer" && <Laptop className="h-4 w-4" />}
                        {asset.type === "phone" && <Smartphone className="h-4 w-4" />}
                        {asset.type === "printer" && <Printer className="h-4 w-4" />}
                        {asset.type !== "computer" && asset.type !== "phone" && asset.type !== "printer" && <Radio className="h-4 w-4" />}
                      </span>

                      <div>
                        <div className="flex items-center space-x-2">
                          <span className="text-white font-bold">{asset.name}</span>
                          <span className="text-slate-600">|</span>
                          <span className="text-slate-400 text-[9px]">{asset.ipAddress}</span>
                        </div>
                        <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[8.5px] text-slate-500 mt-1">
                          <span>MAC: {asset.macAddress}</span>
                          <span>LAT: {asset.latency}ms</span>
                          <span>PING: {asset.ping}ms</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center space-x-2 mt-3 sm:mt-0">
                      <button
                        onClick={() => handleExecutePing(asset.id, asset.name)}
                        disabled={isPinging}
                        className="bg-indigo-600/10 hover:bg-indigo-600/20 text-indigo-400 font-bold px-2.5 py-1.5 rounded-lg border border-indigo-500/25 flex items-center space-x-1 cursor-pointer disabled:opacity-50"
                        title="Manual connection ping"
                      >
                        {isPinging ? (
                          <>
                            <RefreshCw className="h-3 w-3 animate-spin" />
                            <span>PINGING...</span>
                          </>
                        ) : (
                          <>
                            <Play className="h-3 w-3" />
                            <span>PING TEST</span>
                          </>
                        )}
                      </button>

                      <button
                        onClick={() => handleTriggerBeacon(asset.id, asset.name)}
                        disabled={isBeacon}
                        className="bg-amber-600/15 hover:bg-amber-600/25 text-amber-400 font-bold px-2.5 py-1.5 rounded-lg border border-amber-500/25 flex items-center space-x-1 cursor-pointer disabled:opacity-50"
                        title="Flash hardware location beacon"
                      >
                        {isBeacon ? (
                          <>
                            <RefreshCw className="h-3 w-3 animate-spin" />
                            <span>BEACON ACTIVE</span>
                          </>
                        ) : (
                          <>
                            <Radio className="h-3 w-3" />
                            <span>TRIGGER BEACON</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}

              {assignedAssets.length === 0 && (
                <div className="text-center p-6 text-slate-500 italic font-mono text-[10px]">
                  No hardware devices mapped to {userProfile.name}. Use the inventory hub to allocate devices.
                </div>
              )}
            </div>
          </div>

          {/* AUDIT LOGS & SECURE OPERATIONS LOGS FOR USER */}
          <div className="bg-black/40 border border-white/5 rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-white/5 pb-3">
              <div className="flex items-center space-x-2">
                <Terminal className="h-4 w-4 text-indigo-400" />
                <div>
                  <h3 className="text-xs font-bold text-white uppercase tracking-wider">User-Specific Operation Audit Logs</h3>
                  <p className="text-[10px] text-slate-500 font-mono">Filtered events and login telemetry relevant to this node.</p>
                </div>
              </div>

              {/* Log Severity Filter */}
              <div className="flex items-center bg-black/40 border border-white/10 rounded-lg p-0.5 space-x-0.5 text-[8.5px] font-mono">
                {(["all", "info", "warning", "critical"] as const).map((lvl) => (
                  <button
                    key={lvl}
                    onClick={() => setLogFilter(lvl)}
                    className={`px-1.5 py-0.5 rounded text-center uppercase font-bold transition cursor-pointer ${
                      logFilter === lvl
                        ? "bg-indigo-600 text-white"
                        : "text-slate-400 hover:text-white"
                    }`}
                  >
                    {lvl}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5 max-h-[170px] overflow-y-auto custom-scrollbar pr-1">
              {filteredUserLogs.map((log) => {
                const color = 
                  log.severity === "critical" ? "text-rose-400 border-rose-500/20 bg-rose-500/5" :
                  log.severity === "warning" ? "text-amber-400 border-amber-500/20 bg-amber-500/5" :
                  "text-slate-300 border-white/5 bg-white/[0.01]";

                return (
                  <div 
                    key={log.id} 
                    className={`p-2.5 border rounded-lg font-mono text-[9px] flex justify-between gap-4 transition hover:bg-white/[0.03] ${color}`}
                  >
                    <div>
                      <div className="flex items-center space-x-1.5">
                        <span className="font-bold text-slate-400">[{log.type.toUpperCase()}]</span>
                        <span className="text-white/90 font-medium">{log.message}</span>
                      </div>
                      <p className="text-slate-500 mt-1">{log.details}</p>
                    </div>
                    <span className="text-slate-600 text-[8px] shrink-0 font-bold">
                      {new Date(log.timestamp).toLocaleTimeString()}
                    </span>
                  </div>
                );
              })}

              {filteredUserLogs.length === 0 && (
                <div className="text-center p-6 text-slate-500 italic font-mono text-[10px]">
                  No filtered operation logs catalogued.
                </div>
              )}
            </div>
          </div>

        </div>

      </div>

      {/* SECURE HIGH-TECH MESSAGING CONFIRMATION POPUP MODAL */}
      {showPopup && popupDetails && (
        <div className="fixed inset-0 bg-black/85 flex items-center justify-center z-50 p-4 font-mono select-none backdrop-blur-sm animate-fade-in">
          <div 
            className="w-full max-w-lg bg-[#08080a] border-2 border-indigo-500 rounded-2xl overflow-hidden shadow-[0_0_50px_rgba(99,102,241,0.3)] relative"
            id="crypto-transmission-pop"
          >
            {/* HUD Scan lines effect */}
            <div className="absolute inset-0 pointer-events-none bg-[linear-gradient(rgba(18,16,16,0)_50%,rgba(0,0,0,0.25)_50%),linear-gradient(90deg,rgba(255,0,0,0.06),rgba(0,255,0,0.02),rgba(0,0,255,0.06))] bg-[size:100%_4px,3px_100%] opacity-35"></div>

            {/* Title / Status bar */}
            <div className="bg-indigo-600/10 border-b border-indigo-500/30 px-5 py-3 flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <CheckCircle2 className="h-4 w-4 text-indigo-400 animate-pulse" />
                <span className="text-[10px] font-bold text-indigo-300 uppercase tracking-widest">
                  Secure Message Transmission Established
                </span>
              </div>
              <span className="text-[9px] bg-indigo-500/20 text-indigo-400 border border-indigo-500/30 px-1.5 py-0.5 rounded uppercase font-bold tracking-tight">
                SECURE-LINK
              </span>
            </div>

            {/* Cryptographic metadata telemetry sheet */}
            <div className="p-6 space-y-4 text-xs">
              
              {/* Giant holographic certificate banner */}
              <div className="border border-indigo-500/20 bg-indigo-500/5 p-3 rounded-xl flex items-center justify-between">
                <div className="space-y-0.5">
                  <span className="text-[8px] text-slate-500 uppercase font-bold block">Transmission Status</span>
                  <span className="text-emerald-400 font-extrabold text-sm tracking-wider uppercase">▲ TRANSMISSION SUCCESSFUL</span>
                </div>
                <div className="text-right">
                  <span className="text-[8px] text-slate-500 uppercase font-bold block">Integrity Handshake</span>
                  <span className="text-indigo-400 font-bold block text-[10px]">100% SECURE GCM</span>
                </div>
              </div>

              {/* Data packet grid info */}
              <div className="grid grid-cols-2 gap-3.5 text-[10px] text-slate-400">
                <div className="bg-white/[0.01] border border-white/5 p-2 rounded-lg">
                  <span className="text-[7.5px] text-slate-500 uppercase font-bold block mb-0.5">Dispatched Ticket ID</span>
                  <span className="text-white font-bold block">{popupDetails.txId}</span>
                </div>
                <div className="bg-white/[0.01] border border-white/5 p-2 rounded-lg">
                  <span className="text-[7.5px] text-slate-500 uppercase font-bold block mb-0.5">Active Encryption Mode</span>
                  <span className="text-white font-bold block">{popupDetails.encryption}</span>
                </div>
                <div className="bg-white/[0.01] border border-white/5 p-2 rounded-lg">
                  <span className="text-[7.5px] text-slate-500 uppercase font-bold block mb-0.5">Operator Dispatcher</span>
                  <span className="text-indigo-400 font-bold block">{popupDetails.sender}</span>
                </div>
                <div className="bg-white/[0.01] border border-white/5 p-2 rounded-lg">
                  <span className="text-[7.5px] text-slate-500 uppercase font-bold block mb-0.5">Target Destination Node</span>
                  <span className="text-white font-bold block">{popupDetails.recipientName}</span>
                </div>
                <div className="bg-white/[0.01] border border-white/5 p-2 rounded-lg">
                  <span className="text-[7.5px] text-slate-500 uppercase font-bold block mb-0.5">Transmission Envelope Size</span>
                  <span className="text-white font-bold block">{popupDetails.packetSize} Bytes</span>
                </div>
                <div className="bg-white/[0.01] border border-white/5 p-2 rounded-lg">
                  <span className="text-[7.5px] text-slate-500 uppercase font-bold block mb-0.5">Physical Signal Quality</span>
                  <span className="text-emerald-400 font-bold block">▲ {popupDetails.signalQuality}% (Strong Link)</span>
                </div>
              </div>

              {/* Message block itself */}
              <div className="space-y-1 pt-1">
                <label className="text-[8px] text-slate-500 uppercase font-bold block">Decrypted Message Envelope Payload</label>
                <div className="bg-black border border-white/10 rounded-xl p-3.5 text-slate-300 italic text-[11px] leading-relaxed relative">
                  <div className="absolute top-1.5 right-2 text-[7px] text-slate-600 font-bold uppercase">
                    UTF-8 Payload
                  </div>
                  "{popupDetails.message}"
                </div>
              </div>

              {/* Decrypted footer note */}
              <div className="bg-white/[0.01] border border-white/5 p-3 rounded-xl text-[9px] text-slate-500 leading-relaxed">
                <span className="text-white font-semibold">Note:</span> This message is catalogued securely inside the KynrenNetcore Firestore Audit Log system. Recipient has been notified on sub-net frequency broker port 3000.
              </div>

              {/* Closing Trigger button */}
              <button
                onClick={() => setShowPopup(false)}
                className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs py-2.5 rounded-xl transition cursor-pointer shadow-md shadow-indigo-600/10 border border-indigo-500/20"
              >
                DISMISS TRANSMISSION DIALOG
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
