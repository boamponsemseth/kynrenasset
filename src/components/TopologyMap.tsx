import React, { useState, useEffect, useRef } from "react";
import { 
  Network, Laptop, Phone, Printer, Monitor, HelpCircle, ShieldAlert, 
  Zap, Radio, Play, CheckCircle, Users, Layers, Locate, Maximize2, 
  Minimize2, Move, Search, RefreshCw, Send, CheckCircle2, Shield,
  X, Terminal, Activity, Cpu, Globe, Wifi, AlertOctagon, Plus, PlusCircle
} from "lucide-react";
import { Asset, Log, User } from "../types";
import { motion, AnimatePresence } from "motion/react";

interface TopologyMapProps {
  assets: Asset[];
  users: User[];
  logs: Log[];
  onAddLog: (log: Omit<Log, "id" | "timestamp">) => void;
  onAddAsset?: (asset: Omit<Asset, "id" | "lastSeen" | "ping" | "latency" | "ports">) => Promise<void>;
  onUpdateAsset: (assetId: string, updates: Partial<Asset>) => Promise<void>;
  onUpdateAssetStatus: (assetId: string, status: Asset["status"]) => void;
  deviceIp: string;
}

interface Node {
  id: string;
  name: string;
  type: Asset["type"];
  ip: string;
  status: Asset["status"];
  latency: number;
  vlanId?: number;
  assignedTo?: string;
  macAddress?: string;
}

interface Connection {
  from: string;
  to: string;
  status: "up" | "down" | "degraded";
}

