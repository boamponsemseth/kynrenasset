import React, { useState, useEffect, useRef } from "react";
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer } from "recharts";
import { 
  Cpu, Server, Lock, Unlock, Network, Activity, RefreshCw, AlertCircle, 
  Search, X, Laptop, Printer, Smartphone, HardDrive, Info, ArrowRight, 
  CheckCircle2, Power, Terminal, Settings, Layers 
} from "lucide-react";
import { Asset, Log } from "../types";

interface RackMonitorProps {
  assets: Asset[];
  onUpdateAssetPorts: (assetId: string, ports: boolean[]) => void;
  onUpdateAsset: (assetId: string, updates: Partial<Asset>) => Promise<void>;
  logs: Log[];
  onAddLog: (log: Omit<Log, "id" | "timestamp">) => void;
  remoteAccessLocked: boolean;
  setRemoteAccessLocked: (locked: boolean) => void;
}

interface ChartDataPoint {
  time: string;
  trafficIn: number;
  trafficOut: number;
}

interface ConnectedDeviceDetails {
  id: string;
  name: string;
  type: "computer" | "phone" | "printer" | "storage" | "terminal" | "generic" | "gateway";
  ipAddress: string;
  macAddress: string;
  status: "active" | "inactive" | "maintenance" | "issue";
  latency: number;
  activityLabel: string;
  vlan: number;
  poeDraw?: string;
  trafficRx?: string;
  trafficTx?: string;
}

// Pre-configured virtual switches representing extra hardware on the connected network
const virtualSwitchesList: Asset[] = [
  {
    id: "virt_switch_dist",
    name: "Distribution-Switch-02",
    type: "network_device",
    status: "active",
    serial: "SN-SW-4411-DT",
    ipAddress: "192.168.1.2",
    macAddress: "00:E0:4C:11:22:33",
    ping: 3,
    latency: 5,
    assignedTo: "tech@company.com",
    acceptanceStatus: "accepted",
    location: "Server Room B - Rack 2",
    ports: Array(24).fill(true).map((_, i) => i !== 2 && i !== 14 && i !== 18),
    lastSeen: new Date().toISOString()
  },
  {
    id: "virt_switch_voip",
    name: "VoIP-Switch-Floor2",
    type: "network_device",
    status: "active",
    serial: "SN-SW-9933-VP",
    ipAddress: "192.168.1.3",
    macAddress: "00:A0:C9:88:77:66",
    ping: 5,
    latency: 8,
    assignedTo: "telecom@company.com",
    acceptanceStatus: "accepted",
    location: "Floor 2 Wiring Closet",
    ports: Array(24).fill(true).map((_, i) => i % 3 !== 0),
    lastSeen: new Date().toISOString()
  },
  {
    id: "virt_switch_edge_wh",
    name: "Edge-Switch-Warehouse",
    type: "network_device",
    status: "issue",
    serial: "SN-SW-5511-ED",
    ipAddress: "192.168.10.254",
    macAddress: "34:FC:EF:01:23:45",
    ping: 24,
    latency: 32,
    assignedTo: "wh_ops@company.com",
    acceptanceStatus: "accepted",
    location: "Warehouse Admin Rack",
    ports: Array(12).fill(true).map((_, i) => i % 4 !== 0),
    lastSeen: new Date().toISOString()
  }
];

