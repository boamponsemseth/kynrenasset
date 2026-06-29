import React from "react";
import { Asset } from "../types";
import { motion } from "motion/react";
import { 
  Activity, Settings, Play, Wifi, Info, Check, RefreshCw, X, 
  Trash2, AlertTriangle, CheckCircle2, Cable, Zap, Radio, PlusCircle
} from "lucide-react";

interface NetworkDiscoveryPanelProps {
  assets: Asset[];
  discoveryIntervalSetting: "disabled" | "30s" | "2m" | "10m";
  setDiscoveryIntervalSetting: (val: "disabled" | "30s" | "2m" | "10m") => void;
  isDiscoveryScanning: boolean;
  discoveryProgress: number;
  discoveryLogs: { id: string; time: string; text: string; type: "info" | "success" | "warn" | "error" | "ip" }[];
  discoveryLastRan: string;
  simulatedPlugs: { [ip: string]: boolean };
  setSimulatedPlugs: React.Dispatch<React.SetStateAction<{ [ip: string]: boolean }>>;
  onRunDiscoveryScan: () => void;
  onClose: () => void;
}

export default function NetworkDiscoveryPanel({
  assets,
  discoveryIntervalSetting,
  setDiscoveryIntervalSetting,
  isDiscoveryScanning,
  discoveryProgress,
  discoveryLogs,
  discoveryLastRan,
  simulatedPlugs,
  setSimulatedPlugs,
  onRunDiscoveryScan,
  onClose
}: NetworkDiscoveryPanelProps) {
  
  // Potential new unregistered devices
  const pool = [
    { name: "Subnet-WiFi-AP-01", ipAddress: "192.168.1.15", type: "network_device", location: "HQ Cafeteria Ceiling" },
    { name: "Support-PC-Desk3", ipAddress: "192.168.1.120", type: "computer", location: "HQ - Floor 1 Support Desk" },
    { name: "Finance-PC-Vault", ipAddress: "192.168.1.140", type: "computer", location: "Finance Office Room 4" },
    { name: "Breakroom-VoIP", ipAddress: "192.168.1.108", type: "phone", location: "Staff Break Room" },
    { name: "IoT-Thermostat-01", ipAddress: "192.168.1.80", type: "network_device", location: "Server Room A" }
  ];

  const handleTogglePlug = (ip: string) => {
    setSimulatedPlugs(prev => {
      const current = prev[ip] !== false; // default true
      return {
        ...prev,
        [ip]: !current
      };
    });
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: -20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -20 }}
      className="bg-[#0A0A0B] border border-emerald-500/10 rounded-xl p-5 shadow-2xl font-mono text-xs space-y-5"
      id="automated-discovery-panel"
    >
      {/* Panel Header */}
      <div className="flex items-center justify-between border-b border-white/5 pb-3">
        <div className="flex items-center space-x-2.5">
          <span className="relative flex h-2 w-2">
            {isDiscoveryScanning ? (
              <>
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
              </>
            ) : (
              <span className="relative inline-flex rounded-full h-2 w-2 bg-slate-500"></span>
            )}
          </span>
          <span className="text-[11px] font-bold text-white uppercase tracking-widest flex items-center gap-2">
            <Radio className="h-4 w-4 text-emerald-400 animate-pulse" />
            <span>Automated Subnet Discovery Engine</span>
          </span>
        </div>
        
        <button
          onClick={onClose}
          className="text-slate-500 hover:text-white transition cursor-pointer"
          id="btn-close-discovery"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Grid: Settings & Status */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        
        {/* Left Control Column (7 columns) */}
        <div className="lg:col-span-4 space-y-4">
          <div className="bg-black/40 border border-white/5 p-4 rounded-xl space-y-3">
            <h4 className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Scheduler Configuration</h4>
            
            <div className="space-y-1.5">
              <label className="text-[9px] uppercase font-bold text-slate-500">Scan Frequency</label>
              <select
                value={discoveryIntervalSetting}
                onChange={(e) => setDiscoveryIntervalSetting(e.target.value as any)}
                className="w-full bg-black border border-white/10 rounded-lg px-2 py-1.5 text-slate-300 focus:outline-none focus:border-emerald-500 transition text-[11px]"
              >
                <option value="disabled">Disabled (Manual Only)</option>
                <option value="30s">Every 30 Seconds (Fast Debug)</option>
                <option value="2m">Every 2 Minutes (Standard)</option>
                <option value="10m">Every 10 Minutes (Production)</option>
              </select>
            </div>

            <div className="pt-2 border-t border-white/5 text-[10px] text-slate-400 space-y-1">
              <div className="flex justify-between">
                <span>Subnet VLAN:</span>
                <span className="text-white font-semibold">192.168.1.0/24</span>
              </div>
              <div className="flex justify-between">
                <span>Last Scan:</span>
                <span className="text-emerald-400">{discoveryLastRan}</span>
              </div>
            </div>

            <button
              onClick={onRunDiscoveryScan}
              disabled={isDiscoveryScanning}
              className="w-full bg-emerald-600/10 hover:bg-emerald-600/20 text-emerald-400 hover:text-emerald-300 border border-emerald-500/20 py-2 rounded-lg font-bold text-[10px] uppercase tracking-wider transition flex items-center justify-center space-x-2 disabled:opacity-45 cursor-pointer mt-2"
            >
              {isDiscoveryScanning ? (
                <>
                  <RefreshCw className="h-3.5 w-3.5 animate-spin text-emerald-400" />
                  <span>Sweeping Network ({discoveryProgress}%)</span>
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5 fill-current" />
                  <span>Execute Subnet Sweep</span>
                </>
              )}
            </button>
          </div>

          <div className="bg-emerald-950/5 border border-emerald-500/10 p-4 rounded-xl">
            <h4 className="text-[10px] uppercase font-bold text-slate-400 tracking-wider flex items-center gap-1.5">
              <Info className="h-3.5 w-3.5 text-emerald-400" />
              <span>How to test automatic updates</span>
            </h4>
            <p className="text-[10px] text-slate-400 leading-relaxed mt-2">
              The scanner sweeps IPs <code className="text-slate-200">192.168.1.1</code> to <code className="text-slate-200">192.168.1.254</code>.
              <br /><br />
              1. **Simulate Removal**: Unplug an active device below. When the next sweep runs, it will fail to ping, automatically marking it <span className="text-red-400 font-bold">INACTIVE</span>.
              <br /><br />
              2. **Simulate Addition**: Connect an unregistered device below. When scanned, it is auto-discovered and registered directly into the **IT Asset Register**.
            </p>
          </div>
        </div>

        {/* Center Live Logs Column (8 columns) */}
        <div className="lg:col-span-8 flex flex-col space-y-3">
          <div className="flex items-center justify-between text-[10px] text-slate-400 px-1">
            <span className="uppercase tracking-wider font-bold">📡 Discovery Sweep Terminal Logs</span>
            <span className="text-[9px] text-slate-500">Chronological feed</span>
          </div>

          <div className="bg-black/60 border border-white/5 rounded-xl p-3.5 h-[230px] overflow-y-auto font-mono text-[10px] space-y-1.5 flex flex-col-reverse shadow-inner">
            {discoveryLogs.length === 0 ? (
              <div className="text-slate-600 italic text-center py-10">No diagnostic scan records found. Trigger a scan to initialize buffer.</div>
            ) : (
              discoveryLogs.map((log) => {
                let colorClass = "text-slate-400";
                if (log.type === "success") colorClass = "text-emerald-400 font-semibold";
                if (log.type === "warn") colorClass = "text-amber-400";
                if (log.type === "error") colorClass = "text-rose-400 font-semibold";
                if (log.type === "info") colorClass = "text-sky-400";
                if (log.type === "ip") colorClass = "text-slate-600";

                return (
                  <div key={log.id} className="flex items-start space-x-2 border-b border-white/[0.02] pb-1">
                    <span className="text-slate-600 shrink-0 select-none">[{log.time}]</span>
                    <span className={colorClass}>{log.text}</span>
                  </div>
                );
              })
            )}
          </div>

          {/* Progress Indicator */}
          {isDiscoveryScanning && (
            <div className="space-y-1.5">
              <div className="flex justify-between text-[9px] font-bold text-slate-500 uppercase tracking-wider">
                <span>Subnet Scanning Wavefront</span>
                <span>{discoveryProgress}%</span>
              </div>
              <div className="h-1.5 bg-black rounded-full overflow-hidden border border-white/5">
                <motion.div 
                  className="h-full bg-emerald-500 rounded-full"
                  initial={{ width: 0 }}
                  animate={{ width: `${discoveryProgress}%` }}
                  transition={{ duration: 0.1 }}
                />
              </div>
            </div>
          )}
        </div>

      </div>

      {/* Network Hardware Simulator Matrices */}
      <div className="border-t border-white/5 pt-4 grid grid-cols-1 md:grid-cols-2 gap-5">
        
        {/* Panel A: Existing Registered Devices (Toggle Plug State) */}
        <div className="bg-[#09090a] border border-white/5 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-[10px] uppercase font-bold text-slate-400 tracking-wider flex items-center gap-1.5">
              <Cable className="h-4 w-4 text-sky-400" />
              <span>Simulate Physical Cable Plug States</span>
            </h4>
            <span className="text-[8px] bg-slate-800 text-slate-400 px-1.5 py-0.5 rounded font-bold">VLAN INFRASTRUCTURE</span>
          </div>
          
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {assets.filter(a => a.ipAddress && !pool.some(p => p.ipAddress === a.ipAddress)).map((asset) => {
              const isPlugged = simulatedPlugs[asset.ipAddress] !== false;
              return (
                <div 
                  key={asset.id} 
                  onClick={() => handleTogglePlug(asset.ipAddress)}
                  className={`p-2.5 rounded-lg border flex items-center justify-between transition cursor-pointer select-none ${
                    isPlugged 
                      ? "bg-sky-500/5 border-sky-500/10 hover:bg-sky-500/10" 
                      : "bg-rose-500/5 border-rose-500/10 hover:bg-rose-500/10"
                  }`}
                >
                  <div className="space-y-0.5 truncate pr-2">
                    <div className="text-[10px] font-bold text-white truncate">{asset.name}</div>
                    <div className="text-[9px] text-slate-500 font-mono">{asset.ipAddress}</div>
                  </div>
                  <div className="shrink-0 flex items-center">
                    <span className={`text-[8px] uppercase font-bold px-1.5 py-0.5 rounded flex items-center gap-1 ${
                      isPlugged 
                        ? "bg-sky-500/20 text-sky-300" 
                        : "bg-rose-500/20 text-rose-300"
                    }`}>
                      <Zap className={`h-2.5 w-2.5 ${isPlugged ? "fill-current" : "opacity-40"}`} />
                      <span>{isPlugged ? "CONNECTED" : "UNPLUGGED"}</span>
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Panel B: Unregistered Subnet Pool (Plug new device) */}
        <div className="bg-[#09090a] border border-white/5 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-[10px] uppercase font-bold text-slate-400 tracking-wider flex items-center gap-1.5">
              <PlusCircle className="h-4 w-4 text-emerald-400" />
              <span>Simulate Connecting New Unregistered Devices</span>
            </h4>
            <span className="text-[8px] bg-slate-800 text-slate-400 px-1.5 py-0.5 rounded font-bold">SUBNET POOL</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {pool.map((p) => {
              const isRegistered = assets.some(a => a.ipAddress === p.ipAddress);
              const isPlugged = simulatedPlugs[p.ipAddress] !== false;
              
              return (
                <div 
                  key={p.ipAddress}
                  onClick={() => {
                    if (isRegistered) {
                      // Already registered, just toggle plug
                      handleTogglePlug(p.ipAddress);
                    } else {
                      // Toggle simulated plug state for when scan runs
                      handleTogglePlug(p.ipAddress);
                    }
                  }}
                  className={`p-2.5 rounded-lg border flex items-center justify-between transition cursor-pointer select-none ${
                    isRegistered 
                      ? "bg-slate-900/60 border-white/5 opacity-60" 
                      : isPlugged
                        ? "bg-emerald-500/5 border-emerald-500/10 hover:bg-emerald-500/10 animate-pulse"
                        : "bg-black/30 border-white/5 hover:bg-white/5"
                  }`}
                >
                  <div className="space-y-0.5 truncate pr-2">
                    <div className="text-[10px] font-bold text-slate-200 truncate">{p.name}</div>
                    <div className="text-[9px] text-slate-500 font-mono">{p.ipAddress}</div>
                  </div>
                  <div className="shrink-0">
                    {isRegistered ? (
                      <span className="text-[8px] uppercase font-bold px-1.5 py-0.5 rounded bg-slate-800 text-slate-500 border border-white/5 flex items-center gap-1">
                        <Check className="h-2.5 w-2.5" />
                        <span>REGISTERED</span>
                      </span>
                    ) : (
                      <span className={`text-[8px] uppercase font-bold px-1.5 py-0.5 rounded flex items-center gap-1 ${
                        isPlugged
                          ? "bg-emerald-500/20 text-emerald-300"
                          : "bg-slate-800 text-slate-500"
                      }`}>
                        <Cable className="h-2.5 w-2.5" />
                        <span>{isPlugged ? "PLUGGED IN" : "DISCONNECTED"}</span>
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

      </div>

    </motion.div>
  );
}
