import React, { useState, useEffect, useRef } from "react";
import { 
  collection, 
  onSnapshot, 
  addDoc, 
  updateDoc, 
  doc, 
  setDoc,
  deleteDoc,
  query,
  orderBy,
  limit
} from "firebase/firestore";
import { onAuthStateChanged, signOut } from "firebase/auth";
import { db, auth, seedDatabaseIfEmpty } from "./lib/firebase";
import { Asset, Ticket, Problem, Change, Project, Log, User, Group, Entity, Rule, SLA, Reservation, SavedSearch, KBArticle, RSSFeed, Stack, Stock } from "./types";

// Import modular panels
import Sidebar from "./components/Sidebar";
import StockRegister from "./components/StockRegister";
import RackMonitor from "./components/RackMonitor";
import TopologyMap from "./components/TopologyMap";
import AssistanceHub from "./components/AssistanceHub";
import ToolsSuite from "./components/ToolsSuite";
import AdminSetupHub from "./components/AdminSetupHub";
import LiveChatTerminal from "./components/LiveChatTerminal";
import StacksManager from "./components/StacksManager";
import AssetInventoryHub from "./components/AssetInventoryHub";
import UserProfileCabinet from "./components/UserProfileCabinet";
import SignInPage from "./components/SignInPage";
import NVRVideoHub from "./components/NVRVideoHub";
import OperationsDashboard from "./components/OperationsDashboard";
import AICopilotMatrix from "./components/AICopilotMatrix";
import { dispatchDeviceAssignmentEmail } from "./lib/emailService";
import { getLocalIPAddress } from "./lib/ipDiscovery";
import { motion } from "motion/react";

// Icons for Dashboard Summary
import { 
  Network, Server, Activity, AlertOctagon, HelpCircle, ShieldAlert, Wifi, Terminal, Clock, Settings, LogOut, Search, X, LifeBuoy
} from "lucide-react";

