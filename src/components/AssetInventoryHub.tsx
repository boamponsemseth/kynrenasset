import React, { useState, useEffect, useRef } from "react";
import { 
  PlusCircle, Trash2, Edit2, CheckCircle2, AlertTriangle, 
  XCircle, Info, Search, Filter, Server, Laptop, Phone, Printer, 
  Network, Cpu, HardDrive, UserCheck, UserMinus, Shield, X, HelpCircle, 
  ArrowRight, Terminal as TerminalIcon, Globe, RefreshCw, Send, Play, 
  Power, Activity, Cable, Check, ExternalLink, User as UserIcon, Settings,
  Maximize2, Minimize2, Move, Battery, Locate, Wifi, Zap, Copy
} from "lucide-react";
import { Asset, User, Log } from "../types";
import { getLocalIPAddress } from "../lib/ipDiscovery";

import { motion, AnimatePresence } from "motion/react";
import NetworkDiscoveryPanel from "./NetworkDiscoveryPanel";
import QRCode from "qrcode";
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer } from "recharts";

const getLatencyHistory = (assetId: string, baseLatency: number, status: string) => {
  let seed = 0;
  for (let i = 0; i < assetId.length; i++) {
    seed += assetId.charCodeAt(i);
  }

  const points = [];
  const base = baseLatency || 15;
  const isInactive = status === "inactive";
  const hasIssue = status === "issue";
  const isMaintenance = status === "maintenance";

  for (let i = 0; i < 24; i++) {
    const r1 = Math.sin((seed + i) * 0.4) * 0.25;
    const r2 = Math.cos((seed - i) * 0.7) * 0.15;
    let val = base;
    let available = true;

    if (isInactive) {
      val = 0;
      available = false;
    } else if (hasIssue) {
      const isDropped = (seed + i) % 7 === 0;
      if (isDropped) {
        val = 0;
        available = false;
      } else {
        val = base * 2.5 + Math.abs(r1 + r2) * base * 3;
      }
    } else if (isMaintenance) {
      val = base * 1.5 + Math.abs(r1) * base;
    } else {
      const isDropped = (seed + i) % 19 === 0;
      if (isDropped) {
        val = 0;
        available = false;
      } else {
        val = base + (r1 + r2) * (base * 0.3);
      }
    }

    points.push({
      time: `${24 - i}h ago`,
      value: Math.max(0, Math.round(val)),
      available
    });
  }
  return points;
};

const Sparkline = ({ assetId, baseLatency, status }: { assetId: string; baseLatency: number; status: string }) => {
  const data = getLatencyHistory(assetId, baseLatency, status);
  const activePoints = data.filter(d => d.available);
  
  if (data.length === 0) return null;
  
  const maxVal = activePoints.length > 0 ? Math.max(...activePoints.map(d => d.value)) : 10;
  const minVal = activePoints.length > 0 ? Math.min(...activePoints.map(d => d.value)) : 0;
  const range = maxVal - minVal || 1;

  const width = 75;
  const height = 18;
  const padding = 1.5;

  const points = data.map((d, index) => {
    const x = padding + (index / (data.length - 1)) * (width - padding * 2);
    const val = d.available ? d.value : 0;
    const y = d.available 
      ? height - padding - ((val - minVal) / range) * (height - padding * 2)
      : height - padding;
    return `${x},${y}`;
  }).join(" ");

  let strokeColor = "#10b981";
  let fillColor = "rgba(16, 185, 129, 0.08)";

  if (status === "inactive") {
    strokeColor = "#64748b";
    fillColor = "rgba(100, 116, 139, 0.04)";
  } else if (status === "issue") {
    strokeColor = "#f43f5e";
    fillColor = "rgba(244, 63, 94, 0.08)";
  } else if (status === "maintenance") {
    strokeColor = "#f59e0b";
    fillColor = "rgba(245, 158, 11, 0.08)";
  }

  const uptime = Math.round((activePoints.length / data.length) * 100);

  return (
    <div className="flex items-center space-x-2" title={`Latency: ${minVal}-${maxVal}ms | Uptime: ${uptime}% (24h)`}>
      <svg width={width} height={height} className="overflow-visible select-none">
        <path
          d={`M ${padding},${height - padding} L ${points} L ${width - padding},${height - padding} Z`}
          fill={fillColor}
        />
        <polyline
          fill="none"
          stroke={strokeColor}
          strokeWidth="1.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={points}
        />
        {data.length > 0 && status !== "inactive" && (
          <circle
            cx={padding + (data.length - 1) / (data.length - 1) * (width - padding * 2)}
            cy={height - padding - (((data[data.length - 1].available ? data[data.length - 1].value : 0) - minVal) / range) * (height - padding * 2)}
            r="1.5"
            fill={strokeColor}
          />
        )}
      </svg>
      <div className="flex flex-col text-[9px] font-mono leading-none text-right shrink-0">
        <span className={status === "inactive" ? "text-slate-500" : "text-emerald-400 font-bold"}>
          {status === "inactive" ? "Offline" : `${baseLatency || 4}ms`}
        </span>
        <span className="text-[7.5px] text-slate-500 mt-0.5">{uptime}% up</span>
      </div>
    </div>
  );
};

const AssetLocationFloorPlan = ({ location, assetName, assetType }: { location: string; assetName: string; assetType: string }) => {
  const locLower = (location || "").toLowerCase();
  
  let type: "server" | "floor1" | "floor2" | "general" = "general";
  if (locLower.includes("server") || locLower.includes("rack")) {
    type = "server";
  } else if (
    locLower.includes("floor 1") || 
    locLower.includes("1st floor") || 
    locLower.includes("lobby") || 
    locLower.includes("reception") || 
    locLower.includes("cafeteria") || 
    locLower.includes("support desk") || 
    locLower.includes("admin")
  ) {
    type = "floor1";
  } else if (
    locLower.includes("floor 2") || 
    locLower.includes("2nd floor") || 
    locLower.includes("printer bay") || 
    locLower.includes("finance") || 
    locLower.includes("executive") || 
    locLower.includes("break room") || 
    locLower.includes("room 4") || 
    locLower.includes("lounge")
  ) {
    type = "floor2";
  }

  // Consistent coordinate calculation based on name
  let hash = 0;
  for (let i = 0; i < assetName.length; i++) {
    hash = assetName.charCodeAt(i) + ((hash << 5) - hash);
  }
  const factor = Math.abs(hash);

  if (type === "server") {
    const racks = [
      { name: "Rack A-1", x: 40, y: 35, w: 22, h: 14 },
      { name: "Rack A-2", x: 70, y: 35, w: 22, h: 14 },
      { name: "Rack B-1", x: 40, y: 65, w: 22, h: 14 },
      { name: "Rack B-2", x: 70, y: 65, w: 22, h: 14 },
      { name: "Rack C-1", x: 40, y: 95, w: 22, h: 14 },
      { name: "Rack C-2", x: 70, y: 95, w: 22, h: 14 },
    ];
    const chosenIdx = factor % racks.length;
    const activeRack = racks[chosenIdx];
    const beaconX = activeRack.x + activeRack.w / 2;
    const beaconY = activeRack.y + activeRack.h / 2;

    return (
      <div className="bg-[#050b18] border border-indigo-500/20 rounded-xl p-3.5 space-y-3 font-mono">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-1.5 text-indigo-400">
            <Locate className="h-3.5 w-3.5 text-sky-400 animate-pulse" />
            <p className="text-[10px] text-slate-400 uppercase font-bold tracking-wider">Zone floor-plan preview</p>
          </div>
          <span className="text-[8px] bg-sky-500/10 text-sky-400 border border-sky-500/20 px-1.5 py-0.5 rounded uppercase font-bold">SERVER ROOM MAP</span>
        </div>

        <div className="relative h-36 bg-black/45 border border-indigo-500/10 rounded-lg overflow-hidden flex items-center justify-center p-2">
          <div className="absolute inset-0 bg-[linear-gradient(to_right,#1e293b12_1px,transparent_1px),linear-gradient(to_bottom,#1e293b12_1px,transparent_1px)] bg-[size:10px_10px]" />
          
          <svg viewBox="0 0 150 150" className="w-full h-full text-indigo-500/35">
            <rect x="15" y="15" width="120" height="120" rx="4" fill="none" stroke="currentColor" strokeWidth="1" strokeDasharray="2 2" />
            <text x="75" y="24" textAnchor="middle" fill="#64748b" fontSize="5.5" fontWeight="bold">SERVER DEPOT CORE</text>
            
            <path d="M 65,135 L 85,135" stroke="#f43f5e" strokeWidth="1.5" />
            <text x="75" y="132" textAnchor="middle" fill="#f43f5e" fontSize="4.5">ACCESS DOOR</text>

            {racks.map((r, idx) => {
              const isActive = idx === chosenIdx;
              return (
                <g key={r.name}>
                  <rect
                    x={r.x}
                    y={r.y}
                    width={r.w}
                    height={r.h}
                    rx="1.5"
                    fill={isActive ? "rgba(14, 165, 233, 0.12)" : "rgba(30, 41, 59, 0.25)"}
                    stroke={isActive ? "#0ea5e9" : "currentColor"}
                    strokeWidth={isActive ? "1" : "0.5"}
                  />
                  <text x={r.x + r.w / 2} y={r.y + r.h / 2 + 1.5} textAnchor="middle" fill={isActive ? "#38bdf8" : "#475569"} fontSize="4">
                    {r.name}
                  </text>
                </g>
              );
            })}

            <rect x="20" y="18" width="12" height="6" fill="rgba(30,41,59,0.3)" stroke="currentColor" strokeWidth="0.5" />
            <rect x="118" y="18" width="12" height="6" fill="rgba(30,41,59,0.3)" stroke="currentColor" strokeWidth="0.5" />
            <text x="26" y="22" textAnchor="middle" fill="#475569" fontSize="3.5">COOL-01</text>
            <text x="124" y="22" textAnchor="middle" fill="#475569" fontSize="3.5">COOL-02</text>

            <circle cx={beaconX} cy={beaconY} r="6" fill="rgba(14, 165, 233, 0.15)" className="animate-ping" style={{ transformOrigin: `${beaconX}px ${beaconY}px` }} />
            <circle cx={beaconX} cy={beaconY} r="2.5" fill="#0ea5e9" />
          </svg>
        </div>

        <div className="text-[10px] text-slate-400 bg-indigo-950/20 border border-indigo-500/10 rounded p-2 flex justify-between items-center">
          <span>Map Resolution: <strong className="text-sky-400 font-bold">{activeRack.name}</strong></span>
          <span className="text-[9px] text-slate-500">Rack Position verified via LLDP</span>
        </div>
      </div>
    );
  }

  if (type === "floor1") {
    const rooms = [
      { name: "HQ Cafeteria", x: 20, y: 25, w: 45, h: 40, bx: 42, by: 45 },
      { name: "Front Desk Reception", x: 75, y: 85, w: 55, h: 40, bx: 102, by: 105 },
      { name: "HQ - Floor 1 Support Desk", x: 75, y: 25, w: 55, h: 50, bx: 102, by: 50 },
      { name: "HQ - 1st Floor Admin Area", x: 20, y: 75, w: 45, h: 50, bx: 42, by: 100 },
    ];
    
    let matchedIdx = rooms.findIndex(r => locLower.includes(r.name.toLowerCase().replace("hq - ", "").split(" - ")[0].split(" ")[0]));
    if (matchedIdx === -1) {
      matchedIdx = factor % rooms.length;
    }
    const activeRoom = rooms[matchedIdx];
    const beaconX = activeRoom.bx;
    const beaconY = activeRoom.by;

    return (
      <div className="bg-[#050b18] border border-indigo-500/20 rounded-xl p-3.5 space-y-3 font-mono">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-1.5 text-indigo-400">
            <Locate className="h-3.5 w-3.5 text-sky-400 animate-pulse" />
            <p className="text-[10px] text-slate-400 uppercase font-bold tracking-wider">Zone floor-plan preview</p>
          </div>
          <span className="text-[8px] bg-teal-500/10 text-teal-400 border border-teal-500/20 px-1.5 py-0.5 rounded uppercase font-bold">FLOOR 1 BLUEPRINT</span>
        </div>

        <div className="relative h-36 bg-black/45 border border-indigo-500/10 rounded-lg overflow-hidden flex items-center justify-center p-2">
          <div className="absolute inset-0 bg-[linear-gradient(to_right,#1e293b12_1px,transparent_1px),linear-gradient(to_bottom,#1e293b12_1px,transparent_1px)] bg-[size:10px_10px]" />
          
          <svg viewBox="0 0 150 150" className="w-full h-full text-indigo-500/35">
            <rect x="15" y="15" width="120" height="120" rx="4" fill="none" stroke="currentColor" strokeWidth="1" strokeDasharray="2 2" />
            <text x="75" y="23" textAnchor="middle" fill="#64748b" fontSize="5.5" fontWeight="bold">HQ BASE LEVEL (FLOOR 1)</text>

            <line x1="15" y1="70" x2="135" y2="70" stroke="currentColor" strokeWidth="0.5" strokeDasharray="1 3" />

            {rooms.map((r, idx) => {
              const isActive = idx === matchedIdx;
              return (
                <g key={r.name}>
                  <rect
                    x={r.x}
                    y={r.y}
                    width={r.w}
                    height={r.h}
                    rx="1"
                    fill={isActive ? "rgba(20, 184, 166, 0.12)" : "rgba(30, 41, 59, 0.2)"}
                    stroke={isActive ? "#14b8a6" : "currentColor"}
                    strokeWidth={isActive ? "1" : "0.5"}
                  />
                  <text x={r.x + r.w / 2} y={r.y + 7} textAnchor="middle" fill={isActive ? "#2dd4bf" : "#475569"} fontSize="4" fontWeight="bold">
                    {r.name.replace("HQ - ", "").substring(0, 15)}...
                  </text>
                </g>
              );
            })}

            <g transform="translate(10, 130)">
              <text x="0" y="4" fill="#64748b" fontSize="4">MAIN ENTRANCE</text>
            </g>

            <circle cx={beaconX} cy={beaconY} r="6" fill="rgba(20, 184, 166, 0.15)" className="animate-ping" style={{ transformOrigin: `${beaconX}px ${beaconY}px` }} />
            <circle cx={beaconX} cy={beaconY} r="2.5" fill="#14b8a6" />
          </svg>
        </div>

        <div className="text-[10px] text-slate-400 bg-indigo-950/20 border border-indigo-500/10 rounded p-2 flex justify-between items-center">
          <span>Target Node: <strong className="text-teal-400 font-bold">{activeRoom.name.replace("HQ - ", "")}</strong></span>
          <span className="text-[9px] text-slate-500">WiFi/LAN segment resolved</span>
        </div>
      </div>
    );
  }

  if (type === "floor2") {
    const rooms = [
      { name: "Executive Office", x: 20, y: 25, w: 50, h: 40, bx: 45, by: 45 },
      { name: "Finance Office Room 4", x: 80, y: 25, w: 50, h: 40, bx: 105, by: 45 },
      { name: "Floor 2 Printer Bay", x: 50, y: 75, w: 50, h: 30, bx: 75, by: 90 },
      { name: "Staff Break Room", x: 20, y: 110, w: 50, h: 25, bx: 45, by: 122 },
      { name: "Lounge Area", x: 80, y: 110, w: 50, h: 25, bx: 105, by: 122 },
    ];
    
    let matchedIdx = rooms.findIndex(r => locLower.includes(r.name.toLowerCase().replace("floor 2 ", "").split(" ")[0]));
    if (matchedIdx === -1) {
      matchedIdx = factor % rooms.length;
    }
    const activeRoom = rooms[matchedIdx];
    const beaconX = activeRoom.bx;
    const beaconY = activeRoom.by;

    return (
      <div className="bg-[#050b18] border border-indigo-500/20 rounded-xl p-3.5 space-y-3 font-mono">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-1.5 text-indigo-400">
            <Locate className="h-3.5 w-3.5 text-sky-400 animate-pulse" />
            <p className="text-[10px] text-slate-400 uppercase font-bold tracking-wider">Zone floor-plan preview</p>
          </div>
          <span className="text-[8px] bg-amber-500/10 text-amber-400 border border-amber-500/20 px-1.5 py-0.5 rounded uppercase font-bold">FLOOR 2 BLUEPRINT</span>
        </div>

        <div className="relative h-36 bg-black/45 border border-indigo-500/10 rounded-lg overflow-hidden flex items-center justify-center p-2">
          <div className="absolute inset-0 bg-[linear-gradient(to_right,#1e293b12_1px,transparent_1px),linear-gradient(to_bottom,#1e293b12_1px,transparent_1px)] bg-[size:10px_10px]" />
          
          <svg viewBox="0 0 150 150" className="w-full h-full text-indigo-500/35">
            <rect x="15" y="15" width="120" height="120" rx="4" fill="none" stroke="currentColor" strokeWidth="1" strokeDasharray="2 2" />
            <text x="75" y="23" textAnchor="middle" fill="#64748b" fontSize="5.5" fontWeight="bold">MANAGEMENT LEVEL (FLOOR 2)</text>

            <rect x="62" y="42" width="26" height="20" fill="rgba(30,41,59,0.4)" stroke="currentColor" strokeWidth="0.5" />
            <text x="75" y="54" textAnchor="middle" fill="#475569" fontSize="3.5">ELEVATOR / STAIRS</text>

            {rooms.map((r, idx) => {
              const isActive = idx === matchedIdx;
              return (
                <g key={r.name}>
                  <rect
                    x={r.x}
                    y={r.y}
                    width={r.w}
                    height={r.h}
                    rx="1"
                    fill={isActive ? "rgba(245, 158, 11, 0.1)" : "rgba(30, 41, 59, 0.2)"}
                    stroke={isActive ? "#f59e0b" : "currentColor"}
                    strokeWidth={isActive ? "1" : "0.5"}
                  />
                  <text x={r.x + r.w / 2} y={r.y + 6} textAnchor="middle" fill={isActive ? "#f59e0b" : "#475569"} fontSize="4" fontWeight="bold">
                    {r.name.replace("Floor 2 ", "").substring(0, 15)}
                  </text>
                </g>
              );
            })}

            <circle cx={beaconX} cy={beaconY} r="6" fill="rgba(245, 158, 11, 0.15)" className="animate-ping" style={{ transformOrigin: `${beaconX}px ${beaconY}px` }} />
            <circle cx={beaconX} cy={beaconY} r="2.5" fill="#f59e0b" />
          </svg>
        </div>

        <div className="text-[10px] text-slate-400 bg-indigo-950/20 border border-indigo-500/10 rounded p-2 flex justify-between items-center">
          <span>Target Node: <strong className="text-amber-400 font-bold">{activeRoom.name.replace("Floor 2 ", "")}</strong></span>
          <span className="text-[9px] text-slate-500">Ethernet Outlet Node mapped</span>
        </div>
      </div>
    );
  }

  const cells = [
    { name: "Cube-A1", x: 20, y: 25, w: 22, h: 22 },
    { name: "Cube-A2", x: 45, y: 25, w: 22, h: 22 },
    { name: "Conf Room", x: 72, y: 25, w: 58, h: 42 },
    { name: "Cube-B1", x: 20, y: 52, w: 22, h: 22 },
    { name: "Cube-B2", x: 45, y: 52, w: 22, h: 22 },
    { name: "Utility Room", x: 20, y: 80, w: 47, h: 45 },
    { name: "Open Lounge", x: 72, y: 80, w: 58, h: 45 },
  ];
  const chosenIdx = factor % cells.length;
  const activeCell = cells[chosenIdx];
  const beaconX = activeCell.x + activeCell.w / 2;
  const beaconY = activeCell.y + activeCell.h / 2;

  return (
    <div className="bg-[#050b18] border border-indigo-500/20 rounded-xl p-3.5 space-y-3 font-mono">
      <div className="flex items-center justify-between">
        <div className="flex items-center space-x-1.5 text-indigo-400">
          <Locate className="h-3.5 w-3.5 text-sky-400 animate-pulse" />
          <p className="text-[10px] text-slate-400 uppercase font-bold tracking-wider">Zone floor-plan preview</p>
        </div>
        <span className="text-[8px] bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 px-1.5 py-0.5 rounded uppercase font-bold">GENERIC BLUEPRINT</span>
      </div>

      <div className="relative h-36 bg-black/45 border border-indigo-500/10 rounded-lg overflow-hidden flex items-center justify-center p-2">
        <div className="absolute inset-0 bg-[linear-gradient(to_right,#1e293b12_1px,transparent_1px),linear-gradient(to_bottom,#1e293b12_1px,transparent_1px)] bg-[size:10px_10px]" />
        
        <svg viewBox="0 0 150 150" className="w-full h-full text-indigo-500/35">
          <rect x="15" y="15" width="120" height="120" rx="4" fill="none" stroke="currentColor" strokeWidth="1" strokeDasharray="2 2" />
          <text x="75" y="23" textAnchor="middle" fill="#64748b" fontSize="5.5" fontWeight="bold">OFFICE BOUNDARY REGION</text>

          {cells.map((c, idx) => {
            const isActive = idx === chosenIdx;
            return (
              <g key={c.name}>
                <rect
                  x={c.x}
                  y={c.y}
                  width={c.w}
                  height={c.h}
                  rx="1"
                  fill={isActive ? "rgba(99, 102, 241, 0.12)" : "rgba(30, 41, 59, 0.2)"}
                  stroke={isActive ? "#6366f1" : "currentColor"}
                  strokeWidth={isActive ? "1" : "0.5"}
                />
                <text x={c.x + c.w / 2} y={c.y + c.h / 2 + 1.5} textAnchor="middle" fill={isActive ? "#818cf8" : "#475569"} fontSize="4">
                  {c.name}
                </text>
              </g>
            );
          })}

          <circle cx={beaconX} cy={beaconY} r="6" fill="rgba(99, 102, 241, 0.15)" className="animate-ping" style={{ transformOrigin: `${beaconX}px ${beaconY}px` }} />
          <circle cx={beaconX} cy={beaconY} r="2.5" fill="#6366f1" />
        </svg>
      </div>

      <div className="text-[10px] text-slate-400 bg-indigo-950/20 border border-indigo-500/10 rounded p-2 flex justify-between items-center">
        <span>Assumed Site Position: <strong className="text-indigo-400 font-bold">{location || "HQ Premise Area"}</strong></span>
        <span className="text-[9px] text-slate-500">Coord: {activeCell.name}</span>
      </div>
    </div>
  );
};