export default function RackMonitor({
  assets,
  onUpdateAssetPorts,
  onUpdateAsset,
  logs,
  onAddLog,
  remoteAccessLocked,
  setRemoteAccessLocked
}: RackMonitorProps) {
  const [draggedOverSlot, setDraggedOverSlot] = useState<number | null>(null);
  // Master switches list (real database switches + virtual discovered network switches)
  const [localSwitches, setLocalSwitches] = useState<Asset[]>([]);
  const [selectedAssetId, setSelectedAssetId] = useState<string>("asset_switch_01");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [selectedPortIndex, setSelectedPortIndex] = useState<number>(0);

  // Live simulation states
  const [trafficHistory, setTrafficHistory] = useState<ChartDataPoint[]>([]);
  const [cpuUsage, setCpuUsage] = useState(38);
  const [memoryUsage, setMemoryUsage] = useState(54);
  const [scanProgress, setScanProgress] = useState<number | null>(null);
  const [isScanning, setIsScanning] = useState<boolean>(false);

  // Fluctuating packets for selected port telemetry
  const [portTxCounter, setPortTxCounter] = useState(12405);
  const [portRxCounter, setPortRxCounter] = useState(98442);

  // Drag and drop rackmount rails organizers
  const handleDropToSlot = async (e: React.DragEvent, slot: number) => {
    e.preventDefault();
    setDraggedOverSlot(null);
    const assetId = e.dataTransfer.getData("text/plain");
    if (!assetId) return;

    // Find in merged switches
    const sw = localSwitches.find((a) => a.id === assetId);
    if (!sw) return;

    const isRealAsset = assets.some((a) => a.id === assetId);
    const updatedLocation = `Server Room B - Rack-01A (Slot U${slot})`;

    if (isRealAsset) {
      await onUpdateAsset(assetId, {
        rackPosition: slot,
        location: updatedLocation
      });
    } else {
      // Update local virtual state
      setLocalSwitches((prev) =>
        prev.map((item) => {
          if (item.id === assetId) {
            return { ...item, rackPosition: slot, location: updatedLocation };
          }
          return item;
        })
      );
    }

    onAddLog({
      type: "diagnostic",
      severity: "info",
      message: `Rack Mount: ${sw.name} mounted to U${slot}`,
      details: `Administrator physically mounted hardware node ${sw.name} on server cabinet rail slot U${slot}. location coordinate saved.`
    });
    
    // Automatically select the newly mounted switch
    setSelectedAssetId(assetId);
    setSelectedPortIndex(0);
  };

  const handleUnmountAsset = async (assetId: string, slot: number, assetName: string) => {
    const isRealAsset = assets.some((a) => a.id === assetId);
    if (isRealAsset) {
      await onUpdateAsset(assetId, {
        rackPosition: undefined,
        location: "Server Room B - Unassigned"
      });
    } else {
      setLocalSwitches((prev) =>
        prev.map((item) => {
          if (item.id === assetId) {
            const { rackPosition, ...rest } = item;
            return { ...rest, location: "Server Room B - Unassigned" } as Asset;
          }
          return item;
        })
      );
    }

    onAddLog({
      type: "diagnostic",
      severity: "warning",
      message: `Rack Unmount: ${assetName} removed from U${slot}`,
      details: `Administrator unmounted hardware node ${assetName} from server cabinet slot U${slot}.`
    });
  };

  // Sync real database network switches and merge with virtual discovered network switches
  useEffect(() => {
    const realSwitches = assets.filter(
      (a) => a.type === "network_device" || a.name.toLowerCase().includes("switch")
    );

    const merged = [...virtualSwitchesList];
    
    // Add or override switches dynamically
    realSwitches.forEach((rs) => {
      const idx = merged.findIndex((v) => v.id === rs.id);
      if (idx !== -1) {
        merged[idx] = {
          ...merged[idx],
          ...rs,
          ports: rs.ports || merged[idx].ports || Array(24).fill(true)
        };
      } else {
        merged.unshift({
          ...rs,
          ports: rs.ports || Array(24).fill(true).map((_, i) => i < 18)
        });
      }
    });

    setLocalSwitches(merged);
  }, [assets]);

  // Find currently active monitored switch
  const selectedAsset = localSwitches.find((a) => a.id === selectedAssetId) || localSwitches[0];

  // Dynamic traffic & telemetry generator
  useEffect(() => {
    const generateInitialData = (): ChartDataPoint[] => {
      const data: ChartDataPoint[] = [];
      const now = new Date();
      for (let i = 15; i >= 0; i--) {
        const timeStr = new Date(now.getTime() - i * 4000).toLocaleTimeString([], { 
          hour: "2-digit", 
          minute: "2-digit", 
          second: "2-digit" 
        });
        data.push({
          time: timeStr,
          trafficIn: Math.floor(400 + Math.random() * 300),
          trafficOut: Math.floor(250 + Math.random() * 200)
        });
      }
      return data;
    };

    setTrafficHistory(generateInitialData());

    const timer = setInterval(() => {
      const timeStr = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
      const nextPoint = {
        time: timeStr,
        trafficIn: Math.floor(400 + Math.random() * 300),
        trafficOut: Math.floor(250 + Math.random() * 200)
      };

      setTrafficHistory((prev) => {
        const sliced = prev.slice(1);
        return [...sliced, nextPoint];
      });

      // Update metrics
      setCpuUsage((prev) => {
        const next = prev + (Math.random() * 10 - 5);
        return Math.min(Math.max(Math.floor(next), 15), 92);
      });
      setMemoryUsage((prev) => {
        const next = prev + (Math.random() * 2 - 1);
        return Math.min(Math.max(Math.floor(next), 40), 75);
      });

      // Jitter packet stats
      setPortTxCounter((prev) => prev + Math.floor(Math.random() * 22) + 2);
      setPortRxCounter((prev) => prev + Math.floor(Math.random() * 48) + 5);
    }, 4000);

    return () => clearInterval(timer);
  }, []);

  // Filter switches list by query
  const filteredSwitches = localSwitches.filter((sw) => {
    const q = searchQuery.toLowerCase();
    return (
      sw.name.toLowerCase().includes(q) ||
      sw.ipAddress.toLowerCase().includes(q) ||
      sw.location.toLowerCase().includes(q) ||
      sw.serial.toLowerCase().includes(q)
    );
  });

  // Run connected network switch hardware sweep
  const triggerNetworkSwitchScan = () => {
    setIsScanning(true);
    setScanProgress(0);
    
    onAddLog({
      type: "diagnostic",
      severity: "info",
      message: "Network Switch Discovery Initiated",
      details: "Admin triggered broadcast ARP/ICMP network sweep to scan active hardware switches."
    });

    let current = 0;
    const interval = setInterval(() => {
      current += 20;
      setScanProgress(current);
      if (current >= 100) {
        clearInterval(interval);
        setIsScanning(false);
        setScanProgress(null);
        
        onAddLog({
          type: "diagnostic",
          severity: "info",
          message: "Network Switch Discovery Complete",
          details: `Discovered ${localSwitches.length} active manageable switches on segments: 192.168.1.x, 192.168.10.x`
        });
      }
    }, 400);
  };

  // Determine port mapping details dynamically
  const getPortConnectedDevice = (switchAsset: Asset, portIdx: number): ConnectedDeviceDetails => {
    if (!switchAsset) {
      return {
        id: "empty",
        name: "Unassigned Interface",
        type: "generic",
        ipAddress: "N/A",
        macAddress: "N/A",
        status: "inactive",
        latency: 0,
        activityLabel: "Idle Interface - No transceiver detected",
        vlan: 1
      };
    }

    const portNum = portIdx + 1;
    const isUp = switchAsset.ports?.[portIdx] ?? false;

    if (!isUp) {
      return {
        id: "disabled",
        name: "Admin Shutdown Drop",
        type: "generic",
        ipAddress: "0.0.0.0",
        macAddress: "00:00:00:00:00:00",
        status: "inactive",
        latency: 0,
        activityLabel: "Interface administratively disabled by override",
        vlan: 1,
        poeDraw: "0.0 Watts",
        trafficRx: "0 Bps",
        trafficTx: "0 Bps"
      };
    }

    // Custom mappings for Core-Switch-01
    if (switchAsset.id === "asset_switch_01" || switchAsset.id === "asset_switch_01-A") {
      if (portNum === 1) {
        const realDev = assets.find((a) => a.id === "asset_phone_01");
        return {
          id: realDev?.id || "asset_phone_01",
          name: realDev?.name || "CEO-VoIP-Phone",
          type: "phone",
          ipAddress: realDev?.ipAddress || "192.168.1.102",
          macAddress: realDev?.macAddress || "3C:D9:2B:A4:5E:12",
          status: realDev?.status === "active" ? "active" : "issue",
          latency: realDev?.latency || 14,
          activityLabel: "SIP Signaling / G.722 Audio Streaming Session",
          vlan: 20, // Voice VLAN
          poeDraw: "6.4 Watts (Class 2 PoE)",
          trafficRx: "128 Kbps",
          trafficTx: "128 Kbps"
        };
      }
      if (portNum === 2) {
        return {
          id: "mainframe_storage_01",
          name: "Mainframe-Storage-01",
          type: "storage",
          ipAddress: "192.168.1.5",
          macAddress: "00:1A:4B:92:E4:31",
          status: "active",
          latency: 1,
          activityLabel: "SAN Backup / NFS Synchronized Disk Array Mirroring",
          vlan: 10, // Server VLAN
          poeDraw: "N/A (External AC Power)",
          trafficRx: "34.5 Mbps",
          trafficTx: "112.8 Mbps"
        };
      }
      if (portNum === 3) {
        const realDev = assets.find((a) => a.type === "computer");
        return {
          id: realDev?.id || "asset_pc_01",
          name: realDev?.name || "Finance-Workstation-01",
          type: "computer",
          ipAddress: realDev?.ipAddress || "192.168.1.50",
          macAddress: realDev?.macAddress || "5E:9F:8B:2A:11:3C",
          status: "active",
          latency: 3,
          activityLabel: "Corporate Intranet ERP Console Socket Active",
          vlan: 10,
          poeDraw: "N/A (External AC Power)",
          trafficRx: "1.2 Mbps",
          trafficTx: "245 Kbps"
        };
      }
      if (portNum === 5) {
        const realDev = assets.find((a) => a.type === "printer");
        return {
          id: realDev?.id || "asset_printer_01",
          name: realDev?.name || "HQ-Admin-LaserJet",
          type: "printer",
          ipAddress: realDev?.ipAddress || "192.168.1.150",
          macAddress: realDev?.macAddress || "00:80:77:4A:BC:90",
          status: realDev?.status === "active" ? "active" : "issue",
          latency: 11,
          activityLabel: "SNMP Printer Fleet Diagnostics / Idle Spooler Queue",
          vlan: 10,
          poeDraw: "N/A",
          trafficRx: "4 Kbps",
          trafficTx: "1 Kbps"
        };
      }
      if (portNum === 8) {
        return {
          id: "nvr_server_box",
          name: "Security-CCTV-NVR-HQ",
          type: "storage",
          ipAddress: "192.168.10.15",
          macAddress: "4C:34:88:AC:32:01",
          status: "active",
          latency: 2,
          activityLabel: "Multi-channel IP Camera Video Stream Multiplexing",
          vlan: 30, // Security VLAN
          poeDraw: "N/A (External UPS Powered)",
          trafficRx: "42.1 Mbps",
          trafficTx: "2.4 Mbps"
        };
      }
      if (portNum === 12) {
        const realDev = assets.find((a) => a.type === "till");
        return {
          id: realDev?.id || "asset_till_01",
          name: realDev?.name || "Checkout-POS-Till",
          type: "terminal",
          ipAddress: realDev?.ipAddress || "192.168.1.201",
          macAddress: "08:00:27:FC:8A:33",
          status: "active",
          latency: 5,
          activityLabel: "Encrypted Credit Card Transaction Socket Link",
          vlan: 15, // POS Secure PCI
          poeDraw: "11.2 Watts (Class 3 PoE)",
          trafficRx: "1.5 Kbps",
          trafficTx: "2.1 Kbps"
        };
      }
    }

    // Distribution-Switch-02 Mappings
    if (switchAsset.id === "virt_switch_dist") {
      if (portNum === 1) {
        return {
          id: "dist_uplink",
          name: "Main-Core-Switch-Uplink",
          type: "gateway",
          ipAddress: "192.168.1.1",
          macAddress: "A1:B2:C3:D4:E5:F6",
          status: "active",
          latency: 1,
          activityLabel: "LACP Trunk Port Channel Uplink [Active Path]",
          vlan: 1,
          poeDraw: "N/A",
          trafficRx: "68.4 Mbps",
          trafficTx: "92.1 Mbps"
        };
      }
      if (portNum === 4) {
        return {
          id: "dist_laptop_dev",
          name: "Ops-Notebook-Seth",
          type: "computer",
          ipAddress: "192.168.1.65",
          macAddress: "FC:E2:B5:3A:42:11",
          status: "active",
          latency: 4,
          activityLabel: "Active SSH Operational Shell session running diagnostics",
          vlan: 10,
          poeDraw: "N/A",
          trafficRx: "840 Kbps",
          trafficTx: "120 Kbps"
        };
      }
    }

    // VoIP-Switch-Floor2 Mappings
    if (switchAsset.id === "virt_switch_voip") {
      if (portNum % 2 === 0) {
        return {
          id: `floor2_phone_${portNum}`,
          name: `Floor2-VoIP-Phone-${portNum}`,
          type: "phone",
          ipAddress: `192.168.1.13${portNum}`,
          macAddress: `D4:2C:44:A1:B2:${portNum.toString(16).toUpperCase().padStart(2, '0')}`,
          status: "active",
          latency: 12,
          activityLabel: "VoIP Voice Over IP Station - Registered Active",
          vlan: 20,
          poeDraw: "5.8 Watts (Class 2 PoE)",
          trafficRx: "64 Kbps",
          trafficTx: "64 Kbps"
        };
      }
    }

    // Edge-Switch-Warehouse Mappings
    if (switchAsset.id === "virt_switch_edge_wh") {
      if (portNum === 3) {
        return {
          id: "wh_barcode_scanner",
          name: "Warehouse-Barcode-Terminal",
          type: "terminal",
          ipAddress: "192.168.10.82",
          macAddress: "28:E1:4C:12:33:90",
          status: "active",
          latency: 22,
          activityLabel: "SAP Inventory Handheld Client Hooked",
          vlan: 15,
          poeDraw: "7.2 Watts (Class 2 PoE)",
          trafficRx: "8 Kbps",
          trafficTx: "12 Kbps"
        };
      }
    }

    // Generic realistic fallback
    const isOdd = portNum % 2 !== 0;
    const isThree = portNum % 3 === 0;
    const isFive = portNum % 5 === 0;

    let dName = `Desktop-Host-Client-${portNum}`;
    let dType: "computer" | "phone" | "printer" | "storage" | "terminal" | "generic" = "computer";
    let dIp = `192.168.1.${110 + portNum}`;
    let dMac = `00:50:56:82:11:${portNum.toString(16).toUpperCase().padStart(2, '0')}`;
    let dStatus: "active" | "inactive" | "maintenance" | "issue" = "active";
    let dActivity = "Idle Ethernet Session / Regular Keepalive broadcast";
    let dVlan = portNum > 12 ? 20 : 10;
    let dPoe = "N/A";
    let dRx = "1.5 Kbps";
    let dTx = "0.8 Kbps";

    if (isThree) {
      dName = `CCTV-Dome-Cam-${portNum}`;
      dType = "storage";
      dIp = `192.168.30.${60 + portNum}`;
      dActivity = "H.264 continuous RTSP camera feed transmission active";
      dVlan = 30;
      dPoe = "4.8 Watts (Class 1 PoE)";
      dRx = "2.1 Mbps";
      dTx = "14 Kbps";
    } else if (isFive) {
      dName = `AP-Wireless-Floor1-${Math.floor(portNum / 5) + 1}`;
      dType = "phone"; 
      dIp = `192.168.40.${20 + portNum}`;
      dActivity = "Dual-band WiFi 6 Access Point hosting 8 active clients";
      dVlan = 40;
      dPoe = "12.8 Watts (Class 3 PoE)";
      dRx = "6.4 Mbps";
      dTx = "4.8 Mbps";
    } else if (isOdd) {
      dName = `Staff-Laptop-${portNum}`;
      dType = "computer";
      dActivity = "Connected - Web browsing traffic / DNS lookups";
    }

    return {
      id: `dyn_device_${switchAsset.id}_${portNum}`,
      name: dName,
      type: dType,
      ipAddress: dIp,
      macAddress: dMac,
      status: dStatus,
      latency: Math.floor(Math.random() * 12) + 2,
      activityLabel: dActivity,
      vlan: dVlan,
      poeDraw: dPoe,
      trafficRx: dRx,
      trafficTx: dTx
    };
  };

  const activeDevice = getPortConnectedDevice(selectedAsset, selectedPortIndex);

  // Handle port override toggle
  const handlePortToggle = (portIndex: number) => {
    if (!selectedAsset) return;
    
    if (remoteAccessLocked) {
      alert("Remote Administrative Override is currently LOCKED. Please unlock Remote Access to proceed.");
      onAddLog({
        type: "unauthorized_access",
        severity: "warning",
        message: `Blocked Port Toggle on ${selectedAsset.name}`,
        details: `Unauthorized attempt to toggle port ${portIndex + 1} while remote access lockdown is ACTIVE.`
      });
      return;
    }

    const nextPorts = [...(selectedAsset.ports || [])];
    const isNowUp = !nextPorts[portIndex];
    nextPorts[portIndex] = isNowUp;

    // Check if real database asset or virtual
    const isRealAsset = assets.some((a) => a.id === selectedAsset.id);

    if (isRealAsset) {
      onUpdateAssetPorts(selectedAsset.id, nextPorts);
    } else {
      // Update virtual state locally
      setLocalSwitches((prev) =>
        prev.map((sw) => {
          if (sw.id === selectedAsset.id) {
            return { ...sw, ports: nextPorts };
          }
          return sw;
        })
      );
    }

    onAddLog({
      type: "diagnostic",
      severity: isNowUp ? "info" : "warning",
      message: `Port Override: Port ${portIndex + 1} on ${selectedAsset.name}`,
      details: `Administrator toggled port ${portIndex + 1} to ${isNowUp ? "UP / ONLINE" : "ADMIN_SHUTDOWN"}`
    });
  };

  return (
    <div className="space-y-6">
      
      {/* SECTION 1: Switches Search Directory & Active Discovery */}
      <div className="bg-[#0A0A0A] border border-white/5 rounded-xl p-5 shadow-sm space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-white/5 pb-4">
          <div className="flex items-center space-x-3">
            <div className="p-2 bg-indigo-500/10 rounded-lg border border-indigo-500/20">
              <Network className="h-5 w-5 text-indigo-400" />
            </div>
            <div>
              <h3 className="font-semibold text-xs uppercase tracking-wider text-white">Manageable Switches & Hardware Directory</h3>
              <p className="text-[10px] text-slate-500 font-mono">Select a physical network switch to monitor port topologies</p>
            </div>
          </div>

          <div className="flex items-center gap-3 w-full md:w-auto">
            {/* Search Input */}
            <div className="relative flex-1 md:w-72">
              <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-500" />
              <input
                type="text"
                placeholder="Search connected switches (Name, IP, Loc)..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-black border border-white/10 rounded-lg pl-8 pr-8 py-1.5 text-xs text-white focus:outline-none focus:border-indigo-500 font-mono"
              />
              {searchQuery && (
                <button 
                  onClick={() => setSearchQuery("")} 
                  className="absolute right-2.5 top-2 text-slate-500 hover:text-slate-300"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {/* Network Scanner Button */}
            <button
              onClick={triggerNetworkSwitchScan}
              disabled={isScanning}
              className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-600/50 text-white rounded-lg text-xs font-bold font-mono transition cursor-pointer flex items-center space-x-1.5"
            >
              <RefreshCw className={`h-3 w-3 ${isScanning ? "animate-spin" : ""}`} />
              <span>{isScanning ? "SWEEPING..." : "DISCOVER SWITCHES"}</span>
            </button>
          </div>
        </div>

        {/* Scan Progress Bar */}
        {scanProgress !== null && (
          <div className="space-y-1 bg-black/40 p-3 rounded-lg border border-white/5 animate-pulse">
            <div className="flex justify-between text-[10px] font-mono text-indigo-300">
              <span>Scanning connected broadcast segments via SNMP v3...</span>
              <span>{scanProgress}%</span>
            </div>
            <div className="w-full bg-white/5 h-1.5 rounded-full overflow-hidden">
              <div className="bg-indigo-500 h-full transition-all duration-300" style={{ width: `${scanProgress}%` }} />
            </div>
          </div>
        )}

        {/* Horizontal Discovered Network Switches List */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {filteredSwitches.map((sw) => {
            const isSelected = sw.id === selectedAsset.id;
            const upPortsCount = sw.ports?.filter(Boolean).length || 0;
            const totalPorts = sw.ports?.length || 24;

            return (
              <div
                key={sw.id}
                onClick={() => {
                  setSelectedAssetId(sw.id);
                  setSelectedPortIndex(0);
                }}
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.setData("text/plain", sw.id);
                }}
                className={`p-4 rounded-xl border font-mono text-[11px] cursor-grab active:cursor-grabbing transition flex flex-col justify-between hover:scale-[1.02] hover:border-indigo-500/30 select-none ${
                  isSelected
                    ? "bg-indigo-600/10 border-indigo-500 shadow-md shadow-indigo-500/10 text-white"
                    : "bg-black/40 border-white/5 hover:bg-white/5 text-slate-400 hover:text-slate-200"
                }`}
                title="Drag and Drop this device onto any Rack Slot"
              >
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-bold text-xs text-slate-200 block truncate max-w-[170px]">{sw.name}</span>
                    <span className={`h-2 w-2 rounded-full ${
                      sw.status === 'active' 
                        ? 'bg-emerald-500 animate-pulse' 
                        : sw.status === 'issue' 
                          ? 'bg-amber-500' 
                          : 'bg-rose-500'
                    }`} />
                  </div>
                  <div className="space-y-1 text-[10px] text-slate-500">
                    <p>IPv4: <span className="text-slate-400 font-bold">{sw.ipAddress}</span></p>
                    <p>Serial: <span className="text-slate-400">{sw.serial}</span></p>
                    <p className="truncate">Loc: <span className="text-slate-400">{sw.location}</span></p>
                  </div>
                </div>

                <div className="mt-3 pt-2.5 border-t border-white/5 flex justify-between items-center text-[10px]">
                  <span className="text-slate-500">Port Utilization</span>
                  <span className="text-indigo-400 font-bold bg-indigo-500/10 px-1.5 py-0.5 rounded">
                    {upPortsCount} / {totalPorts} Live
                  </span>
                </div>
              </div>
            );
          })}

          {filteredSwitches.length === 0 && (
            <div className="col-span-full py-8 text-center bg-black/20 border border-dashed border-white/5 rounded-xl space-y-1.5">
              <AlertCircle className="h-5 w-5 text-slate-600 mx-auto" />
              <p className="text-xs text-slate-400">No manageable switches matched your search query</p>
              <p className="text-[10px] text-slate-600 font-mono">Try searching "core", "voip", "warehouse" or "192.168"</p>
            </div>
          )}
        </div>
      </div>

      {/* SECTION 2: Grid Layout for Cabinet Visualizer and Telemetry */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        
        {/* Visual Cabinet Columns (7 Cols) */}
        <div className="xl:col-span-7 bg-[#0A0A0A] border border-white/5 rounded-xl p-5 shadow-sm flex flex-col space-y-5">
          <div className="flex items-center justify-between border-b border-white/5 pb-3">
            <div className="flex items-center space-x-2">
              <Server className="h-5 w-5 text-indigo-400" />
              <div>
                <h3 className="font-semibold text-xs uppercase tracking-wider text-white">Physical Rack Cabin (Rack-01A)</h3>
                <p className="text-[10px] text-slate-500 font-mono">U-Space Mount Slot: U32-U35 Core Route</p>
              </div>
            </div>

            {/* Remote Access Lock Controls */}
            <button
              onClick={() => {
                const nextState = !remoteAccessLocked;
                setRemoteAccessLocked(nextState);
                onAddLog({
                  type: "security_alert",
                  severity: "info",
                  message: `Remote Access Console ${nextState ? "LOCKED" : "UNLOCKED"}`,
                  details: `Operational access restriction mode toggled to ${nextState ? "LOCKED" : "UNLOCKED"} by technician.`
                });
              }}
              className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-[10px] font-mono font-bold transition cursor-pointer border ${
                remoteAccessLocked 
                  ? "bg-rose-500/5 border-rose-500/10 text-rose-300 hover:bg-rose-500/10" 
                  : "bg-emerald-500/5 border-emerald-500/10 text-emerald-300 hover:bg-emerald-500/10"
              }`}
            >
              {remoteAccessLocked ? (
                <>
                  <Lock className="h-3 w-3" />
                  <span>REMOTE_ACCESS: LOCKED</span>
                </>
              ) : (
                <>
                  <Unlock className="h-3 w-3" />
                  <span>REMOTE_ACCESS: ENABLED</span>
                </>
              )}
            </button>
          </div>

          {/* The Rack representation */}
          <div className="bg-[#0b0b0f] border border-white/10 rounded-xl p-5 space-y-6 flex-1 shadow-inner relative">
            <div className="absolute left-2.5 top-0 bottom-0 border-r border-white/5 w-1 flex flex-col justify-between py-2 text-[8px] font-mono text-slate-700 pointer-events-none">
              <span>12U</span><span>9U</span><span>6U</span><span>3U</span><span>1U</span>
            </div>

            {/* Drag & Drop Rails Container */}
            <div className="space-y-2 ml-4">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-mono font-bold text-indigo-400 tracking-wider">CABINET MOUNTING RAILS (DRAG &amp; DROP ACTIVE)</span>
                <span className="text-[9px] font-mono text-slate-500">Drag any switch from the list above and drop here</span>
              </div>

              <div className="bg-[#050508] border border-white/5 rounded-lg p-2.5 space-y-2.5 max-h-[360px] overflow-y-auto custom-scrollbar">
                {[12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map((u) => {
                  const mounted = localSwitches.find((a) => a.rackPosition === u);
                  const isHovered = draggedOverSlot === u;

                  if (mounted) {
                    const isSwSelected = mounted.id === selectedAsset?.id;
                    const upPorts = mounted.ports?.filter(Boolean).length || 0;
                    
                    return (
                      <div
                        key={u}
                        draggable
                        onDragStart={(e) => {
                          e.dataTransfer.setData("text/plain", mounted.id);
                        }}
                        className={`group border rounded-lg p-3.5 transition-all duration-200 select-none flex items-center justify-between ${
                          isSwSelected
                            ? "bg-indigo-600/10 border-indigo-500 shadow-md shadow-indigo-500/15"
                            : "bg-zinc-900/60 border-white/5 hover:border-white/10 hover:bg-zinc-900/90"
                        }`}
                      >
                        <div className="flex items-center space-x-3 min-w-0">
                          {/* Unit height bracket indicator */}
                          <div className="px-2 py-1 bg-black/40 border border-white/10 rounded text-[9px] font-mono text-slate-400 font-bold tracking-wider shrink-0">
                            {u}U
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center space-x-2">
                              <span className="font-bold text-xs text-slate-100 truncate">{mounted.name}</span>
                              <span className={`w-1.5 h-1.5 rounded-full ${
                                mounted.status === "active" ? "bg-emerald-400 animate-pulse" : "bg-rose-500"
                              }`} />
                            </div>
                            <p className="text-[10px] font-mono text-slate-400 mt-0.5">
                              IP: <span className="text-slate-300 font-bold">{mounted.ipAddress}</span> | Ports Active: <span className="text-indigo-400 font-bold">{upPorts}/{mounted.ports?.length || 24}</span>
                            </p>
                          </div>
                        </div>

                        {/* Interactive Slot controls */}
                        <div className="flex items-center space-x-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => setSelectedAssetId(mounted.id)}
                            className={`px-2.5 py-1 rounded text-[9px] font-mono font-bold border transition ${
                              isSwSelected
                                ? "bg-indigo-500 text-white border-indigo-400"
                                : "bg-black/40 text-slate-300 border-white/5 hover:bg-white/5 hover:border-white/25"
                            }`}
                          >
                            {isSwSelected ? "INSPECTING" : "INSPECT"}
                          </button>
                          
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleUnmountAsset(mounted.id, u, mounted.name);
                            }}
                            className="p-1 rounded bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/10 text-rose-400 hover:text-rose-300 transition"
                            title="Unmount and remove from this slot"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={u}
                      onDragOver={(e) => {
                        e.preventDefault();
                        setDraggedOverSlot(u);
                      }}
                      onDragLeave={() => setDraggedOverSlot(null)}
                      onDrop={(e) => handleDropToSlot(e, u)}
                      className={`border-2 border-dashed rounded-lg p-3 text-center transition-all duration-150 flex items-center justify-between ${
                        isHovered
                          ? "border-indigo-500 bg-indigo-500/10 shadow-lg scale-[1.01]"
                          : "border-white/5 hover:border-white/10 bg-black/20"
                      }`}
                    >
                      <div className="flex items-center space-x-3 font-mono text-[10px]">
                        <span className="px-2 py-0.5 bg-black border border-white/5 rounded text-[9px] font-bold text-slate-600">
                          {u}U
                        </span>
                        <span className={isHovered ? "text-indigo-300 font-bold" : "text-slate-600"}>
                          {isHovered ? "◆ DROP TO MOUNT SWITCH NODE ◆" : "RAIL SLOT AVAILABLE"}
                        </span>
                      </div>
                      <span className="text-[8px] font-mono text-slate-700 tracking-wider">EMPTY BAY</span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Selected Switch representation */}
            <div className="border border-indigo-500/30 bg-[#050508] rounded-xl p-4 ml-4 relative shadow-lg shadow-indigo-500/5">
              <div className="absolute right-3 top-2 text-[8px] font-mono text-slate-500">ACTIVE DEVICE PORT INSPECTOR</div>
              
              <div className="flex items-center justify-between mb-3.5">
                <div className="flex items-center space-x-2">
                  <span className="p-1.5 bg-indigo-500/15 text-indigo-400 rounded-lg border border-indigo-500/10 shrink-0">
                    <Network className="h-4 w-4" />
                  </span>
                  <div>
                    <span className="text-[11px] font-mono font-bold text-slate-100 block">{selectedAsset?.name}</span>
                    <span className="text-[8px] font-mono text-slate-500 uppercase">LOCATION: {selectedAsset?.location || "Unassigned"}</span>
                  </div>
                </div>
                
                <span className="text-[9px] font-mono text-indigo-400 font-bold bg-indigo-500/10 border border-indigo-500/20 px-2 py-0.5 rounded">
                  {selectedAsset?.ipAddress}
                </span>
              </div>

              {/* Ports Array for Active Switch */}
              <div className="grid grid-cols-12 gap-1.5 bg-black/60 p-3.5 rounded-lg border border-white/5">
                {selectedAsset?.ports?.map((isUp, idx) => {
                  const isSelected = selectedPortIndex === idx;
                  return (
                    <div
                      key={idx}
                      onClick={() => setSelectedPortIndex(idx)}
                      className={`group relative border h-9 rounded flex flex-col items-center justify-between py-1 cursor-pointer transition-all ${
                        isSelected
                          ? "border-amber-500 bg-amber-500/15 ring-2 ring-amber-500/40 shadow-md text-white scale-105 z-10"
                          : isUp 
                            ? "bg-white/5 border-white/10 hover:bg-white/10 hover:border-white/20" 
                            : "bg-rose-500/5 border-rose-500/10 border-dashed hover:bg-rose-500/10"
                      }`}
                      title={`Port ${idx + 1}: ${isUp ? "Link Active" : "Admin Down"} - Click to Inspect`}
                    >
                      <span className={`h-1.5 w-1.5 rounded-full ${isUp ? "bg-emerald-400 animate-pulse" : "bg-rose-500"}`} />
                      <span className="text-[8px] font-mono text-slate-400 font-bold">{idx + 1}</span>

                      {/* Port Info Tooltip */}
                      <div className="absolute bottom-11 left-1/2 -translate-x-1/2 hidden group-hover:flex flex-col bg-black border border-white/10 text-[9px] font-mono p-2 rounded shadow-2xl z-30 w-36 text-center pointer-events-none space-y-0.5">
                        <p className="text-white font-bold">Port {idx + 1}</p>
                        <p className={isUp ? "text-emerald-400" : "text-rose-400"}>
                          {isUp ? "LINK_ACTIVE" : "ADMIN_SHUTDOWN"}
                        </p>
                        <p className="text-[8px] text-slate-500 truncate">IP: {getPortConnectedDevice(selectedAsset, idx).ipAddress}</p>
                        <p className="text-[7px] text-amber-400">Click to Inspect</p>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="flex justify-between items-center text-[9px] font-mono text-slate-500 mt-2">
                <span>Click any switch port above to run real-time hardware diagnostics</span>
                <span>VLAN Bounds: {selectedAsset?.vlanId || 10}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Traffic Monitoring Dashboard & Metrics (Right columns) */}
        <div className="xl:col-span-5 flex flex-col space-y-6">
          
          {/* Cabin Telemetry Monitor */}
          <div className="bg-[#0A0A0A] border border-white/5 rounded-xl p-5 shadow-sm space-y-4">
            <h4 className="font-semibold text-xs uppercase tracking-wider text-white flex items-center space-x-2">
              <Activity className="h-4 w-4 text-emerald-400" />
              <span>Cabin Telemetry Monitor</span>
            </h4>

            <div className="grid grid-cols-2 gap-4">
              <div className="bg-black border border-white/5 p-3 rounded-lg flex flex-col justify-between">
                <span className="text-[10px] font-mono text-slate-500 uppercase">Cabinet CPU Temp</span>
                <div className="flex items-baseline space-x-1.5 mt-2">
                  <span className="font-mono text-2xl font-bold text-white">{cpuUsage}%</span>
                  <span className="text-[10px] text-slate-500 font-bold text-emerald-400">Normal</span>
                </div>
                <div className="w-full bg-white/5 h-1.5 rounded-full overflow-hidden mt-3">
                  <div className="bg-emerald-500 h-full" style={{ width: `${cpuUsage}%` }} />
                </div>
              </div>

              <div className="bg-black border border-white/5 p-3 rounded-lg flex flex-col justify-between">
                <span className="text-[10px] font-mono text-slate-500 uppercase">Memory Bandwidth</span>
                <div className="flex items-baseline space-x-1.5 mt-2">
                  <span className="font-mono text-2xl font-bold text-white">{memoryUsage}%</span>
                  <span className="text-[10px] text-slate-500">32GB Allocated</span>
                </div>
                <div className="w-full bg-white/5 h-1.5 rounded-full overflow-hidden mt-3">
                  <div className="bg-indigo-500 h-full" style={{ width: `${memoryUsage}%` }} />
                </div>
              </div>
            </div>
          </div>

          {/* Live Recharts area chart */}
          <div className="bg-[#0A0A0A] border border-white/5 rounded-xl p-5 shadow-sm flex-1 flex flex-col min-h-[260px]">
            <div className="flex items-center justify-between border-b border-white/5 pb-3 mb-4">
              <div>
                <h4 className="font-semibold text-xs uppercase tracking-wider text-white">Active Live Traffic</h4>
                <p className="text-[10px] font-mono text-slate-500">Aggregated WAN/LAN Backbone (Mbps)</p>
              </div>
              <div className="flex space-x-3 text-[10px] font-mono">
                <div className="flex items-center space-x-1">
                  <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                  <span className="text-slate-400">Traffic In</span>
                </div>
                <div className="flex items-center space-x-1">
                  <span className="h-2 w-2 rounded-full bg-indigo-500 animate-pulse" />
                  <span className="text-slate-400">Traffic Out</span>
                </div>
              </div>
            </div>

            <div className="flex-1 min-h-[160px]">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={trafficHistory} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <defs>
                    <linearGradient id="colorIn" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10b981" stopOpacity={0.1}/>
                      <stop offset="95%" stopColor="#10b981" stopOpacity={0}/>
                    </linearGradient>
                    <linearGradient id="colorOut" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#6366f1" stopOpacity={0.1}/>
                      <stop offset="95%" stopColor="#6366f1" stopOpacity={0}/>
                    </linearGradient>
                  </defs>
                  <XAxis dataKey="time" tick={{ fill: "#64748b", fontSize: 9 }} stroke="rgba(255,255,255,0.05)" />
                  <YAxis tick={{ fill: "#64748b", fontSize: 9 }} stroke="rgba(255,255,255,0.05)" />
                  <Tooltip
                    contentStyle={{ backgroundColor: "#000000", borderColor: "rgba(255,255,255,0.08)" }}
                    labelStyle={{ color: "#94a3b8", fontFamily: "monospace", fontSize: 10 }}
                    itemStyle={{ color: "#e2e8f0", fontFamily: "monospace", fontSize: 11 }}
                  />
                  <Area type="monotone" dataKey="trafficIn" stroke="#10b981" strokeWidth={1} fillOpacity={1} fill="url(#colorIn)" />
                  <Area type="monotone" dataKey="trafficOut" stroke="#6366f1" strokeWidth={1} fillOpacity={1} fill="url(#colorOut)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </div>

      {/* SECTION 3: Port Clickable Inspector & Diagnostics Console */}
      {selectedAsset && selectedPortIndex !== null && (
        <div className="bg-[#0A0A0A] border border-white/5 rounded-xl p-6 shadow-md grid grid-cols-1 lg:grid-cols-12 gap-6">
          
          {/* Col 1: Port Hardware Specs & Controls (5 Cols) */}
          <div className="lg:col-span-5 space-y-4 font-mono">
            <div className="flex items-center justify-between border-b border-white/5 pb-3">
              <div className="flex items-center space-x-2">
                <span className="p-1 bg-amber-500/10 border border-amber-500/20 text-amber-400 rounded text-xs font-bold font-mono">
                  INT F0/{selectedPortIndex + 1}
                </span>
                <h4 className="font-bold text-xs uppercase tracking-wider text-slate-200">Port Physical Interface</h4>
              </div>

              {/* Port State Badge */}
              {selectedAsset.ports?.[selectedPortIndex] ? (
                <span className="text-[9px] bg-emerald-500/10 text-emerald-400 px-2 py-0.5 rounded border border-emerald-500/20 font-bold flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  FORWARDING
                </span>
              ) : (
                <span className="text-[9px] bg-rose-500/10 text-rose-400 px-2 py-0.5 rounded border border-rose-500/20 font-bold flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                  ADMIN_SHUTDOWN
                </span>
              )}
            </div>

            {/* Spec Matrix Grid */}
            <div className="grid grid-cols-2 gap-3 text-[11px] bg-black/40 p-4 rounded-xl border border-white/5 leading-relaxed text-slate-400">
              <div>
                <p className="text-[9px] text-slate-500 uppercase font-bold">Physical Interface</p>
                <p className="text-slate-200 font-bold">10/100/1000Base-T Copper</p>
              </div>
              <div>
                <p className="text-[9px] text-slate-500 uppercase font-bold">VLAN Assignment</p>
                <p className="text-indigo-400 font-bold">VLAN {activeDevice.vlan} ({activeDevice.vlan === 20 ? "Voice-IP" : activeDevice.vlan === 30 ? "CCTV-Security" : activeDevice.vlan === 15 ? "POS-Secure" : "Corp-Data"})</p>
              </div>
              <div>
                <p className="text-[9px] text-slate-500 uppercase font-bold">Negotiated Speed</p>
                <p className="text-slate-200 font-bold">{selectedAsset.ports?.[selectedPortIndex] ? "1000 Mbps Full-Duplex" : "Down"}</p>
              </div>
              <div>
                <p className="text-[9px] text-slate-500 uppercase font-bold">MTU Configuration</p>
                <p className="text-slate-200">1500 bytes (Std Frame)</p>
              </div>
              <div>
                <p className="text-[9px] text-slate-500 uppercase font-bold">Power Over Ethernet</p>
                <p className="text-amber-400 font-bold">{activeDevice.poeDraw || "N/A"}</p>
              </div>
              <div>
                <p className="text-[9px] text-slate-500 uppercase font-bold">STP Cost State</p>
                <p className="text-emerald-400">Designated (Cost 4)</p>
              </div>
            </div>

            {/* Admin Override Action button */}
            <div className="pt-2">
              <button
                type="button"
                onClick={() => handlePortToggle(selectedPortIndex)}
                className={`w-full py-2 px-4 rounded-lg font-bold text-xs transition cursor-pointer flex items-center justify-center space-x-2 text-white shadow ${
                  selectedAsset.ports?.[selectedPortIndex]
                    ? "bg-rose-600 hover:bg-rose-700 active:bg-rose-800"
                    : "bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800"
                }`}
              >
                <Power className="h-3.5 w-3.5" />
                <span>
                  {selectedAsset.ports?.[selectedPortIndex] 
                    ? "FORCE ADMINISTRATIVE SHUTDOWN (SHUT)" 
                    : "ENABLE INTERFACE PORT (NO SHUTDOWN)"}
                </span>
              </button>
              <p className="text-[9px] text-slate-500 mt-1.5 text-center leading-relaxed">
                *Toggling interface administrative status triggers SNMP traps and security audit trails.
              </p>
            </div>
          </div>

          {/* Col 2: Connected Device details (4 Cols) */}
          <div className="lg:col-span-4 space-y-4 font-mono">
            <div className="border-b border-white/5 pb-3 flex items-center space-x-2">
              <Info className="h-4 w-4 text-emerald-400" />
              <h4 className="font-bold text-xs uppercase tracking-wider text-slate-200">Connected Terminal Endpoint</h4>
            </div>

            {/* Device Info Card */}
            <div className="bg-black/60 rounded-xl p-4 border border-white/5 space-y-4">
              <div className="flex items-start space-x-3.5">
                <div className="p-3 bg-white/5 border border-white/10 rounded-xl text-indigo-400">
                  {activeDevice.type === "phone" ? (
                    <Smartphone className="h-5 w-5" />
                  ) : activeDevice.type === "printer" ? (
                    <Printer className="h-5 w-5" />
                  ) : activeDevice.type === "storage" ? (
                    <HardDrive className="h-5 w-5" />
                  ) : activeDevice.type === "gateway" ? (
                    <Network className="h-5 w-5" />
                  ) : (
                    <Laptop className="h-5 w-5" />
                  )}
                </div>

                <div className="space-y-1">
                  <h5 className="font-bold text-xs text-white leading-tight">{activeDevice.name}</h5>
                  <p className="text-[10px] text-slate-500 uppercase tracking-widest">{activeDevice.type} Device Endpoint</p>
                  
                  <span className={`inline-block text-[8px] font-bold px-1.5 py-0.5 rounded ${
                    activeDevice.status === "active" 
                      ? "bg-emerald-500/15 text-emerald-400" 
                      : "bg-amber-500/15 text-amber-400"
                  }`}>
                    {activeDevice.status.toUpperCase()}
                  </span>
                </div>
              </div>

              <div className="space-y-2 border-t border-white/5 pt-3 text-[11px] leading-relaxed">
                <div className="flex justify-between">
                  <span className="text-slate-500">IP Address:</span>
                  <span className="text-slate-200 font-bold">{activeDevice.ipAddress}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">MAC Address:</span>
                  <span className="text-slate-300">{activeDevice.macAddress}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Ping RTT Latency:</span>
                  <span className="text-emerald-400 font-bold">{activeDevice.latency} ms</span>
                </div>
                <div className="space-y-1 mt-2">
                  <span className="text-slate-500 block">Session Activity Signature:</span>
                  <p className="text-[10px] text-slate-300 bg-black/60 p-2 rounded border border-white/5">
                    {activeDevice.activityLabel}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Col 3: Topology Hop Map & Realtime Activity Indicators (3 Cols) */}
          <div className="lg:col-span-3 space-y-4 font-mono flex flex-col justify-between">
            <div className="space-y-4">
              <div className="border-b border-white/5 pb-3 flex items-center space-x-2">
                <Layers className="h-4 w-4 text-indigo-400" />
                <h4 className="font-bold text-xs uppercase tracking-wider text-slate-200">Interactive Path Topology</h4>
              </div>

              {/* Hop Topology graphic map */}
              <div className="bg-black/50 p-4 rounded-xl border border-white/5 space-y-4 relative">
                <div className="flex flex-col space-y-3 relative">
                  {/* Visual Line connector */}
                  <div className="absolute left-[9px] top-3 bottom-3 w-[2px] bg-indigo-500/20" />

                  {/* Hop 1 */}
                  <div className="flex items-center space-x-3 text-[10px]">
                    <div className="w-[20px] h-[20px] rounded-full bg-slate-900 border border-slate-700 flex items-center justify-center text-slate-400 font-bold text-[9px] z-10">
                      1
                    </div>
                    <div>
                      <p className="font-bold text-slate-300">HQ WAN Gateway</p>
                      <p className="text-[8px] text-slate-500">IP: 192.168.1.254</p>
                    </div>
                  </div>

                  {/* Hop 2 */}
                  <div className="flex items-center space-x-3 text-[10px]">
                    <div className="w-[20px] h-[20px] rounded-full bg-indigo-950 border border-indigo-500 flex items-center justify-center text-indigo-400 font-bold text-[9px] z-10">
                      2
                    </div>
                    <div>
                      <p className="font-bold text-slate-300">{selectedAsset.name}</p>
                      <p className="text-[8px] text-slate-500">Port FastEthernet0/{selectedPortIndex + 1}</p>
                    </div>
                  </div>

                  {/* Hop 3 */}
                  <div className="flex items-center space-x-3 text-[10px]">
                    <div className="w-[20px] h-[20px] rounded-full bg-emerald-950 border border-emerald-500 flex items-center justify-center text-emerald-400 font-bold text-[9px] z-10">
                      3
                    </div>
                    <div>
                      <p className="font-bold text-slate-300 truncate max-w-[130px]">{activeDevice.name}</p>
                      <p className="text-[8px] text-slate-500">IP: {activeDevice.ipAddress}</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Port Live Traffic Packet Counters */}
            <div className="bg-black p-3.5 rounded-xl border border-emerald-950/20 text-[10px] space-y-2 mt-4 lg:mt-0">
              <div className="flex justify-between items-center text-slate-500">
                <span className="uppercase font-bold tracking-wider text-[8px]">Live Interface Activity</span>
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-ping" />
              </div>

              <div className="grid grid-cols-2 gap-2 text-center text-mono">
                <div className="bg-[#0A0A0A] p-2 rounded border border-white/5">
                  <p className="text-slate-500 text-[8px] uppercase">Tx Traffic</p>
                  <p className="text-slate-300 font-bold text-[11px] mt-0.5">{activeDevice.trafficTx || "1.2 Kbps"}</p>
                  <p className="text-[8px] text-slate-500 mt-1">{portTxCounter.toLocaleString()} Packets</p>
                </div>
                <div className="bg-[#0A0A0A] p-2 rounded border border-white/5">
                  <p className="text-slate-500 text-[8px] uppercase">Rx Traffic</p>
                  <p className="text-slate-300 font-bold text-[11px] mt-0.5">{activeDevice.trafficRx || "2.4 Kbps"}</p>
                  <p className="text-[8px] text-slate-500 mt-1">{portRxCounter.toLocaleString()} Packets</p>
                </div>
              </div>

              <div className="flex justify-between items-center text-[8px] text-slate-500 pt-1 border-t border-white/5 leading-none">
                <span>CRC Errors: <span className="text-emerald-500 font-bold">0 (Clean)</span></span>
                <span>Collision Rate: <span className="text-emerald-500 font-bold">0.0%</span></span>
              </div>
            </div>
          </div>

        </div>
      )}

    </div>
  );
}