export default function App() {
  const [activeMenu, setActiveMenu] = useState<string>("ops_dashboard");

  // Received WebSocket device popup alerts state
  const [deviceAlerts, setDeviceAlerts] = useState<{ id: string; message: string; sender: string; targetIp: string; timestamp: Date }[]>([]);

  // Listen for custom WebSocket device popups
  useEffect(() => {
    const handleDevicePopup = (e: Event) => {
      const customEvent = e as CustomEvent;
      const { message, sender, targetIp } = customEvent.detail;
      setDeviceAlerts((prev) => [
        ...prev,
        {
          id: `alert_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
          message,
          sender,
          targetIp,
          timestamp: new Date()
        }
      ]);
    };
    window.addEventListener("show-device-popup", handleDevicePopup);
    return () => window.removeEventListener("show-device-popup", handleDevicePopup);
  }, []);

  // Global search bar states
  const [globalSearchQuery, setGlobalSearchQuery] = useState("");
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  // Focus states for search routing
  const [highlightedAssetId, setHighlightedAssetId] = useState<string | null>(null);
  const [highlightedTicketId, setHighlightedTicketId] = useState<string | null>(null);
  const [highlightedLogId, setHighlightedLogId] = useState<string | null>(null);

  // Keyboard shortcut listener (Ctrl+K or / to focus search)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "k") {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === "/" && document.activeElement !== searchInputRef.current && !(document.activeElement instanceof HTMLInputElement) && !(document.activeElement instanceof HTMLTextAreaElement)) {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === "Escape") {
        searchInputRef.current?.blur();
        setIsSearchFocused(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const highlightSearchText = (text: string, query: string) => {
    if (!query) return <span>{text}</span>;
    try {
      const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const parts = text.split(new RegExp(`(${escaped})`, 'gi'));
      return (
        <span>
          {parts.map((part, i) => 
            part.toLowerCase() === query.toLowerCase() 
              ? <span key={i} className="bg-amber-400/30 text-amber-200 px-0.5 rounded font-bold">{part}</span>
              : <span key={i}>{part}</span>
          )}
        </span>
      );
    } catch (e) {
      return <span>{text}</span>;
    }
  };

  const getSearchResults = () => {
    if (!globalSearchQuery.trim()) return { assets: [], tickets: [], logs: [], totalCount: 0 };
    const q = globalSearchQuery.toLowerCase();
    
    const matchedAssets = assets.filter(a => 
      a.name.toLowerCase().includes(q) ||
      a.id.toLowerCase().includes(q) ||
      (a.serial && a.serial.toLowerCase().includes(q)) ||
      (a.ipAddress && a.ipAddress.includes(q)) ||
      (a.macAddress && a.macAddress.toLowerCase().includes(q)) ||
      (a.location && a.location.toLowerCase().includes(q))
    ).slice(0, 5);

    const matchedTickets = tickets.filter(t => 
      t.title.toLowerCase().includes(q) ||
      t.id.toLowerCase().includes(q) ||
      t.description.toLowerCase().includes(q) ||
      (t.category && t.category.toLowerCase().includes(q)) ||
      (t.requesterEmail && t.requesterEmail.toLowerCase().includes(q))
    ).slice(0, 5);

    const matchedLogs = logs.filter(l => 
      l.message.toLowerCase().includes(q) ||
      l.id.toLowerCase().includes(q) ||
      l.details.toLowerCase().includes(q) ||
      l.type.toLowerCase().includes(q)
    ).slice(0, 5);

    return {
      assets: matchedAssets,
      tickets: matchedTickets,
      logs: matchedLogs,
      totalCount: matchedAssets.length + matchedTickets.length + matchedLogs.length
    };
  };

  const searchResults = getSearchResults();

  const handleSelectSearchAsset = (id: string) => {
    setHighlightedAssetId(id);
    setHighlightedTicketId(null);
    setHighlightedLogId(null);
    setActiveMenu("dashboard");
    setGlobalSearchQuery("");
    setIsSearchFocused(false);
    searchInputRef.current?.blur();
    
    setTimeout(() => {
      setHighlightedAssetId(null);
    }, 5000);
  };

  const handleSelectSearchTicket = (id: string) => {
    setHighlightedAssetId(null);
    setHighlightedTicketId(id);
    setHighlightedLogId(null);
    setActiveMenu("assistance");
    setGlobalSearchQuery("");
    setIsSearchFocused(false);
    searchInputRef.current?.blur();
    
    setTimeout(() => {
      setHighlightedTicketId(null);
    }, 5000);
  };

  const handleSelectSearchLog = (id: string) => {
    setHighlightedAssetId(null);
    setHighlightedTicketId(null);
    setHighlightedLogId(id);
    setActiveMenu("admin");
    setGlobalSearchQuery("");
    setIsSearchFocused(false);
    searchInputRef.current?.blur();
    
    setTimeout(() => {
      setHighlightedLogId(null);
    }, 5000);
  };

  // Localized Persisted User Profile State
  const [userProfile, setUserProfile] = useState(() => {
    const saved = localStorage.getItem("kynrennetcore_profile");
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {}
    }
    return {
      name: "Alex Mercer",
      email: "alex.mercer@kynrennetcore.corp",
      role: "Lead Systems & Security Engineer",
      avatarSeed: "alex",
      status: "Active Duty",
      operatorLevel: "LEVEL 5 SUPER-ADMIN"
    };
  });

  const [currentTheme, setCurrentTheme] = useState(() => {
    return localStorage.getItem("kynrennetcore_theme") || "cyber-obsidian";
  });

  const [highContrast, setHighContrast] = useState(() => {
    return localStorage.getItem("kynrennetcore_highcontrast") === "true";
  });

  const [deviceIp, setDeviceIp] = useState("127.0.0.1");
  const [connectionType, setConnectionType] = useState("Ethernet Gigabit Link");
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [profileTab, setProfileTab] = useState<"profile" | "themes">("profile");

  // Local edit profile states
  const [editName, setEditName] = useState(userProfile.name);
  const [editEmail, setEditEmail] = useState(userProfile.email);
  const [editRole, setEditRole] = useState(userProfile.role);

  // Firebase Auth states
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [authInitialized, setAuthInitialized] = useState(false);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (user) {
        setCurrentUser(user);
        setUserProfile(prev => ({
          ...prev,
          name: user.displayName || prev.name,
          email: user.email || prev.email,
          role: "admin", // Standardize role for the UI to admin
          status: "Authorized Operator",
          operatorLevel: "LEVEL 5 SUPER-ADMIN"
        }));
      } else {
        setCurrentUser(null);
      }
      setAuthInitialized(true);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    localStorage.setItem("kynrennetcore_profile", JSON.stringify(userProfile));
  }, [userProfile]);

  useEffect(() => {
    localStorage.setItem("kynrennetcore_theme", currentTheme);
    localStorage.setItem("kynrennetcore_highcontrast", String(highContrast));
    const root = document.documentElement;
    
    if (highContrast) {
      root.classList.add("high-contrast");
      root.style.setProperty("--theme-bg", "#000000");
      root.style.setProperty("--theme-panel", "#000000");
      root.style.setProperty("--theme-border", "rgba(255, 255, 255, 0.4)");
      root.style.setProperty("--theme-accent", "#ffffff");
      root.style.setProperty("--theme-accent-hover", "#e5e5e5");
    } else {
      root.classList.remove("high-contrast");
      // Inject CSS variables for full system styling
      if (currentTheme === "amber-crt") {
        root.style.setProperty("--theme-bg", "#0b0702");
        root.style.setProperty("--theme-panel", "#140c03");
        root.style.setProperty("--theme-border", "rgba(245, 158, 11, 0.25)");
        root.style.setProperty("--theme-accent", "#f59e0b");
        root.style.setProperty("--theme-accent-hover", "#d97706");
      } else if (currentTheme === "matrix-green") {
        root.style.setProperty("--theme-bg", "#010602");
        root.style.setProperty("--theme-panel", "#030f05");
        root.style.setProperty("--theme-border", "rgba(16, 185, 129, 0.25)");
        root.style.setProperty("--theme-accent", "#10b981");
        root.style.setProperty("--theme-accent-hover", "#059669");
      } else if (currentTheme === "royal-steel") {
        root.style.setProperty("--theme-bg", "#111317");
        root.style.setProperty("--theme-panel", "#181b22");
        root.style.setProperty("--theme-border", "rgba(148, 163, 184, 0.25)");
        root.style.setProperty("--theme-accent", "#3b82f6");
        root.style.setProperty("--theme-accent-hover", "#2563eb");
      } else {
        // Default Cyber Obsidian
        root.style.setProperty("--theme-bg", "#050505");
        root.style.setProperty("--theme-panel", "#0A0A0A");
        root.style.setProperty("--theme-border", "rgba(255, 255, 255, 0.05)");
        root.style.setProperty("--theme-accent", "#6366f1");
        root.style.setProperty("--theme-accent-hover", "#4f46e5");
      }
    }
  }, [currentTheme, highContrast]);

  useEffect(() => {
    // Set current device local IP directly to local intranet addresses instead of fetching public IPs
    const savedIp = localStorage.getItem("nvr_device_ip");
    if (savedIp) {
      setDeviceIp(savedIp);
    } else {
      // Dynamic host IP discovery using local WebRTC candidate IP parsing
      getLocalIPAddress().then((localIp) => {
        setDeviceIp(localIp);
      }).catch(() => {
        setDeviceIp("192.168.1.100");
      });
    }
    setConnectionType("Intranet Gigabit PoE+ Switch Channel 7");

    // Detect browser speed / network type
    const nav = navigator as any;
    if (nav.connection) {
      const type = nav.connection.effectiveType || nav.connection.type;
      const speed = nav.connection.downlink ? `${nav.connection.downlink} Mbps` : "";
      if (type || speed) {
        setConnectionType(`Intranet Gigabit PoE+ Connection (${speed || "High Speed"})`);
      }
    }
  }, []);

  useEffect(() => {
    // Parse URL query parameter or hash for ?asset=asset_id or #asset=asset_id
    const handleUrlRouting = () => {
      const searchParams = new URLSearchParams(window.location.search);
      let assetId = searchParams.get("asset");
      
      if (!assetId) {
        // Fallback to hash parsing
        const hash = window.location.hash;
        if (hash && hash.includes("asset=")) {
          const match = hash.match(/asset=([^&]+)/);
          if (match) {
            assetId = match[1];
          }
        }
      }
      
      if (assetId) {
        setActiveMenu("dashboard");
        setHighlightedAssetId(assetId);
      }
    };

    // Run once on load
    handleUrlRouting();
    
    // Also handle dynamic navigations
    window.addEventListener("popstate", handleUrlRouting);
    return () => window.removeEventListener("popstate", handleUrlRouting);
  }, []);

  const handleSaveProfile = () => {
    setUserProfile({
      ...userProfile,
      name: editName,
      email: editEmail,
      role: editRole
    });
    setIsProfileOpen(false);
    handleAddLog({
      type: "active_session",
      severity: "info",
      message: "Operator profile parameters updated",
      details: `Profile: ${editName} (${editEmail}) registered locally.`
    });
  };

  // Main collections state
  const [assets, setAssets] = useState<Asset[]>([]);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [problems, setProblems] = useState<Problem[]>([]);
  const [changes, setChanges] = useState<Change[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [logs, setLogs] = useState<Log[]>([]);
  const [stacks, setStacks] = useState<Stack[]>([]);
  const [stocks, setStocks] = useState<Stock[]>([]);

  // Local-only config states
  const [groups, setGroups] = useState<Group[]>([
    { id: "grp_01", name: "Systems Admin", description: "Operations, patch panel routers access" },
    { id: "grp_02", name: "Front Desk POS Support", description: "Registers, printers, cash till hardware" }
  ]);
  const [entities, setEntities] = useState<Entity[]>([
    { id: "ent_01", name: "HQ Labs", description: "Corporate headquarters lab section" },
    { id: "ent_02", name: "HQ Operations", description: "Fulfillment and frontline services" }
  ]);
  const [rules, setRules] = useState<Rule[]>([
    { id: "rule_01", name: "Core Loop Alert Trigger", trigger: "Device Timeout", action: "Broadcast Alert Message", active: true },
    { id: "rule_02", name: "Admin Remote Login Watcher", trigger: "Manual Security Alarm", action: "Log Unauthorized Event Log", active: true }
  ]);
  const [slas, setSlas] = useState<SLA[]>([
    { id: "sla_01", name: "Critical System Outage", responseTime: 1, resolutionTime: 4 },
    { id: "sla_02", name: "Standard Hardware Request", responseTime: 4, resolutionTime: 24 }
  ]);
  const [reservations, setReservations] = useState<Reservation[]>([
    { id: "res_01", assetId: "asset_pc_01", assetName: "Core-PC-Admin", userEmail: "staff@company.com", startTime: "2026-06-25T10:00:00", endTime: "2026-06-25T12:00:00", status: "approved" }
  ]);
  const [savedSearches, setSavedSearches] = useState<SavedSearch[]>([
    { id: "ss_01", name: "Offline Switches", query: "type:network_device status:inactive", filters: "status:inactive" },
    { id: "ss_02", name: "High Latency Phones", query: "type:phone latency>20", filters: "latency:high" }
  ]);
  const [kbArticles, setKbArticles] = useState<KBArticle[]>([
    { id: "kb_01", title: "Configuring Switch Trunk Ports", content: "1. Access switch shell terminal.\n2. Run: configure terminal -> interface range g0/1-2 -> switchport mode trunk.\n3. Verify STP status.", category: "Networking / Diagnostic", views: 24, createdAt: new Date().toISOString() }
  ]);
  const [rssFeeds, setRssFeeds] = useState<RSSFeed[]>([
    { id: "rss_01", title: "US-CERT Bulletins", url: "https://cve.mitre.org", category: "Security" }
  ]);

  // Global settings
  const [remoteAccessLocked, setRemoteAccessLocked] = useState<boolean>(false);
  const [showTerminal, setShowTerminal] = useState<boolean>(true);

  // Automated Network Discovery State
  const [discoveryIntervalSetting, setDiscoveryIntervalSetting] = useState<"disabled" | "30s" | "2m" | "10m">("disabled");
  const [isDiscoveryScanning, setIsDiscoveryScanning] = useState<boolean>(false);
  const [discoveryProgress, setDiscoveryProgress] = useState<number>(0);
  const [discoveryLogs, setDiscoveryLogs] = useState<{ id: string; time: string; text: string; type: "info" | "success" | "warn" | "error" | "ip" }[]>([
    { id: "log_init_0", time: new Date().toLocaleTimeString(), text: "Network Discovery Engine initialized.", type: "info" },
    { id: "log_init_1", time: new Date().toLocaleTimeString(), text: "Monitoring subnet 192.168.1.0/24 (VLAN 10)", type: "info" }
  ]);
  const [discoveryLastRan, setDiscoveryLastRan] = useState<string>("Never");
  const [simulatedPlugs, setSimulatedPlugs] = useState<{ [ip: string]: boolean }>({});

  const assetsRef = useRef<Asset[]>([]);
  const simulatedPlugsRef = useRef<{ [ip: string]: boolean }>({});

  useEffect(() => {
    assetsRef.current = assets;
  }, [assets]);

  useEffect(() => {
    simulatedPlugsRef.current = simulatedPlugs;
  }, [simulatedPlugs]);

  const runSubnetScan = () => {
    if (isDiscoveryScanning) return;
    setIsDiscoveryScanning(true);
    setDiscoveryProgress(0);
    
    const startTime = new Date().toLocaleTimeString();
    setDiscoveryLogs(prev => [
      { id: `log_${Date.now()}_start`, time: startTime, text: `[START] Initiating scheduled subnet scan on 192.168.1.0/24...`, type: "info" },
      ...prev
    ]);

    const pool = [
      { name: "Subnet-WiFi-AP-01", type: "network_device" as const, ipAddress: "192.168.1.15", serial: "SN-AP-4402-WF", location: "HQ Cafeteria Ceiling" },
      { name: "Support-PC-Desk3", type: "computer" as const, ipAddress: "192.168.1.120", serial: "SN-PC-2299-DK", location: "HQ - Floor 1 Support Desk" },
      { name: "Finance-PC-Vault", type: "computer" as const, ipAddress: "192.168.1.140", serial: "SN-PC-8811-VL", location: "Finance Office Room 4" },
      { name: "Breakroom-VoIP", type: "phone" as const, ipAddress: "192.168.1.108", serial: "SN-PH-3344-BR", location: "Staff Break Room" },
      { name: "IoT-Thermostat-01", type: "network_device" as const, ipAddress: "192.168.1.80", serial: "SN-TH-7733-TM", location: "Server Room A" }
    ];

    let currentIpIndex = 1;
    const maxIps = 254;
    const intervalTime = 30;

    const interval = setInterval(async () => {
      const progressPercent = Math.min(100, Math.floor((currentIpIndex / maxIps) * 100));
      setDiscoveryProgress(progressPercent);

      const currentIp = `192.168.1.${currentIpIndex}`;
      const registeredAsset = assetsRef.current.find(a => a.ipAddress === currentIp);
      const poolDevice = pool.find(d => d.ipAddress === currentIp);
      const isPlugged = simulatedPlugsRef.current[currentIp] !== false;

      if (registeredAsset) {
        if (!isPlugged) {
          if (registeredAsset.status !== "inactive") {
            await handleUpdateAsset(registeredAsset.id, { status: "inactive" });
            setDiscoveryLogs(prev => [
              {
                id: `log_lost_${Date.now()}_${currentIp}`,
                time: new Date().toLocaleTimeString(),
                text: `[LOST] Registered device '${registeredAsset.name}' at ${currentIp} did not respond. Asset Register set to INACTIVE.`,
                type: "error"
              },
              ...prev
            ]);
            handleAddLog({
              type: "connection_failure",
              severity: "critical",
              message: `Subnet Discovery: Node disconnected`,
              details: `Node '${registeredAsset.name}' at ${currentIp} is unreachable. Status set to inactive.`
            });
          } else {
            setDiscoveryLogs(prev => [
              {
                id: `log_ping_fail_${Date.now()}_${currentIp}`,
                time: new Date().toLocaleTimeString(),
                text: `Ping ${currentIp} ... TIMEOUT (unreachable)`,
                type: "warn"
              },
              ...prev
            ]);
          }
        } else {
          if (registeredAsset.status === "inactive") {
            await handleUpdateAsset(registeredAsset.id, { status: "active" });
            setDiscoveryLogs(prev => [
              {
                id: `log_found_${Date.now()}_${currentIp}`,
                time: new Date().toLocaleTimeString(),
                text: `[RECONNECTED] Registered device '${registeredAsset.name}' at ${currentIp} responded. Restoring status to ACTIVE.`,
                type: "success"
              },
              ...prev
            ]);
            handleAddLog({
              type: "diagnostic",
              severity: "info",
              message: `Subnet Discovery: Node recovered`,
              details: `Node '${registeredAsset.name}' at ${currentIp} recovered connection. Status set to active.`
            });
          } else {
            if (currentIpIndex % 20 === 0 || currentIpIndex === 1 || currentIpIndex === 2 || currentIpIndex === 20 || currentIpIndex === 50 || currentIpIndex === 100 || currentIpIndex === 102) {
              setDiscoveryLogs(prev => [
                {
                  id: `log_ping_${Date.now()}_${currentIp}`,
                  time: new Date().toLocaleTimeString(),
                  text: `Ping ${currentIp} ... SUCCESS (RTT=${registeredAsset.ping || 4}ms, ${registeredAsset.name})`,
                  type: "success"
                },
                ...prev
              ]);
            }
          }
        }
      } else if (poolDevice) {
        if (isPlugged) {
          const alreadyRegistered = assetsRef.current.some(a => a.name === poolDevice.name);
          if (!alreadyRegistered) {
            setDiscoveryLogs(prev => [
              {
                id: `log_new_${Date.now()}_${currentIp}`,
                time: new Date().toLocaleTimeString(),
                text: `[DISCOVERED] New device detected at ${currentIp} (${poolDevice.name}). Registering to inventory.`,
                type: "success"
              },
              ...prev
            ]);
            
            await handleAddAsset({
              name: poolDevice.name,
              type: poolDevice.type,
              status: "active",
              serial: poolDevice.serial,
              ipAddress: poolDevice.ipAddress,
              macAddress: `00:E0:4C:${Math.floor(Math.random() * 89 + 10)}:${Math.floor(Math.random() * 89 + 10)}:${Math.floor(Math.random() * 89 + 10)}`,
              location: poolDevice.location,
              assignedTo: "",
              acceptanceStatus: "none"
            });

            handleAddLog({
              type: "diagnostic",
              severity: "info",
              message: `Subnet Discovery: New device registered`,
              details: `Detected and auto-registered new device '${poolDevice.name}' at ${currentIp} to the Asset Register.`
            });
          }
        }
      } else {
        if (currentIpIndex % 40 === 0) {
          setDiscoveryLogs(prev => [
            {
              id: `log_empty_${Date.now()}_${currentIp}`,
              time: new Date().toLocaleTimeString(),
              text: `Ping ${currentIp} ... TIMEOUT`,
              type: "ip"
            },
            ...prev
          ]);
        }
      }

      currentIpIndex += 3;

      if (currentIpIndex >= maxIps) {
        clearInterval(interval);
        setDiscoveryProgress(100);
        setIsDiscoveryScanning(false);
        const endTime = new Date().toLocaleTimeString();
        setDiscoveryLastRan(endTime);
        setDiscoveryLogs(prev => [
          { id: `log_${Date.now()}_end`, time: endTime, text: `[FINISHED] Subnet scan complete. Asset Register synchronized.`, type: "info" },
          ...prev
        ]);
      }
    }, intervalTime);
  };

  useEffect(() => {
    if (discoveryIntervalSetting === "disabled") return;

    let intervalMs = 120000; // default 2m
    if (discoveryIntervalSetting === "30s") intervalMs = 30000;
    if (discoveryIntervalSetting === "10m") intervalMs = 600000;

    const timer = setInterval(() => {
      if (!isDiscoveryScanning) {
        runSubnetScan();
      }
    }, intervalMs);

    return () => clearInterval(timer);
  }, [discoveryIntervalSetting, isDiscoveryScanning]);

  // Simulated outbound SMTP email states
  const [dispatchedEmail, setDispatchedEmail] = useState<any>(null);
  const [showDispatchOverlay, setShowDispatchOverlay] = useState<boolean>(false);
  const [smtpOverlayLogs, setSmtpOverlayLogs] = useState<string[]>([]);
  const [isSendingSimulatedEmail, setIsSendingSimulatedEmail] = useState<boolean>(false);

  // Simulate active SMTP email dispatch in overlay console
  const simulateSMTPDispatch = (details: any) => {
    setDispatchedEmail(details);
    setShowDispatchOverlay(true);
    setSmtpOverlayLogs([]);
    setIsSendingSimulatedEmail(true);

    let step = 0;
    const currentLogs: string[] = [];
    const addLine = (line: string) => {
      currentLogs.push(line);
      setSmtpOverlayLogs([...currentLogs]);
    };

    addLine(`[SYSTEM] Initializing SMTP connection sequence to mail server ${details.smtpHost}:${details.smtpPort}...`);

    const interval = setInterval(() => {
      switch (step) {
        case 0:
          addLine(`[SYSTEM] Resolving hostname and opening secure transmission socket...`);
          break;
        case 1:
          if (details.smtpSecurity === "tls" || details.smtpSecurity === "ssl") {
            addLine(`[TLS] Negotiated TLS_AES_256_GCM_SHA384 encrypted session successfully.`);
          } else {
            addLine(`[SYSTEM] Socket channel connected in Plaintext.`);
          }
          break;
        case 2:
          addLine(`S: 220 ${details.smtpHost} ESMTP Postfix Service Ready`);
          break;
        case 3:
          addLine(`C: EHLO netcore.gateway`);
          break;
        case 4:
          addLine(`S: 250-${details.smtpHost} Hello gateway.netcore, pleased to meet you`);
          addLine(`S: 250-AUTH LOGIN PLAIN`);
          addLine(`S: 250-8BITMIME`);
          addLine(`S: 250 SIZE 35651584`);
          break;
        case 5:
          addLine(`C: AUTH LOGIN`);
          break;
        case 6:
          addLine(`S: 334 VXNlcm5hbWU6 (Base64 Request for Username)`);
          break;
        case 7:
          addLine(`C: ${btoa(details.smtpUsername || "admin").slice(0, 10)}...`);
          break;
        case 8:
          addLine(`S: 334 UGFzc3dvcmQ6 (Base64 Request for Password)`);
          break;
        case 9:
          addLine(`C: ****************`);
          break;
        case 10:
          addLine(`S: 235 2.7.0 Authentication successful. Gateway open.`);
          break;
        case 11:
          addLine(`C: MAIL FROM:<${details.senderEmail}>`);
          break;
        case 12:
          addLine(`S: 250 2.1.0 <${details.senderEmail}>... Sender ok`);
          break;
        case 13:
          addLine(`C: RCPT TO:<${details.recipient}>`);
          break;
        case 14:
          addLine(`S: 250 2.1.5 <${details.recipient}>... Recipient ok`);
          break;
        case 15:
          addLine(`C: DATA`);
          break;
        case 16:
          addLine(`S: 354 Start mail input; end with <CR><LF>.<CR><LF>`);
          break;
        case 17:
          addLine(`C: Subject: ${details.subject}`);
          addLine(`C: From: "${details.senderName}" <${details.senderEmail}>`);
          addLine(`C: To: <${details.recipient}>`);
          addLine(`C: MIME-Version: 1.0`);
          addLine(`C: Content-Type: text/html; charset="UTF-8"`);
          addLine(`C: [MIME Message Body Stream - ${details.body.length} bytes]`);
          addLine(`C: .`);
          break;
        case 18:
          addLine(`S: 250 2.0.0 Ok: queued message successfully as queue_id_${Math.floor(Math.random() * 900000 + 100000)}`);
          break;
        case 19:
          addLine(`C: QUIT`);
          break;
        case 20:
          addLine(`S: 221 2.0.0 ${details.smtpHost} closing channel. Bye!`);
          addLine(`[SUCCESS] Automated hardware custody email successfully delivered to ${details.recipient}!`);
          setIsSendingSimulatedEmail(false);
          break;
        default:
          clearInterval(interval);
          break;
      }
      step++;
    }, 250);
  };

  // Initialize and seed Firebase DB on mount
  useEffect(() => {
    async function initialize() {
      await seedDatabaseIfEmpty();
    }
    initialize();

    // Setup Snapshot listeners for real-time synchronization
    const unsubscribeAssets = onSnapshot(collection(db, "assets"), (snap) => {
      const data: Asset[] = [];
      snap.forEach(doc => data.push(doc.data() as Asset));
      setAssets(data);
    });

    const unsubscribeTickets = onSnapshot(collection(db, "tickets"), (snap) => {
      const data: Ticket[] = [];
      snap.forEach(doc => data.push(doc.data() as Ticket));
      setTickets(data);
    });

    const unsubscribeProblems = onSnapshot(collection(db, "problems"), (snap) => {
      const data: Problem[] = [];
      snap.forEach(doc => data.push(doc.data() as Problem));
      setProblems(data);
    });

    const unsubscribeChanges = onSnapshot(collection(db, "changes"), (snap) => {
      const data: Change[] = [];
      snap.forEach(doc => data.push(doc.data() as Change));
      setChanges(data);
    });

    const unsubscribeProjects = onSnapshot(collection(db, "projects"), (snap) => {
      const data: Project[] = [];
      snap.forEach(doc => data.push(doc.data() as Project));
      setProjects(data);
    });

    const unsubscribeUsers = onSnapshot(collection(db, "users"), (snap) => {
      const data: User[] = [];
      snap.forEach(doc => data.push(doc.data() as User));
      setUsers(data);
    });

    const unsubscribeStacks = onSnapshot(collection(db, "stacks"), (snap) => {
      const data: Stack[] = [];
      snap.forEach(doc => data.push(doc.data() as Stack));
      setStacks(data);
    });

    const unsubscribeStocks = onSnapshot(collection(db, "stocks"), (snap) => {
      const data: Stock[] = [];
      snap.forEach(doc => data.push(doc.data() as Stock));
      setStocks(data);
    });

    // We can query logs ordered by timestamp to keep diagnostics linear
    const unsubscribeLogs = onSnapshot(collection(db, "logs"), (snap) => {
      const data: Log[] = [];
      snap.forEach(doc => data.push(doc.data() as Log));
      setLogs(data.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()));
    });

    return () => {
      unsubscribeAssets();
      unsubscribeTickets();
      unsubscribeProblems();
      unsubscribeChanges();
      unsubscribeProjects();
      unsubscribeUsers();
      unsubscribeStacks();
      unsubscribeStocks();
      unsubscribeLogs();
    };
  }, []);

  // Write a new log entry to Firebase (Synchronized)
  const handleAddLog = async (newLog: Omit<Log, "id" | "timestamp">) => {
    try {
      const id = `log_${Date.now()}`;
      const timestamp = new Date().toISOString();
      const docRef = doc(db, "logs", id);
      await setDoc(docRef, { ...newLog, id, timestamp });
    } catch (e) {
      console.error("Error writing logs to Firestore", e);
    }
  };

  // Switch Port Trigger Sync
  const handleUpdateAssetPorts = async (assetId: string, ports: boolean[]) => {
    try {
      const docRef = doc(db, "assets", assetId);
      await updateDoc(docRef, { ports });
    } catch (e) {
      console.error("Failed to update asset ports:", e);
    }
  };

  const handleTriggerRemotePort = async (assetId: string, portIndex: number, isUp: boolean) => {
    try {
      const asset = assets.find(a => a.id === assetId);
      if (asset && asset.ports) {
        const nextPorts = [...asset.ports];
        nextPorts[portIndex] = isUp;
        await handleUpdateAssetPorts(assetId, nextPorts);
      }
    } catch (e) {
      console.error("Failed to update port over sockets:", e);
    }
  };

  // Confirm Device Acceptance Sync
  const handleConfirmAssetAcceptance = async (assetId: string) => {
    try {
      const docRef = doc(db, "assets", assetId);
      await updateDoc(docRef, { acceptanceStatus: "accepted" });

      // Generate simulated email log
      await handleAddLog({
        type: "active_session",
        severity: "info",
        message: "Device Acceptance Acknowledged",
        details: `Simulated confirmation SMTP receipt dispatched successfully to user. Asset: ${assetId}. Status updated in Firestore.`
      });
    } catch (e) {
      console.error("Failed to accept device receipt:", e);
    }
  };

  // Add Incident Ticket Sync
  const handleAddTicket = async (ticket: Omit<Ticket, "id" | "createdAt" | "updatedAt">) => {
    try {
      const id = `ticket_${Date.now()}`;
      const docRef = doc(db, "tickets", id);
      await setDoc(docRef, {
        ...ticket,
        id,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      });
      // Diagnostic Log
      await handleAddLog({
        type: "diagnostic",
        severity: "info",
        message: `Incident created: ${ticket.title}`,
        details: `Requester: ${ticket.requesterEmail}. Registered to helpdesk database.`
      });
    } catch (e) {
      console.error("Failed adding incident ticket:", e);
    }
  };

  // Solve Incident Ticket Sync
  const handleUpdateTicketStatus = async (ticketId: string, status: Ticket["status"]) => {
    try {
      const docRef = doc(db, "tickets", ticketId);
      await updateDoc(docRef, { status, updatedAt: new Date().toISOString() });
    } catch (e) {
      console.error("Failed solving ticket:", e);
    }
  };

  // Add Problem File Sync
  const handleAddProblem = async (problem: Omit<Problem, "id" | "createdAt">) => {
    try {
      const id = `prob_${Date.now()}`;
      const docRef = doc(db, "problems", id);
      await setDoc(docRef, {
        ...problem,
        id,
        createdAt: new Date().toISOString()
      });
    } catch (e) {
      console.error("Failed logging system problem:", e);
    }
  };

  // Add RFC Change request Sync
  const handleAddChange = async (change: Omit<Change, "id" | "createdAt">) => {
    try {
      const id = `change_${Date.now()}`;
      const docRef = doc(db, "changes", id);
      await setDoc(docRef, {
        ...change,
        id,
        createdAt: new Date().toISOString()
      });
    } catch (e) {
      console.error("Failed scheduling RFC Change request:", e);
    }
  };

  // Add IT Project Sync
  const handleAddProject = async (proj: Omit<Project, "id">) => {
    try {
      const id = `proj_${Date.now()}`;
      const docRef = doc(db, "projects", id);
      await setDoc(docRef, { ...proj, id });
    } catch (e) {
      console.error("Failed adding project:", e);
    }
  };

  // Add User Sync
  const handleAddUser = async (u: Omit<User, "id">) => {
    try {
      const id = `usr_${Date.now()}`;
      const docRef = doc(db, "users", id);
      await setDoc(docRef, { ...u, id });
    } catch (e) {
      console.error("Failed adding user:", e);
    }
  };

  // Delete User Sync
  const handleDeleteUser = async (userId: string) => {
    try {
      const docRef = doc(db, "users", userId);
      await deleteDoc(docRef);
    } catch (e) {
      console.error("Failed deleting user:", e);
    }
  };

  // Stack Systems CRUD Sync
  const handleAddStack = async (stack: Omit<Stack, "id" | "createdAt" | "updatedAt">) => {
    try {
      const id = `stack_${Date.now()}`;
      const docRef = doc(db, "stacks", id);
      const timestamp = new Date().toISOString();
      await setDoc(docRef, {
        ...stack,
        id,
        createdAt: timestamp,
        updatedAt: timestamp
      });
    } catch (e) {
      console.error("Failed adding stack assembly:", e);
    }
  };

  const handleUpdateStack = async (stackId: string, updates: Partial<Stack>) => {
    try {
      const docRef = doc(db, "stacks", stackId);
      await updateDoc(docRef, {
        ...updates,
        updatedAt: new Date().toISOString()
      });
    } catch (e) {
      console.error("Failed updating stack assembly:", e);
    }
  };

  const handleDeleteStack = async (stackId: string) => {
    try {
      const docRef = doc(db, "stacks", stackId);
      await deleteDoc(docRef);
    } catch (e) {
      console.error("Failed deleting stack assembly:", e);
    }
  };

  // Asset CRUD Management Sync
  const handleAddAsset = async (asset: Omit<Asset, "id" | "lastSeen" | "ping" | "latency" | "ports">) => {
    try {
      const id = `asset_${Date.now()}`;
      const docRef = doc(db, "assets", id);
      const timestamp = new Date().toISOString();
      await setDoc(docRef, {
        ...asset,
        id,
        ping: Math.floor(Math.random() * 20) + 2,
        latency: Math.floor(Math.random() * 10) + 1,
        ports: Array(8).fill(false).map(() => Math.random() > 0.4),
        lastSeen: timestamp
      });

      if (asset.assignedTo) {
        try {
          const emailDetails = await dispatchDeviceAssignmentEmail(
            asset.assignedTo,
            asset.name,
            asset.ipAddress || "dynamic IP",
            asset.serial || "SN-UNKNOWN",
            asset.type
          );
          simulateSMTPDispatch(emailDetails);
        } catch (mailErr) {
          console.error("Failed to simulate SMTP assignment email dispatch:", mailErr);
        }

        // Also write in-app message
        try {
          const messageContent = `IT CUSTODY ASSIGNMENT ALERTS: Hardware asset "${asset.name}" (Type: ${asset.type}) has been assigned to you.
Asset Serial Code: ${asset.serial || "SN-UNKNOWN"}
Target IP Configuration: ${asset.ipAddress || "dynamic IP"}
Authorized Operator: ${userProfile?.name || "System"}
Timestamp: ${timestamp}

Please confirm visual inspection and physical custody of this node by clicking Acknowledge Receipt below.`;

          await addDoc(collection(db, "messages"), {
            senderId: "system",
            senderName: "SYSTEM GATEWAY",
            senderEmail: "gateway@kynrennetcore.corp",
            receiverId: asset.assignedTo,
            receiverEmail: asset.assignedTo,
            receiverName: asset.assignedTo.split("@")[0],
            content: messageContent,
            timestamp: timestamp,
            isRead: false,
            isSystem: true,
            acknowledgementStatus: "pending",
            relatedAssetId: id,
            relatedAssetName: asset.name
          });
        } catch (msgErr) {
          console.error("Failed to generate in-app assignment alert:", msgErr);
        }
      }
    } catch (e) {
      console.error("Failed adding asset:", e);
    }
  };

  const handleUpdateAsset = async (assetId: string, updates: Partial<Asset>) => {
    try {
      const asset = assets.find(a => a.id === assetId);
      const docRef = doc(db, "assets", assetId);
      const timestamp = new Date().toISOString();
      await updateDoc(docRef, {
        ...updates,
        lastSeen: timestamp
      });

      // Trigger automatic assignment email if recipient assigned or changed
      if (updates.assignedTo && (!asset || asset.assignedTo !== updates.assignedTo)) {
        try {
          const emailDetails = await dispatchDeviceAssignmentEmail(
            updates.assignedTo,
            updates.name || asset?.name || "Enterprise Node",
            updates.ipAddress || asset?.ipAddress || "dynamic IP",
            updates.serial || asset?.serial || "SN-UNKNOWN",
            updates.type || asset?.type || "workstation"
          );
          simulateSMTPDispatch(emailDetails);
        } catch (mailErr) {
          console.error("Failed to simulate SMTP assignment email dispatch:", mailErr);
        }

        // Also write in-app message
        try {
          const messageContent = `IT CUSTODY ASSIGNMENT ALERTS: Hardware asset "${updates.name || asset?.name || "Enterprise Node"}" (Type: ${updates.type || asset?.type || "workstation"}) has been assigned to you.
Asset Serial Code: ${updates.serial || asset?.serial || "SN-UNKNOWN"}
Target IP Configuration: ${updates.ipAddress || asset?.ipAddress || "dynamic IP"}
Authorized Operator: ${userProfile?.name || "System"}
Timestamp: ${timestamp}

Please confirm visual inspection and physical custody of this node by clicking Acknowledge Receipt below.`;

          await addDoc(collection(db, "messages"), {
            senderId: "system",
            senderName: "SYSTEM GATEWAY",
            senderEmail: "gateway@kynrennetcore.corp",
            receiverId: updates.assignedTo,
            receiverEmail: updates.assignedTo,
            receiverName: updates.assignedTo.split("@")[0],
            content: messageContent,
            timestamp: timestamp,
            isRead: false,
            isSystem: true,
            acknowledgementStatus: "pending",
            relatedAssetId: assetId,
            relatedAssetName: updates.name || asset?.name || "Enterprise Node"
          });
        } catch (msgErr) {
          console.error("Failed to generate in-app assignment alert:", msgErr);
        }
      }
    } catch (e) {
      console.error("Failed updating asset:", e);
    }
  };

  const handleDeleteAsset = async (assetId: string) => {
    try {
      const docRef = doc(db, "assets", assetId);
      await deleteDoc(docRef);
    } catch (e) {
      console.error("Failed deleting asset:", e);
    }
  };

  // Extra addition actions (Local fallback write or Firestore equivalents)
  const handleAddGroup = (g: Omit<Group, "id">) => {
    setGroups(prev => [...prev, { ...g, id: `grp_${Date.now()}` }]);
  };
  const handleAddEntity = (ent: Omit<Entity, "id">) => {
    setEntities(prev => [...prev, { ...ent, id: `ent_${Date.now()}` }]);
  };
  const handleAddRule = (r: Omit<Rule, "id">) => {
    setRules(prev => [...prev, { ...r, id: `rule_${Date.now()}` }]);
  };
  const handleAddSLA = (s: Omit<SLA, "id">) => {
    setSlas(prev => [...prev, { ...s, id: `sla_${Date.now()}` }]);
  };
  const handleToggleRule = (id: string, active: boolean) => {
    setRules(prev => prev.map(r => r.id === id ? { ...r, active } : r));
  };

  // Device type counts
  const countByType = (type: Asset["type"]) => assets.filter(a => a.type === type).length;
  const criticalAlertsCount = logs.filter(l => l.severity === "critical" && l.type === "security_alert").length;

  if (!authInitialized) {
    return (
      <div className="min-h-screen bg-[#050505] flex flex-col items-center justify-center font-mono space-y-4">
        <div className="w-8 h-8 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
        <p className="text-[10px] text-slate-500 uppercase tracking-widest font-bold">SYNCHRONIZING CRYPTO ENGINES...</p>
      </div>
    );
  }

  if (!currentUser) {
    return (
      <SignInPage 
        onAuthSuccess={(profile) => {
          setUserProfile({
            name: profile.name,
            email: profile.email,
            role: profile.role,
            avatarSeed: profile.name.toLowerCase().replace(/\s+/g, "_"),
            status: "Authorized Operator",
            operatorLevel: profile.role === "admin" ? "LEVEL 5 SUPER-ADMIN" : profile.role === "technician" ? "LEVEL 3 TECHNICIAN" : "LEVEL 1 OPERATOR"
          });
        }} 
      />
    );
  }

  return (
    <div 
      className="min-h-screen text-slate-300 flex flex-col font-sans select-none antialiased selection:bg-indigo-500 selection:text-white transition-colors duration-300"
      style={{ backgroundColor: "var(--theme-bg, #050505)" }}
    >
      {/* Upper Status Ribbon */}
      <header 
        className="sticky top-0 z-50 border-b px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-4 shrink-0 transition-colors duration-300"
        style={{ backgroundColor: "var(--theme-panel, #0A0A0A)", borderColor: "var(--theme-border, rgba(255,255,255,0.05))" }}
      >
        <div className="flex items-center space-x-3">
          <div className="w-8 h-8 bg-emerald-500 rounded flex items-center justify-center text-black font-bold shrink-0">
            KN
          </div>
          <div>
            <h1 className="text-sm font-semibold tracking-tight text-white uppercase">
              KYNRENNETCORE <span className="text-slate-500 font-light italic ml-1">Infra-OS v4.2</span>
            </h1>
            <p className="text-[10px] text-slate-500 font-mono tracking-wider">IT Infrastructure &amp; Core Security Matrix</p>
          </div>
        </div>

        {/* Global persistent search bar */}
        <div className="relative w-full max-w-md mx-auto sm:mx-4 font-mono text-xs">
          <div className="relative flex items-center bg-black/40 border border-white/10 focus-within:border-indigo-500/50 rounded-lg px-2.5 py-1.5 transition duration-150">
            <Search className="h-4 w-4 text-slate-500 shrink-0 mr-2" />
            <input
              ref={searchInputRef}
              type="text"
              placeholder="Search assets, tickets, logs... (Press '/' to focus)"
              value={globalSearchQuery}
              onChange={(e) => setGlobalSearchQuery(e.target.value)}
              onFocus={() => setIsSearchFocused(true)}
              className="w-full bg-transparent text-slate-100 placeholder-slate-500 focus:outline-none"
            />
            {globalSearchQuery && (
              <button 
                onClick={() => setGlobalSearchQuery("")}
                className="text-slate-500 hover:text-white p-0.5 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
            <kbd className="hidden sm:inline-block px-1.5 py-0.5 text-[9px] font-sans font-medium text-slate-400 bg-white/5 border border-white/10 rounded ml-1.5">
              /
            </kbd>
          </div>

          {/* Search Dropdown Overlay */}
          {isSearchFocused && globalSearchQuery.trim() && (
            <>
              <div 
                className="fixed inset-0 z-40 bg-transparent" 
                onClick={() => setIsSearchFocused(false)} 
              />
              <div 
                className="absolute top-full left-0 right-0 mt-2 max-h-[400px] overflow-y-auto bg-black border border-white/10 rounded-xl p-3 shadow-2xl z-50 scrollbar-thin"
                style={{ 
                  backgroundColor: "rgba(10, 10, 10, 0.98)", 
                  borderColor: "var(--theme-border, rgba(255,255,255,0.1))",
                  boxShadow: "0 20px 40px -5px rgba(0,0,0,0.8)"
                }}
              >
                {searchResults.totalCount === 0 ? (
                  <div className="text-center py-6 text-slate-500">
                    <HelpCircle className="h-6 w-6 mx-auto mb-2 text-slate-600 animate-pulse" />
                    No resolved network nodes found matching query string.
                  </div>
                ) : (
                  <div className="space-y-4">
                    {/* Category: Assets */}
                    {searchResults.assets.length > 0 && (
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-[10px] text-slate-500 border-b border-white/5 pb-1 uppercase tracking-wider">
                          <span>Assets Register ({searchResults.assets.length})</span>
                          <span className="text-[9px] text-indigo-400">Quick-Nav Link Available</span>
                        </div>
                        <div className="space-y-1">
                          {searchResults.assets.map(asset => (
                            <button
                              key={asset.id}
                              onClick={() => handleSelectSearchAsset(asset.id)}
                              className="w-full text-left p-2 hover:bg-white/5 rounded-lg border border-transparent hover:border-white/5 transition flex items-center justify-between cursor-pointer group"
                            >
                              <div className="flex items-center space-x-2 truncate">
                                <Server className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                                <span className="font-semibold text-white truncate">
                                  {highlightSearchText(asset.name, globalSearchQuery)}
                                </span>
                                <span className="text-slate-500 text-[10px] truncate max-w-[80px]">
                                  ({highlightSearchText(asset.id, globalSearchQuery)})
                                </span>
                              </div>
                              <div className="flex items-center space-x-2 shrink-0 font-mono text-[10px]">
                                {asset.ipAddress && (
                                  <span className="text-slate-400 mr-1">{highlightSearchText(asset.ipAddress, globalSearchQuery)}</span>
                                )}
                                <span className={`px-1.5 py-0.5 rounded text-[8px] uppercase font-bold border ${
                                  asset.status === "active" ? "bg-emerald-500/10 border-emerald-500/25 text-emerald-400" : "bg-rose-500/10 border-rose-500/25 text-rose-400"
                                }`}>
                                  {asset.status}
                                </span>
                              </div>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Category: Tickets */}
                    {searchResults.tickets.length > 0 && (
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-[10px] text-slate-500 border-b border-white/5 pb-1 uppercase tracking-wider">
                          <span>Incident Tickets ({searchResults.tickets.length})</span>
                          <span className="text-[9px] text-indigo-400">Quick-Nav Link Available</span>
                        </div>
                        <div className="space-y-1">
                          {searchResults.tickets.map(ticket => (
                            <button
                              key={ticket.id}
                              onClick={() => handleSelectSearchTicket(ticket.id)}
                              className="w-full text-left p-2 hover:bg-white/5 rounded-lg border border-transparent hover:border-white/5 transition flex items-center justify-between cursor-pointer group"
                            >
                              <div className="flex items-center space-x-2 truncate">
                                <LifeBuoy className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                                <div className="truncate flex flex-col">
                                  <span className="font-semibold text-white truncate">
                                    {highlightSearchText(ticket.title, globalSearchQuery)}
                                  </span>
                                  <span className="text-slate-500 text-[10px] truncate max-w-[200px]">
                                    {highlightSearchText(ticket.description, globalSearchQuery)}
                                  </span>
                                </div>
                              </div>
                              <div className="flex items-center space-x-2 shrink-0 font-mono text-[10px]">
                                <span className={`px-1.5 py-0.5 rounded text-[8px] uppercase font-bold border ${
                                  ticket.priority === "urgent" || ticket.priority === "high" ? "bg-rose-500/10 border-rose-500/25 text-rose-400" : "bg-white/5 border-white/10 text-slate-400"
                                }`}>
                                  {ticket.priority}
                                </span>
                              </div>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Category: Logs */}
                    {searchResults.logs.length > 0 && (
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-[10px] text-slate-500 border-b border-white/5 pb-1 uppercase tracking-wider">
                          <span>Diagnostic Logs ({searchResults.logs.length})</span>
                          <span className="text-[9px] text-indigo-400">Quick-Nav Link Available</span>
                        </div>
                        <div className="space-y-1">
                          {searchResults.logs.map(log => (
                            <button
                              key={log.id}
                              onClick={() => handleSelectSearchLog(log.id)}
                              className="w-full text-left p-2 hover:bg-white/5 rounded-lg border border-transparent hover:border-white/5 transition flex items-center justify-between cursor-pointer group"
                            >
                              <div className="flex items-center space-x-2 truncate">
                                <Terminal className="h-3.5 w-3.5 text-indigo-400 shrink-0" />
                                <div className="truncate flex flex-col">
                                  <span className="font-semibold text-white truncate">
                                    {highlightSearchText(log.message, globalSearchQuery)}
                                  </span>
                                  <span className="text-slate-500 text-[10px] truncate max-w-[200px]">
                                    {highlightSearchText(log.details, globalSearchQuery)}
                                  </span>
                                </div>
                              </div>
                              <div className="flex items-center space-x-2 shrink-0 font-mono text-[10px]">
                                <span className={`px-1.5 py-0.5 rounded text-[8px] uppercase font-bold border ${
                                  log.severity === "critical" ? "bg-rose-500/10 border-rose-500/25 text-rose-400" : "bg-white/5 border-white/10 text-slate-400"
                                }`}>
                                  {log.severity}
                                </span>
                              </div>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {/* Global stats bar */}
        <div className="flex flex-wrap gap-3 text-xs font-mono justify-end items-center">
          {/* Live client device telemetry IP & ISP name */}
          <div className="bg-white/5 border border-white/5 px-3 py-1 rounded-md flex items-center space-x-2">
            <span className="w-2 h-2 rounded-full bg-indigo-500 animate-pulse"></span>
            <span className="text-indigo-400 font-bold">CLIENT NODE: {deviceIp}</span>
            <span className="text-slate-500 text-[10px] uppercase truncate max-w-[140px]" title={connectionType}>
              {connectionType.substring(0, 20)}
            </span>
          </div>

          <div className="bg-white/5 border border-white/5 px-3 py-1 rounded-md flex items-center space-x-2">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
            <span className="text-emerald-400 font-bold">CLOUD INTEGRATION</span>
            <span className="text-slate-500 text-[10px]">12ms</span>
          </div>

          <div className="bg-white/5 border border-white/5 px-3 py-1 rounded-md flex items-center space-x-2">
            <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse"></span>
            <span className="text-rose-400 font-bold">{criticalAlertsCount} SECURITY ALERTS</span>
          </div>

          <button
            onClick={() => setShowTerminal(prev => !prev)}
            className={`px-3 py-1 rounded-md border text-xs font-mono flex items-center space-x-2 transition cursor-pointer ${
              showTerminal 
                ? "bg-indigo-600/10 border-indigo-500/35 text-indigo-400 font-bold" 
                : "bg-white/5 border-white/5 text-slate-400 hover:text-white"
            }`}
          >
            <Terminal className="h-3.5 w-3.5" />
            <span>TERMINAL</span>
          </button>

          {/* High-Contrast Outage HUD toggle for server-room low-light operations */}
          <button
            onClick={() => {
              const next = !highContrast;
              setHighContrast(next);
              handleAddLog({
                type: "diagnostic",
                severity: next ? "warning" : "info",
                message: next ? "Emergency High-Contrast HUD Enabled" : "Standard color profile restored",
                details: next ? "UI forced to high-contrast monochrome matrix for low-light server room operations." : "Restored system standard colors."
              });
            }}
            className={`px-3 py-1 rounded-md border text-xs font-mono flex items-center space-x-1.5 transition cursor-pointer ${
              highContrast 
                ? "bg-white text-black border-white font-black animate-pulse" 
                : "bg-yellow-500/10 border-yellow-500/25 text-yellow-500 hover:bg-yellow-500/20 font-bold"
            }`}
            title="Toggle System-Wide High Contrast Monochrome for Low-Light / Outage Maintenance"
          >
            <ShieldAlert className="h-3.5 w-3.5" />
            <span>{highContrast ? "HIGH-CONTRAST" : "OUTAGE HUD"}</span>
          </button>

          {/* User Profile & Theme popover trigger button */}
          <button
            onClick={() => {
              setEditName(userProfile.name);
              setEditEmail(userProfile.email);
              setEditRole(userProfile.role);
              setIsProfileOpen(!isProfileOpen);
            }}
            className="flex items-center space-x-2 bg-indigo-600 hover:bg-indigo-700 text-white border border-indigo-500/30 px-3 py-1 rounded-md transition cursor-pointer select-none"
          >
            <div className="w-4.5 h-4.5 rounded-full bg-gradient-to-r from-teal-400 to-indigo-500 flex items-center justify-center text-[9px] text-white font-extrabold uppercase shrink-0">
              {userProfile.name.charAt(0)}
            </div>
            <span className="text-[10px] font-bold tracking-tight">{userProfile.name}</span>
          </button>

          {/* Secure Firebase Sign-Out Exit */}
          <button
            onClick={() => signOut(auth)}
            className="flex items-center space-x-1 bg-red-950/20 border border-red-500/15 hover:bg-red-500/10 text-red-400 px-2.5 py-1 rounded-md text-[10px] font-bold transition cursor-pointer select-none"
            title="Securely close your active Firebase session"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span className="hidden md:inline">SECURE EXIT</span>
          </button>
        </div>

        {/* Dropdown Popover */}
        {isProfileOpen && (
          <div 
            className="absolute right-6 top-16 w-80 rounded-xl border p-4 shadow-2xl z-50 font-mono text-xs transition-all duration-200"
            style={{ 
              backgroundColor: "var(--theme-panel, #0A0A0A)", 
              borderColor: "var(--theme-border, rgba(255,255,255,0.15))",
              boxShadow: "0 10px 25px -5px rgba(0, 0, 0, 0.7)"
            }}
          >
            {/* Popover Header tabs */}
            <div className="flex border-b border-white/5 pb-2 mb-3">
              <button
                onClick={() => setProfileTab("profile")}
                className={`flex-1 text-center pb-1.5 font-bold uppercase tracking-wider text-[10px] border-b ${
                  profileTab === "profile" 
                    ? "border-indigo-500 text-white" 
                    : "border-transparent text-slate-500 hover:text-slate-300"
                }`}
              >
                Profile Settings
              </button>
              <button
                onClick={() => setProfileTab("themes")}
                className={`flex-1 text-center pb-1.5 font-bold uppercase tracking-wider text-[10px] border-b ${
                  profileTab === "themes" 
                    ? "border-indigo-500 text-white" 
                    : "border-transparent text-slate-500 hover:text-slate-300"
                }`}
              >
                Infra Theme
              </button>
            </div>

            {profileTab === "profile" ? (
              <div className="space-y-3">
                <div className="flex items-center space-x-3 bg-white/[0.02] p-2 rounded-lg border border-white/5">
                  <div className="w-10 h-10 rounded-full bg-indigo-600 flex items-center justify-center font-bold text-sm text-white select-none uppercase">
                    {editName.charAt(0)}
                  </div>
                  <div>
                    <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-tight">Active session state</h4>
                    <span className="text-[11px] text-white font-bold">{userProfile.name}</span>
                    <p className="text-[9px] text-indigo-400 font-bold">{userProfile.role}</p>
                  </div>
                </div>

                {/* Edit forms */}
                <div className="space-y-2 pt-1">
                  <div>
                    <label className="text-[9px] text-slate-500 uppercase font-bold block mb-1">Operator Name</label>
                    <input
                      type="text"
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      className="w-full bg-black border border-white/10 rounded px-2 py-1 text-[11px] text-white focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="text-[9px] text-slate-500 uppercase font-bold block mb-1">Email Node Address</label>
                    <input
                      type="text"
                      value={editEmail}
                      onChange={(e) => setEditEmail(e.target.value)}
                      className="w-full bg-black border border-white/10 rounded px-2 py-1 text-[11px] text-white focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="text-[9px] text-slate-500 uppercase font-bold block mb-1">System Role</label>
                    <select
                      value={editRole}
                      onChange={(e) => setEditRole(e.target.value)}
                      className="w-full bg-black border border-white/10 rounded px-2 py-1 text-[11px] text-white focus:outline-none focus:border-indigo-500 text-slate-300"
                    >
                      <option value="Lead Systems & Security Engineer">Lead Systems &amp; Security Engineer</option>
                      <option value="Network Core Architect">Network Core Architect</option>
                      <option value="IT Helpdesk Specialist">IT Helpdesk Specialist</option>
                      <option value="Infrastructure Auditor">Infrastructure Auditor</option>
                    </select>
                  </div>
                </div>

                <div className="flex space-x-2 pt-2 border-t border-white/5">
                  <button
                    onClick={() => setIsProfileOpen(false)}
                    className="flex-1 bg-white/5 hover:bg-white/10 text-slate-300 text-[10px] font-bold py-1.5 rounded transition uppercase"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleSaveProfile}
                    className="flex-1 bg-indigo-600 hover:bg-indigo-700 text-white text-[10px] font-bold py-1.5 rounded transition uppercase"
                  >
                    Save Changes
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="text-[9px] text-slate-400 font-bold uppercase tracking-wider block mb-1">
                  Select Core Theme Palette
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => setCurrentTheme("cyber-obsidian")}
                    className={`p-2.5 rounded-lg border text-left flex flex-col justify-between transition cursor-pointer ${
                      currentTheme === "cyber-obsidian" 
                        ? "border-indigo-500 bg-indigo-950/20" 
                        : "border-white/5 bg-black/40 hover:border-white/15"
                    }`}
                  >
                    <span className="font-bold text-[9px] text-white">Cyber Obsidian</span>
                    <div className="flex space-x-1 mt-2">
                      <span className="w-2 h-2 rounded-full bg-indigo-500"></span>
                      <span className="w-2 h-2 rounded-full bg-slate-900"></span>
                    </div>
                  </button>

                  <button
                    onClick={() => setCurrentTheme("amber-crt")}
                    className={`p-2.5 rounded-lg border text-left flex flex-col justify-between transition cursor-pointer ${
                      currentTheme === "amber-crt" 
                        ? "border-amber-500 bg-amber-950/30" 
                        : "border-white/5 bg-black/40 hover:border-white/15"
                    }`}
                  >
                    <span className="font-bold text-[9px] text-amber-500">Amber CRT</span>
                    <div className="flex space-x-1 mt-2">
                      <span className="w-2 h-2 rounded-full bg-amber-500"></span>
                      <span className="w-2 h-2 rounded-full bg-[#110a04]"></span>
                    </div>
                  </button>

                  <button
                    onClick={() => setCurrentTheme("matrix-green")}
                    className={`p-2.5 rounded-lg border text-left flex flex-col justify-between transition cursor-pointer ${
                      currentTheme === "matrix-green" 
                        ? "border-emerald-500 bg-emerald-950/20" 
                        : "border-white/5 bg-black/40 hover:border-white/15"
                    }`}
                  >
                    <span className="font-bold text-[9px] text-emerald-400">Matrix Green</span>
                    <div className="flex space-x-1 mt-2">
                      <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                      <span className="w-2 h-2 rounded-full bg-[#030f05]"></span>
                    </div>
                  </button>

                  <button
                    onClick={() => setCurrentTheme("royal-steel")}
                    className={`p-2.5 rounded-lg border text-left flex flex-col justify-between transition cursor-pointer ${
                      currentTheme === "royal-steel" 
                        ? "border-blue-500 bg-blue-950/20" 
                        : "border-white/5 bg-black/40 hover:border-white/15"
                    }`}
                  >
                    <span className="font-bold text-[9px] text-blue-400">Royal Steel</span>
                    <div className="flex space-x-1 mt-2">
                      <span className="w-2 h-2 rounded-full bg-blue-600"></span>
                      <span className="w-2 h-2 rounded-full bg-slate-800"></span>
                    </div>
                  </button>
                </div>

                <div className="bg-white/[0.02] border border-white/5 p-2 rounded-lg text-[9px] text-slate-500">
                  Themes inject immediate system palette attributes across topology matrices, charts, cables, and terminal environments.
                </div>

                <div className="border-t border-white/5 pt-3.5 mt-2">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="font-bold text-[10px] text-yellow-500 block uppercase tracking-wider">Emergency Outage HUD</span>
                      <span className="text-[9px] text-slate-500 block">High-visibility monochrome matrix</span>
                    </div>
                    <button
                      onClick={() => {
                        const next = !highContrast;
                        setHighContrast(next);
                        handleAddLog({
                          type: "diagnostic",
                          severity: next ? "warning" : "info",
                          message: next ? "Emergency Outage high-contrast active" : "Standard color profile restored",
                          details: next ? "UI forced to monochrome high-contrast matrix for low-light maintenance." : "Standard UI themes and palettes restored."
                        });
                      }}
                      className={`px-2.5 py-1.5 rounded-lg border text-[10px] font-mono font-bold transition flex items-center space-x-1 cursor-pointer ${
                        highContrast
                          ? "bg-white text-black border-white animate-pulse"
                          : "bg-yellow-500/10 text-yellow-500 border-yellow-500/20 hover:bg-yellow-500/10"
                      }`}
                    >
                      <span>{highContrast ? "ACTIVE" : "ENABLE"}</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </header>

      {/* Main Workspace Frame */}
      <div className="flex-1 flex flex-col lg:flex-row overflow-hidden">
        {/* Navigation Sidebar Drawer */}
        <Sidebar activeMenu={activeMenu} setActiveMenu={setActiveMenu} />

        {/* Primary Screen viewport */}
        <main className={`flex-1 overflow-hidden flex flex-col ${activeMenu !== "nvr" && activeMenu !== "ops_dashboard" && activeMenu !== "ai_copilot" ? "p-6 overflow-y-auto space-y-6" : ""}`}>
          
          {/* AI Co-Pilot Matrix Screen */}
          {activeMenu === "ai_copilot" && (
            <AICopilotMatrix
              assets={assets}
              users={users}
              stacks={stacks}
              logs={logs}
              tickets={tickets}
              onAddTicket={handleAddTicket}
              onAddLog={handleAddLog}
            />
          )}

          {/* Operations Dashboard Screen */}
          {activeMenu === "ops_dashboard" && (
            <OperationsDashboard
              assets={assets}
              users={users}
              stacks={stacks}
              logs={logs}
              deviceIp={deviceIp}
              connectionType={connectionType}
            />
          )}

          {/* NVR iVMS Video Hub Screen */}
          {activeMenu === "nvr" && (
            <NVRVideoHub onAddLog={handleAddLog} deviceIp={deviceIp} />
          )}

          {/* Dashboard Hub Screen */}
          {activeMenu === "dashboard" && (
            <AssetInventoryHub
              assets={assets}
              users={users}
              onAddAsset={handleAddAsset}
              onUpdateAsset={handleUpdateAsset}
              onDeleteAsset={handleDeleteAsset}
              onAddLog={handleAddLog}
              highlightedAssetId={highlightedAssetId}
              discoveryIntervalSetting={discoveryIntervalSetting}
              setDiscoveryIntervalSetting={setDiscoveryIntervalSetting}
              isDiscoveryScanning={isDiscoveryScanning}
              discoveryProgress={discoveryProgress}
              discoveryLogs={discoveryLogs}
              discoveryLastRan={discoveryLastRan}
              simulatedPlugs={simulatedPlugs}
              setSimulatedPlugs={setSimulatedPlugs}
              onRunDiscoveryScan={runSubnetScan}
            />
          )}

          {/* Screen: Switch Cabinet / Rack */}
          {activeMenu === "racks" && (
            <RackMonitor
              assets={assets}
              onUpdateAssetPorts={handleUpdateAssetPorts}
              onUpdateAsset={handleUpdateAsset}
              logs={logs}
              onAddLog={handleAddLog}
              remoteAccessLocked={remoteAccessLocked}
              setRemoteAccessLocked={setRemoteAccessLocked}
            />
          )}

          {/* Screen: Topology Map */}
          {activeMenu === "topology" && (
            <TopologyMap
              assets={assets}
              users={users}
              logs={logs}
              onAddLog={handleAddLog}
              onAddAsset={handleAddAsset}
              onUpdateAsset={handleUpdateAsset}
              onUpdateAssetStatus={async (id, s) => {
                await updateDoc(doc(db, "assets", id), { status: s });
              }}
              deviceIp={deviceIp}
            />
          )}

          {/* Screen: Core Stack Systems */}
          {activeMenu === "stacks" && (
            <StacksManager
              stacks={stacks}
              assets={assets}
              onAddStack={handleAddStack}
              onUpdateStack={handleUpdateStack}
              onDeleteStack={handleAddStack ? handleDeleteStack : handleDeleteStack} // safe reference check
              onAddLog={handleAddLog}
              onAddAsset={handleAddAsset}
            />
          )}

          {/* Screen: Assistance Helpdesk */}
          {activeMenu === "assistance" && (
            <AssistanceHub
              tickets={tickets}
              problems={problems}
              changes={changes}
              assets={assets}
              users={users}
              onAddTicket={handleAddTicket}
              onUpdateTicketStatus={handleUpdateTicketStatus}
              onAddProblem={handleAddProblem}
              onAddChange={handleAddChange}
              onConfirmAssetAcceptance={handleConfirmAssetAcceptance}
              highlightedTicketId={highlightedTicketId}
            />
          )}

          {/* Screen: Extra Tools */}
          {activeMenu === "tools" && (
            <ToolsSuite
              projects={projects}
              onAddProject={handleAddProject}
              kbArticles={kbArticles}
              onAddKBArticle={(a) => {
                setKbArticles(prev => [...prev, { ...a, id: `kb_${Date.now()}`, views: 0, createdAt: new Date().toISOString() }]);
              }}
              rssFeeds={rssFeeds}
              onAddRSSFeed={(f) => {
                setRssFeeds(prev => [...prev, { ...f, id: `rss_${Date.now()}` }]);
              }}
              reservations={reservations}
              onAddReservation={(r) => {
                setReservations(prev => [...prev, { ...r, id: `res_${Date.now()}`, status: "pending" }]);
              }}
              savedSearches={savedSearches}
              onAddSavedSearch={(s) => {
                setSavedSearches(prev => [...prev, { ...s, id: `ss_${Date.now()}` }]);
              }}
              assetsList={assets.map(a => ({ id: a.id, name: a.name }))}
            />
          )}

          {/* Screen: Admin & Setup parameters */}
          {activeMenu === "admin" && (
            <AdminSetupHub
              users={users}
              groups={groups}
              entities={entities}
              rules={rules}
              slas={slas}
              logs={logs}
              assets={assets}
              onAddUser={handleAddUser}
              onDeleteUser={handleDeleteUser}
              onAddGroup={handleAddGroup}
              onAddEntity={handleAddEntity}
              onAddRule={handleAddRule}
              onAddSLA={handleAddSLA}
              onToggleRule={handleToggleRule}
              onAddLog={handleAddLog}
              onUpdateAsset={handleUpdateAsset}
              highlightedLogId={highlightedLogId}
            />
          )}

          {/* Screen: User Profile Cabinet */}
          {activeMenu === "profile" && (
            <UserProfileCabinet
              userProfile={userProfile}
              setUserProfile={setUserProfile}
              currentTheme={currentTheme}
              setCurrentTheme={setCurrentTheme}
              assets={assets}
              users={users}
              logs={logs}
              onAddLog={handleAddLog}
              deviceIp={deviceIp}
              setDeviceIp={setDeviceIp}
              connectionType={connectionType}
            />
          )}

          {/* Screen: Stock Register */}
          {activeMenu === "stock_register" && (
            <StockRegister
              stocks={stocks}
              onAddLog={handleAddLog}
              deviceIp={deviceIp}
              userProfile={userProfile}
            />
          )}

          {/* Integrated WebSockets Terminal (Chat + logs + console triggers) at bottom stage */}
          {showTerminal && (
            <div className="pt-6 border-t border-white/5">
              <div className="mb-3 flex justify-between items-center font-mono text-[10px] text-slate-500 uppercase tracking-wider">
                <span>Core real-time diagnostic broker console</span>
                <span>WebSockets Port 3000 Loop</span>
              </div>
              <LiveChatTerminal
                assets={assets}
                logs={logs}
                onAddLog={handleAddLog}
                triggerRemotePort={handleTriggerRemotePort}
              />
            </div>
          )}

          {/* Simulated Outbound SMTP Dispatch Overlay */}
          {showDispatchOverlay && dispatchedEmail && (
            <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
              <div className="bg-[#050505] border border-indigo-500/30 rounded-xl max-w-4xl w-full max-h-[85vh] overflow-hidden flex flex-col shadow-2xl shadow-indigo-500/10 font-sans">
                
                {/* Header */}
                <div className="bg-gradient-to-r from-indigo-950/40 to-black px-6 py-4 flex items-center justify-between border-b border-indigo-500/20">
                  <div className="flex items-center space-x-3">
                    <div className="relative">
                      <Terminal className="h-5 w-5 text-indigo-400" />
                      <span className="absolute -top-1 -right-1 flex h-2 w-2">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-indigo-400 opacity-75"></span>
                        <span className="relative inline-flex rounded-full h-2 w-2 bg-indigo-500"></span>
                      </span>
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-slate-100 uppercase tracking-widest font-mono">Outbound Gateway SMTP Relay</h3>
                      <p className="text-[10px] text-indigo-400 font-mono">Live automated custody transaction dispatch daemon</p>
                    </div>
                  </div>
                  <button
                    onClick={() => setShowDispatchOverlay(false)}
                    disabled={isSendingSimulatedEmail}
                    className="text-slate-500 hover:text-slate-300 disabled:opacity-30 disabled:cursor-not-allowed font-mono text-[11px] font-bold border border-white/5 bg-white/5 hover:bg-white/10 px-3 py-1.5 rounded transition cursor-pointer"
                  >
                    CLOSE RELAY
                  </button>
                </div>

                {/* Grid Content */}
                <div className="grid grid-cols-1 md:grid-cols-2 flex-1 overflow-hidden">
                  
                  {/* Left Side: Real-time SMTP Socket Handshake Terminal */}
                  <div className="p-5 bg-black border-r border-white/5 flex flex-col overflow-hidden">
                    <div className="flex items-center justify-between border-b border-white/5 pb-2 mb-3">
                      <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-400">SMTP Handshake Console</span>
                      <span className="text-[9px] font-mono text-indigo-400 animate-pulse font-bold">[ONLINE]</span>
                    </div>
                    
                    <div className="flex-1 overflow-y-auto font-mono text-[10px] space-y-1.5 p-3 bg-black/60 border border-white/5 rounded-lg select-text max-h-[350px]">
                      {smtpOverlayLogs.map((log, index) => {
                        let style = "text-slate-400";
                        if (log.startsWith("C:")) style = "text-indigo-300"; 
                        if (log.startsWith("S:")) style = "text-emerald-400"; 
                        if (log.startsWith("[SYSTEM]")) style = "text-amber-500 font-bold";
                        if (log.startsWith("[SUCCESS]")) style = "text-emerald-500 font-bold bg-emerald-500/10 px-1.5 py-0.5 rounded";
                        if (log.startsWith("[TLS]")) style = "text-cyan-400 font-semibold";
                        return (
                          <div key={index} className={`${style} leading-relaxed break-all`}>
                            {log}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Right Side: Formatted Email Client Preview */}
                  <div className="p-5 bg-[#070707] flex flex-col overflow-hidden">
                    <div className="flex items-center justify-between border-b border-white/5 pb-2 mb-3">
                      <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-400">Rendered Mail Envelope</span>
                      <span className="text-[10px] font-mono font-bold text-slate-500 truncate max-w-[200px]">To: {dispatchedEmail.recipient}</span>
                    </div>

                    <div className="border border-white/10 rounded-lg overflow-y-auto flex-1 bg-[#030303] p-4 max-h-[350px]">
                      {/* Simulated Mail Header */}
                      <div className="border-b border-white/5 pb-3 mb-4 font-mono text-[10px] space-y-1">
                        <div className="flex justify-between">
                          <span className="text-slate-500">FROM:</span>
                          <span className="text-slate-300 font-bold">{dispatchedEmail.senderName} &lt;{dispatchedEmail.senderEmail}&gt;</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-500">TO:</span>
                          <span className="text-slate-300 font-bold">&lt;{dispatchedEmail.recipient}&gt;</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-500">SUBJECT:</span>
                          <span className="text-indigo-400 font-bold">{dispatchedEmail.subject}</span>
                        </div>
                      </div>

                      {/* Email Rendered Content */}
                      <div 
                        className="rounded-lg overflow-hidden"
                        dangerouslySetInnerHTML={{ __html: dispatchedEmail.body }} 
                      />
                    </div>
                  </div>

                </div>

                {/* Footer */}
                <div className="bg-black/60 border-t border-white/5 px-6 py-4 flex items-center justify-between font-mono text-[10px] text-slate-500">
                  <div>
                    <span>Target Recipient: </span>
                    <span className="text-slate-300 font-bold">{dispatchedEmail.recipient}</span>
                  </div>
                  <div>
                    <span>Security Type: </span>
                    <span className="text-cyan-400 font-bold">{dispatchedEmail.smtpSecurity.toUpperCase()}</span>
                  </div>
                </div>

              </div>
            </div>
          )}
        </main>
      </div>

      {/* Real-time Subnet Hardware Alert Popups */}
      {deviceAlerts.length > 0 && (
        <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center p-4 bg-black/75 backdrop-blur-md">
          <motion.div
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="max-w-md w-full bg-[#0d0d0f] border border-rose-500/40 rounded-xl overflow-hidden shadow-2xl shadow-rose-950/40 text-xs font-mono"
          >
            {/* Header */}
            <div className="bg-rose-950/20 border-b border-rose-500/20 px-5 py-4 flex items-center space-x-3">
              <span className="p-2 bg-rose-500/10 border border-rose-500/30 text-rose-400 rounded-lg animate-pulse">
                <AlertOctagon className="h-5 w-5" />
              </span>
              <div>
                <h3 className="text-white font-extrabold text-sm tracking-wider uppercase">Administrative Broadcast</h3>
                <p className="text-[10px] text-rose-400 font-bold uppercase tracking-widest mt-0.5">CRITICAL SUBNET ALERT</p>
              </div>
            </div>

            {/* Content */}
            <div className="p-6 space-y-4">
              <div className="space-y-1 bg-black/40 border border-white/5 p-3.5 rounded-lg">
                <div className="flex justify-between text-[9px] text-slate-500 font-bold uppercase">
                  <span>DISPATCHED FROM</span>
                  <span className="text-amber-400">{deviceAlerts[0].sender}</span>
                </div>
                <div className="flex justify-between text-[9px] text-slate-500 font-bold uppercase">
                  <span>TARGET ADAPTER IP</span>
                  <span className="text-sky-400 font-bold">{deviceAlerts[0].targetIp}</span>
                </div>
                <div className="flex justify-between text-[9px] text-slate-500 font-bold uppercase">
                  <span>TIMESTAMP</span>
                  <span className="text-slate-400">{deviceAlerts[0].timestamp.toLocaleTimeString()}</span>
                </div>
              </div>

              <div className="border border-white/10 bg-white/5 rounded-xl p-4 space-y-2">
                <p className="text-[10px] text-slate-400 uppercase font-bold tracking-widest">MESSAGE CONTENT:</p>
                <p className="text-white text-xs leading-relaxed font-mono whitespace-pre-wrap">{deviceAlerts[0].message}</p>
              </div>
            </div>

            {/* Actions */}
            <div className="bg-black/40 border-t border-white/5 p-4 flex justify-end">
              <button
                onClick={() => setDeviceAlerts((prev) => prev.slice(1))}
                className="bg-rose-600 hover:bg-rose-500 active:bg-rose-700 text-white font-bold text-[10px] tracking-wider uppercase px-5 py-2.5 rounded-lg transition duration-150 shadow-md shadow-rose-900/30 cursor-pointer"
              >
                Dismiss Broadcast
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </div>
  );
}