interface AssetInventoryHubProps {
  assets: Asset[];
  users: User[];
  onAddAsset: (asset: Omit<Asset, "id" | "lastSeen" | "ping" | "latency" | "ports">) => Promise<void>;
  onUpdateAsset: (assetId: string, updates: Partial<Asset>) => Promise<void>;
  onDeleteAsset: (assetId: string) => Promise<void>;
  onAddLog: (log: Omit<Log, "id" | "timestamp">) => Promise<void>;
  highlightedAssetId?: string | null;
  discoveryIntervalSetting: "disabled" | "30s" | "2m" | "10m";
  setDiscoveryIntervalSetting: (val: "disabled" | "30s" | "2m" | "10m") => void;
  isDiscoveryScanning: boolean;
  discoveryProgress: number;
  discoveryLogs: { id: string; time: string; text: string; type: "info" | "success" | "warn" | "error" | "ip" }[];
  discoveryLastRan: string;
  simulatedPlugs: { [ip: string]: boolean };
  setSimulatedPlugs: React.Dispatch<React.SetStateAction<{ [ip: string]: boolean }>>;
  onRunDiscoveryScan: () => void;
}

type CommandOutputLine = {
  text: string;
  type: "info" | "success" | "error" | "command" | "ascii";
};

export default function AssetInventoryHub({
  assets,
  users,
  onAddAsset,
  onUpdateAsset,
  onDeleteAsset,
  onAddLog,
  highlightedAssetId,
  discoveryIntervalSetting,
  setDiscoveryIntervalSetting,
  isDiscoveryScanning,
  discoveryProgress,
  discoveryLogs,
  discoveryLastRan,
  simulatedPlugs,
  setSimulatedPlugs,
  onRunDiscoveryScan
}: AssetInventoryHubProps) {
  // Filter and search states
  const [searchQuery, setSearchQuery] = useState("");
  const [filterType, setFilterType] = useState<string>("all");
  const [filterStatus, setFilterStatus] = useState<string>("all");
  const [filterAssignment, setFilterAssignment] = useState<string>("all");

  // Local Live Device Telemetry states
  const [isDiscoveryOpen, setIsDiscoveryOpen] = useState(false);
  const [isLiveSectionOpen, setIsLiveSectionOpen] = useState(false);
  const [isDetectingSpecs, setIsDetectingSpecs] = useState(false);
  const [detectionLogs, setDetectionLogs] = useState<string[]>([]);
  const [isStreamingActive, setIsStreamingActive] = useState(false);
  const [liveSpecs, setLiveSpecs] = useState<{
    os: string;
    browser: string;
    cores: number;
    memoryGB: number;
    screenWidth: number;
    screenHeight: number;
    batteryLevel: number;
    batteryCharging: boolean;
    ip: string;
    city: string;
    country: string;
    lat: number;
    lon: number;
    isp: string;
    networkSpeed?: string;
  } | null>(null);

  const detectOSAndBrowser = () => {
    const ua = navigator.userAgent;
    let os = "Unknown OS";
    if (ua.indexOf("Win") !== -1) os = "Windows";
    else if (ua.indexOf("Mac") !== -1) os = "macOS";
    else if (ua.indexOf("X11") !== -1) os = "UNIX";
    else if (ua.indexOf("Linux") !== -1) os = "Linux";
    else if (ua.indexOf("Android") !== -1) os = "Android";
    else if (ua.indexOf("iPhone") !== -1 || ua.indexOf("iPad") !== -1) os = "iOS";

    let browser = "Unknown Browser";
    if (ua.indexOf("Chrome") !== -1) browser = "Chrome";
    else if (ua.indexOf("Safari") !== -1) browser = "Safari";
    else if (ua.indexOf("Firefox") !== -1) browser = "Firefox";
    else if (ua.indexOf("Edge") !== -1) browser = "Edge";

    return { os, browser };
  };

  const fetchBattery = async () => {
    if ("getBattery" in navigator) {
      try {
        const battery = await (navigator as any).getBattery();
        return {
          level: Math.round(battery.level * 100),
          charging: battery.charging
        };
      } catch {
        return { level: 100, charging: true };
      }
    }
    return { level: 100, charging: true };
  };

  const fetchPublicIpAndGeo = async () => {
    try {
      const localIp = await getLocalIPAddress();
      return {
        ip: localIp,
        city: "Local Subnet",
        country: "Intranet Gateway",
        lat: 37.7749,
        lon: -122.4194,
        isp: "Local Enterprise Switched NIC"
      };
    } catch (err) {
      console.warn("local IP resolution fallback:", err);
    }
    return {
      ip: "192.168.1.100",
      city: "Local Loopback",
      country: "LAN Link",
      lat: 37.7749,
      lon: -122.4194,
      isp: "Local Gateway Provider"
    };
  };

  const runDetection = async () => {
    setIsDetectingSpecs(true);
    setDetectionLogs([]);
    
    const logs = [
      "Initializing Live Client Core Probe...",
      "Parsing browser user-agent architecture...",
      "Resolving logical CPU core thread concurrency...",
      "Evaluating device physical memory boundaries...",
      "Tracing network gateway path and sockets...",
      "Acquiring battery power hardware status interface...",
      "Requesting geolocation coordinates from IP node..."
    ];

    let i = 0;
    const interval = setInterval(() => {
      if (i < logs.length) {
        setDetectionLogs(prev => [...prev, `[PROBE] ${logs[i]}`]);
        i++;
      } else {
        clearInterval(interval);
        completeDetection();
      }
    }, 180);
  };

  const completeDetection = async () => {
    const { os, browser } = detectOSAndBrowser();
    const battery = await fetchBattery();
    const geo = await fetchPublicIpAndGeo();
    
    setLiveSpecs({
      os,
      browser,
      cores: navigator.hardwareConcurrency || 4,
      memoryGB: (navigator as any).deviceMemory || 8,
      screenWidth: window.screen.width,
      screenHeight: window.screen.height,
      batteryLevel: battery.level,
      batteryCharging: battery.charging,
      ip: geo.ip,
      city: geo.city,
      country: geo.country,
      lat: geo.lat,
      lon: geo.lon,
      isp: geo.isp,
    });
    
    setDetectionLogs(prev => [
      ...prev,
      `[SUCCESS] Specs bound: ${os} (${browser})`,
      `[SUCCESS] CPU Threads: ${navigator.hardwareConcurrency || 4} Core execution cells`,
      `[SUCCESS] Memory Index: ${(navigator as any).deviceMemory || 8}GB RAM quantizer`,
      `[SUCCESS] Network IP: ${geo.ip} [${geo.city}, ${geo.country}]`,
      `[STATUS] Listening for power lifecycle callbacks.`
    ]);
    setIsDetectingSpecs(false);
  };

  const getPreciseGPS = () => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setLiveSpecs(prev => prev ? {
            ...prev,
            lat: pos.coords.latitude,
            lon: pos.coords.longitude
          } : null);
          showToast("High-Precision GPS Lock Established!");
          onAddLog({
            type: "diagnostic",
            severity: "info",
            message: "GPS Precision Position Locked",
            details: `Secure browser coordinate trace resolved. Latitude: ${pos.coords.latitude}, Longitude: ${pos.coords.longitude}`
          });
        },
        (err) => {
          showToast("GPS Access Denied. Using IP location.", "error");
        }
      );
    } else {
      showToast("GPS not supported by browser.", "error");
    }
  };

  const registerLiveDevice = async () => {
    if (!liveSpecs) return;
    setIsActionLoading("registering_live_device");
    try {
      const name = `My-Live-Device-${liveSpecs.os}`;
      const existingLive = assets.find(a => a.name === name);
      
      const payload = {
        name,
        type: (liveSpecs.os === "iOS" || liveSpecs.os === "Android") ? "phone" as const : "computer" as const,
        status: "active" as const,
        serial: `SN-LIVE-${liveSpecs.os.toUpperCase().substring(0, 3)}-${Math.floor(1000 + Math.random() * 9000)}`,
        ipAddress: liveSpecs.ip,
        macAddress: `00:E0:4C:${Math.floor(10 + Math.random() * 89)}:${Math.floor(10 + Math.random() * 89)}:${Math.floor(10 + Math.random() * 89)}`,
        location: `HQ Labs - ${liveSpecs.city}, ${liveSpecs.country}`,
        assignedTo: "staff@company.com",
        acceptanceStatus: "accepted" as const,
        isLiveDevice: true,
        browserSpecs: liveSpecs.browser,
        cpuCores: liveSpecs.cores,
        memoryGB: liveSpecs.memoryGB,
        latitude: liveSpecs.lat,
        longitude: liveSpecs.lon,
        batteryLevel: liveSpecs.batteryLevel,
        ispName: liveSpecs.isp,
        networkSpeed: "4G LTE"
      };

      if (existingLive) {
        await onUpdateAsset(existingLive.id, payload);
        showToast(`Updated existing Live Device Node: ${name}!`);
      } else {
        await onAddAsset(payload);
        showToast(`Registered new Live Device Node: ${name}!`);
      }

      await onAddLog({
        type: "active_session",
        severity: "info",
        message: `Registered Live Device: ${name}`,
        details: `Discovered and bound active physical hardware client specs directly to KynrenNetcore cloud state. OS: ${liveSpecs.os}, RAM: ${liveSpecs.memoryGB}GB, IP: ${liveSpecs.ip}.`
      });
    } catch (err) {
      console.error(err);
      showToast("Could not register live device to cloud.", "error");
    } finally {
      setIsActionLoading(null);
    }
  };

  // Periodic telemetry interval sync
  useEffect(() => {
    if (!isStreamingActive || !liveSpecs) return;
    
    const interval = setInterval(async () => {
      const name = `My-Live-Device-${liveSpecs.os}`;
      const existingLive = assets.find(a => a.name === name);
      if (!existingLive) return;

      const battery = await fetchBattery();
      const pingStart = Date.now();
      let latency = 5;
      try {
        await fetch("/api/health");
        latency = Date.now() - pingStart;
      } catch {}

      await onUpdateAsset(existingLive.id, {
        status: navigator.onLine ? "active" : "inactive",
        batteryLevel: battery.level,
        latency,
        ping: Math.floor(Math.random() * 5) + 1,
      });
    }, 5000);

    return () => clearInterval(interval);
  }, [isStreamingActive, liveSpecs, assets]);

  // Selection states
  const [selectedAssetId, setSelectedAssetId] = useState<string | null>(null);
  const selectedAsset = assets.find(a => a.id === selectedAssetId) || null;

  // QR Code Generation state and effect
  const [qrCodeUrl, setQrCodeUrl] = useState<string>("");

  useEffect(() => {
    if (selectedAsset) {
      const detailUrl = `${window.location.origin}${window.location.pathname}?asset=${selectedAsset.id}`;
      QRCode.toDataURL(detailUrl, {
        width: 180,
        margin: 1.5,
        color: {
          dark: "#000000",
          light: "#ffffff"
        }
      })
      .then((url) => {
        setQrCodeUrl(url);
      })
      .catch((err) => {
        console.error("Failed to generate asset QR code", err);
      });
    } else {
      setQrCodeUrl("");
    }
  }, [selectedAssetId]);

  // Selection state for checkboxes
  const [selectedAssetIds, setSelectedAssetIds] = useState<string[]>([]);

  // Bulk status update handler
  const handleBulkUpdateStatus = async (status: Asset["status"]) => {
    if (selectedAssetIds.length === 0) return;
    setIsActionLoading("bulk_updating");
    try {
      await Promise.all(
        selectedAssetIds.map(id => onUpdateAsset(id, { status }))
      );
      showToast(`Updated status to "${status}" for ${selectedAssetIds.length} assets.`);
      await onAddLog({
        type: "diagnostic",
        severity: "info",
        message: `Bulk Status Update Applied`,
        details: `Batch status changed to ${status.toUpperCase()} for selected assets.`
      });
      setSelectedAssetIds([]);
    } catch (err) {
      console.error(err);
      showToast("Failed to apply bulk status update to all selected nodes.", "error");
    } finally {
      setIsActionLoading(null);
    }
  };

  // Custom confirmation popup state
  const [deleteConfirmTarget, setDeleteConfirmTarget] = useState<{ id: string; name: string; isBulk?: boolean } | null>(null);

  // Trigger delete single asset confirmation popup
  const handleDeleteTrigger = (assetId: string, assetName: string) => {
    setDeleteConfirmTarget({ id: assetId, name: assetName, isBulk: false });
  };

  // Trigger bulk delete confirmation popup
  const handleBulkDeleteTrigger = () => {
    if (selectedAssetIds.length === 0) return;
    setDeleteConfirmTarget({ id: "bulk", name: `${selectedAssetIds.length} selected assets`, isBulk: true });
  };

  // Actual deletion execution
  const executeDelete = async () => {
    if (!deleteConfirmTarget) return;

    const { id, name, isBulk } = deleteConfirmTarget;
    setDeleteConfirmTarget(null); // close dialog immediately

    if (isBulk) {
      setIsActionLoading("bulk_deleting");
      try {
        await Promise.all(
          selectedAssetIds.map(assetId => onDeleteAsset(assetId))
        );
        showToast(`Successfully deallocated ${selectedAssetIds.length} assets.`);
        await onAddLog({
          type: "security_alert",
          severity: "warning",
          message: `Bulk Assets Deallocated`,
          details: `Simultaneous batch deallocation completed for ${selectedAssetIds.length} assets.`
        });
        setSelectedAssetIds([]);
      } catch (err) {
        console.error(err);
        showToast("Failed to complete bulk asset deallocation.", "error");
      } finally {
        setIsActionLoading(null);
      }
    } else {
      setIsActionLoading(`deleting_${id}`);
      try {
        await onDeleteAsset(id);
        showToast(`Asset "${name}" successfully deallocated.`);
        if (selectedAssetId === id) setSelectedAssetId(null);
        await onAddLog({
          type: "security_alert",
          severity: "warning",
          message: `Asset Deallocated: ${name}`,
          details: `Physical hardware registry key for "${name}" deleted from databases.`
        });
      } catch (error) {
        console.error(error);
        showToast("Deletion request rejected by database host.", "error");
      } finally {
        setIsActionLoading(null);
      }
    }
  };

  // Form states
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingAsset, setEditingAsset] = useState<Asset | null>(null);

  // Panel drag & expand states
  const [isLeftExpanded, setIsLeftExpanded] = useState(false);
  const [isRightExpanded, setIsRightExpanded] = useState(false);

  // Form inputs
  const [formName, setFormName] = useState("");
  const [formType, setFormType] = useState<Asset["type"]>("computer");
  const [formStatus, setFormStatus] = useState<Asset["status"]>("active");
  const [formSerial, setFormSerial] = useState("");
  const [formIp, setFormIp] = useState("");
  const [formMac, setFormMac] = useState("");
  const [formLocation, setFormLocation] = useState("");
  const [formAssignedTo, setFormAssignedTo] = useState(""); // empty string for unassigned
  const [formAcceptance, setFormAcceptance] = useState<Asset["acceptanceStatus"]>("none");

  // Local feedback UI
  const [isActionLoading, setIsActionLoading] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; type: "success" | "error" } | null>(null);

  // Command Center Sub-panel Tab state
  const [inspectorTab, setInspectorTab] = useState<"profile" | "pinger" | "terminal" | "topology">("profile");

  // Simulated Pinger states
  const [pingSequence, setPingSequence] = useState<string[]>([]);
  const [isPinging, setIsPinging] = useState(false);
  const [pingSummary, setPingSummary] = useState<{ sent: number; received: number; avgLatency: number } | null>(null);

  // Simulated SSH Terminal states
  const [terminalInput, setTerminalInput] = useState("");
  const [terminalHistory, setTerminalHistory] = useState<CommandOutputLine[]>([
    { text: "CORE LINK SECURITY LAYER V2.91-SSH", type: "info" },
    { text: "Establishing handshake tunnel...", type: "info" },
    { text: "Authorized with default deployment keys.", type: "success" },
    { text: "Type 'help' to fetch operational commands.", type: "info" }
  ]);
  const terminalBottomRef = useRef<HTMLDivElement>(null);

  // Remote GUI VNC Actions
  const [guiMode, setGuiMode] = useState<"desktop" | "controls">("desktop");
  const [guiPowerState, setGuiPowerState] = useState<"online" | "rebooting" | "offline">("online");
  const [guiLogs, setGuiLogs] = useState<string[]>([
    "System booted successfully.",
    "Network stack bound to local IP.",
    "Services listener standard daemon running."
  ]);

  // Toast notifier
  const showToast = (message: string, type: "success" | "error" = "success") => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 4000);
  };

  // Keep terminal scrolled to bottom
  useEffect(() => {
    if (terminalBottomRef.current) {
      terminalBottomRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [terminalHistory]);

  // Sync selected asset changes if it updates in the parent database list
  useEffect(() => {
    if (selectedAssetId && !assets.some(a => a.id === selectedAssetId)) {
      setSelectedAssetId(null);
    }
  }, [assets, selectedAssetId]);

  // Handle global persistent search highlight trigger
  useEffect(() => {
    if (highlightedAssetId) {
      setSelectedAssetId(highlightedAssetId);
      setSearchQuery("");
      setFilterType("all");
      setFilterStatus("all");
      setFilterAssignment("all");
      
      // Give a tiny timeout for filters to process and DOM elements to stabilize
      setTimeout(() => {
        const element = document.getElementById(`asset-row-${highlightedAssetId}`);
        if (element) {
          element.scrollIntoView({ behavior: "smooth", block: "center" });
          element.classList.add("ring-2", "ring-indigo-500", "ring-offset-2", "ring-offset-black");
          setTimeout(() => {
            element.classList.remove("ring-2", "ring-indigo-500", "ring-offset-2", "ring-offset-black");
          }, 4000);
        }
      }, 300);
    }
  }, [highlightedAssetId]);

  // Filter logic
  const filteredAssets = assets.filter(asset => {
    const matchesSearch = 
      asset.name.toLowerCase().includes(searchQuery.toLowerCase()) || 
      (asset.serial && asset.serial.toLowerCase().includes(searchQuery.toLowerCase())) || 
      (asset.ipAddress && asset.ipAddress.includes(searchQuery)) ||
      (asset.assignedTo && asset.assignedTo.toLowerCase().includes(searchQuery.toLowerCase()));

    const matchesType = filterType === "all" || asset.type === filterType;
    const matchesStatus = filterStatus === "all" || asset.status === filterStatus;
    
    let matchesAssignment = true;
    if (filterAssignment === "assigned") {
      matchesAssignment = !!asset.assignedTo;
    } else if (filterAssignment === "unassigned") {
      matchesAssignment = !asset.assignedTo;
    }

    return matchesSearch && matchesType && matchesStatus && matchesAssignment;
  });

  // Open Form for Create
  const handleOpenCreate = () => {
    setEditingAsset(null);
    setFormName("");
    setFormType("computer");
    setFormStatus("active");
    setFormSerial("");
    setFormIp("");
    setFormMac("");
    setFormLocation("");
    setFormAssignedTo("");
    setFormAcceptance("none");
    setIsFormOpen(true);
  };

  // Open Form for Edit/Assign
  const handleOpenEdit = (e: React.MouseEvent, asset: Asset) => {
    e.stopPropagation(); // prevent row selection on edit button click
    setEditingAsset(asset);
    setFormName(asset.name);
    setFormType(asset.type);
    setFormStatus(asset.status);
    setFormSerial(asset.serial || "");
    setFormIp(asset.ipAddress || "");
    setFormMac(asset.macAddress || "");
    setFormLocation(asset.location || "");
    setFormAssignedTo(asset.assignedTo || "");
    setFormAcceptance(asset.acceptanceStatus || "none");
    setIsFormOpen(true);
  };

  // Clone an existing asset (except unique fields like IP, Serial, MAC)
  const handleCloneAsset = (e: React.MouseEvent, asset: Asset) => {
    e.stopPropagation(); // prevent row selection
    setEditingAsset(null); // Cloning creates a new asset
    setFormName(`${asset.name} (Clone)`);
    setFormType(asset.type);
    setFormStatus(asset.status);
    setFormSerial(""); // Unique field cleared
    setFormIp("");     // Unique field cleared
    setFormMac("");    // Unique field cleared
    setFormLocation(asset.location || "");
    setFormAssignedTo(asset.assignedTo || "");
    setFormAcceptance(asset.assignedTo ? "pending" : "none");
    setIsFormOpen(true);
    showToast(`Configuration cloned from "${asset.name}". Serial & IP cleared.`);
  };

  // Submit Handler
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim()) {
      showToast("Asset name is required", "error");
      return;
    }

    setIsActionLoading("submitting");
    try {
      const isAssigning = !!formAssignedTo;
      let nextAcceptance = formAcceptance;
      if (isAssigning && (!editingAsset || editingAsset.assignedTo !== formAssignedTo)) {
        nextAcceptance = "pending";
      } else if (!isAssigning) {
        nextAcceptance = "none";
      }

      if (editingAsset) {
        const updates: Partial<Asset> = {
          name: formName,
          type: formType,
          status: formStatus,
          serial: formSerial,
          ipAddress: formIp,
          macAddress: formMac,
          location: formLocation,
          assignedTo: formAssignedTo,
          acceptanceStatus: nextAcceptance
        };

        await onUpdateAsset(editingAsset.id, updates);
        showToast(`Asset "${formName}" successfully updated!`);

        let detailsMessage = `Updated attributes for ${formName}. IP: ${formIp}.`;
        if (editingAsset.assignedTo !== formAssignedTo) {
          if (formAssignedTo) {
            detailsMessage += ` Assigned to user ${formAssignedTo} (Pending acknowledgment).`;
          } else {
            detailsMessage += ` Unassigned from user.`;
          }
        }

        await onAddLog({
          type: "diagnostic",
          severity: "info",
          message: `Asset Registered/Updated: ${formName}`,
          details: detailsMessage
        });
      } else {
        await onAddAsset({
          name: formName,
          type: formType,
          status: formStatus,
          serial: formSerial,
          ipAddress: formIp,
          macAddress: formMac,
          location: formLocation,
          assignedTo: formAssignedTo,
          acceptanceStatus: isAssigning ? "pending" : "none"
        });

        showToast(`New asset "${formName}" created in database!`);

        await onAddLog({
          type: "diagnostic",
          severity: "info",
          message: `New Asset Provisioned: ${formName}`,
          details: `Type: ${formType}. IP: ${formIp || "N/A"}. Serial: ${formSerial || "N/A"}. Assigned to: ${formAssignedTo || "Unassigned"}`
        });
      }
      setIsFormOpen(false);
    } catch (error) {
      console.error(error);
      showToast("Failed to process asset registration.", "error");
    } finally {
      setIsActionLoading(null);
    }
  };

  // Delete Handler
  const handleDelete = async (assetId: string, assetName: string) => {
    handleDeleteTrigger(assetId, assetName);
  };

  // Quick Assignment Toggle directly from table
  const handleDirectAssign = async (asset: Asset, userEmail: string) => {
    try {
      await onUpdateAsset(asset.id, {
        assignedTo: userEmail,
        acceptanceStatus: userEmail ? "pending" : "none"
      });
      showToast(userEmail ? `Asset assigned to ${userEmail}` : `Asset unassigned`);
      await onAddLog({
        type: "active_session",
        severity: "info",
        message: `Asset Assignment Modified: ${asset.name}`,
        details: userEmail 
          ? `Transferred custody to ${userEmail}. Acceptance flag set to PENDING.`
          : `De-associated custody. Asset returned to general inventory pool.`
      });
    } catch (error) {
      console.error(error);
      showToast("Assignment sync failed.", "error");
    }
  };

  // ---------------------------------------------------------------------------
  // INTERACTIVE ICMP DIAGNOSTICS PINGER
  // ---------------------------------------------------------------------------
  const executePingDiagnostics = async () => {
    if (!selectedAsset) return;
    setIsPinging(true);
    setPingSequence([]);
    setPingSummary(null);

    const ip = selectedAsset.ipAddress || "127.0.0.1";
    let seq = 1;
    const maxSeq = 4;
    const latencies: number[] = [];

    const interval = setInterval(async () => {
      if (seq <= maxSeq) {
        const ms = Math.floor(Math.random() * 15) + 3;
        latencies.push(ms);
        const newLine = `64 bytes from ${ip}: icmp_seq=${seq} ttl=64 time=${ms}.0 ms`;
        setPingSequence(prev => [...prev, newLine]);
        seq++;
      } else {
        clearInterval(interval);
        setIsPinging(false);
        const avg = Math.round(latencies.reduce((a, b) => a + b, 0) / latencies.length);
        setPingSummary({
          sent: maxSeq,
          received: maxSeq,
          avgLatency: avg
        });

        // Save new live latency parameters back to database for full synchronization!
        try {
          await onUpdateAsset(selectedAsset.id, {
            ping: Math.floor(Math.random() * 20) + 1, // simulated packet size or packet count
            latency: avg,
            status: "active"
          });
          await onAddLog({
            type: "diagnostic",
            severity: "info",
            message: `ICMP Diagnostic: ${selectedAsset.name}`,
            details: `Manual ICMP echo probe completed for host ${ip}. Average latency: ${avg}ms. Packet loss: 0%.`
          });
          showToast(`Diagnostics Sync Complete! Node latency registered at ${avg}ms.`);
        } catch (e) {
          console.error(e);
        }
      }
    }, 800);
  };

  // ---------------------------------------------------------------------------
  // INTERACTIVE SSH TERMINAL COMMAND PARSER
  // ---------------------------------------------------------------------------
  const handleTerminalSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cmd = terminalInput.trim();
    if (!cmd) return;

    const newHistory: CommandOutputLine[] = [
      ...terminalHistory,
      { text: `root@${selectedAsset?.name || "node"}:~$ ${cmd}`, type: "command" }
    ];

    const parts = cmd.toLowerCase().split(" ");
    const primary = parts[0];

    switch (primary) {
      case "help":
        newHistory.push(
          { text: "Available Core Stack diagnostic shell command suite:", type: "info" },
          { text: "  help          Show this operational control list.", type: "info" },
          { text: "  ifconfig      View local IP, subnet, MAC binding, interface state.", type: "info" },
          { text: "  neofetch      Fetch ASCII Hardware and OS diagnostics parameters.", type: "info" },
          { text: "  status        Display micro-process telemetry, RAM, and system load.", type: "info" },
          { text: "  top           Analyze real-time process manager thread logs.", type: "info" },
          { text: "  scan-ports    Scan localized secure transport port bindings.", type: "info" },
          { text: "  restart       Trigger safe remote micro-reboot of system host.", type: "info" },
          { text: "  clear         Wipe virtual shell buffer logs.", type: "info" }
        );
        break;

      case "clear":
        setTerminalHistory([]);
        setTerminalInput("");
        return;

      case "ifconfig":
        newHistory.push(
          { text: "eth0: flags=4163<UP,BROADCAST,RUNNING,MULTICAST>  mtu 1500", type: "info" },
          { text: `      inet ${selectedAsset?.ipAddress || "192.168.1.100"}  netmask 255.255.255.0  broadcast 192.168.1.255`, type: "success" },
          { text: `      ether ${selectedAsset?.macAddress || "00:aa:bb:cc:dd:ee"}  txqueuelen 1000  (Ethernet)`, type: "info" },
          { text: "      RX packets 485124  bytes 621049250 (621.0 MB)  errors 0 dropped 0", type: "info" },
          { text: "      TX packets 392518  bytes 485912400 (485.9 MB)  errors 0 dropped 0", type: "info" }
        );
        break;

      case "neofetch":
        const hostOs = selectedAsset?.type === "network_device" ? "Cisco IOS-XE (Modular v17.2)" : 
                       selectedAsset?.type === "rack" ? "Debian GNU/Linux 12 (bookworm)" : "Windows 11 Enterprise LTSC";
        newHistory.push(
          { text: "      /\\_\\_\\_\\_\\_\\      " + selectedAsset?.name, type: "ascii" },
          { text: "     /\\_\\_\\_\\_\\_\\_\\     -----------------------------", type: "ascii" },
          { text: `    /\\_\\_\\     /\\_\\_\\    OS: ${hostOs}`, type: "ascii" },
          { text: "   /\\_\\_\\       /\\_\\_\\   Host: Secure IT Managed hardware endpoint v2", type: "ascii" },
          { text: `  /\\_\\_\\         /\\_\\_\\  Kernel: v5.15.0-x86_64-generic`, type: "ascii" },
          { text: `  \\_\\_\\_\\       /\\_\\_\\_/  Uptime: 14 days, 3 hours, 21 minutes`, type: "ascii" },
          { text: "   \\_\\_\\_\\_\\_\\_\\_\\_\\_/   Memory: 8.24 GiB / 16.00 GiB (51%)", type: "ascii" },
          { text: `    \\_\\_\\_\\_\\_\\_\\_\\_/    Shell: bash 5.1.16`, type: "ascii" }
        );
        break;

      case "status":
        newHistory.push(
          { text: "● core-daemon.service - Operational Control Endpoint Status Interface", type: "success" },
          { text: "   Loaded: loaded (/lib/systemd/system/core-daemon.service; enabled; vendor preset: enabled)", type: "info" },
          { text: `   Active: active (running) since Mon 2026-06-10 08:24:19 UTC; 14d ago`, type: "success" },
          { text: `   Main PID: 30421 (node_agent)`, type: "info" },
          { text: `   Tasks: 4 (limit: 4915)`, type: "info" },
          { text: `   CGroup: /system.slice/core-daemon.service`, type: "info" },
          { text: `           └─30421 /usr/bin/node_agent --bind=${selectedAsset?.ipAddress || "0.0.0.0"}`, type: "info" }
        );
        break;

      case "top":
        newHistory.push(
          { text: "top - 09:44:12 up 14 days,  3:21,  1 user,  load average: 0.12, 0.08, 0.02", type: "info" },
          { text: "Tasks:  47 total,   1 running,  46 sleeping,   0 stopped,   0 zombie", type: "info" },
          { text: "%Cpu(s):  1.2 us,  0.4 sy,  0.0 ni, 98.4 id,  0.0 wa,  0.0 hi,  0.0 si", type: "info" },
          { text: "    PID USER      PR  NI    VIRT    RES    SHR S  %CPU  %MEM     TIME+ COMMAND", type: "info" },
          { text: "  30421 root      20   0  314812  42851  12480 S   0.8   0.3  14:15.22 node_agent", type: "success" },
          { text: "    952 dhcpcd    20   0   14920   3104   2148 S   0.2   0.1   2:12.89 dhcpcd-client", type: "info" },
          { text: "      1 systemd   20   0  168240   9240   5120 S   0.0   0.1   1:04.20 systemd-init", type: "info" }
        );
        break;

      case "scan-ports":
        newHistory.push(
          { text: `Starting Nmap 7.92 secure scan on ${selectedAsset?.ipAddress || "localhost"}`, type: "info" },
          { text: "Host is up (0.012s latency).", type: "info" },
          { text: "Not shown: 997 closed tcp ports (conn-refused)", type: "info" },
          { text: "PORT     STATE SERVICE", type: "info" },
          { text: "22/tcp   open  ssh", type: "success" },
          { text: "80/tcp   open  http (Nginx Web Controller admin UI)", type: "success" },
          { text: "5900/tcp open  vnc (Secure Remote Desktop Server)", type: "success" },
          { text: "Nmap scan complete: 1 IP address scanned in 1.41 seconds", type: "info" }
        );
        break;

      case "restart":
        newHistory.push(
          { text: "*** WARNING: Host remote reboot commanded ***", type: "error" },
          { text: "Broadcasting shutdown sequence signals... SSH connection dropping now.", type: "error" }
        );
        // Change GUI state to rebooting for 3 seconds
        setGuiPowerState("rebooting");
        setGuiLogs(prev => [...prev, "[!] Restart signal received from SSH terminal."]);
        
        // Log action
        onAddLog({
          type: "diagnostic",
          severity: "warning",
          message: `Remote Reboot Commanded: ${selectedAsset?.name}`,
          details: `User executed SSH 'restart' protocol. Re-initializing remote device node host.`
        });

        setTimeout(() => {
          setGuiPowerState("online");
          setGuiLogs(prev => [
            ...prev,
            "[+] BIOS POST initialized.",
            "[+] Local network driver initialized successfully.",
            `[+] System online. Static IP ${selectedAsset?.ipAddress} bound.`
          ]);
          setTerminalHistory(prev => [
            ...prev,
            { text: "Connection restored automatically.", type: "success" },
            { text: "Session reconnected. root@shell active.", type: "info" }
          ]);
        }, 3000);
        break;

      default:
        newHistory.push({ text: `shell: command not found: ${primary}. Type 'help' for support.`, type: "error" });
        break;
    }

    setTerminalHistory(newHistory);
    setTerminalInput("");
  };

  // ---------------------------------------------------------------------------
  // REMOTE GUI VNC SIMULATION ACTIONS
  // ---------------------------------------------------------------------------
  const executeGuiAction = (actionName: string, detailText: string) => {
    if (!selectedAsset) return;
    setGuiLogs(prev => [...prev, `[Action] Requested: ${actionName}...`]);
    
    setTimeout(() => {
      setGuiLogs(prev => [...prev, `[Success] ${actionName} completed successfully.`]);
      showToast(`${actionName} applied!`);
      
      onAddLog({
        type: "active_session",
        severity: "info",
        message: `Remote VNC Control: ${actionName} on ${selectedAsset.name}`,
        details: detailText
      });
    }, 1200);
  };

  // UI Helper: Icon matching
  const getAssetTypeIcon = (type: Asset["type"]) => {
    switch (type) {
      case "computer": return <Laptop className="h-4 w-4 text-sky-400" />;
      case "phone": return <Phone className="h-4 w-4 text-emerald-400" />;
      case "network_device": return <Network className="h-4 w-4 text-indigo-400" />;
      case "printer": return <Printer className="h-4 w-4 text-amber-400" />;
      case "rack": return <Server className="h-4 w-4 text-fuchsia-400" />;
      default: return <Cpu className="h-4 w-4 text-slate-400" />;
    }
  };

  const getStatusClass = (status: Asset["status"]) => {
    switch (status) {
      case "active": return "bg-emerald-500/10 border-emerald-500/20 text-emerald-400";
      case "maintenance": return "bg-amber-500/10 border-amber-500/20 text-amber-400";
      case "issue": return "bg-rose-500/10 border-rose-500/20 text-rose-400";
      case "inactive": return "bg-slate-500/10 border-slate-500/20 text-slate-400";
    }
  };

  // Get matching user object if assigned
  const assignedUserObj = selectedAsset 
    ? users.find(u => u.email.toLowerCase() === selectedAsset.assignedTo?.toLowerCase() || u.name.toLowerCase() === selectedAsset.assignedTo?.toLowerCase())
    : null;

  return (
    <div className="space-y-6" id="asset-inventory-hub-root">
      {/* Toast notifications */}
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
            id="toast-notification"
          >
            <span className="w-2 h-2 rounded-full animate-pulse bg-current"></span>
            <span>{toast.message}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Header bar */}
      <div className="border-b border-white/5 pb-4 flex flex-col md:flex-row md:items-center justify-between gap-4" id="inventory-header">
        <div>
          <h2 className="text-base font-semibold text-white uppercase tracking-tight flex items-center space-x-2">
            <Server className="h-5 w-5 text-emerald-400" />
            <span>IT Asset Inventory Hub</span>
            {selectedAssetIds.length > 0 && (
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-indigo-500/10 border border-indigo-500/30 text-indigo-400 font-mono font-bold animate-pulse">
                {selectedAssetIds.length} SELECTED
              </span>
            )}
          </h2>
          <p className="text-xs text-slate-500 font-mono">
            Monitor hardware nodes, analyze connections, and run simulated secure SSH shells or visual VNC remote interfaces.
          </p>
        </div>
        <div className="flex items-center space-x-2">
          {selectedAsset && (
            <button
              onClick={() => setSelectedAssetId(null)}
              className="bg-white/5 hover:bg-white/10 text-slate-400 border border-white/5 px-3 py-2 rounded-xl text-xs font-mono transition cursor-pointer"
            >
              CLEAR INSPECTION
            </button>
          )}
          <button
            onClick={() => {
              setIsDiscoveryOpen(!isDiscoveryOpen);
            }}
            className={`${
              isDiscoveryOpen ? "bg-emerald-600 hover:bg-emerald-500 text-white" : "bg-white/5 hover:bg-white/10 text-emerald-400 border border-emerald-500/20"
            } px-3.5 py-2 rounded-xl text-xs font-mono font-bold flex items-center space-x-2 transition cursor-pointer shadow-sm`}
            id="btn-automated-discovery"
          >
            <Activity className="h-4 w-4" />
            <span>{isDiscoveryOpen ? "CLOSE DISCOVERY" : "NETWORK DISCOVERY"}</span>
          </button>
          <button
            onClick={() => {
              setIsLiveSectionOpen(!isLiveSectionOpen);
              if (!liveSpecs && !isDetectingSpecs) {
                runDetection();
              }
            }}
            className={`${
              isLiveSectionOpen ? "bg-indigo-600 hover:bg-indigo-500 text-white" : "bg-white/5 hover:bg-white/10 text-indigo-400 border border-indigo-500/20"
            } px-3.5 py-2 rounded-xl text-xs font-mono font-bold flex items-center space-x-2 transition cursor-pointer shadow-sm`}
            id="btn-scan-my-device"
          >
            <Cpu className="h-4 w-4" />
            <span>{isLiveSectionOpen ? "CLOSE TELEMETRY" : "SCAN MY DEVICE"}</span>
          </button>
          <button
            onClick={handleOpenCreate}
            className="bg-emerald-600 hover:bg-emerald-500 text-white px-3.5 py-2 rounded-xl text-xs font-mono font-bold flex items-center space-x-2 transition cursor-pointer shadow-sm"
            id="btn-register-new-asset"
          >
            <PlusCircle className="h-4 w-4" />
            <span>ADD NEW ASSET</span>
          </button>
        </div>
      </div>

      {/* Stats Summary Matrix */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 font-mono text-xs" id="inventory-stats-grid">
        <div className="bg-[#0A0A0A] border border-white/5 p-4 rounded-xl">
          <p className="text-slate-500 text-[10px] uppercase">TOTAL HARDWARE REGISTRY</p>
          <p className="text-xl font-bold text-white mt-1">{assets.length}</p>
        </div>
        <div className="bg-[#0A0A0A] border border-white/5 p-4 rounded-xl">
          <p className="text-slate-500 text-[10px] uppercase">ACTIVE ON NETWORK</p>
          <p className="text-xl font-bold text-emerald-400 mt-1">
            {assets.filter(a => a.status === "active").length}
          </p>
        </div>
        <div className="bg-[#0A0A0A] border border-white/5 p-4 rounded-xl">
          <p className="text-slate-500 text-[10px] uppercase">IN SERVICE / DOWN</p>
          <p className="text-xl font-bold text-amber-400 mt-1">
            {assets.filter(a => a.status !== "active").length}
          </p>
        </div>
        <div className="bg-[#0A0A0A] border border-white/5 p-4 rounded-xl">
          <p className="text-slate-500 text-[10px] uppercase">ASSIGNED TO USERS</p>
          <p className="text-xl font-bold text-sky-400 mt-1">
            {assets.filter(a => !!a.assignedTo).length} / {assets.length}
          </p>
        </div>
      </div>

      {/* 📡 AUTOMATED SUBNET DISCOVERY CARD */}
      <AnimatePresence>
        {isDiscoveryOpen && (
          <NetworkDiscoveryPanel
            assets={assets}
            discoveryIntervalSetting={discoveryIntervalSetting}
            setDiscoveryIntervalSetting={setDiscoveryIntervalSetting}
            isDiscoveryScanning={isDiscoveryScanning}
            discoveryProgress={discoveryProgress}
            discoveryLogs={discoveryLogs}
            discoveryLastRan={discoveryLastRan}
            simulatedPlugs={simulatedPlugs}
            setSimulatedPlugs={setSimulatedPlugs}
            onRunDiscoveryScan={onRunDiscoveryScan}
            onClose={() => setIsDiscoveryOpen(false)}
          />
        )}
      </AnimatePresence>

      {/* 🔌 LIVE CLIENT DEVICE TELEMETRY CARD */}
      <AnimatePresence>
        {isLiveSectionOpen && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="bg-[#0A0A0B] border border-indigo-500/10 rounded-xl p-5 shadow-2xl font-mono text-xs space-y-4"
            id="live-telemetry-console"
          >
            <div className="flex items-center justify-between border-b border-white/5 pb-3">
              <div className="flex items-center space-x-2">
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-indigo-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-indigo-500"></span>
                </span>
                <span className="text-[11px] font-bold text-white uppercase tracking-widest">🔌 Live Local Client Diagnostics Engine</span>
              </div>
              <div className="flex items-center space-x-3">
                <button
                  onClick={runDetection}
                  disabled={isDetectingSpecs}
                  className="bg-white/5 hover:bg-white/10 text-slate-300 px-3 py-1.5 rounded-lg border border-white/5 flex items-center space-x-1 cursor-pointer transition text-[10px] disabled:opacity-40"
                >
                  <RefreshCw className={`h-3 w-3 ${isDetectingSpecs ? "animate-spin" : ""}`} />
                  <span>RE-SCAN NODE</span>
                </button>
                <button
                  onClick={() => setIsLiveSectionOpen(false)}
                  className="text-slate-500 hover:text-white transition cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Telemetry Hardware Specs Grid */}
              <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
                {/* Platform OS */}
                <div className="bg-black/40 border border-white/5 p-4 rounded-xl flex flex-col justify-between">
                  <div>
                    <p className="text-slate-500 text-[10px] uppercase">Client Platform</p>
                    <p className="text-sm font-bold text-white mt-1">{liveSpecs?.os || "Detecting..."}</p>
                    <p className="text-[9px] text-slate-500 mt-1 truncate">{liveSpecs?.browser || "Analyzing browser engine..."}</p>
                  </div>
                  <div className="mt-3 flex items-center justify-between text-slate-500 text-[10px]">
                    <span>Screen Res</span>
                    <span className="text-white font-mono">{liveSpecs ? `${liveSpecs.screenWidth}x${liveSpecs.screenHeight}` : "N/A"}</span>
                  </div>
                </div>

                {/* CPU Concurrency */}
                <div className="bg-black/40 border border-white/5 p-4 rounded-xl flex flex-col justify-between">
                  <div>
                    <p className="text-slate-500 text-[10px] uppercase">CPU Core Threading</p>
                    <p className="text-sm font-bold text-emerald-400 mt-1">
                      {liveSpecs?.cores ? `${liveSpecs.cores} Threads` : "Quantizing..."}
                    </p>
                  </div>
                  {/* Cpu Grid representation */}
                  <div className="grid grid-cols-4 gap-1 mt-3">
                    {Array.from({ length: 8 }).map((_, idx) => (
                      <div
                        key={idx}
                        className={`h-2 rounded-sm ${
                          liveSpecs && idx < liveSpecs.cores
                            ? "bg-emerald-500 animate-pulse"
                            : "bg-white/5"
                        }`}
                      />
                    ))}
                  </div>
                  <p className="text-[9px] text-slate-500 mt-1.5">Concurrency active</p>
                </div>

                {/* Estimated RAM */}
                <div className="bg-black/40 border border-white/5 p-4 rounded-xl flex flex-col justify-between">
                  <div>
                    <p className="text-slate-500 text-[10px] uppercase">Estimated Memory</p>
                    <p className="text-sm font-bold text-sky-400 mt-1">
                      {liveSpecs?.memoryGB ? `${liveSpecs.memoryGB} GB RAM` : "Measuring..."}
                    </p>
                  </div>
                  <div className="w-full bg-white/5 h-2 rounded-full overflow-hidden mt-3">
                    <div 
                      className="bg-sky-400 h-full rounded-full transition-all duration-1000" 
                      style={{ width: liveSpecs ? `${(liveSpecs.memoryGB / 16) * 100}%` : "0%" }}
                    />
                  </div>
                  <p className="text-[9px] text-slate-500 mt-1.5">Quantized bracket</p>
                </div>

                {/* Battery Status */}
                <div className="bg-black/40 border border-white/5 p-4 rounded-xl flex flex-col justify-between">
                  <div>
                    <p className="text-slate-500 text-[10px] uppercase font-mono">Battery Telemetry</p>
                    <div className="flex items-center space-x-1.5 mt-1">
                      <Battery className={`h-4 w-4 ${liveSpecs && liveSpecs.batteryLevel < 25 ? "text-rose-400 animate-bounce" : "text-indigo-400"}`} />
                      <p className="text-sm font-bold text-white">
                        {liveSpecs ? `${liveSpecs.batteryLevel}%` : "Tracing..."}
                      </p>
                    </div>
                  </div>
                  <div className="mt-3 flex items-center justify-between text-[10px]">
                    <span className="text-slate-500">Power Mode</span>
                    <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${liveSpecs?.batteryCharging ? "bg-emerald-500/10 text-emerald-400" : "bg-amber-500/10 text-amber-400"}`}>
                      {liveSpecs ? (liveSpecs.batteryCharging ? "CHARGING" : "DISCHARGING") : "UNKNOWN"}
                    </span>
                  </div>
                </div>
              </div>

              {/* Geo & Network Details */}
              <div className="lg:col-span-4 bg-black/40 border border-white/5 p-4 rounded-xl space-y-3 flex flex-col justify-between">
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[10px] border-b border-white/5 pb-1.5">
                    <span className="text-slate-500 uppercase">Network Socket</span>
                    <span className="text-white font-bold">{liveSpecs?.ip || "Pending..."}</span>
                  </div>
                  <div className="flex items-center justify-between text-[10px] border-b border-white/5 pb-1.5">
                    <span className="text-slate-500 uppercase font-mono">ISP / Carrier</span>
                    <span className="text-slate-300 truncate max-w-[150px]">{liveSpecs?.isp || "Identifying..."}</span>
                  </div>
                  <div className="flex items-center justify-between text-[10px] border-b border-white/5 pb-1.5">
                    <span className="text-slate-500 uppercase">Location Geo</span>
                    <span className="text-slate-300 font-mono truncate max-w-[150px]">
                      {liveSpecs ? `${liveSpecs.city}, ${liveSpecs.country}` : "Unresolved"}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="text-slate-500 uppercase">GPS Coord Lock</span>
                    <span className="text-emerald-400 font-mono text-[10px]">
                      {liveSpecs ? `${Number(liveSpecs.lat).toFixed(4)}°, ${Number(liveSpecs.lon).toFixed(4)}°` : "No Lock"}
                    </span>
                  </div>
                </div>

                <div className="flex gap-2 mt-2">
                  <button
                    onClick={getPreciseGPS}
                    className="flex-1 bg-white/5 hover:bg-white/10 text-emerald-400 px-2 py-1.5 rounded-lg border border-emerald-500/20 flex items-center justify-center space-x-1 cursor-pointer transition text-[9px]"
                    title="Lock high-precision GPS coordinates using secure browser prompts"
                  >
                    <Locate className="h-3 w-3" />
                    <span>GPS LOCK</span>
                  </button>
                  <button
                    onClick={registerLiveDevice}
                    disabled={!liveSpecs}
                    className="flex-1 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white px-2 py-1.5 rounded-lg flex items-center justify-center space-x-1 cursor-pointer transition text-[9px] font-bold"
                  >
                    <CheckCircle2 className="h-3 w-3" />
                    <span>REGISTER NODE</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Probe Logging Output Terminal */}
            <div className="bg-black border border-white/5 rounded-xl p-3.5 space-y-2">
              <div className="flex items-center justify-between border-b border-white/5 pb-1 mb-1 text-[10px]">
                <div className="flex items-center space-x-1.5 text-slate-500">
                  <TerminalIcon className="h-3 w-3 text-indigo-400" />
                  <span>Active Probe Logging Session</span>
                </div>
                <div className="flex items-center space-x-3">
                  <label className="flex items-center space-x-1.5 cursor-pointer text-slate-400 hover:text-white select-none">
                    <input
                      type="checkbox"
                      checked={isStreamingActive}
                      disabled={!liveSpecs}
                      onChange={(e) => setIsStreamingActive(e.target.checked)}
                      className="rounded accent-indigo-500 h-3.5 w-3.5"
                    />
                    <span>Stream Live Updates to Cloud (5s Interval)</span>
                  </label>
                  {isStreamingActive && (
                    <span className="flex h-1.5 w-1.5 rounded-full bg-emerald-400 animate-ping"></span>
                  )}
                </div>
              </div>
              <div className="h-24 overflow-y-auto font-mono text-[10px] text-slate-400 space-y-1 scrollbar-thin">
                {isDetectingSpecs ? (
                  <div className="space-y-1">
                    {detectionLogs.map((log, idx) => (
                      <div key={idx} className="text-slate-400">{log}</div>
                    ))}
                    <div className="flex items-center space-x-1.5 text-indigo-400 animate-pulse">
                      <span className="w-2 h-2 border-2 border-indigo-400 border-t-transparent rounded-full animate-spin"></span>
                      <span>Scanning host parameters...</span>
                    </div>
                  </div>
                ) : liveSpecs ? (
                  <div className="space-y-1">
                    {detectionLogs.map((log, idx) => (
                      <div key={idx} className="text-slate-300">{log}</div>
                    ))}
                  </div>
                ) : (
                  <div className="text-slate-500 italic text-center py-4">
                    Diagnostics engine idle. Click "SCAN MY DEVICE" to begin active hardware analysis.
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Add / Edit Sliding Form Drawer */}
      <AnimatePresence>
        {isFormOpen && (
          <motion.div 
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="bg-[#080808] border border-white/10 rounded-xl p-5 overflow-hidden shadow-2xl"
            id="asset-form-drawer"
          >
            <div className="flex justify-between items-center border-b border-white/5 pb-3 mb-4">
              <h3 className="text-xs font-bold text-white uppercase flex items-center space-x-2 font-mono">
                <Shield className="h-4 w-4 text-emerald-400" />
                <span>{editingAsset ? `Edit Asset Configurations & Custody Assignment` : "Register Next Physical Node in Inventory"}</span>
              </h3>
              <button 
                onClick={() => setIsFormOpen(false)}
                className="text-slate-500 hover:text-white transition cursor-pointer"
                id="btn-close-asset-drawer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4 text-xs font-mono" id="asset-inventory-form">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {/* Name */}
                <div className="space-y-1.5">
                  <label className="text-slate-500 uppercase block text-[10px] tracking-wider">Device Name / Label</label>
                  <input
                    type="text"
                    required
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    placeholder="e.g. LAPTOP-TECH-042"
                    className="w-full bg-black/40 border border-white/10 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-emerald-500 transition"
                  />
                </div>

                {/* Type */}
                <div className="space-y-1.5">
                  <label className="text-slate-500 uppercase block text-[10px] tracking-wider">Asset Class</label>
                  <select
                    value={formType}
                    onChange={(e) => setFormType(e.target.value as Asset["type"])}
                    className="w-full bg-black/40 border border-white/10 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-emerald-500 transition"
                  >
                    <option value="computer">Computer (Desktop/Laptop)</option>
                    <option value="phone">VoIP / SIP Phone</option>
                    <option value="network_device">Network Switch / Router</option>
                    <option value="printer">Commercial Printer</option>
                    <option value="rack">Server Cabin / Rack enclosure</option>
                    <option value="till">Point-of-Sale Till</option>
                  </select>
                </div>

                {/* Serial */}
                <div className="space-y-1.5">
                  <label className="text-slate-500 uppercase block text-[10px] tracking-wider">Serial Code / Asset Tag</label>
                  <input
                    type="text"
                    value={formSerial}
                    onChange={(e) => setFormSerial(e.target.value)}
                    placeholder="e.g. SN-4859-ACD"
                    className="w-full bg-black/40 border border-white/10 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-emerald-500 transition"
                  />
                </div>

                {/* IP Address */}
                <div className="space-y-1.5">
                  <label className="text-slate-500 uppercase block text-[10px] tracking-wider">Static/DHCP IP Address</label>
                  <input
                    type="text"
                    value={formIp}
                    onChange={(e) => setFormIp(e.target.value)}
                    placeholder="e.g. 192.168.10.151"
                    className="w-full bg-black/40 border border-white/10 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-emerald-500 transition"
                  />
                </div>

                {/* MAC Address */}
                <div className="space-y-1.5">
                  <label className="text-slate-500 uppercase block text-[10px] tracking-wider">Hardware MAC Address</label>
                  <input
                    type="text"
                    value={formMac}
                    onChange={(e) => setFormMac(e.target.value)}
                    placeholder="e.g. 00:1A:2B:3C:4D:5E"
                    className="w-full bg-black/40 border border-white/10 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-emerald-500 transition"
                  />
                </div>

                {/* Physical Location */}
                <div className="space-y-1.5">
                  <label className="text-slate-500 uppercase block text-[10px] tracking-wider">Office Location / Cabinet</label>
                  <input
                    type="text"
                    value={formLocation}
                    onChange={(e) => setFormLocation(e.target.value)}
                    placeholder="e.g. London HQ - Floor 3"
                    className="w-full bg-black/40 border border-white/10 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-emerald-500 transition"
                  />
                </div>

                {/* Status */}
                <div className="space-y-1.5">
                  <label className="text-slate-500 uppercase block text-[10px] tracking-wider">Deploy Status</label>
                  <select
                    value={formStatus}
                    onChange={(e) => setFormStatus(e.target.value as Asset["status"])}
                    className="w-full bg-black/40 border border-white/10 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-emerald-500 transition"
                  >
                    <option value="active">ACTIVE - Online & Checked</option>
                    <option value="maintenance">MAINTENANCE - Offsite Service</option>
                    <option value="issue">ISSUE - Alert State</option>
                    <option value="inactive">INACTIVE - Depleted Storage</option>
                  </select>
                </div>

                {/* Custody Assignment */}
                <div className="space-y-1.5 md:col-span-2">
                  <label className="text-slate-500 uppercase block text-[10px] tracking-wider flex items-center justify-between">
                    <span>Assign Asset Custody (User)</span>
                    {formAssignedTo && (
                      <button 
                        type="button" 
                        onClick={() => {
                          setFormAssignedTo("");
                          setFormAcceptance("none");
                        }} 
                        className="text-[9px] text-rose-400 hover:underline flex items-center space-x-1"
                      >
                        <UserMinus className="h-2.5 w-2.5" />
                        <span>Clear Assignment</span>
                      </button>
                    )}
                  </label>
                  <select
                    value={formAssignedTo}
                    onChange={(e) => setFormAssignedTo(e.target.value)}
                    className="w-full bg-black/40 border border-white/10 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-emerald-500 transition"
                  >
                    <option value="">-- UNASSIGNED (Pool Stock) --</option>
                    {users.map((user) => (
                      <option key={user.id} value={user.email}>
                        {user.name} ({user.email}) - Role: {user.role}
                      </option>
                    ))}
                  </select>
                  {formAssignedTo && (
                    <div className="flex items-center space-x-1.5 text-[10px] text-amber-400 mt-1.5">
                      <Info className="h-3.5 w-3.5" />
                      <span>Saving this assignment will dispatch a receipt signature request to this user.</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Form Actions */}
              <div className="flex justify-between items-center pt-3 border-t border-white/5">
                <div>
                  {editingAsset && (
                    <button
                      type="button"
                      disabled={isActionLoading === `deleting_${editingAsset.id}`}
                      onClick={() => handleDeleteTrigger(editingAsset.id, editingAsset.name)}
                      className="bg-rose-500/10 hover:bg-rose-500 text-rose-400 hover:text-white px-3.5 py-2 rounded-xl text-xs font-bold transition flex items-center space-x-2 border border-rose-500/20 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>{isActionLoading === `deleting_${editingAsset.id}` ? "DELETING..." : "DEALLOCATE ASSET"}</span>
                    </button>
                  )}
                </div>

                <div className="flex space-x-2">
                  <button
                    type="button"
                    onClick={() => setIsFormOpen(false)}
                    className="bg-white/5 hover:bg-white/10 text-slate-300 border border-white/5 px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer"
                  >
                    CANCEL
                  </button>
                  <button
                    type="submit"
                    disabled={isActionLoading === "submitting"}
                    className="bg-emerald-600 hover:bg-emerald-500 text-white px-5 py-2 rounded-xl text-xs font-bold transition flex items-center space-x-2 shadow-md cursor-pointer"
                  >
                    {isActionLoading === "submitting" ? (
                      <span className="flex items-center space-x-1.5">
                        <span className="w-3 h-3 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                        <span>SAVING...</span>
                      </span>
                    ) : (
                      <span>{editingAsset ? "UPDATE REGISTRY" : "PROVISION NODE"}</span>
                    )}
                  </button>
                </div>
              </div>
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* TWO COLUMN GRID LAYOUT (TABLE LIST & SELECTED NODE DETAILS COMMAND PANEL) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN: FILTER LIST & INVENTORY TABLE */}
        <motion.div 
          layout
          drag={!isLeftExpanded}
          dragMomentum={false}
          dragConstraints={{ left: -100, right: 100, top: -100, bottom: 200 }}
          className={`space-y-4 transition-all duration-300 ${
            isLeftExpanded 
              ? "fixed inset-4 z-40 bg-[#0A0A0A]/95 p-6 border border-white/10 rounded-2xl shadow-2xl overflow-y-auto" 
              : selectedAsset 
                ? "col-span-1 lg:col-span-7" 
                : "col-span-1 lg:col-span-12"
          }`} 
          id="inventory-list-container"
        >
          <div className="bg-[#0A0A0A] border border-white/5 rounded-xl p-5 shadow-sm space-y-4" id="asset-register-container">
            {/* Draggable & Expandable title bar */}
            <div className="flex items-center justify-between border-b border-white/5 pb-2.5 mb-2.5 select-none font-mono text-xs">
              <div className="flex items-center space-x-2">
                <Move className="h-4 w-4 text-slate-500 cursor-grab active:cursor-grabbing shrink-0" title="Drag Panel" />
                <span className="text-[11px] font-bold text-white uppercase tracking-wider">IT Hardware Node Assets Registry</span>
              </div>
              <button 
                type="button"
                onClick={() => setIsLeftExpanded(!isLeftExpanded)}
                className="text-slate-500 hover:text-white p-1 rounded hover:bg-white/5 cursor-pointer transition"
                title={isLeftExpanded ? "Minimize Panel" : "Maximize Panel"}
              >
                {isLeftExpanded ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
              </button>
            </div>
            {/* Search and Filters panel */}
            <div className="flex flex-col xl:flex-row gap-3 items-stretch xl:items-center justify-between" id="search-filter-panel">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-500" />
                <input
                  type="text"
                  placeholder="Search assets by name, serial, IP, custodian..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full bg-black/30 border border-white/5 rounded-xl pl-9 pr-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-500 transition font-mono"
                />
              </div>

              <div className="grid grid-cols-3 gap-2 font-mono text-xs">
                {/* Class/Type filter */}
                <select
                  value={filterType}
                  onChange={(e) => setFilterType(e.target.value)}
                  className="bg-black/30 border border-white/5 rounded-xl px-2.5 py-2 text-slate-300 focus:outline-none"
                >
                  <option value="all">All Classes</option>
                  <option value="computer">Computers</option>
                  <option value="phone">VoIP Phones</option>
                  <option value="network_device">Network Devices</option>
                  <option value="printer">Printers</option>
                  <option value="rack">Racks</option>
                </select>

                {/* Status filter */}
                <select
                  value={filterStatus}
                  onChange={(e) => setFilterStatus(e.target.value)}
                  className="bg-black/30 border border-white/5 rounded-xl px-2.5 py-2 text-slate-300 focus:outline-none"
                >
                  <option value="all">All Statuses</option>
                  <option value="active">Active</option>
                  <option value="maintenance">Maintenance</option>
                  <option value="issue">Issue</option>
                  <option value="inactive">Inactive</option>
                </select>

                {/* Assignment filter */}
                <select
                  value={filterAssignment}
                  onChange={(e) => setFilterAssignment(e.target.value)}
                  className="bg-black/30 border border-white/5 rounded-xl px-2.5 py-2 text-slate-300 focus:outline-none"
                >
                  <option value="all">Custody</option>
                  <option value="assigned">Assigned</option>
                  <option value="unassigned">Unassigned</option>
                </select>
              </div>
            </div>

            {/* Bulk Actions Console */}
            <AnimatePresence>
              {selectedAssetIds.length > 0 && (
                <motion.div
                  initial={{ opacity: 0, height: 0, y: -10 }}
                  animate={{ opacity: 1, height: "auto", y: 0 }}
                  exit={{ opacity: 0, height: 0, y: -10 }}
                  className="bg-indigo-950/20 border border-indigo-500/30 rounded-xl p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-4 font-mono overflow-hidden mb-4"
                  id="bulk-actions-panel"
                >
                  <div className="flex items-center space-x-3">
                    <div className="h-5 w-5 bg-indigo-500/20 border border-indigo-500/40 text-indigo-400 rounded-lg flex items-center justify-center font-bold text-xs shrink-0">
                      {selectedAssetIds.length}
                    </div>
                    <div>
                      <p className="text-white text-[11px] font-bold uppercase tracking-wider">Batch Operations Active</p>
                      <p className="text-[10px] text-slate-400 mt-0.5">Apply status updates or deallocate the {selectedAssetIds.length} selected nodes.</p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {/* Status update select */}
                    <div className="flex items-center space-x-1.5">
                      <span className="text-[10px] text-slate-400">Set Status:</span>
                      <select
                        onChange={(e) => {
                          if (e.target.value) {
                            handleBulkUpdateStatus(e.target.value as Asset["status"]);
                            e.target.value = ""; // Reset
                          }
                        }}
                        defaultValue=""
                        className="bg-black/50 border border-white/10 rounded-lg px-2.5 py-1.5 text-[11px] text-slate-300 focus:outline-none focus:border-indigo-500 cursor-pointer"
                      >
                        <option value="" disabled>-- Select Status --</option>
                        <option value="active">Active</option>
                        <option value="maintenance">Maintenance</option>
                        <option value="issue">Issue</option>
                        <option value="inactive">Inactive</option>
                      </select>
                    </div>

                    <span className="text-slate-700 hidden md:inline">|</span>

                    {/* Bulk Delete */}
                    <button
                      onClick={handleBulkDeleteTrigger}
                      className="bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-400 font-bold text-[10px] px-3 py-1.5 rounded-lg flex items-center space-x-1.5 transition cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>DEALLOCATE SELECTED</span>
                    </button>

                    {/* Clear selection */}
                    <button
                      onClick={() => setSelectedAssetIds([])}
                      className="bg-white/5 hover:bg-white/10 text-slate-300 border border-white/5 font-bold text-[10px] px-3 py-1.5 rounded-lg flex items-center space-x-1 transition cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                      <span>CLEAR</span>
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Assets Main Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-left font-mono text-xs text-slate-300" id="asset-inventory-table">
                <thead>
                  <tr className="border-b border-white/5 text-slate-500 text-[10px] uppercase tracking-wider">
                    <th className="py-2.5 pl-2 w-10">
                      <input 
                        type="checkbox"
                        checked={filteredAssets.length > 0 && filteredAssets.every(a => selectedAssetIds.includes(a.id))}
                        onChange={(e) => {
                          if (e.target.checked) {
                            const newIds = [...new Set([...selectedAssetIds, ...filteredAssets.map(a => a.id)])];
                            setSelectedAssetIds(newIds);
                          } else {
                            const filteredIds = filteredAssets.map(a => a.id);
                            setSelectedAssetIds(prev => prev.filter(id => !filteredIds.includes(id)));
                          }
                        }}
                        className="rounded border-white/10 bg-black/50 text-indigo-500 focus:ring-indigo-500/20 cursor-pointer h-3.5 w-3.5"
                      />
                    </th>
                    <th className="py-2.5 pl-1">Asset Node</th>
                    <th className="py-2.5">Class</th>
                    <th className="py-2.5">Deploy Status</th>
                    <th className="py-2.5">Segment IP</th>
                    <th className="py-2.5">Telemetry (24h)</th>
                    <th className="py-2.5">Assigned Custodian</th>
                    <th className="py-2.5">Sign-off</th>
                    <th className="py-2.5 pr-2 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {filteredAssets.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-10 text-center text-slate-500 font-mono">
                        <HelpCircle className="h-8 w-8 mx-auto text-slate-600 mb-2 animate-pulse" />
                        <span>No active asset nodes resolved matching specifications.</span>
                      </td>
                    </tr>
                  ) : (
                    filteredAssets.map((asset) => {
                      const isSelected = selectedAssetId === asset.id;
                      const isBulkSelected = selectedAssetIds.includes(asset.id);
                      return (
                        <tr 
                          key={asset.id} 
                          onClick={() => setSelectedAssetId(asset.id)}
                          className={`cursor-pointer transition group relative ${
                            isSelected 
                              ? "bg-emerald-950/20 border-l-2 border-emerald-500 animate-row-active-pulse" 
                              : isBulkSelected
                                ? "bg-indigo-950/15 border-l-2 border-indigo-500/40 animate-row-pulse"
                                : "hover:bg-white/5 border-l-2 border-transparent"
                          }`} 
                          id={`asset-row-${asset.id}`}
                        >
                          {/* Checkbox selector */}
                          <td className="py-3 pl-2 w-10" onClick={(e) => e.stopPropagation()}>
                            <input 
                              type="checkbox"
                              checked={selectedAssetIds.includes(asset.id)}
                              onChange={(e) => {
                                if (e.target.checked) {
                                  setSelectedAssetIds(prev => [...prev, asset.id]);
                                } else {
                                  setSelectedAssetIds(prev => prev.filter(id => id !== asset.id));
                                }
                              }}
                              className="rounded border-white/10 bg-black/50 text-indigo-500 focus:ring-indigo-500/20 cursor-pointer h-3.5 w-3.5"
                            />
                          </td>

                          {/* Name / Icon */}
                          <td className="py-3 pl-1 font-semibold text-white">
                            <div className="flex items-center space-x-2">
                              <span className="p-1 bg-black/40 border border-white/5 rounded-md shrink-0">
                                {getAssetTypeIcon(asset.type)}
                              </span>
                              <span className="truncate max-w-[130px]" title={asset.name}>{asset.name}</span>
                              {asset.isLiveDevice && (
                                <span className="flex items-center space-x-1 shrink-0 bg-indigo-500/10 border border-indigo-500/20 px-1.5 py-0.5 rounded text-[8px] text-indigo-400 font-mono font-bold uppercase tracking-wider animate-pulse">
                                  <span className="w-1.5 h-1.5 bg-indigo-400 rounded-full"></span>
                                  <span>LIVE</span>
                                </span>
                              )}
                            </div>
                          </td>

                          {/* Class */}
                          <td className="py-3 capitalize text-slate-400 text-[11px]">
                            {asset.type.replace("_", " ")}
                          </td>

                          {/* Status */}
                          <td className="py-3">
                            <span className={`px-2 py-0.5 rounded text-[9px] font-bold uppercase border ${getStatusClass(asset.status)}`}>
                              {asset.status}
                            </span>
                          </td>

                          {/* IP */}
                          <td className="py-3 text-sky-400 font-bold">{asset.ipAddress || "N/A"}</td>

                          {/* Historical telemetry sparkline */}
                          <td className="py-3">
                            <Sparkline assetId={asset.id} baseLatency={asset.latency} status={asset.status} />
                          </td>

                          {/* Custody Assignment Dropdown */}
                          <td className="py-2" onClick={(e) => e.stopPropagation()}>
                            <select
                              value={asset.assignedTo || ""}
                              onChange={(e) => handleDirectAssign(asset, e.target.value)}
                              className="bg-black/30 hover:bg-black/50 border border-white/5 rounded-md px-2 py-1 text-slate-300 font-mono text-[11px] focus:outline-none focus:border-emerald-500 transition max-w-[160px] truncate cursor-pointer"
                            >
                              <option value="">-- Unassigned --</option>
                              {users.map(u => (
                                <option key={u.id} value={u.email}>{u.name} ({u.email})</option>
                              ))}
                            </select>
                          </td>

                          {/* Acceptance status */}
                          <td className="py-3">
                            {asset.assignedTo ? (
                              asset.acceptanceStatus === "pending" ? (
                                <span className="text-amber-400 bg-amber-500/10 border border-amber-500/20 px-1.5 py-0.5 rounded text-[9px] uppercase font-bold animate-pulse">Pending</span>
                              ) : asset.acceptanceStatus === "accepted" ? (
                                <span className="text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-1.5 py-0.5 rounded text-[9px] uppercase font-bold">Accepted</span>
                              ) : asset.acceptanceStatus === "declined" ? (
                                <span className="text-rose-400 bg-rose-500/10 border border-rose-500/20 px-1.5 py-0.5 rounded text-[9px] uppercase font-bold">Declined</span>
                              ) : (
                                <span className="text-slate-500">—</span>
                              )
                            ) : (
                              <span className="text-slate-600 italic">No Custody</span>
                            )}
                          </td>

                          {/* Actions */}
                          <td className="py-3 pr-2 text-right" onClick={(e) => e.stopPropagation()}>
                            <div className="flex items-center justify-end space-x-1">
                              <button
                                onClick={(e) => handleOpenEdit(e, asset)}
                                className="p-1 bg-[#111111] hover:bg-emerald-500/10 hover:text-emerald-400 text-slate-500 hover:border-emerald-500/20 rounded border border-white/5 transition cursor-pointer flex items-center space-x-1"
                                title="Edit Node Details"
                                id={`btn-edit-${asset.id}`}
                              >
                                <Edit2 className="h-3 w-3" />
                                <span className="text-[10px] px-1">Config</span>
                              </button>
                              <button
                                onClick={(e) => handleCloneAsset(e, asset)}
                                className="p-1 bg-[#111111] hover:bg-indigo-500/15 hover:text-indigo-400 text-slate-500 hover:border-indigo-500/20 rounded border border-white/5 transition cursor-pointer flex items-center space-x-1"
                                title="Clone Config"
                                id={`btn-clone-${asset.id}`}
                              >
                                <Copy className="h-3 w-3 text-indigo-400" />
                                <span className="text-[10px] px-1 text-indigo-300">Clone</span>
                              </button>
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleDeleteTrigger(asset.id, asset.name);
                                }}
                                className="p-1 bg-[#111111] hover:bg-rose-500/15 hover:text-rose-400 text-slate-500 hover:border-rose-500/20 rounded border border-white/5 transition cursor-pointer flex items-center space-x-1"
                                title="Deallocate Asset Node"
                                id={`btn-delete-${asset.id}`}
                              >
                                <Trash2 className="h-3 w-3 text-rose-500/80" />
                                <span className="text-[10px] px-1 text-rose-400">Delete</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </motion.div>

        {/* RIGHT COLUMN: DETAILED INTERACTIVE COMMAND CENTER PANEL */}
        <AnimatePresence>
          {selectedAsset && (
            <motion.div 
              initial={{ opacity: 0, x: 50 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 50 }}
              drag={!isRightExpanded}
              dragMomentum={false}
              dragConstraints={{ left: -100, right: 100, top: -100, bottom: 200 }}
              className={`bg-[#090909] border border-white/10 rounded-xl overflow-hidden shadow-2xl flex flex-col transition-all duration-300 ${
                isRightExpanded 
                  ? "fixed inset-4 z-40 bg-[#090909]/95 p-6 overflow-y-auto border border-white/15 rounded-2xl shadow-2xl" 
                  : "col-span-1 lg:col-span-5"
              }`}
              id="node-command-center"
            >
              {/* Asset Header Section */}
              <div className="p-4 bg-gradient-to-r from-emerald-950/20 to-black border-b border-white/5 flex items-start justify-between">
                <div className="flex items-center space-x-3">
                  <Move className="h-4 w-4 text-slate-500 cursor-grab active:cursor-grabbing shrink-0 mt-1 select-none" title="Drag Panel" />
                  <div className="p-2.5 bg-black/60 border border-white/5 rounded-xl text-emerald-400">
                    {getAssetTypeIcon(selectedAsset.type)}
                  </div>
                  <div>
                    <h3 className="text-sm font-mono font-bold text-white flex items-center space-x-1.5">
                      <span>{selectedAsset.name}</span>
                    </h3>
                    <div className="flex items-center space-x-2 mt-0.5 font-mono text-[10px] text-slate-400">
                      <span className="capitalize">{selectedAsset.type.replace("_", " ")}</span>
                      <span>•</span>
                      <span className="text-sky-400 font-bold">{selectedAsset.ipAddress || "No IP Address"}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center space-x-2">
                  <span className={`px-2 py-0.5 rounded text-[9px] font-bold uppercase border ${getStatusClass(selectedAsset.status)}`}>
                    {selectedAsset.status}
                  </span>
                  <button 
                    type="button"
                    onClick={() => setIsRightExpanded(!isRightExpanded)}
                    className="p-1.5 bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white rounded-lg transition cursor-pointer"
                    title={isRightExpanded ? "Minimize Console" : "Maximize Console"}
                  >
                    {isRightExpanded ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
                  </button>
                  <button 
                    type="button"
                    onClick={() => setSelectedAssetId(null)}
                    className="p-1.5 bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white rounded-lg transition cursor-pointer"
                    id="btn-close-command-center"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Navigation Tabs */}
              <div className="flex border-b border-white/5 bg-black/20 text-[10px] font-mono font-semibold" id="command-tabs">
                <button
                  onClick={() => setInspectorTab("profile")}
                  className={`flex-1 py-3 text-center transition border-b-2 ${
                    inspectorTab === "profile" 
                      ? "text-emerald-400 border-emerald-500 bg-emerald-500/5 font-bold" 
                      : "text-slate-400 border-transparent hover:text-white hover:bg-white/[0.02]"
                  }`}
                >
                  PROFILE
                </button>
                <button
                  onClick={() => setInspectorTab("pinger")}
                  className={`flex-1 py-3 text-center transition border-b-2 ${
                    inspectorTab === "pinger" 
                      ? "text-emerald-400 border-emerald-500 bg-emerald-500/5 font-bold" 
                      : "text-slate-400 border-transparent hover:text-white hover:bg-white/[0.02]"
                  }`}
                >
                  LIVE PING
                </button>
                <button
                  onClick={() => setInspectorTab("terminal")}
                  className={`flex-1 py-3 text-center transition border-b-2 ${
                    inspectorTab === "terminal" 
                      ? "text-emerald-400 border-emerald-500 bg-emerald-500/5 font-bold" 
                      : "text-slate-400 border-transparent hover:text-white hover:bg-white/[0.02]"
                  }`}
                >
                  REMOTE SHELL
                </button>
                <button
                  onClick={() => setInspectorTab("topology")}
                  className={`flex-1 py-3 text-center transition border-b-2 ${
                    inspectorTab === "topology" 
                      ? "text-emerald-400 border-emerald-500 bg-emerald-500/5 font-bold" 
                      : "text-slate-400 border-transparent hover:text-white hover:bg-white/[0.02]"
                  }`}
                >
                  TOPOLOGY
                </button>
              </div>

              {/* Tab Display Panel Area */}
              <div className="p-4 flex-1 min-h-[360px]" id="command-center-tab-panel">
                
                {/* TAB 1: PROFILE & CUSTODIAL SUMMARY */}
                {inspectorTab === "profile" && (
                  <motion.div 
                    initial={{ opacity: 0 }} 
                    animate={{ opacity: 1 }} 
                    className="space-y-4 font-mono text-xs"
                  >
                    {/* Specifications List */}
                    <div className="bg-black/30 border border-white/5 rounded-xl p-3.5 space-y-2.5">
                      <p className="text-[10px] text-slate-500 uppercase font-bold tracking-wider mb-1.5">Asset Registry Specifications</p>
                      
                      <div className="grid grid-cols-2 gap-y-2 text-[11px]">
                        <div>
                          <span className="text-slate-500">Serial Code:</span>
                          <p className="text-white font-semibold mt-0.5">{selectedAsset.serial || "N/A"}</p>
                        </div>
                        <div>
                          <span className="text-slate-500">Physical Location:</span>
                          <p className="text-white font-semibold mt-0.5">{selectedAsset.location || "N/A"}</p>
                        </div>
                        <div>
                          <span className="text-slate-500">MAC HW Address:</span>
                          <p className="text-white font-semibold mt-0.5">{selectedAsset.macAddress || "N/A"}</p>
                        </div>
                        <div>
                          <span className="text-slate-500">IP Segment:</span>
                          <p className="text-sky-400 font-bold mt-0.5">{selectedAsset.ipAddress || "N/A"}</p>
                        </div>
                        <div>
                          <span className="text-slate-500">Active Handshake:</span>
                          <p className="text-emerald-400 font-semibold mt-0.5">{selectedAsset.latency ? `${selectedAsset.latency} ms` : "N/A"}</p>
                        </div>
                        <div>
                          <span className="text-slate-500">Last Telemetry:</span>
                          <p className="text-slate-300 mt-0.5 text-[10px] truncate">{selectedAsset.lastSeen ? new Date(selectedAsset.lastSeen).toLocaleTimeString() : "N/A"}</p>
                        </div>
                      </div>
                    </div>

                    {/* 24-Hour Telemetry History Chart Card */}
                    <div className="bg-black/30 border border-white/5 rounded-xl p-3.5 space-y-3">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center space-x-1.5">
                          <Activity className="h-3.5 w-3.5 text-emerald-400 animate-pulse" />
                          <p className="text-[10px] text-slate-400 uppercase font-bold tracking-wider">Historical performance (24H)</p>
                        </div>
                        <span className="text-[8px] bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 px-1.5 py-0.5 rounded uppercase font-bold">TELEMETRY</span>
                      </div>

                      <div className="h-28 w-full bg-black/20 rounded-lg p-2 border border-white/5 relative">
                        <ResponsiveContainer width="100%" height="100%">
                          <AreaChart
                            data={getLatencyHistory(selectedAsset.id, selectedAsset.latency, selectedAsset.status)}
                            margin={{ top: 5, right: 5, left: -25, bottom: 0 }}
                          >
                            <defs>
                              <linearGradient id="latencyGradient" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="5%" stopColor={selectedAsset.status === "inactive" ? "#64748b" : selectedAsset.status === "issue" ? "#f43f5e" : selectedAsset.status === "maintenance" ? "#f59e0b" : "#10b981"} stopOpacity={0.25}/>
                                <stop offset="95%" stopColor={selectedAsset.status === "inactive" ? "#64748b" : selectedAsset.status === "issue" ? "#f43f5e" : selectedAsset.status === "maintenance" ? "#f59e0b" : "#10b981"} stopOpacity={0.0}/>
                              </linearGradient>
                            </defs>
                            <XAxis 
                              dataKey="time" 
                              tick={{ fill: '#64748b', fontSize: 8, fontFamily: 'monospace' }} 
                              axisLine={false} 
                              tickLine={false} 
                              interval={4}
                            />
                            <YAxis 
                              tick={{ fill: '#64748b', fontSize: 8, fontFamily: 'monospace' }} 
                              axisLine={false} 
                              tickLine={false}
                              domain={[0, 'auto']}
                            />
                            <Tooltip
                              content={({ active, payload }) => {
                                if (active && payload && payload.length) {
                                  const dataPoint = payload[0].payload;
                                  return (
                                    <div className="bg-[#0c0c0c] border border-white/10 p-2 rounded shadow-xl font-mono text-[9px] text-slate-300">
                                      <p className="text-slate-400">{dataPoint.time}</p>
                                      <p className="font-bold text-white mt-0.5">
                                        Latency: <span className={dataPoint.available ? "text-emerald-400" : "text-rose-400"}>
                                          {dataPoint.available ? `${dataPoint.value} ms` : "Timeout"}
                                        </span>
                                      </p>
                                      <p className="text-[8px] text-slate-500">
                                        Status: {dataPoint.available ? "ONLINE" : "OFFLINE / PACKET LOSS"}
                                      </p>
                                    </div>
                                  );
                                }
                                return null;
                              }}
                            />
                            <Area
                              type="monotone"
                              dataKey="value"
                              stroke={selectedAsset.status === "inactive" ? "#64748b" : selectedAsset.status === "issue" ? "#f43f5e" : selectedAsset.status === "maintenance" ? "#f59e0b" : "#10b981"}
                              strokeWidth={1.5}
                              fillOpacity={1}
                              fill="url(#latencyGradient)"
                            />
                          </AreaChart>
                        </ResponsiveContainer>
                      </div>

                      <div className="flex justify-between items-center text-[10px] text-slate-400">
                        <div className="flex items-center space-x-1">
                          <span className={`w-2 h-2 rounded-full ${selectedAsset.status === "inactive" ? "bg-slate-500" : selectedAsset.status === "issue" ? "bg-rose-500 animate-ping" : selectedAsset.status === "maintenance" ? "bg-amber-500" : "bg-emerald-500 animate-pulse"}`}></span>
                          <span className="font-semibold text-white">
                            {selectedAsset.status === "inactive" ? "Decommissioned / Offline" : "Live Stream Active"}
                          </span>
                        </div>
                        <div className="text-[9px] text-slate-500 flex items-center space-x-2">
                          <span>Uptime rate (24h): <strong className="text-slate-300 font-bold">{Math.round((getLatencyHistory(selectedAsset.id, selectedAsset.latency, selectedAsset.status).filter(d => d.available).length / 24) * 100)}%</strong></span>
                        </div>
                      </div>
                    </div>

                    {/* Location Floor Plan Visualization Feature */}
                    <AssetLocationFloorPlan 
                      location={selectedAsset.location} 
                      assetName={selectedAsset.name} 
                      assetType={selectedAsset.type} 
                    />

                    {/* Custodian Segment */}
                    <div className="bg-black/40 border border-white/5 rounded-xl p-3.5 space-y-3">
                      <div className="flex items-center justify-between">
                        <p className="text-[10px] text-slate-500 uppercase font-bold tracking-wider">Custodian Custody Profile</p>
                        {selectedAsset.assignedTo ? (
                          <span className="text-[9px] bg-sky-500/10 text-sky-400 px-1.5 py-0.5 rounded uppercase font-bold border border-sky-500/20">Assigned</span>
                        ) : (
                          <span className="text-[9px] bg-slate-500/10 text-slate-400 px-1.5 py-0.5 rounded uppercase font-bold border border-white/5">Pool stock</span>
                        )}
                      </div>

                      {selectedAsset.assignedTo ? (
                        <div className="space-y-3">
                          <div className="flex items-center space-x-3 bg-black/20 p-2.5 rounded-lg border border-white/5">
                            <div className="p-2 bg-emerald-500/10 rounded-full text-emerald-400 shrink-0">
                              <UserIcon className="h-4 w-4" />
                            </div>
                            <div className="min-w-0">
                              <p className="font-bold text-white text-[11px] truncate">{assignedUserObj ? assignedUserObj.name : selectedAsset.assignedTo}</p>
                              <p className="text-slate-400 text-[10px] truncate">{assignedUserObj ? assignedUserObj.email : selectedAsset.assignedTo}</p>
                            </div>
                          </div>

                          {assignedUserObj && (
                            <div className="grid grid-cols-2 gap-2 text-[10px] bg-white/[0.02] p-2.5 rounded-lg border border-white/5">
                              <div>
                                <span className="text-slate-500 uppercase tracking-wider block text-[8px]">Group</span>
                                <span className="text-white font-medium">{assignedUserObj.group || "N/A"}</span>
                              </div>
                              <div>
                                <span className="text-slate-500 uppercase tracking-wider block text-[8px]">Entity Location</span>
                                <span className="text-white font-medium">{assignedUserObj.entity || "N/A"}</span>
                              </div>
                              <div className="col-span-2">
                                <span className="text-slate-500 uppercase tracking-wider block text-[8px]">System Authority Role</span>
                                <span className="text-amber-400 font-bold capitalize">{assignedUserObj.role} access keys</span>
                              </div>
                            </div>
                          )}

                          {/* Acceptance flag status summary */}
                          <div className="flex items-center space-x-2 text-[10px] bg-black/40 p-2.5 rounded-lg border border-white/5">
                            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                            <div>
                              <span className="text-slate-500 block text-[9px]">Receipt Status:</span>
                              {selectedAsset.acceptanceStatus === "accepted" ? (
                                <span className="text-emerald-400 font-bold uppercase">Authorized &amp; Signed off by custodian</span>
                              ) : selectedAsset.acceptanceStatus === "pending" ? (
                                <span className="text-amber-400 font-bold uppercase animate-pulse">Signature receipt dispatched (Pending)</span>
                              ) : (
                                <span className="text-slate-400 font-bold uppercase">No validation log recorded</span>
                              )}
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="text-center py-4 bg-black/20 rounded-lg border border-white/5 text-slate-500">
                          <UserMinus className="h-6 w-6 mx-auto text-slate-600 mb-1" />
                          <p className="text-[11px]">No custodian registered for this physical hardware node.</p>
                          <p className="text-[9px] text-slate-600 mt-0.5">Asset is sitting in local warehouse inventory pool.</p>
                        </div>
                      )}
                    </div>

                    {/* QR Code Segment */}
                    <div className="bg-black/40 border border-white/5 rounded-xl p-3.5 space-y-3">
                      <div className="flex items-center justify-between">
                        <p className="text-[10px] text-slate-500 uppercase font-bold tracking-wider">Asset Node QR Code Pass</p>
                        <span className="text-[8px] bg-emerald-500/10 text-emerald-400 px-1.5 py-0.5 rounded uppercase font-bold border border-emerald-500/20">Active Link</span>
                      </div>
                      
                      <div className="flex flex-col sm:flex-row items-center gap-4 bg-black/20 p-3 rounded-lg border border-white/5">
                        <div className="shrink-0 bg-white p-1.5 rounded-lg flex items-center justify-center shadow-lg border border-white/10">
                          {qrCodeUrl ? (
                            <img src={qrCodeUrl} alt="Asset QR Code" className="w-24 h-24 select-none" referrerPolicy="no-referrer" />
                          ) : (
                            <div className="w-24 h-24 bg-slate-900 animate-pulse rounded flex items-center justify-center text-[9px] text-slate-500">
                              Generating...
                            </div>
                          )}
                        </div>
                        
                        <div className="flex-1 space-y-2 text-center sm:text-left min-w-0 w-full">
                          <p className="text-[10.5px] text-slate-300 font-semibold leading-snug">
                            Scan this QR code to access this asset's detail console directly.
                          </p>
                          <p className="text-[9px] text-slate-500 font-mono break-all bg-black/50 p-1.5 rounded border border-white/5 select-all">
                            {`${window.location.origin}${window.location.pathname}?asset=${selectedAsset.id}`}
                          </p>
                          <div className="flex flex-wrap gap-2 justify-center sm:justify-start">
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard.writeText(`${window.location.origin}${window.location.pathname}?asset=${selectedAsset.id}`);
                                showToast("QR direct link copied to clipboard!");
                              }}
                              className="px-2 py-1 bg-white/5 hover:bg-white/10 text-white rounded text-[9px] font-bold transition flex items-center space-x-1 border border-white/10 cursor-pointer"
                            >
                              <ExternalLink className="h-2.5 w-2.5" />
                              <span>Copy Link</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const printWindow = window.open("", "_blank");
                                if (printWindow) {
                                  printWindow.document.write(`
                                    <html>
                                      <head>
                                        <title>Asset QR Pass - ${selectedAsset.name}</title>
                                        <style>
                                          body {
                                            font-family: monospace;
                                            text-align: center;
                                            padding: 40px;
                                            background: #ffffff;
                                            color: #000000;
                                          }
                                          .card {
                                            border: 2px solid #000000;
                                            border-radius: 12px;
                                            padding: 24px;
                                            display: inline-block;
                                            max-width: 320px;
                                          }
                                          .qr {
                                            margin: 20px 0;
                                          }
                                          h2 {
                                            margin: 0 0 10px 0;
                                          }
                                          p {
                                            font-size: 11px;
                                            color: #555;
                                            word-break: break-all;
                                          }
                                        </style>
                                      </head>
                                      <body>
                                        <div class="card">
                                          <h2>${selectedAsset.name}</h2>
                                          <div class="qr"><img src="${qrCodeUrl}" width="160" height="160" /></div>
                                          <p>IP: ${selectedAsset.ipAddress || "N/A"}</p>
                                          <p>Serial: ${selectedAsset.serial || "N/A"}</p>
                                          <p>Scan to inspect network node</p>
                                        </div>
                                        <script>
                                          window.onload = function() {
                                            window.print();
                                          }
                                        </script>
                                      </body>
                                    </html>
                                  `);
                                  printWindow.document.close();
                                } else {
                                  showToast("Pop-up blocked. Please enable pop-ups to print QR passes.", "error");
                                }
                              }}
                              className="px-2 py-1 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 rounded text-[9px] font-bold transition flex items-center space-x-1 border border-emerald-500/20 cursor-pointer"
                            >
                              <span>Print Pass</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  </motion.div>
                )}

                {/* TAB 2: LIVE INTERACTIVE ICMP PINGER */}
                {inspectorTab === "pinger" && (
                  <motion.div 
                    initial={{ opacity: 0 }} 
                    animate={{ opacity: 1 }} 
                    className="space-y-4 font-mono text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <div className="space-y-0.5">
                        <h4 className="text-[11px] font-bold text-white uppercase flex items-center space-x-1.5">
                          <Activity className="h-3.5 w-3.5 text-emerald-400" />
                          <span>Live ICMP ping diagnostic probe</span>
                        </h4>
                        <p className="text-[9px] text-slate-500">Sends echo packets directly to target node static routing block.</p>
                      </div>

                      <button
                        onClick={executePingDiagnostics}
                        disabled={isPinging}
                        className={`px-3 py-1.5 rounded-lg text-[10px] font-bold flex items-center space-x-1.5 transition ${
                          isPinging 
                            ? "bg-slate-800 text-slate-500 cursor-not-allowed" 
                            : "bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer"
                        }`}
                      >
                        {isPinging ? (
                          <>
                            <RefreshCw className="h-3 w-3 animate-spin" />
                            <span>Pinging...</span>
                          </>
                        ) : (
                          <>
                            <Play className="h-3 w-3" />
                            <span>SEND ECHO PROBES</span>
                          </>
                        )}
                      </button>
                    </div>

                    {/* Diagnostic Monitor Screen */}
                    <div className="bg-black/80 border border-white/10 rounded-xl p-4 min-h-[180px] flex flex-col justify-between font-mono text-[11px] relative overflow-hidden">
                      {/* background scanline decoration */}
                      <div className="absolute inset-0 pointer-events-none bg-scanlines opacity-10"></div>
                      
                      <div className="space-y-1.5 relative z-10">
                        <div className="text-emerald-500/50 text-[9px] border-b border-emerald-500/10 pb-1 flex justify-between">
                          <span>SYSTEM TRANSPORT ENGINE: ICMPv4</span>
                          <span>HOST: {selectedAsset.ipAddress || "127.0.0.1"}</span>
                        </div>
                        
                        {pingSequence.length === 0 && !isPinging && (
                          <div className="text-slate-500 py-10 text-center text-[10px]">
                            <p>No active diagnostic probe sequence initiated.</p>
                            <p className="text-[9px] text-slate-600 mt-1">Press "SEND ECHO PROBES" to test network path latency and availability.</p>
                          </div>
                        )}

                        {pingSequence.map((line, idx) => (
                          <div key={idx} className="text-emerald-400 font-semibold flex items-center space-x-1.5">
                            <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-ping shrink-0"></span>
                            <span>{line}</span>
                          </div>
                        ))}

                        {isPinging && (
                          <div className="text-amber-400 animate-pulse text-[10px] flex items-center space-x-1">
                            <span className="w-1.5 h-1.5 bg-amber-500 rounded-full animate-bounce"></span>
                            <span>Transmitting diagnostic frames to target network interface controller...</span>
                          </div>
                        )}
                      </div>

                      {/* Ping Summary Stats */}
                      {pingSummary && (
                        <div className="border-t border-emerald-500/20 pt-2.5 mt-4 text-[10px] text-emerald-300 grid grid-cols-3 gap-2 relative z-10 bg-emerald-950/10 p-2 rounded-lg">
                          <div>
                            <span className="text-slate-500 block uppercase text-[8px]">Transmitted</span>
                            <span className="font-bold text-white">{pingSummary.sent} packets</span>
                          </div>
                          <div>
                            <span className="text-slate-500 block uppercase text-[8px]">Received</span>
                            <span className="font-bold text-emerald-400">{pingSummary.received} packets (0% loss)</span>
                          </div>
                          <div>
                            <span className="text-slate-500 block uppercase text-[8px]">Path Latency</span>
                            <span className="font-bold text-sky-400">{pingSummary.avgLatency} ms (Average)</span>
                          </div>
                        </div>
                      )}
                    </div>
                  </motion.div>
                )}

                {/* TAB 3: REMOTE CONSOLE (SSH / VNC INTERFACE) */}
                {inspectorTab === "terminal" && (
                  <motion.div 
                    initial={{ opacity: 0 }} 
                    animate={{ opacity: 1 }} 
                    className="space-y-4 font-mono text-xs flex flex-col h-full"
                  >
                    {/* Console Subtabs */}
                    <div className="flex border border-white/5 rounded-lg overflow-hidden bg-black/20 text-[10px] p-0.5 font-bold shrink-0">
                      <button
                        onClick={() => setGuiMode("desktop")}
                        className={`flex-1 py-1.5 text-center rounded transition ${
                          guiMode === "desktop" 
                            ? "bg-emerald-600 text-white" 
                            : "text-slate-400 hover:text-white"
                        }`}
                      >
                        SSH TERMINAL CONSOLE
                      </button>
                      <button
                        onClick={() => setGuiMode("controls")}
                        className={`flex-1 py-1.5 text-center rounded transition ${
                          guiMode === "controls" 
                            ? "bg-emerald-600 text-white" 
                            : "text-slate-400 hover:text-white"
                        }`}
                      >
                        VNC REMOTE MANAGER
                      </button>
                    </div>

                    {/* VNC REMOTE DESKTOP / SWITCH SYSTEM CONTROLLER */}
                    {guiMode === "controls" ? (
                      <div className="bg-[#050505] border border-white/10 rounded-xl p-3.5 space-y-4">
                        <div className="flex justify-between items-center border-b border-white/5 pb-2.5">
                          <div>
                            <span className="text-[10px] text-slate-500 uppercase tracking-wider block">VNC Remote Connection Status</span>
                            <div className="flex items-center space-x-1.5 mt-0.5">
                              {guiPowerState === "online" ? (
                                <>
                                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                                  <span className="text-emerald-400 font-bold text-[11px]">CONNECTED TO REMOTE DESKTOP</span>
                                </>
                              ) : guiPowerState === "rebooting" ? (
                                <>
                                  <span className="w-2 h-2 rounded-full bg-amber-500 animate-spin"></span>
                                  <span className="text-amber-400 font-bold text-[11px]">REMOTE NODE IS REBOOTING...</span>
                                </>
                              ) : (
                                <>
                                  <span className="w-2 h-2 rounded-full bg-rose-500"></span>
                                  <span className="text-rose-400 font-bold text-[11px]">CONNECTION TIMEOUT</span>
                                </>
                              )}
                            </div>
                          </div>

                          <span className="text-[9px] text-slate-500 font-mono bg-white/5 px-2 py-0.5 rounded border border-white/5">Port: 5900 (VNC)</span>
                        </div>

                        {/* Control actions grid */}
                        <div className="grid grid-cols-2 gap-2 text-[10px]">
                          <button
                            onClick={() => executeGuiAction("SysReboot", "Forced full ACPI reboot initialized over remote session controller.")}
                            disabled={guiPowerState !== "online"}
                            className="bg-rose-500/10 hover:bg-rose-500 text-rose-400 hover:text-white border border-rose-500/20 py-2.5 px-3 rounded-lg font-bold flex items-center justify-center space-x-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed transition"
                          >
                            <Power className="h-3.5 w-3.5" />
                            <span>POWER CYCLE NODE</span>
                          </button>

                          <button
                            onClick={() => executeGuiAction("Flush Cache", "Invoked memory caches purge command. Cleaned swap, temporary folders.")}
                            disabled={guiPowerState !== "online"}
                            className="bg-white/5 hover:bg-white/10 border border-white/5 text-slate-300 hover:text-white py-2.5 px-3 rounded-lg font-bold flex items-center justify-center space-x-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed transition"
                          >
                            <RefreshCw className="h-3.5 w-3.5" />
                            <span>PURGE CACHE SYSTEM</span>
                          </button>

                          <button
                            onClick={() => executeGuiAction("OS Telemetry Update", "Dispatched inventory sync. Triggered host telemetry probe.")}
                            disabled={guiPowerState !== "online"}
                            className="bg-white/5 hover:bg-white/10 border border-white/5 text-slate-300 hover:text-white py-2.5 px-3 rounded-lg font-bold flex items-center justify-center space-x-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed transition"
                          >
                            <Send className="h-3.5 w-3.5" />
                            <span>FORCE INVENTORY SYNC</span>
                          </button>

                          <button
                            onClick={() => executeGuiAction("Firmware Patch", "Dispatched security firmware hotfixes. Deployed critical patches.")}
                            disabled={guiPowerState !== "online"}
                            className="bg-emerald-600/10 hover:bg-emerald-600 border border-emerald-500/20 text-emerald-400 hover:text-white py-2.5 px-3 rounded-lg font-bold flex items-center justify-center space-x-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed transition"
                          >
                            <Shield className="h-3.5 w-3.5" />
                            <span>APPLY OS HOTFIXES</span>
                          </button>
                        </div>

                        {/* VNC console execution stream */}
                        <div className="bg-black border border-white/5 rounded-lg p-2.5 h-[100px] overflow-y-auto text-[9px] text-slate-400 font-mono space-y-1">
                          <p className="text-[8px] text-slate-600 uppercase border-b border-white/5 pb-1 mb-1 font-bold">VNC Remote Event Handlers Log</p>
                          {guiLogs.map((logLine, logIdx) => (
                            <p key={logIdx} className={logLine.startsWith("[+]") ? "text-emerald-400" : logLine.startsWith("[!") ? "text-rose-400" : "text-slate-400"}>
                              {logLine}
                            </p>
                          ))}
                        </div>
                      </div>
                    ) : (
                      /* TERMINAL INTERACTIVE COMMAND LINE */
                      <div className="flex flex-col flex-1 bg-black rounded-xl border border-white/10 overflow-hidden font-mono text-[11px] p-3 min-h-[220px]">
                        <div className="flex-1 overflow-y-auto space-y-1 max-h-[210px] select-text">
                          {terminalHistory.map((line, idx) => {
                            let textClass = "text-slate-300";
                            if (line.type === "command") textClass = "text-sky-400 font-bold";
                            else if (line.type === "success") textClass = "text-emerald-400";
                            else if (line.type === "error") textClass = "text-rose-400 font-bold";
                            else if (line.type === "ascii") textClass = "text-amber-500/80 leading-3 whitespace-pre";
                            else if (line.type === "info") textClass = "text-slate-400";
                            return (
                              <p key={idx} className={`${textClass} leading-relaxed`}>
                                {line.text}
                              </p>
                            );
                          })}
                          <div ref={terminalBottomRef} />
                        </div>

                        {/* Terminal input form */}
                        <form onSubmit={handleTerminalSubmit} className="mt-2.5 border-t border-white/5 pt-2.5 flex items-center space-x-2 shrink-0">
                          <span className="text-sky-400 font-bold shrink-0">root@{selectedAsset.name.toLowerCase()}:~$</span>
                          <input
                            type="text"
                            value={terminalInput}
                            onChange={(e) => setTerminalInput(e.target.value)}
                            placeholder="Type command ('help' for lists)..."
                            className="w-full bg-transparent text-white focus:outline-none placeholder-slate-600 font-mono"
                          />
                        </form>
                      </div>
                    )}
                  </motion.div>
                )}

                {/* TAB 4: VISUAL SEGMENT NETWORK TOPOLOGY DIAGRAM */}
                {inspectorTab === "topology" && (
                  <motion.div 
                    initial={{ opacity: 0 }} 
                    animate={{ opacity: 1 }} 
                    className="space-y-4 font-mono text-xs flex flex-col h-full"
                  >
                    <div className="space-y-0.5">
                      <h4 className="text-[11px] font-bold text-white uppercase flex items-center space-x-1.5">
                        <Cable className="h-3.5 w-3.5 text-emerald-400" />
                        <span>Logical segment topology graph</span>
                      </h4>
                      <p className="text-[9px] text-slate-500">Inspect path tracing from physical uplink gateway down to user workstation.</p>
                    </div>

                    {/* SVG Driven Vector Diagram */}
                    <div className="bg-black/50 border border-white/10 rounded-xl p-3 flex-1 flex flex-col justify-between min-h-[220px] relative overflow-hidden">
                      <div className="flex-1 flex items-center justify-center">
                        <svg viewBox="0 0 500 220" className="w-full h-auto max-w-[450px]" id="topology-diagram-svg">
                          {/* Pulsing SVG lines */}
                          <defs>
                            <linearGradient id="glowing-line" x1="0%" y1="0%" x2="100%" y2="0%">
                              <stop offset="0%" stopColor="#10b981" stopOpacity="0.1" />
                              <stop offset="50%" stopColor="#10b981" stopOpacity="1" />
                              <stop offset="100%" stopColor="#10b981" stopOpacity="0.1" />
                            </linearGradient>
                            
                            <pattern id="grid" width="20" height="20" patternUnits="userSpaceOnUse">
                              <path d="M 20 0 L 0 0 0 20" fill="none" stroke="rgba(255,255,255,0.02)" strokeWidth="1" />
                            </pattern>
                          </defs>

                          {/* Grid Background */}
                          <rect width="100%" height="100%" fill="url(#grid)" />

                          {/* Connection Lines */}
                          {/* WAN Gateway -> Core Gateway Switch */}
                          <line x1="50" y1="110" x2="160" y2="110" stroke="#334155" strokeWidth="2" strokeDasharray="4 4" />
                          
                          {/* Core Gateway Switch -> Selected Asset */}
                          <line x1="160" y1="110" x2="280" y2="110" stroke="#10b981" strokeWidth="2.5" />
                          <circle cx="220" cy="110" r="3" fill="#10b981" className="animate-ping" />

                          {/* Selected Asset -> Custodian Desk workstation */}
                          <line x1="280" y1="110" x2="410" y2="110" stroke={selectedAsset.assignedTo ? "#0284c7" : "#334155"} strokeWidth="1.5" strokeDasharray={selectedAsset.assignedTo ? "0" : "5 5"} />

                          {/* Animated pulses along the path */}
                          <circle cx="105" cy="110" r="4" fill="#3b82f6" opacity="0.8">
                            <animate attributeName="cx" from="50" to="160" dur="4s" repeatCount="indefinite" />
                          </circle>
                          <circle cx="220" cy="110" r="4" fill="#10b981" opacity="0.9">
                            <animate attributeName="cx" from="160" to="280" dur="2.5s" repeatCount="indefinite" />
                          </circle>
                          {selectedAsset.assignedTo && (
                            <circle cx="345" cy="110" r="4" fill="#0284c7" opacity="0.8">
                              <animate attributeName="cx" from="280" to="410" dur="3s" repeatCount="indefinite" />
                            </circle>
                          )}

                          {/* NODE 1: ISP WAN GATEWAY */}
                          <g transform="translate(50, 110)">
                            <circle r="18" fill="#1e293b" stroke="#475569" strokeWidth="2" />
                            <Globe className="h-4 w-4 text-slate-400 -translate-x-2 -translate-y-2" />
                            <text y="30" textAnchor="middle" fill="#94a3b8" fontSize="8" fontFamily="monospace">Uplink WAN</text>
                            <text y="40" textAnchor="middle" fill="#64748b" fontSize="7" fontFamily="monospace">8.8.8.8</text>
                          </g>

                          {/* NODE 2: CORE GATEWAY STACK */}
                          <g transform="translate(160, 110)">
                            <circle r="22" fill="#022c22" stroke="#10b981" strokeWidth="2" className="animate-pulse" />
                            <Network className="h-5 w-5 text-emerald-400 -translate-x-2.5 -translate-y-2.5" />
                            <text y="34" textAnchor="middle" fill="#a7f3d0" fontSize="8" fontFamily="monospace">CORE-GW-01</text>
                            <text y="44" textAnchor="middle" fill="#34d399" fontSize="7" fontFamily="monospace">192.168.10.1</text>
                          </g>

                          {/* NODE 3: SELECTED HARDWARE TARGET (THIS ASSET) */}
                          <g transform="translate(280, 110)">
                            <circle r="25" fill="#090909" stroke="#10b981" strokeWidth="3" />
                            {selectedAsset.type === "computer" && <Laptop className="h-6 w-6 text-emerald-400 -translate-x-3 -translate-y-3" />}
                            {selectedAsset.type === "phone" && <Phone className="h-5 w-5 text-emerald-400 -translate-x-2.5 -translate-y-2.5" />}
                            {selectedAsset.type === "network_device" && <Network className="h-6 w-6 text-emerald-400 -translate-x-3 -translate-y-3" />}
                            {selectedAsset.type === "printer" && <Printer className="h-5 w-5 text-emerald-400 -translate-x-2.5 -translate-y-2.5" />}
                            {selectedAsset.type === "rack" && <Server className="h-6 w-6 text-emerald-400 -translate-x-3 -translate-y-3" />}
                            {selectedAsset.type !== "computer" && selectedAsset.type !== "phone" && selectedAsset.type !== "network_device" && selectedAsset.type !== "printer" && selectedAsset.type !== "rack" && (
                              <Cpu className="h-5 w-5 text-emerald-400 -translate-x-2.5 -translate-y-2.5" />
                            )}
                            <text y="36" textAnchor="middle" fill="#ffffff" fontSize="9" fontWeight="bold" fontFamily="monospace">{selectedAsset.name}</text>
                            <text y="46" textAnchor="middle" fill="#10b981" fontSize="7.5" fontFamily="monospace">{selectedAsset.ipAddress || "No IP"}</text>
                          </g>

                          {/* NODE 4: CUSTODIAN DESK WORKSTATION */}
                          <g transform="translate(410, 110)">
                            <circle r="18" fill={selectedAsset.assignedTo ? "#0c4a6e" : "#111827"} stroke={selectedAsset.assignedTo ? "#0284c7" : "#1f2937"} strokeWidth="2" />
                            <UserIcon className={`h-4 w-4 -translate-x-2 -translate-y-2 ${selectedAsset.assignedTo ? "text-sky-400" : "text-slate-600"}`} />
                            <text y="30" textAnchor="middle" fill={selectedAsset.assignedTo ? "#bae6fd" : "#4b5563"} fontSize="8" fontFamily="monospace">Custody Seat</text>
                            <text y="40" textAnchor="middle" fill={selectedAsset.assignedTo ? "#38bdf8" : "#374151"} fontSize="7" fontFamily="monospace" className="truncate max-w-[50px]">
                              {selectedAsset.assignedTo ? "CONNECTED" : "VACANT"}
                            </text>
                          </g>
                        </svg>
                      </div>

                      {/* Connection Diagnostic Report Summary */}
                      <div className="bg-black/40 border border-white/5 rounded-lg p-2 mt-2 text-[10px] text-slate-400 space-y-1">
                        <div className="flex items-center justify-between text-white border-b border-white/5 pb-1 mb-1 font-bold">
                          <span>LINK METRIC METRIC DIAGNOSTICS</span>
                          <span className="text-emerald-400 text-[9px]">GIGABIT TRUNK ONLINE</span>
                        </div>
                        <p className="text-[9px]">
                          • Gateway Switch port: <span className="text-white font-semibold">FastEthernet0/{Math.floor(Math.random() * 24) + 1}</span> (VLAN 10 - Corp Network)
                        </p>
                        <p className="text-[9px]">
                          • Connection route healthy. Upstream ping latency registered at <span className="text-emerald-400 font-bold">{selectedAsset.latency || 4} ms</span>.
                        </p>
                      </div>
                    </div>
                  </motion.div>
                )}

              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Custom Delete Confirmation Modal */}
        <AnimatePresence>
          {deleteConfirmTarget && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
              {/* Backdrop */}
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setDeleteConfirmTarget(null)}
                className="absolute inset-0 bg-black/80 backdrop-blur-sm"
              />

              {/* Modal Body */}
              <motion.div
                initial={{ opacity: 0, scale: 0.95, y: 10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 10 }}
                transition={{ type: "spring", duration: 0.3 }}
                className="relative w-full max-w-md bg-[#0d0d0d] border border-rose-500/30 rounded-xl p-6 shadow-2xl font-mono overflow-hidden z-10"
                id="delete-confirmation-modal"
              >
                {/* Cyberpunk warning scanner line */}
                <div className="absolute top-0 left-0 w-full h-[2px] bg-rose-500 shadow-[0_0_8px_#f43f5e]" />

                <div className="flex items-start space-x-3 text-rose-400 mb-4">
                  <AlertTriangle className="h-6 w-6 shrink-0 text-rose-500 animate-pulse" />
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-white">
                      CRITICAL DATABASE ACTION
                    </h3>
                    <p className="text-[9px] text-rose-400 uppercase tracking-widest font-bold">
                      Hardware Registry Deallocation
                    </p>
                  </div>
                </div>

                <div className="space-y-3 text-xs text-slate-300 bg-rose-500/5 border border-rose-500/10 rounded-lg p-3.5 mb-5 leading-relaxed">
                  <p>
                    You are about to delete the following asset resource from KynrenNetcore database:
                  </p>
                  <div className="font-bold text-white bg-black/40 border border-white/5 rounded px-2.5 py-1.5 break-all">
                    {deleteConfirmTarget.name}
                  </div>
                  <p className="text-[10px] text-slate-500 italic">
                    * Note: This operation is irreversible and will purge all physical telemetry logs, VLAN assignment nodes, and inventory keys associated with this hardware.
                  </p>
                </div>

                <div className="flex space-x-2.5 justify-end">
                  <button
                    type="button"
                    onClick={() => setDeleteConfirmTarget(null)}
                    className="px-4 py-2 bg-white/5 hover:bg-white/10 text-slate-300 border border-white/5 rounded-lg text-[11px] font-bold transition cursor-pointer"
                  >
                    ABORT TRANSACTION
                  </button>
                  <button
                    type="button"
                    onClick={executeDelete}
                    className="px-4 py-2 bg-rose-950/40 hover:bg-rose-600 border border-rose-500/30 text-rose-200 hover:text-white rounded-lg text-[11px] font-bold transition flex items-center space-x-1.5 shadow-[0_0_10px_rgba(244,63,94,0.15)] cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>CONFIRM DELETE</span>
                  </button>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