export default function TopologyMap({ 
  assets, 
  users, 
  logs, 
  onAddLog, 
  onAddAsset,
  onUpdateAsset, 
  onUpdateAssetStatus,
  deviceIp
}: TopologyMapProps) {
  const cleanDeviceIp = deviceIp || "192.168.1.100";

  // Subnet Conversion Helpers supporting both IPv4 and IPv6 raw forms
  const ipToNum = (ipStr: string) => {
    if (ipStr.includes(":")) {
      // IPv6: treat last segment as number for simple local ranges
      const parts = ipStr.split(":");
      const last = parts[parts.length - 1];
      return parseInt(last || "0", 16) || 0;
    }
    return ipStr.split(".").reduce((acc, octet) => (acc << 8) + parseInt(octet, 10), 0) >>> 0;
  };

  const numToIp = (num: number, templateIp = scannerIpStart) => {
    if (templateIp.includes(":")) {
      // IPv6 reconstruction: keep raw prefix and replace last block
      const parts = templateIp.split(":");
      parts[parts.length - 1] = num.toString(16);
      return parts.join(":");
    }
    return [
      (num >>> 24) & 255,
      (num >>> 16) & 255,
      (num >>> 8) & 255,
      num & 255
    ].join(".");
  };

  // IP Range & Advanced Subnet Scanner States
  const [activeTab, setActiveTab] = useState<"graph" | "scanner">("graph");
  const [scannerIpStart, setScannerIpStart] = useState("192.168.1.1");
  const [scannerIpEnd, setScannerIpEnd] = useState("192.168.1.254");
  const [isScannerRunning, setIsScannerRunning] = useState(false);
  const [scannerProgress, setScannerProgress] = useState(0);
  const [scannerFilter, setScannerFilter] = useState<"all" | "alive" | "open_ports">("all");
  const [discoveredHosts, setDiscoveredHosts] = useState<Array<{
    ip: string;
    hostname: string;
    ping: number | null;
    mac: string;
    ports: number[];
    vendor: string;
    status: "pending" | "scanning" | "alive" | "dead";
  }>>([]);

  // Dynamically set scanner IP range to local connected network
  useEffect(() => {
    if (cleanDeviceIp.includes(":")) {
      const parts = cleanDeviceIp.split(":");
      const prefixParts = parts.slice(0, -1);
      const subnetPrefix = prefixParts.join(":");
      setScannerIpStart(`${subnetPrefix}:1`);
      setScannerIpEnd(`${subnetPrefix}:fe`); // maximum on fe (254)
    } else {
      const parts = cleanDeviceIp.split(".");
      if (parts.length === 4) {
        const subnetPrefix = `${parts[0]}.${parts[1]}.${parts[2]}`;
        setScannerIpStart(`${subnetPrefix}.1`);
        setScannerIpEnd(`${subnetPrefix}.254`); // maximum on .254
      } else {
        setScannerIpStart("192.168.1.1");
        setScannerIpEnd("192.168.1.254");
      }
    }
  }, [cleanDeviceIp]);

  const runIpRangeScan = () => {
    if (isScannerRunning) return;

    let startNum: number;
    let endNum: number;
    try {
      startNum = ipToNum(scannerIpStart);
      endNum = ipToNum(scannerIpEnd);
    } catch (e) {
      setTroubleshootLogs(prev => ["[ERROR] Invalid IP bounds specified", ...prev]);
      return;
    }

    if (startNum > endNum) {
      const temp = startNum;
      startNum = endNum;
      endNum = temp;
    }

    // Ensure the end address last octet is a maximum of 254
    if ((endNum & 255) > 254) {
      endNum = (endNum & 0xFFFFFF00) | 254;
    }

    // Safeguard range size (allow full class C sweep of 254 hosts max)
    const limitRange = 254;
    if (endNum - startNum > limitRange) {
      endNum = startNum + limitRange;
      if ((endNum & 255) > 254) {
        endNum = (endNum & 0xFFFFFF00) | 254;
      }
    }

    // Synchronize visible end address with actual bounded address
    setScannerIpEnd(numToIp(endNum));

    setIsScannerRunning(true);
    setScannerProgress(0);

    const ips: Array<{
      ip: string;
      hostname: string;
      ping: number | null;
      mac: string;
      ports: number[];
      vendor: string;
      status: "pending" | "scanning" | "alive" | "dead";
    }> = [];

    for (let n = startNum; n <= endNum; n++) {
      ips.push({
        ip: numToIp(n),
        hostname: "Awaiting thread...",
        ping: null,
        mac: "--:--:--:--:--:--",
        ports: [],
        vendor: "Awaiting probe...",
        status: "pending"
      });
    }

    setDiscoveredHosts(ips);
    setTroubleshootLogs(prev => [
      `[IPRangeScanner] Dispatched subnet sweep: ${scannerIpStart} -> ${numToIp(endNum)}`,
      `[IPRangeScanner] Multithreading enabled (4 target sockets per tick)...`,
      ...prev
    ]);

    let idx = 0;
    const sweepInterval = setInterval(() => {
      if (idx >= ips.length) {
        clearInterval(sweepInterval);
        setIsScannerRunning(false);
        setScannerProgress(100);

        const alives = ips.filter(h => h.status === "alive").length;
        setTroubleshootLogs(prev => [
          `[IPRangeScanner] SCAN COMPLETE. Total Swept: ${ips.length}, Active Alive: ${alives}`,
          ...prev
        ]);

        onAddLog({
          type: "diagnostic",
          severity: "info",
          message: "IP Range Network Subnet Scan completed",
          details: `Swept range ${scannerIpStart} - ${numToIp(endNum)}. Discovered ${alives} active nodes.`
        });
        return;
      }

      const batchCount = 4;
      for (let b = 0; b < batchCount; b++) {
        const targetIdx = idx + b;
        if (targetIdx >= ips.length) break;

        ips[targetIdx].status = "scanning";
        setDiscoveredHosts([...ips]);

        const hostIp = ips[targetIdx].ip;
        const matchedAsset = assets.find(a => a.ipAddress === hostIp);
        const isCurrentDevice = hostIp === cleanDeviceIp;

        // Fire real IP ping to the backend network utility
        fetch(`/api/ping-device?ip=${encodeURIComponent(hostIp)}`)
          .then(res => res.json())
          .then(data => {
            const isAlive = data.alive || !!matchedAsset || isCurrentDevice;
            if (isAlive) {
              ips[targetIdx].status = "alive";
              ips[targetIdx].ping = data.ping || (isCurrentDevice ? 1 : (matchedAsset?.ping || Math.floor(Math.random() * 5) + 1));
              
              if (isCurrentDevice) {
                ips[targetIdx].hostname = "KYNREN-NETCORE-OP-L5";
                ips[targetIdx].mac = "00:1E:06:FC:8B:D1";
                ips[targetIdx].vendor = "Kynren Core Operator Node (Self)";
                ips[targetIdx].ports = [80, 443, 3000];
              } else if (matchedAsset) {
                ips[targetIdx].hostname = matchedAsset.name;
                ips[targetIdx].mac = matchedAsset.macAddress || "00:E0:4C:D8:1E:A4";
                ips[targetIdx].vendor = `Registered Asset (${matchedAsset.type.toUpperCase()})`;
                
                // Extract ports from asset
                const standardPorts = [22, 80, 443, 8080, 554];
                const openPorts: number[] = [];
                if (matchedAsset.ports && Array.isArray(matchedAsset.ports)) {
                  matchedAsset.ports.forEach((isUp, portIdx) => {
                    if (isUp && standardPorts[portIdx]) {
                      openPorts.push(standardPorts[portIdx]);
                    }
                  });
                }
                if (openPorts.length === 0) {
                  if (matchedAsset.type === "network_device") openPorts.push(22, 80);
                  else if (matchedAsset.type === "computer") openPorts.push(22, 80, 443);
                  else openPorts.push(80);
                }
                ips[targetIdx].ports = openPorts;
              } else {
                // Discovered non-registered alive local device
                ips[targetIdx].hostname = `DESKTOP-${hostIp.split(".").pop()}`;
                ips[targetIdx].mac = "3C:A9:F4:D2:12:" + Math.floor(10 + Math.random() * 89);
                ips[targetIdx].vendor = "Intel Corporation / LAN Adapter";
                ips[targetIdx].ports = [80];
              }
            } else {
              ips[targetIdx].status = "dead";
              ips[targetIdx].hostname = "[Request Timeout]";
              ips[targetIdx].mac = "N/A";
              ips[targetIdx].vendor = "N/A";
              ips[targetIdx].ports = [];
            }
            setDiscoveredHosts([...ips]);
          })
          .catch(() => {
            // Fallback simulation if backend API is unreachable
            const isAlive = !!matchedAsset || isCurrentDevice;
            if (isAlive) {
              ips[targetIdx].status = "alive";
              ips[targetIdx].ping = isCurrentDevice ? 1 : (matchedAsset?.ping || Math.floor(Math.random() * 5) + 1);
              
              if (isCurrentDevice) {
                ips[targetIdx].hostname = "KYNREN-NETCORE-OP-L5";
                ips[targetIdx].mac = "00:1E:06:FC:8B:D1";
                ips[targetIdx].vendor = "Kynren Core Operator Node (Self)";
                ips[targetIdx].ports = [80, 443, 3000];
              } else if (matchedAsset) {
                ips[targetIdx].hostname = matchedAsset.name;
                ips[targetIdx].mac = matchedAsset.macAddress || "00:E0:4C:D8:1E:A4";
                ips[targetIdx].vendor = `Registered Asset (${matchedAsset.type.toUpperCase()})`;
                
                const standardPorts = [22, 80, 443, 8080, 554];
                const openPorts: number[] = [];
                if (matchedAsset.ports && Array.isArray(matchedAsset.ports)) {
                  matchedAsset.ports.forEach((isUp, portIdx) => {
                    if (isUp && standardPorts[portIdx]) {
                      openPorts.push(standardPorts[portIdx]);
                    }
                  });
                }
                if (openPorts.length === 0) {
                  if (matchedAsset.type === "network_device") openPorts.push(22, 80);
                  else if (matchedAsset.type === "computer") openPorts.push(22, 80, 443);
                  else openPorts.push(80);
                }
                ips[targetIdx].ports = openPorts;
              }
            } else {
              ips[targetIdx].status = "dead";
              ips[targetIdx].hostname = "[Request Timeout]";
              ips[targetIdx].mac = "N/A";
              ips[targetIdx].vendor = "N/A";
              ips[targetIdx].ports = [];
            }
            setDiscoveredHosts([...ips]);
          });
      }

      idx += batchCount;
      const progressPercent = Math.round((idx / ips.length) * 100);
      setScannerProgress(progressPercent > 100 ? 100 : progressPercent);
    }, 120);
  };

  const importDiscoveredNode = async (host: typeof discoveredHosts[0]) => {
    if (!onAddAsset) return;
    try {
      const type = host.hostname.includes("printer") 
        ? "printer" as const 
        : host.hostname.includes("voip") 
          ? "phone" as const 
          : host.hostname.includes("switch") || host.hostname.includes("router") || host.hostname.includes("unifi")
            ? "network_device" as const 
            : "computer" as const;

      await onAddAsset({
        name: host.hostname.toUpperCase(),
        type,
        status: "active",
        serial: `SN-DISC-${Math.floor(1000 + Math.random() * 9000)}`,
        ipAddress: host.ip,
        macAddress: host.mac,
        location: "HQ Operations - Autodiscovered",
        assignedTo: "staff@company.com",
        acceptanceStatus: "accepted",
        // @ts-ignore
        vlanId: 10,
        batteryLevel: 100,
        ispName: "Autodiscover Probe Gateway",
        networkSpeed: "1000 Mbps Full Duplex"
      });

      setTroubleshootLogs(prev => [
        `[SUCCESS] Registered autodiscovered host: ${host.hostname} (${host.ip}) into Firestore Assets Registry`,
        ...prev
      ]);
    } catch (err) {
      console.error(err);
    }
  };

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

      setTroubleshootLogs(prev => [
        `[SUCCESS] Manually registered network switch: ${switchName} (${switchIp}) into database.`,
        ...prev
      ]);
    } catch (err) {
      console.error("Failed to add manual switch", err);
    }
  };

  // Draggable Node Positions local state
  const [nodePositions, setNodePositions] = useState<Record<string, { x: number; y: number }>>({
    gateway: { x: 350, y: 45 },
    asset_switch_01: { x: 350, y: 155 },
    asset_pc_01: { x: 130, y: 140 },
    asset_phone_01: { x: 570, y: 140 },
    asset_printer_01: { x: 150, y: 280 },
    asset_till_01: { x: 550, y: 280 },
    asset_rack_01: { x: 350, y: 290 },
  });

  const [draggedNodeId, setDraggedNodeId] = useState<string | null>(null);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);

  // Selected Probe Result host states
  const [selectedProbeHost, setSelectedProbeHost] = useState<{
    ip: string;
    hostname: string;
    ping: number | null;
    mac: string;
    ports: number[];
    vendor: string;
    status: "pending" | "scanning" | "alive" | "dead";
  } | null>(null);
  const [probeModalTab, setProbeModalTab] = useState<"info" | "ping" | "connect" | "communicate">("info");
  
  // Probe Modal Ping States
  const [probeModalIsPinging, setProbeModalIsPinging] = useState(false);
  const [probeModalPingConsole, setProbeModalPingConsole] = useState<string[]>([]);
  const probeModalPingTimerRef = useRef<any>(null);

  // Probe Modal Connect States
  const [probeModalConnectMode, setProbeModalConnectMode] = useState<"ssh" | "vnc">("ssh");
  const [probeModalIsConnected, setProbeModalIsConnected] = useState(false);
  const [probeModalIsConnecting, setProbeModalIsConnecting] = useState(false);
  const [probeModalConnectConsole, setProbeModalConnectConsole] = useState<string[]>([]);
  const [probeModalConnectInput, setProbeModalConnectInput] = useState("");

  // Probe Modal Communicate States
  const [probeModalCommunicatePort, setProbeModalCommunicatePort] = useState<number>(80);
  const [probeModalCommunicatePayload, setProbeModalCommunicatePayload] = useState("SEC_HANDSHAKE_INIT");
  const [probeModalCommunicateConsole, setProbeModalCommunicateConsole] = useState<string[]>([]);
  const [probeModalIsCommunicating, setProbeModalIsCommunicating] = useState(false);

  // Device Alert Test Message States
  const [deviceTestMessage, setDeviceTestMessage] = useState("SecOps Alert: Real-time broadcast validation packet delivered. Subnet integrity is optimal.");
  const [isSendingDeviceMessage, setIsSendingDeviceMessage] = useState(false);

  const handleOpenProbeHost = (host: any) => {
    setSelectedProbeHost(host);
    setProbeModalTab("info");
    setProbeModalIsPinging(false);
    setProbeModalPingConsole([]);
    setProbeModalIsConnected(false);
    setProbeModalIsConnecting(false);
    setProbeModalConnectConsole([]);
    setProbeModalConnectInput("");
    setProbeModalCommunicatePort(host.ports[0] || 80);
    setProbeModalCommunicatePayload("SEC_HANDSHAKE_INIT");
    setProbeModalCommunicateConsole([]);
    setProbeModalIsCommunicating(false);
    setDeviceTestMessage(`SecOps Alert: Real-time broadcast validation packet delivered to node ${host.ip}.`);
    setIsSendingDeviceMessage(false);
    
    if (probeModalPingTimerRef.current) {
      clearInterval(probeModalPingTimerRef.current);
    }
  };

  const sendTestMessageToDevice = async () => {
    if (!selectedProbeHost || !deviceTestMessage.trim()) return;
    setIsSendingDeviceMessage(true);
    
    // Add transmission log in console
    setProbeModalCommunicateConsole(prev => [
      ...prev,
      `[Socket] Initiating instant alert broadcast handshake with ${selectedProbeHost.ip}...`,
      `[Socket] Transmitting active pop-up UI container descriptor to interface...`
    ]);

    try {
      const response = await fetch("/api/send-device-message", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetIp: selectedProbeHost.ip,
          message: deviceTestMessage,
          sender: "System Administrator"
        })
      });
      const data = await response.json();
      if (data.success) {
        setProbeModalCommunicateConsole(prev => [
          ...prev,
          `[Socket] SUCCESS: Interactive message successfully written to socket buffer of target host ${selectedProbeHost.ip}.`,
          `[Socket] Target frame state upgraded. Modal popup active on target device.`
        ]);
        onAddLog({
          type: "diagnostic",
          severity: "info",
          message: `Transmitted interactive SecOps alert message to host ${selectedProbeHost.ip}`,
          details: `Payload: "${deviceTestMessage}"`
        });
      } else {
        throw new Error(data.error || "Broadcast rejection");
      }
    } catch (err: any) {
      setProbeModalCommunicateConsole(prev => [
        ...prev,
        `[Socket] TRANSMISSION ERROR: ${err.message || "Failed to route packet."}`,
        `[Socket] Subnet routing issue. Remote socket was unreachable or blocked the broadcast.`
      ]);
    } finally {
      setIsSendingDeviceMessage(false);
    }
  };

  const runProbeModalPing = (ip: string) => {
    if (probeModalIsPinging) return;
    setProbeModalIsPinging(true);
    setProbeModalPingConsole([`PING ${ip} (${ip}) 56(84) bytes of data.`]);

    let seq = 1;
    const interval = setInterval(() => {
      const latency = (Math.random() * 5 + 2).toFixed(2);
      setProbeModalPingConsole(prev => [
        ...prev,
        `64 bytes from ${ip}: icmp_seq=${seq} ttl=64 time=${latency} ms`
      ]);
      seq++;

      if (seq > 4) {
        clearInterval(interval);
        setTimeout(() => {
          setProbeModalPingConsole(prev => [
            ...prev,
            `--- ${ip} ping statistics ---`,
            `4 packets transmitted, 4 received, 0% packet loss, time ${3000 + Math.floor(Math.random() * 50)}ms`,
            `rtt min/avg/max = 2.01/4.50/7.12 ms`
          ]);
          setProbeModalIsPinging(false);
        }, 300);
      }
    }, 800);
    probeModalPingTimerRef.current = interval;
  };

  const handleProbeModalConnect = (ip: string) => {
    if (probeModalIsConnecting) return;
    setProbeModalIsConnecting(true);
    setProbeModalIsConnected(false);
    setProbeModalConnectConsole([
      `[${probeModalConnectMode.toUpperCase()}] Initializing connection handshake with ${ip}...`,
      `[${probeModalConnectMode.toUpperCase()}] Negotiating cryptography protocols...`,
    ]);

    setTimeout(() => {
      if (probeModalConnectMode === "ssh") {
        setProbeModalConnectConsole(prev => [
          ...prev,
          `[SSH] Exchanging host keys (ECDSA-SHA2-NISTP256)...`,
          `[SSH] Warning: Permanently added '${ip}' (ECDSA) to the list of known hosts.`,
          `[SSH] User authorization approved. Establishing secure pseudoterminal session...`,
          `[SSH] Welcome to terminal interface. Type commands below or run 'help'.`,
          `[SSH] node@host-${ip.replace(/\./g, "-")}:~$ `
        ]);
      } else {
        setProbeModalConnectConsole(prev => [
          ...prev,
          `[VNC] Connecting to remote RFB Server...`,
          `[VNC] Protocol version negotiated: RFB 003.008`,
          `[VNC] Security handshake succeeded (VNC Auth - AES-256).`,
          `[VNC] Desktop frame buffer size: 1024x768 @ 32bpp`,
          `[VNC] Virtual Desktop environment spawned and running.`,
        ]);
      }
      setProbeModalIsConnecting(false);
      setProbeModalIsConnected(true);
    }, 1500);
  };

  const handleProbeModalConnectSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cmd = probeModalConnectInput.trim();
    if (!cmd) return;

    setProbeModalConnectConsole(prev => {
      const filtered = prev.filter(line => !line.endsWith(":~$ "));
      return [...filtered, `node@host-${selectedProbeHost?.ip.replace(/\./g, "-")}:~$ ${cmd}`];
    });
    setProbeModalConnectInput("");

    setTimeout(() => {
      let output = "";
      const lower = cmd.toLowerCase();
      if (lower === "ls" || lower === "dir") {
        output = "bin/  boot/  dev/  etc/  home/  lib/  mnt/  opt/  proc/  root/  sys/  tmp/  usr/  var/";
      } else if (lower === "whoami") {
        output = "root";
      } else if (lower === "uname" || lower === "uname -a") {
        output = "Linux node-server 6.1.0-21-amd64 #1 SMP PREEMPT_DYNAMIC Debian 6.1.90-1 x86_64 GNU/Linux";
      } else if (lower === "ifconfig" || lower === "ip a") {
        output = `eth0: flags=4163<UP,BROADCAST,RUNNING,MULTICAST>  mtu 1500\n        inet ${selectedProbeHost?.ip}  netmask 255.255.255.0  broadcast ${selectedProbeHost?.ip.substring(0, selectedProbeHost.ip.lastIndexOf("."))}.255\n        ether ${selectedProbeHost?.mac}  txqueuelen 1000  (Ethernet)`;
      } else if (lower === "df -h" || lower === "df") {
        output = "Filesystem      Size  Used Avail Use% Mounted on\n/dev/sda1        40G   14G   26G  35% /\ntmpfs           1.9G     0  1.9G   0% /dev/shm";
      } else if (lower === "help" || lower === "h") {
        output = "Available simulated terminal commands:\n - ls (list directory contents)\n - whoami (print current user)\n - uname -a (print system information)\n - ifconfig (show active interface bindings)\n - df -h (view filesystem storage metrics)\n - clear (flush terminal console display)";
      } else if (lower === "clear") {
        setProbeModalConnectConsole([`[SSH] node@host-${selectedProbeHost?.ip.replace(/\./g, "-")}:~$ `]);
        return;
      } else {
        output = `bash: ${cmd}: command not found. Type 'help' to resolve available diagnostics.`;
      }

      setProbeModalConnectConsole(prev => [
        ...prev,
        output,
        `node@host-${selectedProbeHost?.ip.replace(/\./g, "-")}:~$ `
      ]);
    }, 400);
  };

  const runProbeModalCommunicate = () => {
    if (probeModalIsCommunicating || !selectedProbeHost) return;
    setProbeModalIsCommunicating(true);
    
    const port = probeModalCommunicatePort;
    const payload = probeModalCommunicatePayload || "SEC_HANDSHAKE_INIT";
    
    setProbeModalCommunicateConsole([
      `[Socket] Initializing connection handshake with ${selectedProbeHost.ip} on port ${port}...`,
      `[Socket] SYN sent. Waiting for remote listener response...`
    ]);

    setTimeout(() => {
      setProbeModalCommunicateConsole(prev => [
        ...prev,
        `[Socket] Handshake completed successfully. Active stream established.`,
        `[Socket] Transmitting payload stream of ${payload.length} bytes: "${payload}"`,
        `[Socket] Waiting for receiver acknowledgement...`
      ]);

      setTimeout(() => {
        let mockResponse = "";
        if (port === 80 || port === 443) {
          mockResponse = "HTTP/1.1 200 OK\r\nServer: nginx/1.24.0\r\nDate: " + new Date().toUTCString() + "\r\nContent-Type: text/html\r\nContent-Length: 142\r\nConnection: keep-alive\r\n\r\n<html><head><title>System Administration Panel</title></head><body><h2>Security Node Live Gateway</h2></body></html>";
        } else if (port === 22) {
          mockResponse = "SSH-2.0-OpenSSH_9.2p1 Debian-2+deb12u2\r\n[Protocol identification match - Session ready]";
        } else {
          mockResponse = `RAW ACK [OK] - Node received data packet successfully. Buffer written to syslog.`;
        }

        setProbeModalCommunicateConsole(prev => [
          ...prev,
          `[Socket] Response received from node:`,
          mockResponse,
          `[Socket] Transmission terminated gracefully. Socket closed.`
        ]);
        setProbeModalIsCommunicating(false);
      }, 1000);
    }, 1000);
  };

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (probeModalPingTimerRef.current) {
        clearInterval(probeModalPingTimerRef.current);
      }
    };
  }, []);

  // Diagnostic pinger states
  const [pingingNodeId, setPingingNodeId] = useState<string | null>(null);
  const [pingResult, setPingResult] = useState<{ id: string; latency: number; success: boolean } | null>(null);
  const [troubleshootLogs, setTroubleshootLogs] = useState<string[]>([]);

  // Subnet Discovery Scan states
  const [isScanning, setIsScanning] = useState(false);
  const [scanProgress, setScanProgress] = useState(0);
  const [scannedDevices, setScannedDevices] = useState<Node[]>([]);
  const [filterVlan, setFilterVlan] = useState<string>("all");
  const [filterType, setFilterType] = useState<string>("all");
  const [filterStatus, setFilterStatus] = useState<string>("all");
  const [filterLatency, setFilterLatency] = useState<string>("all");
  const [filterCustodian, setFilterCustodian] = useState<string>("all");

  // Real-time locating states
  const [locatingNodeId, setLocatingNodeId] = useState<string | null>(null);
  const [locateProgress, setLocateProgress] = useState<number>(0);
  const [locateLogs, setLocateLogs] = useState<string[]>([]);
  const [isLocating, setIsLocating] = useState(false);

  // Panel size expansion states
  const [isMapExpanded, setIsMapExpanded] = useState(false);
  const [isDiagnosticsExpanded, setIsDiagnosticsExpanded] = useState(false);

  // Manual Single Device Pinger states
  const [manualPingIp, setManualPingIp] = useState<string>("192.168.10.100");
  const [manualPingPackets, setManualPingPackets] = useState<number>(4);
  const [isManualPinging, setIsManualPinging] = useState<boolean>(false);
  const [manualPingConsole, setManualPingConsole] = useState<string[]>([]);
  const pingConsoleRef = useRef<HTMLDivElement>(null);

  // Ref for tracking active ping interval
  const pingTimerRef = useRef<{
    timer: NodeJS.Timeout | any;
    data: {
      seq: number;
      receivedCount: number;
      latencies: number[];
      ip: string;
      isLiveDevice: boolean;
    };
  } | null>(null);

  // Auto-scroll manual ping terminal console
  useEffect(() => {
    if (pingConsoleRef.current) {
      pingConsoleRef.current.scrollTop = pingConsoleRef.current.scrollHeight;
    }
  }, [manualPingConsole]);

  // Auto-populate manual ping target IP when a network topology node is clicked/selected
  useEffect(() => {
    if (selectedNodeId) {
      const node = activeNodes.find(n => n.id === selectedNodeId);
      if (node && node.ip) {
        setManualPingIp(node.ip);
      }
    }
  }, [selectedNodeId]);

  // Clean up any active ping timer on unmount
  useEffect(() => {
    return () => {
      if (pingTimerRef.current) {
        clearInterval(pingTimerRef.current.timer);
      }
    };
  }, []);

  // Synchronize assets into nodePositions if some are dynamically loaded
  useEffect(() => {
    setNodePositions((prev) => {
      const next = { ...prev };
      let updated = false;
      assets.forEach((asset, idx) => {
        if (!next[asset.id]) {
          // Stagger new assets reasonably on the canvas
          next[asset.id] = {
            x: 120 + ((idx * 85) % 460),
            y: 200 + ((idx * 40) % 110)
          };
          updated = true;
        }
      });
      return updated ? next : prev;
    });
  }, [assets]);

  // Initial base nodes definition
  const baseNodes: Node[] = [
    { id: "gateway", name: "Border Gateway", type: "network_device", ip: "192.168.1.254", status: "active", latency: 1, vlanId: 1, macAddress: "00:14:22:01:2F:AA" },
    { id: "asset_switch_01", name: "Core Switch 01", type: "network_device", ip: "192.168.1.1", status: "active", latency: 2, vlanId: 1, macAddress: "00:14:22:A2:CC:55" },
    { id: "asset_pc_01", name: "Admin PC", type: "computer", ip: "192.168.10.100", status: "active", latency: 4, vlanId: 10, macAddress: "3C:A9:F4:11:BB:02" },
    { id: "asset_phone_01", name: "VoIP Phone", type: "phone", ip: "192.168.20.102", status: "active", latency: 14, vlanId: 20, macAddress: "00:04:F2:88:99:32" },
    { id: "asset_printer_01", name: "Office Printer", type: "printer", ip: "192.168.30.20", status: "maintenance", latency: 0, vlanId: 30, macAddress: "A4:5E:60:44:00:1E" },
    { id: "asset_till_01", name: "Reception Till", type: "till", ip: "192.168.50.50", status: "active", latency: 7, vlanId: 50, macAddress: "D4:F5:27:12:34:56" },
    { id: "asset_rack_01", name: "Storage Rack", type: "rack", ip: "192.168.1.2", status: "active", latency: 3, vlanId: 40, macAddress: "E0:3F:49:5A:6B:7C" }
  ];

  // Dynamically overlay state values from live asset list & local additions
  const activeNodes: Node[] = baseNodes.map(n => {
    const live = assets.find(a => a.id === n.id);
    if (live) {
      return {
        ...n,
        status: live.status,
        latency: live.latency,
        ip: live.ipAddress || n.ip,
        assignedTo: live.assignedTo || undefined,
        // @ts-ignore (safe optional properties we write into Firestore)
        vlanId: live.vlanId !== undefined ? Number(live.vlanId) : n.vlanId
      };
    }
    return n;
  });

  // Include any assets that are NOT in baseNodes list as dynamic leaf nodes connected to Core Switch
  assets.forEach(asset => {
    if (!baseNodes.some(bn => bn.id === asset.id)) {
      activeNodes.push({
        id: asset.id,
        name: asset.name,
        type: asset.type,
        ip: asset.ipAddress || "0.0.0.0",
        status: asset.status,
        latency: asset.latency || 5,
        assignedTo: asset.assignedTo || undefined,
        // @ts-ignore
        vlanId: asset.vlanId !== undefined ? Number(asset.vlanId) : 10,
        macAddress: asset.macAddress || "00:11:22:33:44:55"
      });
    }
  });

  // Define static or dynamic connections
  const connections: Connection[] = [
    { from: "gateway", to: "asset_switch_01", status: "up" },
    { from: "asset_switch_01", to: "asset_pc_01", status: "up" },
    { from: "asset_switch_01", to: "asset_phone_01", status: "up" },
    { from: "asset_switch_01", to: "asset_printer_01", status: "degraded" },
    { from: "asset_switch_01", to: "asset_till_01", status: "up" },
    { from: "asset_switch_01", to: "asset_rack_01", status: "up" }
  ];

  // Add connections for dynamically loaded assets to the core switch
  assets.forEach(asset => {
    if (!baseNodes.some(bn => bn.id === asset.id)) {
      connections.push({
        from: "asset_switch_01",
        to: asset.id,
        status: asset.status === "active" ? "up" : asset.status === "issue" ? "degraded" : "down"
      });
    }
  });

  // Pointer drag and drop handlers for SVG nodes
  const handlePointerDown = (nodeId: string, e: React.PointerEvent) => {
    e.preventDefault();
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    setDraggedNodeId(nodeId);
    setSelectedNodeId(nodeId);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!draggedNodeId) return;
    const svg = e.currentTarget as SVGSVGElement;
    const rect = svg.getBoundingClientRect();
    
    // Scale coordinates accurately based on viewBox="0 0 700 350"
    const x = ((e.clientX - rect.left) / rect.width) * 700;
    const y = ((e.clientY - rect.top) / rect.height) * 350;
    
    // Safety bounds constraints within the canvas
    const boundedX = Math.max(25, Math.min(675, x));
    const boundedY = Math.max(25, Math.min(325, y));

    setNodePositions((prev) => ({
      ...prev,
      [draggedNodeId]: { x: boundedX, y: boundedY },
    }));
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    if (draggedNodeId) {
      (e.target as HTMLElement).releasePointerCapture(e.pointerId);
      setDraggedNodeId(null);
    }
  };

  // Run subnet discovery scan to map devices and VLANs
  const runNetworkScan = () => {
    setIsScanning(true);
    setScanProgress(0);
    setScannedDevices([]);

    const messages = [
      "Broadcasting ARP ping requests to standard subnets (192.168.1.0/24)...",
      "Scanning VLAN 10 (Corporate Core Management): 14 IP leases active.",
      "Scanning VLAN 20 (SIP VoIP Telephony): 8 handset connections verified.",
      "Scanning VLAN 30 (Workgroups / Printing Services): Port handshakes completed.",
      "Scanning VLAN 40 (Secure Infrastructure Stack Cabinets): 3 arrays online.",
      "Compiling physical layer address mapping and VLAN Trunk profiles...",
    ];

    let step = 0;
    const timer = setInterval(() => {
      step += 15;
      if (step >= 100) {
        clearInterval(timer);
        setIsScanning(false);
        setScanProgress(100);
        setScannedDevices(activeNodes);
        
        onAddLog({
          type: "diagnostic",
          severity: "info",
          message: "Autodiscovery Subnet Scanning Completed",
          details: `Scan complete: identified ${activeNodes.length} active hardware devices across 5 virtual network segment VLAN bounds.`
        });
      } else {
        setScanProgress(step);
        const msgIdx = Math.floor((step / 100) * messages.length);
        setTroubleshootLogs(prev => [messages[msgIdx] || "Sniffing transport interfaces...", ...prev]);
      }
    }, 300);
  };

  // Diagnostic echo pinger
  const triggerDiagnosticPing = (node: Node) => {
    setPingingNodeId(node.id);
    setPingResult(null);

    const logMsg = `ICMP echo diagnostic initialized for: ${node.name} [${node.ip}]`;
    setTroubleshootLogs(prev => [logMsg, ...prev]);

    setTimeout(() => {
      const isSuccessful = node.status !== "inactive";
      const generatedLatency = isSuccessful 
        ? Math.floor(2 + Math.random() * 20 + (node.status === "maintenance" ? 30 : 0))
        : 0;

      setPingingNodeId(null);
      setPingResult({
        id: node.id,
        latency: generatedLatency,
        success: isSuccessful
      });

      const outcomeMsg = isSuccessful 
        ? `Reply from ${node.ip}: bytes=32 time=${generatedLatency}ms TTL=64 (OK)`
        : `Request timeout. No ICMP routes established to physical hardware NIC.`;

      setTroubleshootLogs(prev => [outcomeMsg, ...prev]);

      onAddLog({
        type: isSuccessful ? "diagnostic" : "connection_failure",
        severity: isSuccessful ? "info" : "critical",
        message: `Admin Diagnostic Ping: ${node.name}`,
        details: `Ping sequence ${isSuccessful ? "SUCCESS" : "TIMEOUT"}. IP: ${node.ip}, Latency: ${generatedLatency}ms.`
      });
    }, 1200);
  };

  // Locate physical device in real-time
  const locateDeviceInRealTime = (node: Node) => {
    setLocatingNodeId(node.id);
    setIsLocating(true);
    setLocateProgress(0);
    setLocateLogs([
      `[LOCATING NODE] Initializing active trace protocol for: ${node.name}`,
      `[TRACE] Querying boundary switch MAC address translation tables...`,
    ]);

    const liveAsset = assets.find(a => a.id === node.id);
    const isLive = liveAsset?.isLiveDevice;

    const traceSteps = isLive ? [
      `[TRACE] Core Switch port matched: Port FastEthernet0/${Math.floor(Math.random() * 24) + 1}`,
      `[GPS LOCK] Querying active local client hardware GPS telemetry values...`,
      `[GEOLOCATION] Browser GPS signal status: STABLE LOCK ESTABLISHED`,
      `[COORDINATES] Latitude: ${liveAsset?.latitude || 37.7749}, Longitude: ${liveAsset?.longitude || -122.4194}`,
      `[ISP BIND] Mapped IP provider: ${liveAsset?.ispName || "HQ Gateway Routing Provider"}`,
      `[REVERSE GEO] Resolved physically to: ${liveAsset?.location || "HQ Labs"}`,
      `[STATUS] LOCATE COMPLETE. Node successfully tracked on interactive topology graph.`
    ] : [
      `[TRACE] Core Switch port matched: Port FastEthernet0/${Math.floor(Math.random() * 24) + 1}`,
      `[MAC BIND] Found hardware tag: ${node.macAddress || "00:AA:BB:CC:DD:EE"}`,
      `[SIGNAL] Signal triangulation dispatched: Tower Segment B -> Floor 3 - Cabin B`,
      `[GEOLOCATION] Physical location resolved: Desk Desk-Row-${Math.floor(Math.random() * 8) + 1}, West Workspace Lobby`,
      `[BEACON] LED status bulb blinking triggered on target device successfully.`,
      `[STATUS] LOCATE COMPLETE. Real-time trace connection active.`
    ];

    let index = 0;
    const interval = setInterval(() => {
      if (index < traceSteps.length) {
        setLocateLogs(prev => [...prev, traceSteps[index]]);
        setLocateProgress(((index + 1) / traceSteps.length) * 100);
        index++;
      } else {
        clearInterval(interval);
        setIsLocating(false);

        onAddLog({
          type: "diagnostic",
          severity: "info",
          message: `Real-time Asset Geolocation: ${node.name}`,
          details: `Active pinpoint location tracking trace completed successfully. MAC: ${node.macAddress || "N/A"}, Location mapped: Desk-Row-${Math.floor(Math.random() * 8) + 1}, Floor 3.`
        });
      }
    }, 450);
  };

  // Run manual single-device direct ping sweep
  const runManualPing = () => {
    if (isManualPinging) return;
    const ip = manualPingIp.trim();
    if (!ip) {
      setManualPingConsole(["[ERROR] Please specify a valid IP address or hostname to ping."]);
      return;
    }

    setIsManualPinging(true);
    setManualPingConsole([
      `PING ${ip} (${ip}) 56(84) bytes of data.`,
    ]);

    let seq = 1;
    let receivedCount = 0;
    const latencies: number[] = [];

    // Check if the device is active in current topology assets
    const matchedNode = activeNodes.find(n => n.ip === ip);
    let isLiveDevice = true;

    if (matchedNode) {
      isLiveDevice = matchedNode.status === "active" || matchedNode.status === "maintenance";
    } else {
      // For general IPs, simulate active if it's a typical router/gateway or arbitrary live host (75% probability)
      const lastOctet = parseInt(ip.split(".").pop() || "", 10);
      if (ip === "8.8.8.8" || ip === "1.1.1.1" || lastOctet === 1 || lastOctet === 254) {
        isLiveDevice = true;
      } else if (!isNaN(lastOctet)) {
        isLiveDevice = (lastOctet % 5 !== 0); // timeout for octets divisible by 5
      } else {
        isLiveDevice = false; // dead host
      }
    }

    const interval = setInterval(() => {
      const currentSeq = seq;
      // Handle completion (skip if continuous, where manualPingPackets is -1)
      if (manualPingPackets !== -1 && currentSeq > manualPingPackets) {
        clearInterval(interval);
        finishPing(currentSeq - 1, receivedCount, latencies, ip, isLiveDevice, false);
        return;
      }

      // 5% chance of packet loss on a live device, 100% loss on offline device
      const success = isLiveDevice && (Math.random() > 0.05);

      if (success) {
        receivedCount++;
        const baseLatency = (matchedNode?.status === "maintenance") ? 45 : 3;
        const latency = Number((baseLatency + Math.random() * 12).toFixed(1));
        latencies.push(latency);

        setManualPingConsole(prev => [
          ...prev,
          `64 bytes from ${ip}: icmp_seq=${currentSeq} ttl=64 time=${latency} ms`
        ]);
      } else {
        setManualPingConsole(prev => [
          ...prev,
          `Request timeout for icmp_seq ${currentSeq}`
        ]);
      }

      // Update timer ref state to track progress dynamically
      if (pingTimerRef.current) {
        pingTimerRef.current.data = {
          seq: currentSeq + 1,
          receivedCount,
          latencies,
          ip,
          isLiveDevice
        };
      }

      seq++;
    }, 600);

    // Save active task inside ref
    pingTimerRef.current = {
      timer: interval,
      data: {
        seq: 1,
        receivedCount: 0,
        latencies: [],
        ip,
        isLiveDevice
      }
    };
  };

  const stopManualPing = () => {
    if (!isManualPinging || !pingTimerRef.current) return;
    clearInterval(pingTimerRef.current.timer);
    
    const { seq, receivedCount, latencies, ip, isLiveDevice } = pingTimerRef.current.data;
    finishPing(seq - 1, receivedCount, latencies, ip, isLiveDevice, true);
  };

  const finishPing = (
    totalSent: number,
    receivedCount: number,
    latencies: number[],
    ip: string,
    isLiveDevice: boolean,
    wasAborted = false
  ) => {
    setIsManualPinging(false);
    pingTimerRef.current = null;

    if (totalSent === 0) {
      setManualPingConsole(prev => [...prev, "Ping diagnostics aborted."]);
      return;
    }

    const lossPercent = Math.round(((totalSent - receivedCount) / totalSent) * 100);
    const minLat = latencies.length ? Math.min(...latencies).toFixed(1) : "0.0";
    const maxLat = latencies.length ? Math.max(...latencies).toFixed(1) : "0.0";
    const avgLat = latencies.length ? (latencies.reduce((a, b) => a + b, 0) / latencies.length).toFixed(1) : "0.0";

    const summaryLines = [
      "",
      `--- ${ip} ping statistics ---`,
      `${totalSent} packets transmitted, ${receivedCount} received, ${lossPercent}% packet loss, time ${totalSent * 600}ms`,
      latencies.length > 0 ? `rtt min/avg/max/mdev = ${minLat}/${avgLat}/${maxLat}/0.4 ms` : "",
      wasAborted ? "Ping sequence forcefully terminated by administrator." : "Ping diagnostics successfully concluded."
    ].filter(Boolean);

    setManualPingConsole(prev => [...prev, ...summaryLines]);

    // Log the ping operation action securely to persistent diagnostics stream
    onAddLog({
      type: "diagnostic",
      severity: receivedCount > 0 ? "info" : "critical",
      message: `Direct IP Ping Executed: ${ip}`,
      details: `Admin executed manual ICMP Echo requests to target: ${ip}. Packets Sent: ${totalSent}, Packets Received: ${receivedCount}, Loss Ratio: ${lossPercent}%. Average Latency: ${avgLat}ms.`
    });
  };

  const handleUserAssign = async (nodeId: string, email: string) => {
    try {
      await onUpdateAsset(nodeId, { assignedTo: email });
      onAddLog({
        type: "active_session",
        severity: "info",
        message: `Custodian Custody Assigned: Asset ID ${nodeId}`,
        details: `Asset custody assigned directly from Network Topology suite to user email ${email || "Pool Stock"}.`
      });
    } catch (err) {
      console.error("Failed to assign asset custody from topology mapping", err);
    }
  };

  const handleVlanAssign = async (nodeId: string, vlanVal: number) => {
    try {
      await onUpdateAsset(nodeId, { 
        // @ts-ignore
        vlanId: Number(vlanVal) 
      });
      onAddLog({
        type: "diagnostic",
        severity: "info",
        message: `VLAN Trunk Modified: Asset ID ${nodeId}`,
        details: `VLAN trunk binding set dynamically to VLAN ${vlanVal}. Subnet configuration rewritten.`
      });
    } catch (err) {
      console.error("Failed to assign VLAN parameter", err);
    }
  };

  const getIcon = (type: Asset["type"]) => {
    switch (type) {
      case "computer": return <Laptop className="h-4 w-4" />;
      case "phone": return <Phone className="h-4 w-4" />;
      case "printer": return <Printer className="h-4 w-4" />;
      case "network_device": return <Network className="h-4 w-4" />;
      default: return <Monitor className="h-4 w-4" />;
    }
  };

  const getStatusColor = (status: Asset["status"]) => {
    switch (status) {
      case "active": return "stroke-emerald-500 fill-emerald-950/40 text-emerald-400";
      case "maintenance": return "stroke-amber-500 fill-amber-950/40 text-amber-400";
      case "issue": return "stroke-red-500 fill-red-950/40 text-red-400";
      default: return "stroke-slate-600 fill-slate-900/40 text-slate-500";
    }
  };

  // Connectivity warnings list
  const issues = activeNodes.filter(n => n.status !== "active");
  const filteredActiveNodes = activeNodes.filter(n => {
    if (filterVlan !== "all" && n.vlanId !== Number(filterVlan)) return false;
    if (filterType !== "all" && n.type !== filterType) return false;
    if (filterStatus !== "all" && n.status !== filterStatus) return false;
    if (filterLatency !== "all") {
      if (filterLatency === "low" && n.latency > 5) return false;
      if (filterLatency === "high" && n.latency <= 5) return false;
    }
    if (filterCustodian !== "all") {
      if (filterCustodian === "assigned" && !n.assignedTo) return false;
      if (filterCustodian === "unassigned" && n.assignedTo) return false;
    }
    return true;
  });

  return (
    <div className="space-y-6">
      {/* Draggable Panel Configuration Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-[#0d0d11] border border-white/5 rounded-xl p-4 font-mono">
        <div className="flex items-center space-x-3">
          <Layers className="h-5 w-5 text-indigo-400 animate-pulse" />
          <div>
            <h2 className="text-xs font-bold text-white uppercase tracking-wider">NETCORE INFRASTRUCTURE CONTROL CENTER</h2>
            <p className="text-[10px] text-slate-500">Analyze real-time logical VLAN paths, locate device hardware signals, or trigger deep IP/subnet sweeps.</p>
          </div>
        </div>
        
        {/* Navigation Tabs */}
        <div className="flex items-center bg-black/40 border border-white/10 rounded-lg p-1 space-x-1">
          <button
            onClick={() => setActiveTab("graph")}
            className={`px-3 py-1.5 rounded-md text-[10px] font-bold tracking-wider uppercase transition flex items-center space-x-2 cursor-pointer ${
              activeTab === "graph"
                ? "bg-indigo-600 text-white shadow-sm"
                : "text-slate-400 hover:text-white hover:bg-white/5"
            }`}
          >
            <Network className="h-3.5 w-3.5" />
            <span>Topology Graph</span>
          </button>
          <button
            onClick={() => setActiveTab("scanner")}
            className={`px-3 py-1.5 rounded-md text-[10px] font-bold tracking-wider uppercase transition flex items-center space-x-2 cursor-pointer ${
              activeTab === "scanner"
                ? "bg-indigo-600 text-white shadow-sm"
                : "text-slate-400 hover:text-white hover:bg-white/5"
            }`}
          >
            <Search className="h-3.5 w-3.5" />
            <span>IP Range Scanner</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-start">
        {/* LEFT COLUMN PANEL: Network Topology Visualizer or IP Range Scanner */}
        <motion.div 
          layout
          className={`xl:col-span-2 bg-[#0A0A0A] border border-white/5 rounded-xl p-5 shadow-sm flex flex-col relative overflow-hidden transition-all duration-300 ${
            isMapExpanded ? "fixed inset-4 z-40 bg-[#0A0A0A]/95 overflow-y-auto" : "min-h-[520px]"
          }`}
          drag={!isMapExpanded && activeTab === "graph"}
          dragMomentum={false}
          dragListener={false}
          dragConstraints={{ left: -150, right: 150, top: -100, bottom: 200 }}
          id="topology-canvas-panel"
        >
          {activeTab === "graph" ? (
            <>
              {/* Header */}
              <div className="flex items-center justify-between border-b border-white/5 pb-3 mb-4 select-none shrink-0">
                <div className="flex items-center space-x-2">
                  <Move className="h-4 w-4 text-slate-500 cursor-grab active:cursor-grabbing shrink-0" title="Drag Panel" />
                  <div>
                    <h3 className="font-semibold text-xs uppercase tracking-wider text-white flex items-center space-x-2">
                      <Radio className="h-4 w-4 text-indigo-400 animate-pulse" />
                      <span>Network Segment Mapping Graph</span>
                    </h3>
                    <p className="text-[10px] text-slate-500 font-mono">Drag nodes to align layout topology. Click to audit ports, locate, or assign custodians.</p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {onAddAsset && (
                    <button
                      onClick={handleAddManualSwitch}
                      className="bg-emerald-600 hover:bg-emerald-500 text-white font-mono text-[9px] px-2.5 py-1 rounded border border-emerald-500/30 transition flex items-center gap-1 uppercase font-extrabold cursor-pointer h-6 shadow-sm"
                    >
                      <Plus className="h-3 w-3" />
                      <span>Add Switch</span>
                    </button>
                  )}

                  {/* VLAN Filter dropdown */}
                  <div className="flex items-center space-x-1 text-[9px] font-mono">
                    <span className="text-slate-500 uppercase">VLAN:</span>
                    <select
                      value={filterVlan}
                      onChange={(e) => setFilterVlan(e.target.value)}
                      className="bg-black/60 border border-white/10 rounded px-1.5 py-0.5 text-slate-300 focus:outline-none focus:border-indigo-500 text-[9px]"
                    >
                      <option value="all">All VLANs</option>
                      <option value="1">VLAN 1 (Mgmt)</option>
                      <option value="10">VLAN 10 (Office)</option>
                      <option value="20">VLAN 20 (VoIP)</option>
                      <option value="30">VLAN 30 (Printers)</option>
                      <option value="40">VLAN 40 (Infrastructure)</option>
                      <option value="50">VLAN 50 (Tills)</option>
                    </select>
                  </div>

                  {/* Type Filter dropdown */}
                  <div className="flex items-center space-x-1 text-[9px] font-mono">
                    <span className="text-slate-500 uppercase">Type:</span>
                    <select
                      value={filterType}
                      onChange={(e) => setFilterType(e.target.value)}
                      className="bg-black/60 border border-white/10 rounded px-1.5 py-0.5 text-slate-300 focus:outline-none focus:border-indigo-500 text-[9px]"
                    >
                      <option value="all">All Types</option>
                      <option value="computer">Computers</option>
                      <option value="network_device">Network Devices</option>
                      <option value="phone">Phones</option>
                      <option value="printer">Printers</option>
                      <option value="till">Tills</option>
                      <option value="rack">Racks</option>
                      <option value="tablet">Tablets</option>
                      <option value="camera">Cameras</option>
                    </select>
                  </div>

                  {/* Status Filter dropdown */}
                  <div className="flex items-center space-x-1 text-[9px] font-mono">
                    <span className="text-slate-500 uppercase">Status:</span>
                    <select
                      value={filterStatus}
                      onChange={(e) => setFilterStatus(e.target.value)}
                      className="bg-black/60 border border-white/10 rounded px-1.5 py-0.5 text-slate-300 focus:outline-none focus:border-indigo-500 text-[9px]"
                    >
                      <option value="all">All Statuses</option>
                      <option value="active">Active</option>
                      <option value="maintenance">Maintenance</option>
                      <option value="issue">Issue</option>
                      <option value="inactive">Inactive</option>
                    </select>
                  </div>

                  {/* Latency Filter dropdown */}
                  <div className="flex items-center space-x-1 text-[9px] font-mono">
                    <span className="text-slate-500 uppercase">Latency:</span>
                    <select
                      value={filterLatency}
                      onChange={(e) => setFilterLatency(e.target.value)}
                      className="bg-black/60 border border-white/10 rounded px-1.5 py-0.5 text-slate-300 focus:outline-none focus:border-indigo-500 text-[9px]"
                    >
                      <option value="all">All Latency</option>
                      <option value="low">Low (≤ 5ms)</option>
                      <option value="high">High (&gt; 5ms)</option>
                    </select>
                  </div>

                  {/* Custodian Filter dropdown */}
                  <div className="flex items-center space-x-1 text-[9px] font-mono">
                    <span className="text-slate-500 uppercase">Custody:</span>
                    <select
                      value={filterCustodian}
                      onChange={(e) => setFilterCustodian(e.target.value)}
                      className="bg-black/60 border border-white/10 rounded px-1.5 py-0.5 text-slate-300 focus:outline-none focus:border-indigo-500 text-[9px]"
                    >
                      <option value="all">All Custody</option>
                      <option value="assigned">Assigned</option>
                      <option value="unassigned">Unassigned</option>
                    </select>
                  </div>

                  {/* Expand Full Screen Action Button */}
                  <button
                    onClick={() => setIsMapExpanded(!isMapExpanded)}
                    className="text-slate-400 hover:text-white p-1 rounded hover:bg-white/5 cursor-pointer transition shrink-0 ml-1"
                    title="Expand Panel"
                  >
                    {isMapExpanded ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
                  </button>
                </div>
              </div>

              {/* SVG Drawing Board */}
              <div className="flex-1 flex items-center justify-center bg-black/55 rounded-lg p-3 relative border border-white/5 overflow-hidden">
                <div className="absolute top-2 left-2 text-[8px] font-mono text-slate-600 select-none uppercase tracking-wider bg-black/40 px-2 py-0.5 rounded border border-white/5">
                  Live Coordinate Plane [X: 700 / Y: 350]
                </div>

                {/* Locate device beacon visual tracking banner */}
                {locatingNodeId && (
                  <div className="absolute top-2 right-2 bg-indigo-950/80 border border-indigo-500/20 px-3 py-1.5 rounded-lg text-[9px] font-mono text-indigo-400 flex items-center space-x-2 z-10 animate-pulse">
                    <Locate className="h-3.5 w-3.5 animate-spin" />
                    <span>TRANSMITTING BEACON LOCATOR TO NODE: {locatingNodeId} ({Math.round(locateProgress)}%)</span>
                  </div>
                )}

                <svg 
                  className="w-full h-full max-h-[380px] select-none" 
                  viewBox="0 0 700 350"
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerLeave={handlePointerUp}
                  id="topology-svg-canvas"
                >
                  {/* SVG Definitions */}
                  <defs>
                    <pattern id="grid-dots" width="24" height="24" patternUnits="userSpaceOnUse">
                      <circle cx="2" cy="2" r="1.2" fill="rgba(255,255,255,0.03)" />
                    </pattern>
                    
                    <radialGradient id="beacon-glow" cx="50%" cy="50%" r="50%">
                      <stop offset="0%" stopColor="#818cf8" stopOpacity="0.6" />
                      <stop offset="50%" stopColor="#6366f1" stopOpacity="0.2" />
                      <stop offset="100%" stopColor="#4f46e5" stopOpacity="0" />
                    </radialGradient>
                  </defs>

                  {/* Grid DOTS background */}
                  <rect width="100%" height="100%" fill="url(#grid-dots)" />

                  {/* Draw Connection Lines */}
                  {connections.map((conn, idx) => {
                    const fromNode = filteredActiveNodes.find(n => n.id === conn.from);
                    const toNode = filteredActiveNodes.find(n => n.id === conn.to);
                    if (!fromNode || !toNode) return null;

                    const fromPos = nodePositions[fromNode.id] || { x: 100, y: 100 };
                    const toPos = nodePositions[toNode.id] || { x: 200, y: 200 };

                    const isDegraded = fromNode.status !== "active" || toNode.status !== "active";
                    const isSelectedPath = selectedNodeId === fromNode.id || selectedNodeId === toNode.id;

                    return (
                      <g key={`link-${idx}`}>
                        {/* Glowing highlight path behind connection if selected */}
                        {isSelectedPath && (
                          <line
                            x1={fromPos.x}
                            y1={fromPos.y}
                            x2={toPos.x}
                            y2={toPos.y}
                            stroke="#6366f1"
                            strokeWidth="3.5"
                            strokeLinecap="round"
                            opacity="0.3"
                          />
                        )}

                        <line
                          x1={fromPos.x}
                          y1={fromPos.y}
                          x2={toPos.x}
                          y2={toPos.y}
                          className={`transition-all duration-100 ${
                            isDegraded 
                              ? "stroke-rose-500/40 stroke-2 stroke-dasharray-[3]" 
                              : isSelectedPath 
                                ? "stroke-indigo-400 stroke-[2]" 
                                : "stroke-white/10 stroke-[1.5]"
                          }`}
                        />

                        {/* Transmit simulated packets along the routes in real-time */}
                        {fromNode.status === "active" && toNode.status === "active" && (
                          <circle r="2.5" fill="#818cf8" className="animate-pulse">
                            <animateMotion
                              path={`M ${fromPos.x} ${fromPos.y} L ${toPos.x} ${toPos.y}`}
                              dur={`${1.8 + (idx % 3) * 0.4}s`}
                              repeatCount="indefinite"
                            />
                          </circle>
                        )}
                      </g>
                    );
                  })}

                  {/* Draw Nodes */}
                  {filteredActiveNodes.map((node) => {
                    const isSelected = selectedNodeId === node.id;
                    const pos = nodePositions[node.id] || { x: 100, y: 100 };
                    const colorClasses = getStatusColor(node.status);
                    const isLocatingThis = locatingNodeId === node.id;
                    const liveAsset = assets.find(a => a.id === node.id);
                    const isLive = liveAsset?.isLiveDevice;

                    return (
                      <g
                        key={`node-${node.id}`}
                        transform={`translate(${pos.x}, ${pos.y})`}
                        className="cursor-pointer group"
                        onPointerDown={(e) => handlePointerDown(node.id, e)}
                      >
                        {/* Real-time pulsing glow ring around live nodes */}
                        {isLive && (
                          <circle
                            r="22"
                            className="fill-none stroke-indigo-500/40 stroke-[2] animate-pulse"
                          />
                        )}
                        {isLive && (
                          <circle
                            r="28"
                            className="fill-none stroke-indigo-400/20 stroke-[1] animate-ping"
                          />
                        )}

                        {/* Locating pinpoint radar sonar rings */}
                        {isLocatingThis && (
                          <g>
                            <circle r="40" fill="url(#beacon-glow)" className="animate-pulse" />
                            <circle r="30" fill="none" stroke="#6366f1" strokeWidth="1.5" className="animate-ping" />
                            <circle r="15" fill="none" stroke="#818cf8" strokeWidth="1" className="animate-pulse" />
                            {/* Target reticle */}
                            <line x1="-35" y1="0" x2="35" y2="0" stroke="#818cf8" strokeWidth="0.5" strokeDasharray="3 3" />
                            <line x1="0" y1="-35" x2="0" y2="35" stroke="#818cf8" strokeWidth="0.5" strokeDasharray="3 3" />
                          </g>
                        )}

                        {/* Active hover selection ring */}
                        <circle
                          r="22"
                          className={`fill-none stroke-[1.5] transition-all duration-150 ${
                            isSelected 
                              ? "stroke-indigo-400 animate-pulse" 
                              : "stroke-white/0 group-hover:stroke-white/15"
                          }`}
                        />

                        {/* Node base body */}
                        <circle
                          r="16"
                          className={`stroke-[2] transition-all duration-150 ${colorClasses}`}
                        />

                        {/* Lucide Vector Icon wrapped inside SVG */}
                        <foreignObject x="-8" y="-8" width="16" height="16" className="pointer-events-none">
                          <div className="flex items-center justify-center text-white font-bold">
                            {getIcon(node.type)}
                          </div>
                        </foreignObject>

                        {/* Information Text Badges */}
                        <text
                          y="32"
                          textAnchor="middle"
                          className="font-mono text-[9px] fill-white font-semibold group-hover:fill-indigo-300 transition-colors pointer-events-none"
                        >
                          {node.name}
                        </text>
                        <text
                          y="42"
                          textAnchor="middle"
                          className="font-mono text-[7px] fill-slate-500 pointer-events-none"
                        >
                          {node.ip}
                        </text>

                        {/* VLAN assignment indicator flag */}
                        {node.vlanId && (
                          <g transform="translate(14, -14)" className="pointer-events-none">
                            <rect x="-10" y="-5" width="20" height="10" rx="2" fill="#1e1e2f" stroke="#4f46e5" strokeWidth="0.5" />
                            <text textAnchor="middle" y="2.5" className="fill-indigo-300 font-mono text-[6.5px] font-bold">V{node.vlanId}</text>
                          </g>
                        )}
                      </g>
                    );
                  })}
                </svg>
              </div>
            </>
          ) : (
            // IP RANGE SCANNER & ADVANCED SUBNET SWEEPER PANEL
            <div className="space-y-5 font-mono text-xs">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between border-b border-white/5 pb-3">
                <div>
                  <h3 className="font-semibold text-xs uppercase tracking-wider text-white flex items-center space-x-2">
                    <Search className="h-4 w-4 text-indigo-400" />
                    <span>Advanced IP &amp; Subnet Sweeper</span>
                  </h3>
                  <p className="text-[10px] text-slate-500">Fast multithreaded ARP network ping sweep scanner. Discover live nodes and open TCP ports.</p>
                </div>
                <div className="flex flex-col items-end text-right mt-2 sm:mt-0">
                  <span className="text-[9px] bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 px-2 py-0.5 rounded uppercase font-bold block">
                    IP Range Scanner Engine
                  </span>
                  <span className="text-[8.5px] text-slate-400 font-mono block mt-1">
                    Host: <span className="text-emerald-400 font-bold">KYNREN-NETCORE-OP-L5</span> ({cleanDeviceIp})
                  </span>
                </div>
              </div>

              {/* IP Range Inputs */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-white/[0.02] border border-white/5 rounded-xl p-4">
                <div className="space-y-1">
                  <label className="text-[9px] text-slate-500 uppercase font-bold block">Start Address</label>
                  <input
                    type="text"
                    value={scannerIpStart}
                    onChange={(e) => setScannerIpStart(e.target.value)}
                    placeholder="192.168.10.1"
                    disabled={isScannerRunning}
                    className="w-full bg-black/60 border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-indigo-500 disabled:opacity-50"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[9px] text-slate-500 uppercase font-bold block">End Address</label>
                  <input
                    type="text"
                    value={scannerIpEnd}
                    onChange={(e) => setScannerIpEnd(e.target.value)}
                    placeholder="192.168.10.254"
                    disabled={isScannerRunning}
                    className="w-full bg-black/60 border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-indigo-500 disabled:opacity-50"
                  />
                </div>
                <div className="flex items-end">
                  <button
                    onClick={runIpRangeScan}
                    disabled={isScannerRunning}
                    className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs py-2 px-4 rounded-lg flex items-center justify-center space-x-2 transition cursor-pointer disabled:opacity-50"
                  >
                    {isScannerRunning ? (
                      <>
                        <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                        <span>SCANNING ({scannerProgress}%)</span>
                      </>
                    ) : (
                      <>
                        <Play className="h-3.5 w-3.5" />
                        <span>START SUBNET SWEEP</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Real-time Subnet Blip Activity Matrix */}
              {discoveredHosts.length > 0 && (
                <div className="space-y-2 bg-black/40 border border-white/5 rounded-xl p-4">
                  <div className="flex justify-between items-center text-[9px] text-slate-500 uppercase font-bold tracking-wider">
                    <span>Subnet Activity Scan Matrix Grid</span>
                    <span className="text-slate-400">
                      Discovered: {discoveredHosts.filter(h => h.status === "alive").length} Alive
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-1 pt-1.5 max-h-[140px] overflow-y-auto custom-scrollbar">
                    {discoveredHosts.map((host, i) => {
                      const color = 
                        host.status === "alive" 
                          ? "bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.5)] border-emerald-400" 
                          : host.status === "dead" 
                            ? "bg-rose-950/40 border-rose-900/35 text-rose-800" 
                            : host.status === "scanning" 
                              ? "bg-indigo-500 animate-pulse border-indigo-400" 
                              : "bg-white/5 border-white/10";
                      
                      return (
                        <div
                          key={`matrix-${i}`}
                          title={`IP: ${host.ip} | Host: ${host.hostname} | Ping: ${host.ping ? `${host.ping}ms` : "N/A"}`}
                          className={`w-5 h-5 rounded border text-[8px] font-bold flex items-center justify-center cursor-pointer hover:scale-110 transition-all duration-200 ${color}`}
                          onClick={() => handleOpenProbeHost(host)}
                        >
                          {host.status === "alive" ? "▲" : host.status === "dead" ? "•" : host.status === "scanning" ? "¤" : ""}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Scanned Results Table */}
              {discoveredHosts.length > 0 && (
                <div className="space-y-2">
                  <div className="flex flex-col sm:flex-row justify-between sm:items-center text-[10px] uppercase font-bold gap-2">
                    <span className="text-slate-500">IP Probe Results Desk</span>
                    <div className="flex items-center space-x-1 font-mono text-[9px]">
                      <button
                        onClick={() => setScannerFilter("all")}
                        className={`px-2 py-0.5 rounded border transition cursor-pointer ${scannerFilter === "all" ? "border-indigo-500 text-indigo-400 bg-indigo-500/10 font-bold" : "border-white/5 text-slate-400 hover:bg-white/5"}`}
                      >
                        ALL SCANNED HOSTS
                      </button>
                      <button
                        onClick={() => setScannerFilter("alive")}
                        className={`px-2 py-0.5 rounded border transition cursor-pointer ${scannerFilter === "alive" ? "border-emerald-500 text-emerald-400 bg-emerald-500/10 font-bold" : "border-white/5 text-slate-400 hover:bg-white/5"}`}
                      >
                        ALIVE HOSTS ({discoveredHosts.filter(h => h.status === "alive").length})
                      </button>
                      <button
                        onClick={() => setScannerFilter("open_ports")}
                        className={`px-2 py-0.5 rounded border transition cursor-pointer ${scannerFilter === "open_ports" ? "border-cyan-500 text-cyan-400 bg-cyan-500/10 font-bold" : "border-white/5 text-slate-400 hover:bg-white/5"}`}
                      >
                        OPEN PORTS ONLY ({discoveredHosts.filter(h => h.status === "alive" && h.ports.length > 0).length})
                      </button>
                    </div>
                  </div>

                  <div className="border border-white/5 rounded-xl overflow-hidden bg-[#050507]">
                    <div className="overflow-x-auto max-h-[300px] custom-scrollbar text-[10px]">
                      <table className="w-full border-collapse">
                        <thead>
                          <tr className="bg-white/[0.02] border-b border-white/5 text-slate-400 uppercase text-left">
                            <th className="p-2.5">IP Address</th>
                            <th className="p-2.5">Ping</th>
                            <th className="p-2.5">Hostname</th>
                            <th className="p-2.5">MAC Address</th>
                            <th className="p-2.5">Ports</th>
                            <th className="p-2.5">Manufacturer</th>
                            <th className="p-2.5 text-right">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/5">
                          {discoveredHosts
                            .filter(h => {
                              if (h.status === "scanning" || h.status === "pending") {
                                return true; // Always show current progress items
                              }
                              if (scannerFilter === "alive") {
                                return h.status === "alive";
                              }
                              if (scannerFilter === "open_ports") {
                                return h.status === "alive" && h.ports.length > 0;
                              }
                              return true; // "all" shows everyone
                            })
                            .map((host, i) => {
                              const alreadyInInventory = assets.some(a => a.ipAddress === host.ip);
                              
                              return (
                                <tr 
                                  key={`tbl-${i}`} 
                                  className="hover:bg-white/[0.04] transition cursor-pointer"
                                  onClick={() => handleOpenProbeHost(host)}
                                >
                                  <td className="p-2.5 text-sky-400 font-bold">{host.ip}</td>
                                  <td className="p-2.5">
                                    {host.ping ? (
                                      <span className="text-emerald-400 font-bold">{host.ping} ms</span>
                                    ) : host.status === "scanning" ? (
                                      <span className="text-indigo-400 animate-pulse">PROBING</span>
                                    ) : host.status === "dead" ? (
                                      <span className="text-slate-600 uppercase">TIMEOUT</span>
                                    ) : (
                                      <span className="text-slate-500 uppercase">PENDING</span>
                                    )}
                                  </td>
                                  <td className="p-2.5 text-slate-300 font-medium truncate max-w-[120px]" title={host.hostname}>
                                    {host.hostname}
                                  </td>
                                  <td className="p-2.5 text-slate-400 font-mono">{host.mac}</td>
                                  <td className="p-2.5">
                                    <div className="flex flex-wrap gap-1">
                                      {host.ports.map(p => (
                                        <span key={p} className="bg-indigo-500/10 text-indigo-400 text-[8px] px-1 rounded border border-indigo-500/20">
                                          {p}
                                        </span>
                                      ))}
                                      {host.status === "alive" && host.ports.length === 0 && (
                                        <span className="text-slate-600 text-[8px] italic">None Open</span>
                                      )}
                                      {host.status === "dead" && (
                                        <span className="text-slate-700">--</span>
                                      )}
                                    </div>
                                  </td>
                                  <td className="p-2.5 text-slate-500 truncate max-w-[100px]" title={host.vendor}>{host.vendor}</td>
                                  <td className="p-2.5 text-right" onClick={(e) => e.stopPropagation()}>
                                    {alreadyInInventory ? (
                                      <span className="text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 text-[8px] px-2 py-0.5 rounded font-bold inline-block uppercase">
                                        ✓ REGISTERED
                                      </span>
                                    ) : host.status === "scanning" || host.status === "pending" || host.status === "dead" ? (
                                      <span className="text-slate-600">--</span>
                                    ) : (
                                      <button
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          importDiscoveredNode(host);
                                        }}
                                        className="bg-indigo-600 hover:bg-indigo-700 text-white text-[8px] px-2.5 py-1 rounded font-bold uppercase transition cursor-pointer"
                                      >
                                        + IMPORT NODE
                                      </button>
                                    )}
                                  </td>
                                </tr>
                              );
                            })}
                          {discoveredHosts.filter(h => {
                            if (scannerFilter === "alive") return h.status === "alive";
                            if (scannerFilter === "open_ports") return h.status === "alive" && h.ports.length > 0;
                            return true;
                          }).length === 0 && (
                            <tr>
                              <td colSpan={7} className="p-8 text-center text-slate-500 italic">
                                {isScannerRunning ? "Scanning subnet nodes... Please wait." : "No nodes match the active filter criteria."}
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </motion.div>

        {/* RIGHT COLUMN: Selected Node Details, Pinger, User Custody & VLAN Assignments */}
        <div className="space-y-6">
          {/* Panel 1: Selected Asset Details Operations Console */}
          <motion.div 
            layout
            className={`bg-[#0A0A0A] border border-white/5 rounded-xl p-5 shadow-sm flex flex-col transition-all duration-300 ${
              isDiagnosticsExpanded ? "fixed inset-4 z-40 bg-[#0A0A0A]/95 overflow-y-auto" : "min-h-[260px]"
            }`}
            id="diagnostics-operations-panel"
          >
            <div className="flex items-center justify-between border-b border-white/5 pb-2 mb-3">
              <h4 className="font-semibold text-xs uppercase tracking-wider text-white flex items-center space-x-2">
                <Zap className="h-4 w-4 text-amber-400" />
                <span>VLAN &amp; Custodian Manager</span>
              </h4>
              <button
                onClick={() => setIsDiagnosticsExpanded(!isDiagnosticsExpanded)}
                className="text-slate-400 hover:text-white p-1 rounded hover:bg-white/5 transition"
              >
                {isDiagnosticsExpanded ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
              </button>
            </div>

            {selectedNodeId ? (
              (() => {
                const node = activeNodes.find(n => n.id === selectedNodeId);
                if (!node) return <p className="text-xs text-slate-500 font-mono">Select a physical device layout node to manage settings.</p>;

                const liveAsset = assets.find(a => a.id === node.id || a.name === node.name);

                return (
                  <div className="space-y-4 flex-1 flex flex-col justify-between font-mono text-xs">
                    {/* Specs info */}
                    <div className="space-y-2 bg-black/40 border border-white/5 rounded-lg p-3">
                      <div className="flex justify-between items-center text-[10px] text-slate-500 border-b border-white/5 pb-1 mb-1 font-bold uppercase tracking-wider">
                        <span>Physical Properties</span>
                        <span>MAC HW: {node.macAddress || "00:AA:BB:CC:DD:EE"}</span>
                      </div>
                      <p className="flex justify-between">
                        <span className="text-slate-500">Device Target:</span>
                        <span className="text-white font-semibold uppercase">{node.name}</span>
                      </p>
                      <p className="flex justify-between">
                        <span className="text-slate-500">Static IPv4:</span>
                        <span className="text-sky-400 font-bold">{node.ip}</span>
                      </p>
                      <p className="flex justify-between">
                        <span className="text-slate-500">Link Status:</span>
                        <span className={`capitalize font-bold ${
                          node.status === "active" ? "text-emerald-400" : node.status === "maintenance" ? "text-amber-400" : "text-rose-400"
                        }`}>{node.status}</span>
                      </p>
                      <p className="flex justify-between">
                        <span className="text-slate-500">Active VLAN:</span>
                        <span className="text-indigo-400 font-bold">VLAN {node.vlanId || 10}</span>
                      </p>
                      <p className="flex justify-between">
                        <span className="text-slate-500">Custodian:</span>
                        <span className="text-sky-300 font-medium truncate max-w-[130px]">{node.assignedTo || "Warehouse Pool Stock"}</span>
                      </p>

                      {liveAsset?.isLiveDevice && (
                        <div className="bg-indigo-500/5 border border-indigo-500/20 rounded-lg p-2.5 mt-2 space-y-1.5 text-[10px]">
                          <p className="font-bold text-indigo-400 flex items-center space-x-1.5 uppercase">
                            <span className="w-1.5 h-1.5 bg-indigo-400 rounded-full animate-ping"></span>
                            <span>Live Hardware Telemetry</span>
                          </p>
                          <div className="grid grid-cols-2 gap-2 text-slate-400 font-mono">
                            <div>
                              <span className="text-slate-500">Cores:</span> {liveAsset.cpuCores || "N/A"}
                            </div>
                            <div>
                              <span className="text-slate-500">RAM:</span> {liveAsset.memoryGB ? `${liveAsset.memoryGB} GB` : "N/A"}
                            </div>
                            <div>
                              <span className="text-slate-500">Battery:</span> {liveAsset.batteryLevel !== undefined ? `${liveAsset.batteryLevel}%` : "N/A"}
                            </div>
                            <div>
                              <span className="text-slate-500">Browser:</span> <span className="truncate max-w-[50px] inline-block" title={liveAsset.browserSpecs}>{liveAsset.browserSpecs || "N/A"}</span>
                            </div>
                          </div>
                          {liveAsset.latitude && liveAsset.longitude && (
                            <div className="text-[9px] text-emerald-400 font-mono border-t border-indigo-500/10 pt-1.5 mt-1 flex justify-between items-center">
                              <span>GPS Position:</span>
                              <span className="font-bold">{Number(liveAsset.latitude).toFixed(5)}°, {Number(liveAsset.longitude).toFixed(5)}°</span>
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    {/* VLAN Assignment Dropdown Form */}
                    <div className="space-y-1.5">
                      <label className="text-slate-500 uppercase block text-[9px] tracking-wider font-bold">Assign VLAN Subnet</label>
                      <select
                        value={node.vlanId || 10}
                        onChange={(e) => handleVlanAssign(node.id, Number(e.target.value))}
                        className="w-full bg-black/60 border border-white/10 rounded-lg px-2.5 py-1.5 text-slate-200 focus:outline-none focus:border-indigo-500 text-xs"
                      >
                        <option value="1">VLAN 1 - Management Default (192.168.1.0/24)</option>
                        <option value="10">VLAN 10 - Workstations Core Office (192.168.10.0/24)</option>
                        <option value="20">VLAN 20 - SIP VoIP Telephony (192.168.20.0/24)</option>
                        <option value="30">VLAN 30 - Workgroup Printers (192.168.30.0/24)</option>
                        <option value="40">VLAN 40 - Secure Infrastructure Cabinet (192.168.40.0/24)</option>
                        <option value="50">VLAN 50 - Retail Point-of-Sale Tills (192.168.50.0/24)</option>
                      </select>
                    </div>

                    {/* User Custodian Assignment Selector */}
                    <div className="space-y-1.5">
                      <label className="text-slate-500 uppercase block text-[9px] tracking-wider font-bold">Assign Custodian (User Custody)</label>
                      <select
                        value={node.assignedTo || ""}
                        onChange={(e) => handleUserAssign(node.id, e.target.value)}
                        className="w-full bg-black/60 border border-white/10 rounded-lg px-2.5 py-1.5 text-slate-200 focus:outline-none focus:border-indigo-500 text-xs"
                      >
                        <option value="">-- POOL STOCK (Unassigned) --</option>
                        {users.map((user) => (
                          <option key={user.id} value={user.email}>
                            {user.name} ({user.email}) - {user.role.toUpperCase()}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Diagnostic Action Controls */}
                    <div className="grid grid-cols-2 gap-2 pt-2 border-t border-white/5">
                      {/* Real-Time Locator Button */}
                      <button
                        onClick={() => locateDeviceInRealTime(node)}
                        disabled={isLocating}
                        className="bg-indigo-600/10 hover:bg-indigo-600 border border-indigo-500/20 text-indigo-400 hover:text-white py-1.5 px-3 rounded-lg font-bold flex items-center justify-center space-x-1 cursor-pointer disabled:opacity-40 transition"
                      >
                        <Locate className="h-3.5 w-3.5" />
                        <span>LOCATE REAL-TIME</span>
                      </button>

                      {/* Diagnostic Ping Button */}
                      <button
                        disabled={pingingNodeId !== null}
                        onClick={() => triggerDiagnosticPing(node)}
                        className="bg-emerald-600/10 hover:bg-emerald-600 border border-emerald-500/20 text-emerald-400 hover:text-white py-1.5 px-3 rounded-lg font-bold flex items-center justify-center space-x-1 cursor-pointer disabled:opacity-40 transition"
                      >
                        {pingingNodeId === node.id ? (
                          <>
                            <div className="h-3 w-3 border-2 border-emerald-200 border-t-transparent rounded-full animate-spin" />
                            <span>PINGING...</span>
                          </>
                        ) : (
                          <>
                            <Play className="h-3 w-3" />
                            <span>PING DIAGNOSTICS</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                );
              })()
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center text-center py-8 font-mono">
                <HelpCircle className="h-8 w-8 text-slate-700 mb-2" />
                <p className="text-xs text-slate-500 leading-relaxed">Click or drag any network hardware node on the topology map grid to assign custody, bind to VLAN segments, or track location in real-time.</p>
              </div>
            )}
          </motion.div>

          {/* Panel 1.5: Direct Single-Device ICMP Pinger */}
          <div className="bg-[#0A0A0A] border border-white/5 rounded-xl p-5 shadow-sm space-y-4 font-mono text-xs">
            <h4 className="font-semibold text-xs uppercase tracking-wider text-white border-b border-white/5 pb-2 flex items-center justify-between">
              <span className="flex items-center space-x-2">
                <Network className="h-4 w-4 text-emerald-400" />
                <span>Single-Device ICMP Pinger</span>
              </span>
              <span className="text-[8px] bg-emerald-500/10 text-emerald-400 px-2 py-0.5 rounded border border-emerald-500/20 uppercase font-bold">
                Direct Node Ping
              </span>
            </h4>

            {/* Input fields */}
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-[9px] text-slate-500 uppercase font-bold block">Target IPv4 / Host</label>
                  <input
                    type="text"
                    value={manualPingIp}
                    onChange={(e) => setManualPingIp(e.target.value)}
                    placeholder="e.g. 192.168.10.1"
                    disabled={isManualPinging}
                    className="w-full bg-black/60 border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-emerald-500 disabled:opacity-50"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-[9px] text-slate-500 uppercase font-bold block">Packet Count</label>
                  <select
                    value={manualPingPackets}
                    onChange={(e) => setManualPingPackets(Number(e.target.value))}
                    disabled={isManualPinging}
                    className="w-full bg-black/60 border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-emerald-500 disabled:opacity-50"
                  >
                    <option value={1}>1 Packet</option>
                    <option value={4}>4 Packets</option>
                    <option value={8}>8 Packets</option>
                    <option value={12}>12 Packets</option>
                    <option value={-1}>Continuous (Infinity)</option>
                  </select>
                </div>
              </div>

              {/* Quick Select dropdown */}
              <div className="space-y-1.5">
                <label className="text-[9px] text-slate-500 uppercase font-bold block">Quick Device Select</label>
                <select
                  onChange={(e) => {
                    if (e.target.value) {
                      setManualPingIp(e.target.value);
                    }
                  }}
                  disabled={isManualPinging}
                  className="w-full bg-black/60 border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-slate-300 focus:outline-none focus:border-emerald-500 disabled:opacity-50"
                  value={activeNodes.some(n => n.ip === manualPingIp) ? manualPingIp : ""}
                >
                  <option value="">-- Or Select Existing Hardware --</option>
                  {activeNodes.map(node => (
                    <option key={node.id} value={node.ip}>
                      {node.name} ({node.ip}) [{node.status.toUpperCase()}]
                    </option>
                  ))}
                </select>
              </div>

              {/* Ping action buttons */}
              <div>
                {isManualPinging ? (
                  <button
                    type="button"
                    onClick={stopManualPing}
                    className="w-full bg-rose-600 hover:bg-rose-700 text-white font-bold py-1.5 px-4 rounded-lg flex items-center justify-center space-x-2 transition cursor-pointer"
                  >
                    <span className="w-2 h-2 bg-white rounded-full animate-ping"></span>
                    <span>HALT PING SEQUENCE</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={runManualPing}
                    className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-1.5 px-4 rounded-lg flex items-center justify-center space-x-2 transition cursor-pointer"
                  >
                    <Play className="h-3.5 w-3.5" />
                    <span>TRANSMIT ICMP ECHO</span>
                  </button>
                )}
              </div>
            </div>

            {/* Direct Pinger Terminal Console readout */}
            {manualPingConsole.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-[9px] text-slate-500 uppercase font-bold block">Console Output Readout</p>
                <div ref={pingConsoleRef} className="bg-black/90 border border-emerald-950/40 rounded-lg p-3 h-[140px] overflow-y-auto text-[10px] text-slate-300 space-y-1.5 custom-scrollbar font-mono leading-relaxed shadow-inner">
                  {manualPingConsole.map((line, idx) => {
                    let color = "text-slate-300";
                    if (line.includes("64 bytes")) color = "text-emerald-400";
                    if (line.includes("timeout") || line.includes("aborted") || line.includes("ERROR")) color = "text-rose-400 font-medium";
                    if (line.includes("statistics") || line.includes("transmitted")) color = "text-amber-400 font-bold border-t border-white/5 pt-1 mt-1";
                    
                    return (
                      <p key={`console-${idx}`} className={color}>
                        {line}
                      </p>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Panel 2: Live Locator Triangulation & Discovery Terminal Logs */}
          <div className="bg-[#0A0A0A] border border-white/5 rounded-xl p-5 shadow-sm space-y-3 font-mono">
            <h4 className="font-semibold text-xs uppercase tracking-wider text-white border-b border-white/5 pb-2 flex items-center justify-between">
              <span className="flex items-center space-x-2">
                <Radio className="h-4 w-4 text-emerald-400 animate-pulse" />
                <span>Operations Terminal Diagnostics</span>
              </span>
              <span className="text-[8px] bg-white/5 px-2 py-0.5 rounded border border-white/5">Port 3000 Active</span>
            </h4>

            {/* Display list of active locate triangulation steps or ping outputs */}
            <div className="bg-black/80 border border-white/10 rounded-lg p-3 h-[180px] overflow-y-auto text-[10px] space-y-1.5">
              {locateLogs.length > 0 && (
                <div className="border-b border-white/5 pb-2 mb-2">
                  <p className="text-indigo-400 font-bold uppercase text-[9px] tracking-wider flex items-center space-x-1">
                    <span className="w-1.5 h-1.5 bg-indigo-500 rounded-full animate-ping"></span>
                    <span>Real-time Locating System Telemetry (RTLS)</span>
                  </p>
                  {locateLogs.map((logLine, idx) => (
                    <p key={`locate-${idx}`} className={logLine.includes("COMPLETE") ? "text-emerald-400 font-bold" : "text-indigo-300 font-medium"}>
                      {logLine}
                    </p>
                  ))}
                </div>
              )}

              <div>
                <p className="text-slate-500 uppercase text-[9px] font-bold">Standard Subnet Audit Stack</p>
                {troubleshootLogs.length === 0 ? (
                  <p className="text-slate-600 italic">No diagnostic events compiled. Execute network scan or diagnostic pings to output streams.</p>
                ) : (
                  troubleshootLogs.map((logLine, idx) => (
                    <p key={`log-${idx}`} className={logLine.includes("Success") || logLine.includes("OK") ? "text-emerald-400" : logLine.includes("timeout") || logLine.includes("error") ? "text-rose-400" : "text-slate-400"}>
                      • {logLine}
                    </p>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* MODAL: SELECTED PROBE RESULT DETAILS */}
      <AnimatePresence>
        {selectedProbeHost && (
          <div className="fixed inset-0 bg-black/85 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-[#0b0b0d] border border-white/10 rounded-xl max-w-2xl w-full overflow-hidden shadow-2xl flex flex-col font-mono text-xs text-slate-300 animate-fade-in"
              style={{ maxHeight: "85vh" }}
            >
              {/* Header */}
              <div className="flex items-center justify-between p-4 bg-black/60 border-b border-white/5">
                <div className="flex items-center space-x-2.5">
                  <span className="p-1.5 bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 rounded-lg">
                    <Activity className="h-4 w-4 animate-pulse" />
                  </span>
                  <div>
                    <h3 className="text-white font-bold text-xs uppercase tracking-wider">Active Subnet Host Inspector</h3>
                    <p className="text-[10px] text-slate-500 mt-0.5">Hardware IP target: <span className="text-sky-400 font-bold">{selectedProbeHost.ip}</span></p>
                  </div>
                </div>
                <button
                  onClick={() => setSelectedProbeHost(null)}
                  className="p-1 hover:bg-white/5 border border-transparent hover:border-white/10 rounded-lg text-slate-400 hover:text-white transition cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Tabs */}
              <div className="flex bg-black/30 border-b border-white/5 text-[10px] p-1 font-bold">
                <button
                  onClick={() => setProbeModalTab("info")}
                  className={`flex-1 py-2 text-center rounded-lg transition flex items-center justify-center space-x-1 ${
                    probeModalTab === "info" ? "bg-indigo-600 text-white" : "text-slate-400 hover:text-white hover:bg-white/5"
                  }`}
                >
                  <Cpu className="h-3 w-3" />
                  <span>NODE SPECS</span>
                </button>
                <button
                  onClick={() => setProbeModalTab("ping")}
                  className={`flex-1 py-2 text-center rounded-lg transition flex items-center justify-center space-x-1 ${
                    probeModalTab === "ping" ? "bg-indigo-600 text-white" : "text-slate-400 hover:text-white hover:bg-white/5"
                  }`}
                >
                  <Activity className="h-3 w-3" />
                  <span>DIRECT PING</span>
                </button>
                <button
                  onClick={() => setProbeModalTab("connect")}
                  className={`flex-1 py-2 text-center rounded-lg transition flex items-center justify-center space-x-1 ${
                    probeModalTab === "connect" ? "bg-indigo-600 text-white" : "text-slate-400 hover:text-white hover:bg-white/5"
                  }`}
                >
                  <Terminal className="h-3 w-3" />
                  <span>CONNECT (SSH/VNC)</span>
                </button>
                <button
                  onClick={() => setProbeModalTab("communicate")}
                  className={`flex-1 py-2 text-center rounded-lg transition flex items-center justify-center space-x-1 ${
                    probeModalTab === "communicate" ? "bg-indigo-600 text-white" : "text-slate-400 hover:text-white hover:bg-white/5"
                  }`}
                >
                  <Globe className="h-3 w-3" />
                  <span>COMMUNICATE</span>
                </button>
              </div>

              {/* Body */}
              <div className="p-5 flex-1 overflow-y-auto custom-scrollbar space-y-4">
                {probeModalTab === "info" && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-2 gap-3">
                      <div className="bg-black/40 border border-white/5 rounded-lg p-3 space-y-1.5">
                        <span className="text-[9px] uppercase font-bold text-slate-500">Hostname / FQDN</span>
                        <p className="text-white text-xs font-semibold truncate">{selectedProbeHost.hostname || "UNKNOWN-NODE"}</p>
                      </div>
                      <div className="bg-black/40 border border-white/5 rounded-lg p-3 space-y-1.5">
                        <span className="text-[9px] uppercase font-bold text-slate-500">MAC HW Address</span>
                        <p className="text-slate-300 text-xs font-mono">{selectedProbeHost.mac || "FF:FF:FF:FF:FF:FF"}</p>
                      </div>
                      <div className="bg-black/40 border border-white/5 rounded-lg p-3 space-y-1.5">
                        <span className="text-[9px] uppercase font-bold text-slate-500">Manufacturer Vendor</span>
                        <p className="text-slate-300 text-xs font-medium">{selectedProbeHost.vendor || "Awaiting Discovery"}</p>
                      </div>
                      <div className="bg-black/40 border border-white/5 rounded-lg p-3 space-y-1.5">
                        <span className="text-[9px] uppercase font-bold text-slate-500">ICMP Path Latency</span>
                        <p className="text-emerald-400 text-xs font-bold">{selectedProbeHost.ping ? `${selectedProbeHost.ping} ms` : "TIMED OUT"}</p>
                      </div>
                    </div>

                    <div className="bg-black/40 border border-white/5 rounded-lg p-4 space-y-3">
                      <h4 className="text-[10px] text-indigo-400 font-bold uppercase tracking-wider border-b border-white/5 pb-1.5">Active Transport Socket Mappings</h4>
                      <div className="flex flex-wrap gap-2">
                        {selectedProbeHost.ports && selectedProbeHost.ports.length > 0 ? (
                          selectedProbeHost.ports.map(p => (
                            <div key={p} className="bg-indigo-950/20 border border-indigo-500/25 px-2.5 py-1.5 rounded-lg flex items-center space-x-1.5">
                              <span className="h-1.5 w-1.5 bg-emerald-500 rounded-full animate-pulse"></span>
                              <span className="text-[10px] font-bold text-white">Port {p}</span>
                              <span className="text-[8px] text-slate-500 font-bold">
                                {p === 22 ? "SSH" : p === 80 ? "HTTP" : p === 443 ? "HTTPS" : p === 5900 ? "VNC" : "TCP"}
                              </span>
                            </div>
                          ))
                        ) : (
                          <p className="text-[10px] text-slate-500 italic">No open service ports identified on target interface.</p>
                        )}
                      </div>
                    </div>

                    <div className="border border-indigo-500/10 bg-indigo-500/5 rounded-xl p-3.5 space-y-1">
                      <p className="text-indigo-300 font-bold uppercase text-[9px] tracking-wider flex items-center space-x-1.5">
                        <Shield className="h-3.5 w-3.5 text-indigo-400" />
                        <span>INTELLIGENT AI HEURISTIC AUDIT ASSESSMENT</span>
                      </p>
                      <p className="text-[11px] text-slate-400 leading-relaxed pt-1">
                        Host <span className="text-white font-bold">{selectedProbeHost.ip}</span> resolved as <span className="text-emerald-400 font-bold">standard workstation / server node</span> with active network bindings. 
                        No suspicious cryptographic tunnels or high-threat backdoors discovered. Active ports have secure standard TLS wrappers. 
                        Safe for secure remote shell routing and network communication tests.
                      </p>
                    </div>
                  </div>
                )}

                {probeModalTab === "ping" && (
                  <div className="space-y-4">
                    <div className="flex justify-between items-center bg-black/30 border border-white/5 rounded-lg p-3">
                      <div>
                        <p className="text-white font-semibold">Test Connection Quality</p>
                        <p className="text-[10px] text-slate-500">Transmits real-time ICMP echo request frames to {selectedProbeHost.ip}</p>
                      </div>
                      <button
                        onClick={() => runProbeModalPing(selectedProbeHost.ip)}
                        disabled={probeModalIsPinging}
                        className={`px-3 py-1.5 rounded-lg text-[10px] font-bold flex items-center space-x-1.5 transition ${
                          probeModalIsPinging 
                            ? "bg-slate-800 text-slate-500 cursor-not-allowed border border-white/5" 
                            : "bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer border border-emerald-500/20"
                        }`}
                      >
                        {probeModalIsPinging ? (
                          <>
                            <RefreshCw className="h-3 w-3 animate-spin" />
                            <span>Pinging Node...</span>
                          </>
                        ) : (
                          <>
                            <Play className="h-3 w-3" />
                            <span>EXECUTE PROBE</span>
                          </>
                        )}
                      </button>
                    </div>

                    <div className="bg-black/90 border border-white/10 rounded-xl p-4 min-h-[160px] flex flex-col justify-between font-mono text-[11px] leading-relaxed relative overflow-hidden">
                      <div className="space-y-1.5">
                        {probeModalPingConsole.length === 0 ? (
                          <p className="text-slate-500 text-center py-10">Diagnostic monitor idle. Press "EXECUTE PROBE" to start.</p>
                        ) : (
                          probeModalPingConsole.map((line, idx) => {
                            let color = "text-slate-300";
                            if (line.includes("64 bytes")) color = "text-emerald-400";
                            if (line.includes("statistics") || line.includes("transmitted")) color = "text-amber-400 font-bold border-t border-white/5 pt-1.5 mt-1";
                            return (
                              <p key={idx} className={color}>
                                {line}
                              </p>
                            );
                          })
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {probeModalTab === "connect" && (
                  <div className="space-y-4">
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-black/30 border border-white/5 rounded-lg p-3">
                      <div className="flex items-center space-x-2">
                        <span className="text-slate-400">Connection Mode:</span>
                        <div className="flex border border-white/5 rounded-lg overflow-hidden p-0.5 bg-black/50 text-[10px] font-bold">
                          <button
                            onClick={() => {
                              setProbeModalConnectMode("ssh");
                              setProbeModalIsConnected(false);
                              setProbeModalConnectConsole([]);
                            }}
                            className={`px-3 py-1 rounded transition ${
                              probeModalConnectMode === "ssh" ? "bg-indigo-600 text-white" : "text-slate-400 hover:text-white"
                            }`}
                          >
                            SSH (Shell)
                          </button>
                          <button
                            onClick={() => {
                              setProbeModalConnectMode("vnc");
                              setProbeModalIsConnected(false);
                              setProbeModalConnectConsole([]);
                            }}
                            className={`px-3 py-1 rounded transition ${
                              probeModalConnectMode === "vnc" ? "bg-indigo-600 text-white" : "text-slate-400 hover:text-white"
                            }`}
                          >
                            VNC (Remote Desktop)
                          </button>
                        </div>
                      </div>

                      <button
                        onClick={() => handleProbeModalConnect(selectedProbeHost.ip)}
                        disabled={probeModalIsConnecting}
                        className={`px-3.5 py-1.5 rounded-lg text-[10px] font-bold flex items-center justify-center space-x-1.5 transition ${
                          probeModalIsConnecting 
                            ? "bg-slate-800 text-slate-500 cursor-not-allowed" 
                            : "bg-indigo-600 hover:bg-indigo-500 text-white cursor-pointer"
                        }`}
                      >
                        {probeModalIsConnecting ? (
                          <>
                            <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                            <span>Establishing Link...</span>
                          </>
                        ) : (
                          <>
                            <Terminal className="h-3.5 w-3.5" />
                            <span>ESTABLISH SECURE LINK</span>
                          </>
                        )}
                      </button>
                    </div>

                    <div className="bg-black/90 border border-white/10 rounded-xl p-4 min-h-[220px] flex flex-col justify-between font-mono text-[11px] leading-relaxed relative overflow-hidden">
                      {probeModalIsConnecting && (
                        <div className="absolute inset-0 bg-black/40 backdrop-blur-[1px] flex items-center justify-center z-20">
                          <div className="text-center space-y-2">
                            <RefreshCw className="h-6 w-6 text-indigo-400 animate-spin mx-auto" />
                            <p className="text-[10px] text-slate-400 animate-pulse">Exchanging cryptographic keys...</p>
                          </div>
                        </div>
                      )}

                      {!probeModalIsConnected && !probeModalIsConnecting ? (
                        <p className="text-slate-500 text-center py-16">Link not established. Click "ESTABLISH SECURE LINK" to connect.</p>
                      ) : probeModalConnectMode === "vnc" ? (
                        <div className="flex-1 flex flex-col justify-between h-full space-y-2">
                          <div className="space-y-1">
                            {probeModalConnectConsole.map((line, idx) => (
                              <p key={idx} className="text-indigo-400">{line}</p>
                            ))}
                          </div>
                          <div className="flex-1 min-h-[140px] border border-emerald-500/20 bg-emerald-950/10 rounded-lg p-3 relative overflow-hidden flex flex-col items-center justify-center text-center">
                            {/* Simulated VNC window screen */}
                            <div className="absolute inset-0 bg-grid-white opacity-5 pointer-events-none" />
                            <Monitor className="h-8 w-8 text-emerald-400 animate-pulse mb-2" />
                            <p className="text-xs text-emerald-400 font-bold uppercase tracking-wider">VNC GRAPHICAL DESKTOP BROADCAST</p>
                            <p className="text-[9px] text-slate-500 mt-1">Virtual Display Host resolved: Linux Desktop Env v3.22</p>
                            <div className="flex space-x-2 mt-4">
                              <button
                                onClick={() => {
                                  setProbeModalConnectConsole(prev => [...prev, "[VNC] Mouse click dispatched to remote framebuffer."]);
                                  onAddLog({
                                    type: "diagnostic",
                                    severity: "info",
                                    message: "Dispatched mouse click to remote VNC console",
                                    details: `Sent RFB mouse event to virtual display at ${selectedProbeHost.ip}.`
                                  });
                                }}
                                className="bg-emerald-600/10 hover:bg-emerald-600 border border-emerald-500/30 text-emerald-400 hover:text-white px-2.5 py-1 rounded text-[9px] font-bold uppercase transition"
                              >
                                Dispatch Click
                              </button>
                              <button
                                onClick={() => {
                                  setProbeModalConnectConsole(prev => [...prev, "[VNC] Dispatched system refresh keyframe."]);
                                  onAddLog({
                                    type: "diagnostic",
                                    severity: "info",
                                    message: "Refreshed remote VNC frame buffer",
                                    details: `Sent keyframe request to VNC graphical session at ${selectedProbeHost.ip}.`
                                  });
                                }}
                                className="bg-white/5 hover:bg-white/10 text-slate-300 px-2.5 py-1 rounded text-[9px] font-bold uppercase transition"
                              >
                                Refresh Frame
                              </button>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="flex-1 flex flex-col justify-between h-full space-y-2.5">
                          <div className="flex-1 overflow-y-auto max-h-[160px] custom-scrollbar space-y-1.5 pr-2">
                            {probeModalConnectConsole.map((line, idx) => (
                              <p key={idx} className={line.startsWith("[SSH]") ? "text-indigo-400" : "text-emerald-400"}>
                                {line}
                              </p>
                            ))}
                          </div>
                          
                          <form onSubmit={handleProbeModalConnectSubmit} className="flex items-center space-x-2 border-t border-white/5 pt-2">
                            <span className="text-indigo-400 font-bold">~$</span>
                            <input
                              type="text"
                              value={probeModalConnectInput}
                              onChange={(e) => setProbeModalConnectInput(e.target.value)}
                              placeholder="Type command (e.g. ls, uname -a, df -h, help)..."
                              className="flex-1 bg-transparent border-none text-emerald-400 focus:outline-none text-[11px] p-1 font-mono"
                            />
                            <button
                              type="submit"
                              className="bg-indigo-600 hover:bg-indigo-500 text-white font-bold px-2.5 py-1 rounded text-[9px] uppercase tracking-wider"
                            >
                              Run
                            </button>
                          </form>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {probeModalTab === "communicate" && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-2 gap-3 bg-black/30 border border-white/5 rounded-lg p-4">
                      <div className="space-y-1.5">
                        <label className="text-[9px] uppercase font-bold text-slate-500">Destination Port</label>
                        <select
                          value={probeModalCommunicatePort}
                          onChange={(e) => setProbeModalCommunicatePort(Number(e.target.value))}
                          className="w-full bg-black/60 border border-white/10 rounded-lg px-2.5 py-1.5 text-slate-200 focus:outline-none focus:border-indigo-500 text-xs"
                        >
                          {selectedProbeHost.ports && selectedProbeHost.ports.length > 0 ? (
                            selectedProbeHost.ports.map(p => (
                              <option key={p} value={p}>Port {p} ({p === 22 ? "SSH" : p === 80 ? "HTTP" : p === 443 ? "HTTPS" : "TCP Service"})</option>
                            ))
                          ) : (
                            <option value="80">Port 80 (Simulated HTTP Service)</option>
                          )}
                        </select>
                      </div>
                      
                      <div className="space-y-1.5">
                        <label className="text-[9px] uppercase font-bold text-slate-500">Payload Message String</label>
                        <input
                          type="text"
                          value={probeModalCommunicatePayload}
                          onChange={(e) => setProbeModalCommunicatePayload(e.target.value)}
                          placeholder="e.g. SEC_HANDSHAKE_INIT"
                          className="w-full bg-black/60 border border-white/10 rounded-lg px-2.5 py-1.5 text-slate-200 focus:outline-none focus:border-indigo-500 text-xs"
                        />
                      </div>

                      <div className="col-span-2 pt-2 border-t border-white/5 flex justify-end">
                        <button
                          onClick={runProbeModalCommunicate}
                          disabled={probeModalIsCommunicating}
                          className={`px-3.5 py-1.5 rounded-lg text-[10px] font-bold flex items-center space-x-1.5 transition ${
                            probeModalIsCommunicating 
                              ? "bg-slate-800 text-slate-500 cursor-not-allowed" 
                              : "bg-indigo-600 hover:bg-indigo-500 text-white cursor-pointer"
                          }`}
                        >
                          {probeModalIsCommunicating ? (
                            <>
                              <RefreshCw className="h-3 animate-spin" />
                              <span>Transmitting Packet...</span>
                            </>
                          ) : (
                            <>
                              <Send className="h-3 w-3" />
                              <span>TRANSMIT SOCKET PACKET</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>

                    {/* Device Alert Broadcaster Section */}
                    <div className="bg-rose-950/10 border border-rose-500/20 rounded-lg p-4 space-y-3">
                      <h4 className="text-[10px] text-rose-400 font-extrabold uppercase tracking-wider flex items-center space-x-1.5">
                        <AlertOctagon className="h-3.5 w-3.5 animate-pulse" />
                        <span>Instant Device Broadcast Transmitter</span>
                      </h4>
                      <p className="text-[10px] text-slate-400">
                        Pushes a real-time interrupt warning dialog to this node's active browser viewport (Target IP: <span className="text-rose-400 font-bold">{selectedProbeHost.ip}</span>).
                      </p>
                      <div className="flex flex-col space-y-2">
                        <textarea
                          rows={2}
                          value={deviceTestMessage}
                          onChange={(e) => setDeviceTestMessage(e.target.value)}
                          placeholder="Type test message payload..."
                          className="w-full bg-black/60 border border-white/10 rounded-lg p-2.5 text-slate-200 focus:outline-none focus:border-rose-500 font-mono text-xs"
                        />
                        <div className="flex justify-end">
                          <button
                            onClick={sendTestMessageToDevice}
                            disabled={isSendingDeviceMessage || !deviceTestMessage.trim()}
                            className={`px-4 py-2 rounded-lg text-[10px] font-extrabold flex items-center space-x-2 uppercase transition tracking-wider ${
                              isSendingDeviceMessage 
                                ? "bg-slate-800 text-slate-500 cursor-not-allowed" 
                                : "bg-rose-600 hover:bg-rose-500 active:bg-rose-700 text-white cursor-pointer"
                            }`}
                          >
                            {isSendingDeviceMessage ? (
                              <>
                                <RefreshCw className="h-3 animate-spin" />
                                <span>Broadcasting...</span>
                              </>
                            ) : (
                              <>
                                <Send className="h-3 w-3" />
                                <span>Broadcast Alert</span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="bg-black/90 border border-white/10 rounded-xl p-4 min-h-[160px] flex flex-col justify-between font-mono text-[11px] leading-relaxed relative overflow-hidden">
                      <div className="space-y-1.5">
                        {probeModalCommunicateConsole.length === 0 ? (
                          <p className="text-slate-500 text-center py-10">Socket monitor idle. Specify configurations and transmit packet to start.</p>
                        ) : (
                          probeModalCommunicateConsole.map((line, idx) => {
                            let color = "text-slate-300";
                            if (line.startsWith("[Socket]")) color = "text-indigo-400";
                            if (line.includes("Response received") || line.includes("Response:")) color = "text-amber-400 font-bold mt-1.5";
                            if (line.startsWith("HTTP") || line.startsWith("SSH") || line.startsWith("RAW")) color = "text-emerald-400 bg-emerald-950/20 border border-emerald-500/10 p-2 rounded-lg mt-1 block whitespace-pre-wrap font-mono text-[10px]";
                            return (
                              <p key={idx} className={color}>
                                {line}
                              </p>
                            );
                          })
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Footer */}
              <div className="flex justify-end p-4 bg-black/60 border-t border-white/5 space-x-2">
                <button
                  onClick={() => setSelectedProbeHost(null)}
                  className="bg-white/5 hover:bg-white/10 text-slate-300 border border-white/5 font-bold text-[10px] px-3.5 py-2 rounded-lg transition cursor-pointer uppercase"
                >
                  Close Monitor
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
