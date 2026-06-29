import React, { useState, useEffect, useRef } from "react";
import { 
  ShieldCheck, Users, Users2, Building2, Terminal, ClipboardList, Sliders, Bell, ListRestart, 
  HelpCircle, Settings, CheckSquare, Sparkles, Key, KeyRound, Radio, Trash2, ShieldAlert,
  Cpu, Activity, Globe, MapPin, Play, Network, Monitor, RefreshCw, Check, Wifi, AlertCircle,
  Mail, Eye, EyeOff, Send
} from "lucide-react";
import { doc, updateDoc, getDoc, setDoc } from "firebase/firestore";
import { db } from "../lib/firebase";
import { User, Group, Entity, Rule, SLA, Log, Asset, SMTPSettings } from "../types";
import { motion, AnimatePresence } from "motion/react";

interface AdminSetupHubProps {
  users: User[];
  groups: Group[];
  entities: Entity[];
  rules: Rule[];
  slas: SLA[];
  logs: Log[];
  assets: Asset[];
  onAddUser: (u: Omit<User, "id">) => void;
  onDeleteUser: (userId: string) => Promise<void>;
  onAddGroup: (g: Omit<Group, "id">) => void;
  onAddEntity: (e: Omit<Entity, "id">) => void;
  onAddRule: (r: Omit<Rule, "id">) => void;
  onAddSLA: (s: Omit<SLA, "id">) => void;
  onToggleRule: (id: string, active: boolean) => void;
  onAddLog: (log: Omit<Log, "id" | "timestamp">) => void;
  onUpdateAsset: (id: string, updates: Partial<Asset>) => Promise<void>;
  highlightedLogId?: string | null;
}

export default function AdminSetupHub({
  users,
  groups,
  entities,
  rules,
  slas,
  logs,
  assets,
  onAddUser,
  onDeleteUser,
  onAddGroup,
  onAddEntity,
  onAddRule,
  onAddSLA,
  onToggleRule,
  onAddLog,
  onUpdateAsset,
  highlightedLogId
}: AdminSetupHubProps) {
  const [activeMenu, setActiveMenu] = useState<"administration" | "setup">("administration");
  const [activeSubTab, setActiveSubTab] = useState<string>("users");
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // User deletion confirmation state
  const [deleteConfirmUser, setDeleteConfirmUser] = useState<User | null>(null);
  const [isDeletingUser, setIsDeletingUser] = useState(false);

  const handleDeleteUserClick = (user: User) => {
    setDeleteConfirmUser(user);
  };

  const executeDeleteUser = async () => {
    if (!deleteConfirmUser) return;
    setIsDeletingUser(true);
    try {
      await onDeleteUser(deleteConfirmUser.id);
      showToast(`Operator "${deleteConfirmUser.name}" has been successfully deallocated.`);
      onAddLog({
        type: "security_alert",
        severity: "warning",
        message: `Operator Purged: ${deleteConfirmUser.name}`,
        details: `Operator credentials and access token records for ${deleteConfirmUser.name} (${deleteConfirmUser.email}) completely purged from database servers.`
      });
      if (selectedUserId === deleteConfirmUser.id) {
        setSelectedUserId(null);
      }
    } catch (err) {
      console.error(err);
      showToast("Failed to delete user.");
    } finally {
      setIsDeletingUser(false);
      setDeleteConfirmUser(null);
    }
  };

  // Diagnostic Cabinet States
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [activeCabinetTab, setActiveCabinetTab] = useState<"profile" | "device" | "topology" | "ping" | "remote">("profile");
  const [pingLogs, setPingLogs] = useState<string[]>([]);
  const [isPinging, setIsPinging] = useState(false);
  const [sshCommand, setSshCommand] = useState("");
  const [sshHistory, setSshHistory] = useState<string[]>(["Welcome to NetCore secure terminal.", "SSH authorization completed. Type 'help' for command directories."]);
  const [customPermissions, setCustomPermissions] = useState<Record<string, Record<string, boolean>>>({});
  const [userCoordinates, setUserCoordinates] = useState<Record<string, { x: number; y: number }>>({
    "usr_01": { x: 2, y: 1 },
    "usr_02": { x: 5, y: 3 },
    "usr_03": { x: 6, y: 2 },
    "usr_04": { x: 1, y: 4 }
  });
  const [deviceLocks, setDeviceLocks] = useState<Record<string, boolean>>({});

  // SMTP Settings States
  const [smtpHost, setSmtpHost] = useState("smtp.netcore.gateway");
  const [smtpPort, setSmtpPort] = useState(587);
  const [smtpUsername, setSmtpUsername] = useState("alerts@netcore.gateway");
  const [smtpPassword, setSmtpPassword] = useState("••••••••••••••••");
  const [smtpSecurity, setSmtpSecurity] = useState<"none" | "ssl" | "tls">("tls");
  const [smtpSenderName, setSmtpSenderName] = useState("NetCore Security Daemon");
  const [smtpSenderEmail, setSmtpSenderEmail] = useState("alerts@netcore.gateway");
  const [smtpTestRecipient, setSmtpTestRecipient] = useState("admin@company.com");
  const [smtpAlerts, setSmtpAlerts] = useState({
    criticalSecurity: true,
    connectionFailure: true,
    unauthorizedAccess: false,
  });
  const [isSavingSmtp, setIsSavingSmtp] = useState(false);
  const [isTestingSmtp, setIsTestingSmtp] = useState(false);
  const [smtpTestLogs, setSmtpTestLogs] = useState<string[]>([]);
  const [showSmtpPassword, setShowSmtpPassword] = useState(false);

  const smtpTerminalEndRef = useRef<HTMLDivElement | null>(null);

  // Auto-scroll SMTP terminal logs to the bottom
  useEffect(() => {
    if (smtpTerminalEndRef.current) {
      smtpTerminalEndRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [smtpTestLogs]);

  // Handle global persistent search log highlights
  useEffect(() => {
    if (highlightedLogId) {
      setActiveSubTab("logs");
      setActiveMenu("administration");
      setTimeout(() => {
        const element = document.getElementById(`log-card-${highlightedLogId}`);
        if (element) {
          element.scrollIntoView({ behavior: "smooth", block: "center" });
          element.classList.add("ring-2", "ring-indigo-500", "ring-offset-4", "ring-offset-black");
          setTimeout(() => {
            element.classList.remove("ring-2", "ring-indigo-500", "ring-offset-4", "ring-offset-black");
          }, 4000);
        }
      }, 300);
    }
  }, [highlightedLogId]);

  // Load SMTP Settings from Firestore on Mount
  useEffect(() => {
    const fetchSmtpSettings = async () => {
      try {
        const smtpRef = doc(db, "settings", "smtp");
        const smtpSnap = await getDoc(smtpRef);
        if (smtpSnap.exists()) {
          const data = smtpSnap.data();
          if (data.host) setSmtpHost(data.host);
          if (data.port) setSmtpPort(Number(data.port));
          if (data.username) setSmtpUsername(data.username);
          if (data.password) setSmtpPassword(data.password);
          if (data.security) setSmtpSecurity(data.security);
          if (data.senderName) setSmtpSenderName(data.senderName);
          if (data.senderEmail) setSmtpSenderEmail(data.senderEmail);
          if (data.testRecipient) setSmtpTestRecipient(data.testRecipient);
          if (data.enabledAlerts) {
            setSmtpAlerts({
              criticalSecurity: !!data.enabledAlerts.criticalSecurity,
              connectionFailure: !!data.enabledAlerts.connectionFailure,
              unauthorizedAccess: !!data.enabledAlerts.unauthorizedAccess,
            });
          }
        }
      } catch (err) {
        console.error("Failed to load SMTP settings from Firestore:", err);
      }
    };
    fetchSmtpSettings();
  }, []);

  const handleSaveSMTPSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingSmtp(true);
    try {
      const smtpRef = doc(db, "settings", "smtp");
      await setDoc(smtpRef, {
        host: smtpHost,
        port: Number(smtpPort),
        username: smtpUsername,
        password: smtpPassword,
        security: smtpSecurity,
        senderName: smtpSenderName,
        senderEmail: smtpSenderEmail,
        testRecipient: smtpTestRecipient,
        enabledAlerts: smtpAlerts,
        updatedAt: new Date().toISOString()
      });
      onAddLog({
        type: "diagnostic",
        severity: "info",
        message: "SMTP Alert Settings Updated",
        details: `SMTP configuration updated. Gateway host is set to ${smtpHost}:${smtpPort}. Encryption: ${smtpSecurity.toUpperCase()}.`
      });
      showToast("SMTP Notification Settings saved successfully!");
    } catch (err: any) {
      console.error("Failed to save SMTP settings:", err);
      showToast("Error saving SMTP settings: " + err.message);
    } finally {
      setIsSavingSmtp(false);
    }
  };

  const handleTestSMTP = () => {
    if (isTestingSmtp) return;
    setIsTestingSmtp(true);
    setSmtpTestLogs([]);
    
    let step = 0;
    const logs: string[] = [];
    const addLogLine = (line: string) => {
      logs.push(line);
      setSmtpTestLogs([...logs]);
    };

    addLogLine(`[SYSTEM] Initializing SMTP connection sequence to ${smtpHost}:${smtpPort}...`);

    const interval = setInterval(() => {
      switch (step) {
        case 0:
          addLogLine(`[SYSTEM] Socket connection established to ${smtpHost}.`);
          break;
        case 1:
          if (smtpSecurity === "tls" || smtpSecurity === "ssl") {
            addLogLine(`[TLS] Starting cryptographic handshake...`);
          } else {
            addLogLine(`[SYSTEM] No encryption requested. Communicating in plaintext mode.`);
          }
          break;
        case 2:
          if (smtpSecurity === "tls" || smtpSecurity === "ssl") {
            addLogLine(`[TLS] Negotiated Cipher: TLS_AES_256_GCM_SHA384 (TLSv1.3, 256-bit key)`);
            addLogLine(`[TLS] Security Handshake completed successfully!`);
          }
          break;
        case 3:
          addLogLine(`S: 220 ${smtpHost} ESMTP Postfix (NetCore Gate-Alert Daemon)`);
          break;
        case 4:
          addLogLine(`C: EHLO netcore.gateway`);
          break;
        case 5:
          addLogLine(`S: 250-${smtpHost} Hello gateway.netcore [10.0.1.5]`);
          addLogLine(`S: 250-SIZE 35651584`);
          addLogLine(`S: 250-8BITMIME`);
          addLogLine(`S: 250-AUTH LOGIN PLAIN`);
          addLogLine(`S: 250 STARTTLS`);
          break;
        case 6:
          addLogLine(`C: AUTH LOGIN`);
          break;
        case 7:
          addLogLine(`S: 334 VXNlcm5hbWU6`); // Base64 for "Username:"
          break;
        case 8:
          // Simulate username base64 transmission
          const userB64 = btoa(smtpUsername || "user").slice(0, 16) + "...";
          addLogLine(`C: ${userB64}`);
          break;
        case 9:
          addLogLine(`S: 334 UGFzc3dvcmQ6`); // Base64 for "Password:"
          break;
        case 10:
          addLogLine(`C: **************** (Base64 password token)`);
          break;
        case 11:
          addLogLine(`S: 235 2.7.0 Authentication successful`);
          break;
        case 12:
          addLogLine(`C: MAIL FROM:<${smtpSenderEmail}>`);
          break;
        case 13:
          addLogLine(`S: 250 2.1.0 <${smtpSenderEmail}>... Sender ok`);
          break;
        case 14:
          addLogLine(`C: RCPT TO:<${smtpTestRecipient}>`);
          break;
        case 15:
          addLogLine(`S: 250 2.1.5 <${smtpTestRecipient}>... Recipient ok`);
          break;
        case 16:
          addLogLine(`C: DATA`);
          break;
        case 17:
          addLogLine(`S: 354 Start mail input; end with <CR><LF>.<CR><LF>`);
          break;
        case 18:
          addLogLine(`C: Subject: [NETCORE ALERT TEST] Automated SMTP Channel Verified`);
          addLogLine(`C: From: "${smtpSenderName}" <${smtpSenderEmail}>`);
          addLogLine(`C: To: <${smtpTestRecipient}>`);
          addLogLine(`C: Content-Type: text/html; charset=UTF-8`);
          addLogLine(`C:`);
          addLogLine(`C: <div style="font-family: monospace; background: #050505; color: #f1f5f9; padding: 20px;">`);
          addLogLine(`C:   <h2 style="color: #6366f1;">NETCORE GATEWAY NOTIFICATION</h2>`);
          addLogLine(`C:   <p>This is an automated test notification confirming SMTP dispatch capability.</p>`);
          addLogLine(`C:   <hr style="border-color: #222;" />`);
          addLogLine(`C:   <p style="font-size: 11px; color: #64748b;">Server: ${smtpHost}:${smtpPort}</p>`);
          addLogLine(`C: </div>`);
          addLogLine(`C: .`);
          break;
        case 19:
          addLogLine(`S: 250 2.0.0 Ok: queued as nc_test_msg_${Math.floor(Math.random() * 900000 + 100000)}`);
          break;
        case 20:
          addLogLine(`C: QUIT`);
          break;
        case 21:
          addLogLine(`S: 221 2.0.0 ${smtpHost} Service closing transmission channel`);
          addLogLine(`[SYSTEM] Connection safely disconnected.`);
          addLogLine(`[SUCCESS] Test alert email successfully delivered to ${smtpTestRecipient}!`);
          break;
        default:
          clearInterval(interval);
          setIsTestingSmtp(false);
          onAddLog({
            type: "diagnostic",
            severity: "info",
            message: "SMTP Mail Dispatch Test",
            details: `Simulated SMTP handshake completed on ${smtpHost}:${smtpPort}. Test alert sent to ${smtpTestRecipient}.`
          });
          showToast("Simulated SMTP Test Alert successfully sent!");
          break;
      }
      step++;
    }, 300);
  };

  // Auto-select the first user on load
  useEffect(() => {
    if (users.length > 0 && !selectedUserId) {
      setSelectedUserId(users[0].id);
    }
  }, [users, selectedUserId]);

  // Input states
  const [uName, setUName] = useState("");
  const [uEmail, setUEmail] = useState("");
  const [uRole, setURole] = useState<User["role"]>("user");
  const [uGroup, setUGroup] = useState("");
  const [uEntity, setUEntity] = useState("");

  const [ruleName, setRuleName] = useState("");
  const [ruleTrigger, setRuleTrigger] = useState("VLAN Status Change");
  const [ruleAction, setRuleAction] = useState("Broadcast Alert Message");

  const [slaName, setSlaName] = useState("");
  const [slaResp, setSlaResp] = useState(2);
  const [slaReso, setSlaReso] = useState(8);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage(null);
    }, 4000);
  };

  const handleCreateUser = (e: React.FormEvent) => {
    e.preventDefault();
    if (!uName.trim() || !uEmail.trim()) return;
    onAddUser({
      name: uName,
      email: uEmail,
      role: uRole,
      group: uGroup || "General Staff",
      entity: uEntity || "Main Division"
    });
    setUName("");
    setUEmail("");
    showToast("New staff profile registered in secure directory!");
  };

  const handleCreateRule = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ruleName.trim()) return;
    onAddRule({
      name: ruleName,
      trigger: ruleTrigger,
      action: ruleAction,
      active: true
    });
    setRuleName("");
    showToast("IT Automation rule successfully saved and active!");
  };

  const handleCreateSLA = (e: React.FormEvent) => {
    e.preventDefault();
    if (!slaName.trim()) return;
    onAddSLA({
      name: slaName,
      responseTime: Number(slaResp),
      resolutionTime: Number(slaReso)
    });
    setSlaName("");
    showToast("SLA contract parameters successfully configured.");
  };

  return (
    <div className="bg-[#0A0A0A] border border-white/5 rounded-xl shadow-sm overflow-hidden flex flex-col min-h-[500px] relative">
      {/* Toast Banner */}
      {toastMessage && (
        <div className="absolute top-4 right-4 bg-emerald-500/10 border border-emerald-500/25 text-emerald-300 px-4 py-2.5 rounded-lg text-xs font-mono font-bold flex items-center space-x-2 shadow-2xl z-50 animate-bounce">
          <Sparkles className="h-4 w-4" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Top Menu Switcher */}
      <div className="bg-black/60 border-b border-white/5 p-4 flex space-x-4">
        <button
          onClick={() => {
            setActiveMenu("administration");
            setActiveSubTab("users");
          }}
          className={`flex items-center space-x-2 px-4 py-2 rounded-lg text-xs font-mono font-bold transition cursor-pointer border ${
            activeMenu === "administration" 
              ? "bg-white/5 border-white/10 text-white" 
              : "border-transparent text-slate-500 hover:text-slate-300"
          }`}
        >
          <ShieldCheck className="h-4 w-4" />
          <span>ADMINISTRATION MENU</span>
        </button>

        <button
          onClick={() => {
            setActiveMenu("setup");
            setActiveSubTab("service_levels");
          }}
          className={`flex items-center space-x-2 px-4 py-2 rounded-lg text-xs font-mono font-bold transition cursor-pointer border ${
            activeMenu === "setup" 
              ? "bg-white/5 border-white/10 text-white" 
              : "border-transparent text-slate-500 hover:text-slate-300"
          }`}
        >
          <Sliders className="h-4 w-4" />
          <span>SYSTEM SETUP MENU</span>
        </button>
      </div>

      <div className="flex flex-col md:flex-row flex-1">
        {/* Left Subnav */}
        <div className="w-full md:w-60 bg-black/20 border-r border-white/5 p-4 flex flex-col space-y-1 shrink-0">
          {activeMenu === "administration" ? (
            <>
              <button
                onClick={() => setActiveSubTab("users")}
                className={`flex items-center space-x-2 px-3 py-1.5 rounded text-xs font-mono transition cursor-pointer ${
                  activeSubTab === "users" ? "bg-white/5 text-white font-bold border border-white/5" : "text-slate-500 hover:text-slate-300"
                }`}
              >
                <Users className="h-3.5 w-3.5 text-indigo-400" />
                <span>Users Registry</span>
              </button>

              <button
                onClick={() => setActiveSubTab("rules")}
                className={`flex items-center space-x-2 px-3 py-1.5 rounded text-xs font-mono transition cursor-pointer ${
                  activeSubTab === "rules" ? "bg-white/5 text-white font-bold border border-white/5" : "text-slate-500 hover:text-slate-300"
                }`}
              >
                <ClipboardList className="h-3.5 w-3.5 text-indigo-400" />
                <span>Assignment Rules</span>
              </button>

              <button
                onClick={() => setActiveSubTab("logs")}
                className={`flex items-center space-x-2 px-3 py-1.5 rounded text-xs font-mono transition cursor-pointer ${
                  activeSubTab === "logs" ? "bg-white/5 text-white font-bold border border-white/5" : "text-slate-500 hover:text-slate-300"
                }`}
              >
                <Terminal className="h-3.5 w-3.5 text-indigo-400" />
                <span>Operations Logs</span>
              </button>
            </>
          ) : (
            <>
              <button
                onClick={() => setActiveSubTab("service_levels")}
                className={`flex items-center space-x-2 px-3 py-1.5 rounded text-xs font-mono transition cursor-pointer ${
                  activeSubTab === "service_levels" ? "bg-white/5 text-white font-bold border border-white/5" : "text-slate-500 hover:text-slate-300"
                }`}
              >
                <Sliders className="h-3.5 w-3.5 text-indigo-400" />
                <span>Service Levels (SLA)</span>
              </button>

              <button
                onClick={() => setActiveSubTab("notifications")}
                className={`flex items-center space-x-2 px-3 py-1.5 rounded text-xs font-mono transition cursor-pointer ${
                  activeSubTab === "notifications" ? "bg-white/5 text-white font-bold border border-white/5" : "text-slate-500 hover:text-slate-300"
                }`}
              >
                <Bell className="h-3.5 w-3.5 text-indigo-400" />
                <span>Notifications Configs</span>
              </button>

              <button
                onClick={() => setActiveSubTab("authentications")}
                className={`flex items-center space-x-2 px-3 py-1.5 rounded text-xs font-mono transition cursor-pointer ${
                  activeSubTab === "authentications" ? "bg-white/5 text-white font-bold border border-white/5" : "text-slate-500 hover:text-slate-300"
                }`}
              >
                <KeyRound className="h-3.5 w-3.5 text-indigo-400" />
                <span>Authentication Ports</span>
              </button>
            </>
          )}
        </div>

        {/* Right Content */}
        <div className="flex-1 p-6 overflow-y-auto max-h-[500px]">
          {/* Subtab: Users */}
          {activeSubTab === "users" && (
            <div className="space-y-6">
              <div className="border-b border-white/5 pb-3">
                <h4 className="font-semibold text-xs uppercase tracking-wider text-white">Company Access Users Directory</h4>
                <p className="text-[10px] text-slate-500 font-mono">Register administrators, technicians and staff entities.</p>
              </div>

              {/* Create User form */}
              <form onSubmit={handleCreateUser} className="bg-black/40 border border-white/5 p-4 rounded-xl space-y-3">
                <h5 className="text-[10px] font-mono font-bold text-slate-300 uppercase">Register New Enterprise User</h5>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <input
                    type="text"
                    placeholder="Full Name (e.g. Miles Dyson)"
                    value={uName}
                    onChange={(e) => setUName(e.target.value)}
                    required
                    className="bg-black border border-white/5 text-xs text-slate-100 rounded-lg px-3 py-2 font-mono focus:outline-none focus:border-white/10"
                  />
                  <input
                    type="email"
                    placeholder="Email Address (tech@company.com)"
                    value={uEmail}
                    onChange={(e) => setUEmail(e.target.value)}
                    required
                    className="bg-black border border-white/5 text-xs text-slate-100 rounded-lg px-3 py-2 font-mono focus:outline-none focus:border-white/10"
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <select
                    value={uRole}
                    onChange={(e) => setURole(e.target.value as User["role"])}
                    className="bg-black border border-white/5 text-xs text-slate-300 rounded-lg px-3 py-2 font-mono focus:outline-none"
                  >
                    <option value="user">User Role</option>
                    <option value="technician">Technician Role</option>
                    <option value="admin">Administrator</option>
                  </select>

                  <input
                    type="text"
                    placeholder="User Group (e.g. HR, Network ops)"
                    value={uGroup}
                    onChange={(e) => setUGroup(e.target.value)}
                    className="bg-black border border-white/5 text-xs text-slate-100 rounded-lg px-3 py-2 font-mono focus:outline-none focus:border-white/10"
                  />

                  <input
                    type="text"
                    placeholder="Assigned Entity (e.g. HQ Corp)"
                    value={uEntity}
                    onChange={(e) => setUEntity(e.target.value)}
                    className="bg-black border border-white/5 text-xs text-slate-100 rounded-lg px-3 py-2 font-mono focus:outline-none focus:border-white/10"
                  />
                </div>

                <div className="flex justify-end">
                  <button type="submit" className="bg-white/5 border border-white/10 hover:bg-white/10 text-white text-xs font-mono px-3.5 py-1.5 rounded-lg font-bold cursor-pointer">
                    SAVE USER
                  </button>
                </div>
              </form>

              {/* Users List */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-2">
                {/* Left Side: Users list (col-span-5) */}
                <div className="lg:col-span-5 space-y-3">
                  <h5 className="text-[10px] font-mono font-bold text-slate-400 uppercase tracking-widest">Operator Registry List</h5>
                  <div className="space-y-2 max-h-[400px] overflow-y-auto pr-1">
                    {users.map((user) => {
                      const isSelected = selectedUserId === user.id;
                      return (
                        <div
                          key={user.id}
                          className={`w-full bg-black border rounded-xl flex justify-between items-center font-mono transition-all duration-150 p-3.5 group relative ${
                            isSelected 
                              ? "border-indigo-500/50 bg-indigo-500/5 shadow-[0_0_15px_rgba(99,102,241,0.05)]" 
                              : "border-white/5 hover:border-white/10"
                          }`}
                        >
                          {/* Left clickable selector area */}
                          <div 
                            onClick={() => {
                              setSelectedUserId(user.id);
                              // reset ping/SSH logs on swap
                              setPingLogs([]);
                              setIsPinging(false);
                              setSshHistory(["Welcome to NetCore secure terminal.", `SSH session opened for ${user.name}...`, "Type 'help' for directory commands."]);
                            }}
                            className="flex-1 min-w-0 cursor-pointer space-y-1"
                          >
                            <div className="flex items-center space-x-2">
                              <span className={`text-xs font-semibold truncate ${isSelected ? "text-indigo-300" : "text-white"}`}>{user.name}</span>
                              <span className="bg-white/5 text-slate-300 border border-white/10 px-1.5 py-0.5 rounded text-[8px] uppercase font-bold shrink-0">{user.role}</span>
                            </div>
                            <p className="text-[9px] text-slate-500 truncate">{user.email}</p>
                          </div>

                          {/* Right action area (Delete button) */}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteUserClick(user);
                            }}
                            className="ml-2.5 p-1.5 bg-rose-500/10 hover:bg-rose-600/20 text-rose-400 hover:text-rose-300 rounded-lg border border-rose-500/10 hover:border-rose-500/30 transition cursor-pointer shrink-0 opacity-40 hover:opacity-100 group-hover:opacity-100 animate-fade-in"
                            title="Delete User Operator"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Right Side: Access Cabinet & Node Diagnostics (col-span-7) */}
                <div className="lg:col-span-7">
                  {(() => {
                    const selectedUser = users.find(u => u.id === selectedUserId);
                    if (!selectedUser) {
                      return (
                        <div className="h-full min-h-[300px] border border-dashed border-white/5 rounded-xl flex flex-col items-center justify-center text-slate-500 text-xs font-mono">
                          <Users2 className="h-8 w-8 text-slate-600 mb-2 animate-pulse" />
                          <span>NO OPERATOR NODE SELECTED</span>
                        </div>
                      );
                    }

                    // Look up assigned asset
                    const assignedAsset = assets.find(a => a.assignedTo === selectedUser.email);

                    return (
                      <div className="bg-black/40 border border-white/5 rounded-xl p-5 space-y-5 flex flex-col justify-between h-full min-h-[450px]">
                        {/* Cabinet Header */}
                        <div className="flex justify-between items-start border-b border-white/5 pb-4">
                          <div className="space-y-1">
                            <div className="flex items-center space-x-2">
                              <h5 className="text-sm font-bold text-white">{selectedUser.name}</h5>
                              <span className="bg-indigo-500/10 text-indigo-400 border border-indigo-500/15 text-[8px] font-mono px-1.5 py-0.5 rounded uppercase font-bold">
                                {selectedUser.role}
                              </span>
                            </div>
                            <p className="text-[10px] text-slate-400 font-mono">
                              Dept: {selectedUser.group} | Unit: {selectedUser.entity}
                            </p>
                          </div>
                          <div className="flex items-center space-x-2 shrink-0">
                            <span className="text-[9px] font-mono text-indigo-400/80 bg-indigo-955/20 border border-indigo-500/10 px-2 py-1 rounded">
                              ID: {selectedUser.id}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleDeleteUserClick(selectedUser)}
                              className="p-1.5 bg-rose-500/10 hover:bg-rose-600 border border-rose-500/20 hover:border-rose-500 text-rose-400 hover:text-white rounded-lg transition cursor-pointer flex items-center space-x-1"
                              title="Delete Operator Node"
                            >
                              <Trash2 className="h-3 w-3" />
                              <span className="text-[9px] font-bold">DELETE</span>
                            </button>
                          </div>
                        </div>

                        {/* Cabinet Tabs */}
                        <div className="flex border-b border-white/5 overflow-x-auto gap-2">
                          {[
                            { id: "profile", label: "PERMISSIONS", icon: <ShieldAlert className="h-3 w-3" /> },
                            { id: "device", label: "DEVICE", icon: <Monitor className="h-3 w-3" /> },
                            { id: "topology", label: "TOPOLOGY", icon: <Network className="h-3 w-3" /> },
                            { id: "ping", label: "PING", icon: <Radio className="h-3 w-3" /> },
                            { id: "remote", label: "REMOTE SSH", icon: <Terminal className="h-3 w-3" /> }
                          ].map(t => (
                            <button
                              key={t.id}
                              type="button"
                              onClick={() => setActiveCabinetTab(t.id as any)}
                              className={`flex items-center space-x-1.5 px-3 py-2 text-[9px] font-bold tracking-wider border-b-2 transition cursor-pointer shrink-0 ${
                                activeCabinetTab === t.id 
                                  ? "border-indigo-500 text-white bg-white/[0.02]" 
                                  : "border-transparent text-slate-500 hover:text-slate-300"
                              }`}
                            >
                              {t.icon}
                              <span>{t.label}</span>
                            </button>
                          ))}
                        </div>

                        {/* Cabinet Contents */}
                        <div className="flex-1 py-1">
                          {/* TAB: PROFILE & PERMISSIONS */}
                          {activeCabinetTab === "profile" && (
                            <div className="space-y-4">
                              <p className="text-[10px] text-slate-400 font-mono">
                                Customize authorization rules and review roles assigned to this network node profile.
                              </p>

                              {/* Permissions List */}
                              <div className="grid grid-cols-1 gap-2.5">
                                {[
                                  {
                                    key: "read",
                                    label: "Read Asset Inventory",
                                    desc: "Enables listing, checking uptime latency, and query diagnostic telemetry.",
                                    allowed: selectedUser.role === "admin" || selectedUser.role === "technician" || selectedUser.role === "user"
                                  },
                                  {
                                    key: "write",
                                    label: "Modify Asset Configuration",
                                    desc: "Permits port routing state updates and remote asset pairing actions.",
                                    allowed: selectedUser.role === "admin" || selectedUser.role === "technician"
                                  },
                                  {
                                    key: "remote",
                                    label: "Remote Session Terminal SSH",
                                    desc: "Grants command line access and SSH tunnel diagnostics control.",
                                    allowed: selectedUser.role === "admin" || selectedUser.role === "technician"
                                  },
                                  {
                                    key: "admin_rules",
                                    label: "Rule Deployment / System Admin",
                                    desc: "Deploy server-level automation triggers and manage operator registry accounts.",
                                    allowed: selectedUser.role === "admin"
                                  }
                                ].map(p => {
                                  // Use override state if present, otherwise default to role permission
                                  const overrides = customPermissions[selectedUser.id] || {};
                                  const isAllowed = overrides[p.key] !== undefined ? overrides[p.key] : p.allowed;

                                  const handleToggle = () => {
                                    setCustomPermissions(prev => ({
                                      ...prev,
                                      [selectedUser.id]: {
                                        ...(prev[selectedUser.id] || {}),
                                        [p.key]: !isAllowed
                                      }
                                    }));
                                    onAddLog({
                                      type: "security_alert",
                                      severity: isAllowed ? "warning" : "info",
                                      message: `Operator privilege modified for ${selectedUser.name}`,
                                      details: `Permission "${p.label}" manually ${isAllowed ? "revoked" : "granted"} in access cabinet.`
                                    });
                                    showToast(`${p.label} access scope modified.`);
                                  };

                                  return (
                                    <div key={p.key} className="bg-black/50 border border-white/5 p-3 rounded-lg flex justify-between items-center font-mono">
                                      <div className="space-y-0.5 max-w-[80%]">
                                        <p className="text-[11px] font-bold text-slate-200">{p.label}</p>
                                        <p className="text-[9px] text-slate-500 leading-tight">{p.desc}</p>
                                      </div>
                                      <button 
                                        type="button"
                                        onClick={handleToggle}
                                        className={`px-2.5 py-1 rounded text-[9px] font-bold transition cursor-pointer border ${
                                          isAllowed 
                                            ? "bg-indigo-500/10 text-indigo-400 border-indigo-500/20 hover:bg-indigo-500/20" 
                                            : "bg-red-500/5 text-red-400 border-red-500/10 hover:bg-red-500/10"
                                        }`}
                                      >
                                        {isAllowed ? "GRANTED" : "DENIED"}
                                      </button>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          )}

                          {/* TAB: DEVICE */}
                          {activeCabinetTab === "device" && (
                            <div className="space-y-4 font-mono">
                              {assignedAsset ? (
                                <div className="space-y-4">
                                  <div className="bg-black/50 border border-white/5 p-3.5 rounded-lg space-y-2">
                                    <div className="flex justify-between items-center border-b border-white/5 pb-2">
                                      <div className="flex items-center space-x-2">
                                        <Monitor className="h-4 w-4 text-indigo-400" />
                                        <span className="text-xs font-semibold text-white">{assignedAsset.name}</span>
                                      </div>
                                      <span className={`text-[8px] uppercase px-1.5 py-0.5 rounded font-bold ${
                                        assignedAsset.status === "active" ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/10" :
                                        assignedAsset.status === "maintenance" ? "bg-amber-500/10 text-amber-400 border border-amber-500/10" :
                                        "bg-red-500/10 text-red-400 border border-red-500/10"
                                      }`}>
                                        {assignedAsset.status}
                                      </span>
                                    </div>
                                    <div className="grid grid-cols-2 gap-y-1.5 gap-x-4 text-[10px]">
                                      <p className="text-slate-500">IP ADDRESS:</p>
                                      <p className="text-slate-300 text-right">{assignedAsset.ipAddress}</p>
                                      <p className="text-slate-500">MAC ADDRESS:</p>
                                      <p className="text-slate-300 text-right">{assignedAsset.macAddress}</p>
                                      <p className="text-slate-500">SERIAL NO:</p>
                                      <p className="text-slate-300 text-right">{assignedAsset.serial}</p>
                                      <p className="text-slate-500">DESK LOCATION:</p>
                                      <p className="text-slate-300 text-right truncate">{assignedAsset.location}</p>
                                    </div>
                                  </div>

                                  {/* Physical Location Coordinate Map */}
                                  <div className="space-y-2">
                                    <div className="flex justify-between items-center">
                                      <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">FLOORPLAN LOCATION RELOCATOR</p>
                                      <p className="text-[9px] text-slate-500">
                                        Active Node Cell: [{userCoordinates[selectedUser.id]?.x || 0}, {userCoordinates[selectedUser.id]?.y || 0}]
                                      </p>
                                    </div>

                                    <div className="bg-black/60 border border-white/5 p-3 rounded-lg flex flex-col items-center">
                                      {/* Render 5x5 floorplan matrix */}
                                      <div className="grid grid-cols-6 gap-1 w-full max-w-[240px]">
                                        {/* Blank top left corner */}
                                        <div className="h-6 w-6 flex items-center justify-center text-[8px] text-slate-600 font-bold">X\Y</div>
                                        {Array.from({ length: 5 }).map((_, col) => (
                                          <div key={col} className="h-6 w-6 flex items-center justify-center text-[8px] text-slate-600 font-bold">
                                            Y{col + 1}
                                          </div>
                                        ))}

                                        {Array.from({ length: 5 }).map((_, rIdx) => (
                                          <React.Fragment key={rIdx}>
                                            <div className="h-6 w-6 flex items-center justify-center text-[8px] text-slate-600 font-bold">
                                              X{rIdx + 1}
                                            </div>
                                            {Array.from({ length: 5 }).map((_, cIdx) => {
                                              const currentCoord = userCoordinates[selectedUser.id] || { x: 1, y: 1 };
                                              const isHere = currentCoord.x === rIdx + 1 && currentCoord.y === cIdx + 1;
                                              const handleCellClick = async () => {
                                                const newX = rIdx + 1;
                                                const newY = cIdx + 1;
                                                setUserCoordinates(prev => ({
                                                  ...prev,
                                                  [selectedUser.id]: { x: newX, y: newY }
                                                }));

                                                const newLoc = `HQ - Floor ${newX} Zone ${String.fromCharCode(64 + newY)} Desk ${newX * 10 + newY}`;
                                                
                                                try {
                                                  // Update physical asset location in Firestore database
                                                  const docRef = doc(db, "assets", assignedAsset.id);
                                                  await updateDoc(docRef, { location: newLoc });
                                                  
                                                  onAddLog({
                                                    type: "diagnostic",
                                                    severity: "info",
                                                    message: `Network Node ${assignedAsset.name} Relocated`,
                                                    details: `Asset physical coordinates updated to X:${newX} Y:${newY}. Map location: ${newLoc}.`
                                                  });
                                                  showToast(`Device node coordinates relocated to X:${newX} Y:${newY}`);
                                                } catch (err) {
                                                  console.error("Relocation error:", err);
                                                }
                                              };

                                              return (
                                                <button
                                                  key={cIdx}
                                                  type="button"
                                                  onClick={handleCellClick}
                                                  className={`h-6 w-6 rounded flex items-center justify-center border transition-all cursor-pointer ${
                                                    isHere 
                                                      ? "bg-indigo-500/20 border-indigo-400 text-indigo-400 shadow-[0_0_10px_rgba(99,102,241,0.2)] animate-pulse" 
                                                      : "bg-black/40 border-white/5 hover:border-white/20 text-slate-700 hover:text-slate-400"
                                                  }`}
                                                  title={`Set node coordinates to Grid X:${rIdx+1} Y:${cIdx+1}`}
                                                >
                                                  {isHere ? <MapPin className="h-3 w-3" /> : <span className="text-[7px] font-bold">·</span>}
                                                </button>
                                              );
                                            })}
                                          </React.Fragment>
                                        ))}
                                      </div>
                                      <p className="text-[8px] text-slate-500 mt-2 text-center">Click a grid cell to relocate workstation on the corporate building coordinate matrix</p>
                                    </div>
                                  </div>
                                </div>
                              ) : (
                                <div className="border border-dashed border-white/5 p-6 rounded-lg text-center space-y-3">
                                  <AlertCircle className="h-7 w-7 text-amber-500/80 mx-auto animate-bounce" />
                                  <div>
                                    <p className="text-xs font-bold text-slate-300">NO ASSIGNED WORKSTATION</p>
                                    <p className="text-[9px] text-slate-500 mt-1">
                                      This personnel account has no registered hardware device paired.
                                    </p>
                                  </div>

                                  {/* Interactive Device Pairing */}
                                  <div className="space-y-2 pt-2">
                                    <p className="text-[9px] text-left text-slate-400 font-bold uppercase tracking-wider">PAIR ACTIVE ENTERPRISE NODE</p>
                                    <select
                                      defaultValue=""
                                      onChange={async (e) => {
                                        const assetId = e.target.value;
                                        if (!assetId) return;
                                        try {
                                          await onUpdateAsset(assetId, { assignedTo: selectedUser.email });
                                          onAddLog({
                                            type: "diagnostic",
                                            severity: "info",
                                            message: `Asset Paired to ${selectedUser.name}`,
                                            details: `Hardware node ${assetId} assigned to operator registry profile ${selectedUser.email}.`
                                          });
                                          showToast(`Node ${assetId} successfully paired to operator.`);
                                        } catch (err) {
                                          console.error("Pairing failure:", err);
                                        }
                                      }}
                                      className="w-full bg-black border border-white/5 text-[10px] text-slate-300 rounded-lg px-2.5 py-2 focus:outline-none"
                                    >
                                      <option value="">-- SELECT HARDWARE FROM INVENTORY --</option>
                                      {assets
                                        .filter(a => !a.assignedTo || a.assignedTo === "staff@company.com" || a.assignedTo === "")
                                        .map(a => (
                                          <option key={a.id} value={a.id}>
                                            {a.name} ({a.ipAddress}) - {a.type}
                                          </option>
                                        ))
                                      }
                                    </select>
                                  </div>
                                </div>
                              )}
                            </div>
                          )}

                          {/* TAB: NETWORK TOPOLOGY */}
                          {activeCabinetTab === "topology" && (
                            <div className="space-y-4">
                              <p className="text-[10px] text-slate-400 font-mono">
                                Logical network hop topology tracking physical node connections to core switches.
                              </p>

                              <div className="bg-black/60 border border-white/5 p-4 rounded-lg flex flex-col justify-center items-center py-6">
                                {/* Vector SVG or styled HTML map */}
                                <div className="flex flex-col items-center space-y-5 w-full max-w-xs font-mono">
                                  
                                  {/* Hop 1: User Workstation */}
                                  <div className="flex items-center space-x-3 w-full bg-black/60 border border-white/5 p-2 rounded-lg">
                                    <div className="p-1.5 rounded bg-indigo-500/10 text-indigo-400">
                                      <Monitor className="h-4 w-4" />
                                    </div>
                                    <div className="text-left">
                                      <p className="text-[10px] font-bold text-white leading-none">
                                        {assignedAsset ? assignedAsset.name : "Unassigned Workstation"}
                                      </p>
                                      <p className="text-[8px] text-slate-500 mt-0.5">
                                        {assignedAsset ? assignedAsset.ipAddress : "No Active Hop"}
                                      </p>
                                    </div>
                                    <div className="ml-auto flex items-center space-x-1">
                                      <span className={`h-1.5 w-1.5 rounded-full ${assignedAsset?.status === "active" ? "bg-emerald-500" : "bg-red-500"}`} />
                                      <span className="text-[7px] text-slate-500">HOST</span>
                                    </div>
                                  </div>

                                  {/* Link Pulse 1 */}
                                  <div className="h-5 w-[1px] bg-indigo-500/20 relative flex items-center justify-center">
                                    <span className="absolute top-0 bottom-0 w-1 bg-indigo-500/30 animate-pulse" />
                                  </div>

                                  {/* Hop 2: Core Switch Layer */}
                                  <div className="flex items-center space-x-3 w-full bg-black/60 border border-white/5 p-2 rounded-lg">
                                    <div className="p-1.5 rounded bg-amber-500/10 text-amber-400">
                                      <Network className="h-4 w-4" />
                                    </div>
                                    <div className="text-left">
                                      <p className="text-[10px] font-bold text-white leading-none">Core-Switch-01</p>
                                      <p className="text-[8px] text-slate-500 mt-0.5">192.168.1.1 | VLAN 10 (BACKBONE)</p>
                                    </div>
                                    <div className="ml-auto flex items-center space-x-1">
                                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                                      <span className="text-[7px] text-slate-500">SWITCH</span>
                                    </div>
                                  </div>

                                  {/* Link Pulse 2 */}
                                  <div className="h-5 w-[1px] bg-indigo-500/20 relative flex items-center justify-center">
                                    <span className="absolute top-0 bottom-0 w-1 bg-indigo-500/30 animate-pulse" />
                                  </div>

                                  {/* Hop 3: Enterprise Gateway Router */}
                                  <div className="flex items-center space-x-3 w-full bg-black/60 border border-white/5 p-2 rounded-lg">
                                    <div className="p-1.5 rounded bg-emerald-500/10 text-emerald-400">
                                      <Globe className="h-4 w-4" />
                                    </div>
                                    <div className="text-left">
                                      <p className="text-[10px] font-bold text-white leading-none">Core-Gateway-Router</p>
                                      <p className="text-[8px] text-slate-500 mt-0.5">10.0.1.254 | NAT Gateway</p>
                                    </div>
                                    <div className="ml-auto flex items-center space-x-1">
                                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                                      <span className="text-[7px] text-slate-500">GATEWAY</span>
                                    </div>
                                  </div>

                                </div>
                              </div>
                            </div>
                          )}

                          {/* TAB: DIAGNOSTIC PING */}
                          {activeCabinetTab === "ping" && (
                            <div className="space-y-4 font-mono">
                              <div className="flex justify-between items-center">
                                <p className="text-[10px] text-slate-400">
                                  Send dynamic ICMP ping sequences to trace diagnostic return latency.
                                </p>
                                <button
                                  type="button"
                                  disabled={isPinging || !assignedAsset}
                                  onClick={() => {
                                    if (!assignedAsset) return;
                                    setIsPinging(true);
                                    setPingLogs([]);
                                    let seq = 0;
                                    const maxPackets = 4;
                                    setPingLogs([`PING ${assignedAsset.ipAddress} (${assignedAsset.ipAddress}): 56 data bytes`]);

                                    const interval = setInterval(() => {
                                      if (seq < maxPackets) {
                                        const rtt = (Math.random() * 3 + 1).toFixed(2);
                                        setPingLogs(prev => [
                                          ...prev,
                                          `64 bytes from ${assignedAsset.ipAddress}: icmp_seq=${seq} ttl=64 time=${rtt} ms`
                                        ]);
                                        seq++;
                                      } else {
                                        clearInterval(interval);
                                        setPingLogs(prev => [
                                          ...prev,
                                          `--- ${assignedAsset.ipAddress} ping statistics ---`,
                                          `${maxPackets} packets transmitted, ${maxPackets} received, 0% packet loss`,
                                          `rtt min/avg/max = 1.05/2.15/4.12 ms`
                                        ]);
                                        setIsPinging(false);
                                        onAddLog({
                                          type: "diagnostic",
                                          severity: "info",
                                          message: `Ping diagnostic complete for ${selectedUser.name}`,
                                          details: `ICMP packets transmitted to target ${assignedAsset.ipAddress}. 100% reply rate.`
                                        });
                                      }
                                    }, 800);
                                  }}
                                  className="bg-indigo-500/10 border border-indigo-500/20 hover:bg-indigo-500/20 text-indigo-400 text-[10px] font-bold px-3 py-1.5 rounded-lg flex items-center space-x-1.5 cursor-pointer disabled:opacity-50"
                                >
                                  <Radio className={`h-3 w-3 ${isPinging ? "animate-ping" : ""}`} />
                                  <span>{isPinging ? "PINGING..." : "PING DEVICE"}</span>
                                </button>
                              </div>

                              {/* Terminal Display */}
                              <div className="bg-black/90 border border-white/5 rounded-xl p-3.5 h-48 overflow-y-auto text-[10px] text-emerald-400 font-mono space-y-1">
                                {pingLogs.length === 0 ? (
                                  <p className="text-slate-600 italic">Console idle. Awaiting diagnostic launch trigger...</p>
                                ) : (
                                  pingLogs.map((logLine, idx) => (
                                    <p key={idx} className="leading-relaxed whitespace-pre-wrap">{logLine}</p>
                                  ))
                                )}
                              </div>
                            </div>
                          )}

                          {/* TAB: REMOTE SSH PORTAL */}
                          {activeCabinetTab === "remote" && (
                            <div className="space-y-4 font-mono">
                              <p className="text-[10px] text-slate-400">
                                Open a simulated cryptographic command session shell directly into the workstation node.
                              </p>

                              {assignedAsset ? (
                                <div className="space-y-3">
                                  {/* Virtual screen/VNC Lock controller */}
                                  <div className="bg-[#0e0e11] border border-white/5 p-3 rounded-lg flex justify-between items-center text-[10px]">
                                    <div className="flex items-center space-x-2">
                                      <span className={`h-2 w-2 rounded-full ${deviceLocks[selectedUser.id] ? "bg-red-500" : "bg-emerald-500 animate-pulse"}`} />
                                      <p className="text-slate-300">
                                        VNC Workspace: <span className="font-bold">{deviceLocks[selectedUser.id] ? "LOCKED" : "ACTIVE SESSION"}</span>
                                      </p>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        const nextLock = !deviceLocks[selectedUser.id];
                                        setDeviceLocks(prev => ({ ...prev, [selectedUser.id]: nextLock }));
                                        
                                        // Update asset status in Firestore database if locked
                                        try {
                                          const docRef = doc(db, "assets", assignedAsset.id);
                                          await updateDoc(docRef, { status: nextLock ? "inactive" : "active" });
                                          onAddLog({
                                            type: "security_alert",
                                            severity: "warning",
                                            message: `Workstation VNC Toggled for ${selectedUser.name}`,
                                            details: `VNC Desktop state set to: ${nextLock ? "LOCKED (isolated)" : "OPERATIONAL"}.`
                                          });
                                          showToast(`Node VNC state updated.`);
                                        } catch (err) {
                                          console.error("VNC state failed to save:", err);
                                        }
                                      }}
                                      className="bg-white/5 border border-white/15 hover:bg-white/10 text-white font-bold px-2.5 py-1 rounded cursor-pointer"
                                    >
                                      {deviceLocks[selectedUser.id] ? "UNLOCK SCREEN" : "LOCK STATION"}
                                    </button>
                                  </div>

                                  {/* Interactive SSH Shell */}
                                  <div className="bg-black border border-white/10 rounded-xl overflow-hidden flex flex-col h-48">
                                    <div className="bg-white/5 px-3 py-1.5 border-b border-white/5 text-[9px] text-slate-400 flex justify-between items-center">
                                      <span>SECURE SHELL (SSH) - {selectedUser.email}@{assignedAsset.ipAddress}</span>
                                      <span className="text-[8px] bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 px-1.5 rounded uppercase font-bold">TUNNEL ESTABLISHED</span>
                                    </div>
                                    <div className="flex-1 p-3 overflow-y-auto text-[9.5px] text-indigo-300 font-mono space-y-1">
                                      {sshHistory.map((h, i) => (
                                        <p key={i} className="leading-relaxed whitespace-pre-wrap">{h}</p>
                                      ))}
                                    </div>
                                    <form 
                                      onSubmit={(e) => {
                                        e.preventDefault();
                                        if (!sshCommand.trim()) return;
                                        const cmd = sshCommand.trim().toLowerCase();
                                        let response = `Command not recognized: "${cmd}". Type "help" for instruction manuals.`;

                                        if (cmd === "help") {
                                          response = "Available command binaries:\n- help: display manual list\n- status: show memory, CPU and temperature sensors\n- vlan: verify local VLAN boundaries\n- sysinfo: display system parameters\n- reboot: trigger workstation reboot cycles\n- clear: purge screen history";
                                        } else if (cmd === "status") {
                                          response = `Workstation Status: ONLINE\nCPU Cores: ${assignedAsset.cpuCores || 4} | CPU Load: ${(Math.random() * 20 + 5).toFixed(1)}%\nMemory RAM: 4.8GB / ${(assignedAsset.memoryGB || 16)}GB\nISP Org: ${assignedAsset.ispName || "NetCore Carrier Link"}`;
                                        } else if (cmd === "vlan") {
                                          response = `IP Network: ${assignedAsset.ipAddress}\nSubnet Gate: 192.168.1.1\nVLAN Channel: VLAN 10 (Access Core Port)`;
                                        } else if (cmd === "sysinfo") {
                                          response = `Serial Code: ${assignedAsset.serial}\nMAC Port Address: ${assignedAsset.macAddress}\nOperating specs: ${assignedAsset.browserSpecs || "NetCore Secure Workstation OS"}`;
                                        } else if (cmd === "reboot") {
                                          response = "INITIATING SYSTEM REBOOT SEQUENCE...\n[SYSTEM SHUTDOWN]\n[BIOS BOOT] Core-OS initializing...\n[DAEMON] Services loading...\nREBOOT COMPLETE. Operational levels nominal.";
                                        } else if (cmd === "clear") {
                                          setSshHistory([]);
                                          setSshCommand("");
                                          return;
                                        }

                                        setSshHistory(prev => [
                                          ...prev,
                                          `admin@netcore-node:~$ ${sshCommand}`,
                                          response
                                        ]);
                                        setSshCommand("");
                                      }}
                                      className="border-t border-white/5 bg-black/40 flex items-center px-3"
                                    >
                                      <span className="text-slate-500 text-[10px] font-bold mr-1">$</span>
                                      <input
                                        type="text"
                                        value={sshCommand}
                                        onChange={(e) => setSshCommand(e.target.value)}
                                        placeholder="Type command here (e.g. status, help)..."
                                        className="flex-1 bg-transparent text-[10px] text-white focus:outline-none py-2 font-mono"
                                      />
                                    </form>
                                  </div>
                                </div>
                              ) : (
                                <p className="text-xs text-slate-500 italic text-center py-6">pair workstation device to authenticate remote terminal session.</p>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })()}
                </div>
              </div>
            </div>
          )}

          {/* Subtab: Rules */}
          {activeSubTab === "rules" && (
            <div className="space-y-6">
              <div className="border-b border-white/5 pb-3">
                <h4 className="font-semibold text-xs uppercase tracking-wider text-white">IT Automation &amp; Ticket Assignment Rules</h4>
                <p className="text-[10px] text-slate-500 font-mono">Build logic triggers to assign devices automatically or dispatch safety warnings.</p>
              </div>

              {/* Create Rule Form */}
              <form onSubmit={handleCreateRule} className="bg-black/40 border border-white/5 p-4 rounded-xl space-y-3">
                <h5 className="text-[10px] font-mono font-bold text-slate-300 uppercase">Submit Automated Rule Trigger</h5>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <input
                    type="text"
                    placeholder="Rule Name (e.g. Switch Timeout Alarm)"
                    value={ruleName}
                    onChange={(e) => setRuleName(e.target.value)}
                    required
                    className="bg-black border border-white/5 text-xs text-slate-100 rounded-lg px-3 py-2 font-mono focus:outline-none focus:border-white/10 col-span-1 md:col-span-2"
                  />

                  <select
                    value={ruleTrigger}
                    onChange={(e) => setRuleTrigger(e.target.value)}
                    className="bg-black border border-white/5 text-xs text-slate-300 rounded-lg px-3 py-2 font-mono focus:outline-none"
                  >
                    <option value="VLAN Status Change">VLAN Status Change</option>
                    <option value="Device Timeout (Ping Failure)">Device Timeout (Ping Failure)</option>
                    <option value="Manual Security Alarm Trigger">Manual Security Alarm Trigger</option>
                  </select>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <select
                    value={ruleAction}
                    onChange={(e) => setRuleAction(e.target.value)}
                    className="bg-black border border-white/5 text-xs text-slate-300 rounded-lg px-3 py-2 font-mono focus:outline-none"
                  >
                    <option value="Broadcast Alert Message">Broadcast Alert Message</option>
                    <option value="Log Unauthorized Event Log">Log Unauthorized Event Log</option>
                    <option value="Mark Port as Offline (Shutdown)">Mark Port as Offline (Shutdown)</option>
                  </select>
                </div>

                <div className="flex justify-end">
                  <button type="submit" className="bg-white/5 border border-white/10 hover:bg-white/10 text-white text-xs font-mono px-3.5 py-1.5 rounded-lg font-bold cursor-pointer">
                    SAVE RULE
                  </button>
                </div>
              </form>

              {/* Rules List */}
              <div className="space-y-2">
                {rules.map((rule) => (
                  <div key={rule.id} className="bg-black border border-white/5 p-3 rounded-xl flex justify-between items-center font-mono">
                    <div className="space-y-1 text-xs">
                      <p className="text-white font-semibold">{rule.name}</p>
                      <p className="text-[10px] text-slate-500">If: <span className="text-indigo-400">{rule.trigger}</span> | Then: <span className="text-amber-400">{rule.action}</span></p>
                    </div>

                    <button
                      onClick={() => onToggleRule(rule.id, !rule.active)}
                      className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase transition border cursor-pointer ${
                        rule.active 
                          ? "bg-emerald-500/5 border-emerald-500/10 text-emerald-400" 
                          : "bg-white/5 border-white/10 text-slate-500"
                      }`}
                    >
                      {rule.active ? "ACTIVE" : "DISABLED"}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Subtab: Logs */}
          {activeSubTab === "logs" && (
            <div className="space-y-4">
              <div className="border-b border-white/5 pb-2">
                <h4 className="font-semibold text-xs uppercase tracking-wider text-white flex items-center space-x-2">
                  <Terminal className="h-4 w-4 text-emerald-400 animate-pulse" />
                  <span>Real-Time Diagnostic &amp; Security Incident Logs</span>
                </h4>
                <p className="text-[10px] text-slate-500 font-mono">Historical logging queue retrieved directly from secure database.</p>
              </div>

              <div className="space-y-2 max-h-[350px] overflow-y-auto pr-1 scrollbar-thin">
                {logs.map((log) => {
                  const isCrit = log.severity === "critical";
                  const isWarn = log.severity === "warning";

                  return (
                    <div
                      key={log.id}
                      id={`log-card-${log.id}`}
                      className={`p-3 rounded-lg border font-mono text-[11px] ${
                        isCrit 
                          ? "bg-rose-500/5 border-rose-500/10 text-rose-300" 
                          : isWarn 
                            ? "bg-amber-500/5 border-amber-500/10 text-amber-300" 
                            : "bg-black border border-white/5 text-slate-400"
                      }`}
                    >
                      <div className="flex justify-between font-bold mb-1">
                        <span className="uppercase text-[10px] tracking-wide text-slate-600">[{log.type}]</span>
                        <span className="text-[9px] text-slate-600">{new Date(log.timestamp).toLocaleTimeString()}</span>
                      </div>
                      <p className="text-white font-semibold mb-1">{log.message}</p>
                      <p className="text-[10px] text-slate-500 font-sans leading-normal">{log.details}</p>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Subtab: Service Levels (SLA) */}
          {activeSubTab === "service_levels" && (
            <div className="space-y-6">
              <div className="border-b border-white/5 pb-3">
                <h4 className="font-semibold text-xs uppercase tracking-wider text-white">Setup: Helpdesk SLA Parameters</h4>
                <p className="text-[10px] text-slate-500 font-mono">Configure response and resolution thresholds for support tickets.</p>
              </div>

              <form onSubmit={handleCreateSLA} className="bg-black/40 border border-white/5 p-4 rounded-xl space-y-3">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <input
                    type="text"
                    placeholder="SLA Name (e.g. Bronze Service)"
                    value={slaName}
                    onChange={(e) => setSlaName(e.target.value)}
                    required
                    className="bg-black border border-white/5 text-xs text-slate-100 rounded-lg px-3 py-2 font-mono focus:outline-none focus:border-white/10"
                  />

                  <div>
                    <label className="text-[10px] font-mono text-slate-500 block mb-1">RESPONSE TARGET (HOURS)</label>
                    <input
                      type="number"
                      value={slaResp}
                      onChange={(e) => setSlaResp(Number(e.target.value))}
                      required
                      className="bg-black border border-white/5 text-xs text-slate-100 rounded-lg px-3 py-2 font-mono focus:outline-none focus:border-white/10 w-full"
                    />
                  </div>

                  <div>
                    <label className="text-[10px] font-mono text-slate-500 block mb-1">RESOLUTION TARGET (HOURS)</label>
                    <input
                      type="number"
                      value={slaReso}
                      onChange={(e) => setSlaReso(Number(e.target.value))}
                      required
                      className="bg-black border border-white/5 text-xs text-slate-100 rounded-lg px-3 py-2 font-mono focus:outline-none focus:border-white/10 w-full"
                    />
                  </div>
                </div>

                <div className="flex justify-end">
                  <button type="submit" className="bg-white/5 border border-white/10 hover:bg-white/10 text-white text-xs font-mono px-3.5 py-1.5 rounded-lg font-bold cursor-pointer">
                    CREATE SLA LEVEL
                  </button>
                </div>
              </form>

              {/* SLAs list */}
              <div className="space-y-2">
                {slas.map((sla) => (
                  <div key={sla.id} className="bg-black border border-white/5 p-3 rounded-xl flex justify-between items-center font-mono">
                    <span className="text-white text-xs font-semibold">{sla.name}</span>
                    <div className="flex space-x-4 text-[11px] text-slate-500">
                      <span>Response: <strong className="text-indigo-400">{sla.responseTime}h</strong></span>
                      <span>Resolution: <strong className="text-indigo-400">{sla.resolutionTime}h</strong></span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Subtab: Notifications */}
          {activeSubTab === "notifications" && (
            <div className="space-y-6">
              <div className="border-b border-white/5 pb-2 flex flex-col md:flex-row md:items-center justify-between gap-2">
                <div>
                  <h4 className="font-semibold text-xs uppercase tracking-wider text-white">Setup: Automated Notification Channels</h4>
                  <p className="text-[10px] text-slate-500 font-mono">Configure SMTP credentials and trigger points for high-priority system alerts.</p>
                </div>
                <div className="flex items-center space-x-2">
                  <span className="text-[10px] font-mono text-slate-400 uppercase">Gateway status:</span>
                  <span className="text-emerald-400 text-[10px] font-mono font-bold border border-emerald-500/10 bg-emerald-500/5 px-2 py-0.5 rounded">ONLINE</span>
                </div>
              </div>

              {/* Grid with form and diagnostic */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                
                {/* SMTP Setup Card (Form) */}
                <form onSubmit={handleSaveSMTPSettings} className="lg:col-span-7 bg-[#050505] border border-white/5 rounded-xl p-5 space-y-4">
                  <div className="flex items-center space-x-2 border-b border-white/5 pb-2">
                    <Settings className="h-4 w-4 text-indigo-400" />
                    <h5 className="font-bold text-xs uppercase tracking-wider text-slate-200">SMTP Gateway Credentials</h5>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="md:col-span-2 space-y-1">
                      <label className="text-[10px] uppercase font-bold text-slate-500 font-mono block">SMTP Host</label>
                      <input
                        type="text"
                        value={smtpHost}
                        onChange={(e) => setSmtpHost(e.target.value)}
                        placeholder="e.g. smtp.gmail.com"
                        className="w-full bg-black/60 border border-white/10 rounded-lg px-3 py-2 text-xs font-mono text-slate-200 focus:outline-none focus:border-indigo-500 transition"
                        required
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[10px] uppercase font-bold text-slate-500 font-mono block">Port</label>
                      <input
                        type="number"
                        value={smtpPort}
                        onChange={(e) => setSmtpPort(Number(e.target.value))}
                        placeholder="587"
                        className="w-full bg-black/60 border border-white/10 rounded-lg px-3 py-2 text-xs font-mono text-slate-200 focus:outline-none focus:border-indigo-500 transition"
                        required
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-1">
                      <label className="text-[10px] uppercase font-bold text-slate-500 font-mono block">SMTP Username</label>
                      <div className="relative">
                        <span className="absolute left-3 top-2.5 text-slate-500"><Mail className="h-3.5 w-3.5" /></span>
                        <input
                          type="text"
                          value={smtpUsername}
                          onChange={(e) => setSmtpUsername(e.target.value)}
                          placeholder="alerts@netcore.gateway"
                          className="w-full bg-black/60 border border-white/10 rounded-lg pl-9 pr-3 py-2 text-xs font-mono text-slate-200 focus:outline-none focus:border-indigo-500 transition"
                          required
                        />
                      </div>
                    </div>
                    <div className="space-y-1">
                      <label className="text-[10px] uppercase font-bold text-slate-500 font-mono block">SMTP Password</label>
                      <div className="relative">
                        <span className="absolute left-3 top-2.5 text-slate-500"><Key className="h-3.5 w-3.5" /></span>
                        <input
                          type={showSmtpPassword ? "text" : "password"}
                          value={smtpPassword}
                          onChange={(e) => setSmtpPassword(e.target.value)}
                          placeholder="Password"
                          className="w-full bg-black/60 border border-white/10 rounded-lg pl-9 pr-10 py-2 text-xs font-mono text-slate-200 focus:outline-none focus:border-indigo-500 transition"
                          required
                        />
                        <button
                          type="button"
                          onClick={() => setShowSmtpPassword(!showSmtpPassword)}
                          className="absolute right-3 top-2.5 text-slate-500 hover:text-slate-300 transition"
                        >
                          {showSmtpPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="space-y-1">
                      <label className="text-[10px] uppercase font-bold text-slate-500 font-mono block">Encryption Security</label>
                      <select
                        value={smtpSecurity}
                        onChange={(e) => setSmtpSecurity(e.target.value as any)}
                        className="w-full bg-black/60 border border-white/10 rounded-lg px-2 py-2 text-xs font-mono text-slate-200 focus:outline-none focus:border-indigo-500 transition"
                      >
                        <option value="none">Plaintext (None)</option>
                        <option value="ssl">SSL / SMTPS (Explicit)</option>
                        <option value="tls">STARTTLS (Opportunistic)</option>
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="text-[10px] uppercase font-bold text-slate-500 font-mono block">Sender Display Name</label>
                      <input
                        type="text"
                        value={smtpSenderName}
                        onChange={(e) => setSmtpSenderName(e.target.value)}
                        placeholder="NetCore Alerts"
                        className="w-full bg-black/60 border border-white/10 rounded-lg px-3 py-2 text-xs font-mono text-slate-200 focus:outline-none focus:border-indigo-500 transition"
                        required
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[10px] uppercase font-bold text-slate-500 font-mono block">Sender Email Address</label>
                      <input
                        type="email"
                        value={smtpSenderEmail}
                        onChange={(e) => setSmtpSenderEmail(e.target.value)}
                        placeholder="alerts@company.com"
                        className="w-full bg-black/60 border border-white/10 rounded-lg px-3 py-2 text-xs font-mono text-slate-200 focus:outline-none focus:border-indigo-500 transition"
                        required
                      />
                    </div>
                  </div>

                  {/* High-priority email notification triggers */}
                  <div className="border border-white/5 rounded-lg p-3 bg-black/40 space-y-2">
                    <div className="flex items-center space-x-1.5 border-b border-white/5 pb-1.5 mb-1.5">
                      <ShieldAlert className="h-3.5 w-3.5 text-amber-500" />
                      <span className="text-[10px] uppercase font-bold text-slate-300 font-mono">Automated Alert Triggers</span>
                    </div>
                    <p className="text-[9px] text-slate-500 font-mono leading-relaxed mb-2">
                      Select which critical event logs should instantly trigger an automated SMTP alert dispatch to administrators.
                    </p>

                    <div className="space-y-2 font-mono text-[10px]">
                      <label className="flex items-center space-x-2.5 cursor-pointer text-slate-300 hover:text-white transition">
                        <input
                          type="checkbox"
                          checked={smtpAlerts.criticalSecurity}
                          onChange={(e) => setSmtpAlerts(prev => ({ ...prev, criticalSecurity: e.target.checked }))}
                          className="rounded bg-black border-white/15 text-indigo-500 focus:ring-0 focus:ring-offset-0 h-3.5 w-3.5 cursor-pointer"
                        />
                        <div>
                          <span className="font-bold text-red-400">[CRITICAL]</span> Security Intrusion &amp; Firewall Breaches
                        </div>
                      </label>

                      <label className="flex items-center space-x-2.5 cursor-pointer text-slate-300 hover:text-white transition">
                        <input
                          type="checkbox"
                          checked={smtpAlerts.connectionFailure}
                          onChange={(e) => setSmtpAlerts(prev => ({ ...prev, connectionFailure: e.target.checked }))}
                          className="rounded bg-black border-white/15 text-indigo-500 focus:ring-0 focus:ring-offset-0 h-3.5 w-3.5 cursor-pointer"
                        />
                        <div>
                          <span className="font-bold text-yellow-500">[WARNING]</span> Network Node Offline &amp; Connection Failures
                        </div>
                      </label>

                      <label className="flex items-center space-x-2.5 cursor-pointer text-slate-300 hover:text-white transition">
                        <input
                          type="checkbox"
                          checked={smtpAlerts.unauthorizedAccess}
                          onChange={(e) => setSmtpAlerts(prev => ({ ...prev, unauthorizedAccess: e.target.checked }))}
                          className="rounded bg-black border-white/15 text-indigo-500 focus:ring-0 focus:ring-offset-0 h-3.5 w-3.5 cursor-pointer"
                        />
                        <div>
                          <span className="font-bold text-indigo-400">[AUDIT]</span> Unauthorized Active Session Detections
                        </div>
                      </label>
                    </div>
                  </div>

                  <div className="flex justify-end pt-2">
                    <button
                      type="submit"
                      disabled={isSavingSmtp}
                      className="bg-indigo-600 hover:bg-indigo-500 disabled:bg-indigo-800 text-white font-mono font-bold text-xs px-4 py-2 rounded-lg flex items-center space-x-2 transition cursor-pointer select-none"
                    >
                      {isSavingSmtp ? (
                        <>
                          <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                          <span>SAVING PARAMETERS...</span>
                        </>
                      ) : (
                        <>
                          <Check className="h-3.5 w-3.5" />
                          <span>SAVE SMTP CONFIGURATION</span>
                        </>
                      )}
                    </button>
                  </div>
                </form>

                {/* SMTP Test & Diagnostic Area */}
                <div className="lg:col-span-5 bg-[#050505] border border-white/5 rounded-xl p-5 flex flex-col justify-between space-y-4">
                  <div className="space-y-4">
                    <div className="flex items-center space-x-2 border-b border-white/5 pb-2">
                      <Terminal className="h-4 w-4 text-indigo-400" />
                      <h5 className="font-bold text-xs uppercase tracking-wider text-slate-200">Alert Dispatch Diagnostic Test</h5>
                    </div>

                    <p className="text-[10px] text-slate-500 font-mono leading-relaxed">
                      Verify your connection gateway integrity by executing a simulated secure socket transmission. This sends an authentic MIME diagnostic email envelope to the specified test recipient.
                    </p>

                    <div className="space-y-1.5">
                      <label className="text-[10px] uppercase font-bold text-slate-500 font-mono block">Test Recipient Email</label>
                      <div className="relative">
                        <span className="absolute left-3 top-2.5 text-slate-500"><Send className="h-3.5 w-3.5" /></span>
                        <input
                          type="email"
                          value={smtpTestRecipient}
                          onChange={(e) => setSmtpTestRecipient(e.target.value)}
                          placeholder="e.g. admin@company.com"
                          className="w-full bg-black/60 border border-white/10 rounded-lg pl-9 pr-3 py-2 text-xs font-mono text-slate-200 focus:outline-none focus:border-indigo-500 transition"
                          required
                        />
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={handleTestSMTP}
                      disabled={isTestingSmtp}
                      className="w-full bg-indigo-500/10 hover:bg-indigo-500/20 disabled:bg-indigo-500/5 text-indigo-400 hover:text-indigo-300 disabled:text-indigo-600 border border-indigo-500/20 hover:border-indigo-500/30 disabled:border-indigo-500/5 font-mono font-bold text-[11px] py-2.5 rounded-lg flex items-center justify-center space-x-2 transition cursor-pointer select-none"
                    >
                      {isTestingSmtp ? (
                        <>
                          <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                          <span>TRANSMITTING ENVELOPE...</span>
                        </>
                      ) : (
                        <>
                          <Play className="h-3.5 w-3.5" />
                          <span>RUN DIAGNOSTIC MAIL TEST</span>
                        </>
                      )}
                    </button>
                  </div>

                  {/* Terminal Log Output Window */}
                  {(smtpTestLogs.length > 0 || isTestingSmtp) && (
                    <div className="flex-1 flex flex-col min-h-[180px] bg-black border border-white/5 rounded-lg overflow-hidden">
                      <div className="bg-white/5 px-3 py-1.5 flex items-center justify-between border-b border-white/5">
                        <div className="flex items-center space-x-1.5">
                          <div className="w-2 h-2 rounded-full bg-indigo-500 animate-pulse" />
                          <span className="text-[9px] font-mono font-bold uppercase tracking-wider text-slate-400">SMTP Server Handshake Logs</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setSmtpTestLogs([])}
                          disabled={isTestingSmtp}
                          className="text-[9px] font-mono text-slate-500 hover:text-slate-300 transition disabled:opacity-50"
                        >
                          CLEAR LOGS
                        </button>
                      </div>

                      <div className="flex-1 p-3 overflow-y-auto font-mono text-[10px] space-y-1.5 select-text text-slate-400 max-h-[180px]">
                        {smtpTestLogs.map((log, index) => {
                          let style = "text-slate-400";
                          if (log.startsWith("C:")) style = "text-indigo-300"; // Client commands
                          if (log.startsWith("S:")) style = "text-emerald-400"; // Server responses
                          if (log.startsWith("[SYSTEM]")) style = "text-amber-500 font-bold";
                          if (log.startsWith("[SUCCESS]")) style = "text-emerald-500 font-bold bg-emerald-500/10 px-1 rounded";
                          if (log.startsWith("[TLS]")) style = "text-cyan-400 font-semibold";
                          return (
                            <div key={index} className={`${style} leading-relaxed break-all`}>
                              {log}
                            </div>
                          );
                        })}
                        <div ref={smtpTerminalEndRef} />
                      </div>
                    </div>
                  )}

                  {/* Trigger Simulation helper */}
                  <div className="text-[9px] text-slate-500 font-mono leading-relaxed bg-black/30 border border-white/5 rounded p-2.5">
                    <span className="font-bold text-slate-400">Trigger Event Simulation:</span> High-priority alerts like Firewall Intrusion breaches automatically trigger emails to configured recipients when they occur in the Operations Logs stream.
                  </div>
                </div>

              </div>
            </div>
          )}

          {/* Subtab: Authentications */}
          {activeSubTab === "authentications" && (
            <div className="space-y-4">
              <div className="border-b border-white/5 pb-2">
                <h4 className="font-semibold text-xs uppercase tracking-wider text-white">Setup: Network Authentications &amp; Security Policies</h4>
                <p className="text-[10px] text-slate-500 font-mono">Manage credential bindings, radius server setups or secure TLS handshakes.</p>
              </div>

              <div className="bg-black border border-white/5 p-4 rounded-xl space-y-3 text-xs font-mono text-slate-400 leading-normal">
                <div className="flex items-center space-x-2 text-indigo-400 font-bold">
                  <Key className="h-4 w-4" />
                  <span>802.1X Enterprise Authentication Portals</span>
                </div>
                <p>
                  Company devices must pass MAC-bypass checks or RADIUS authentication to connect to the physical VLAN ports on the Core Switch.
                </p>
                <div className="bg-black/60 p-2.5 rounded border border-white/5 text-[10px] space-y-1">
                  <p className="text-slate-300">&gt; Primary RADIUS IP: <span className="text-indigo-300">192.168.1.15</span></p>
                  <p className="text-slate-300">&gt; Fail-Safe Policy: <span className="text-amber-400">Restricted Guest VLAN Drop</span></p>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Custom Delete User Confirmation Modal */}
      <AnimatePresence>
        {deleteConfirmUser && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setDeleteConfirmUser(null)}
              className="absolute inset-0 bg-black/80 backdrop-blur-sm"
            />

            {/* Modal Body */}
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              transition={{ type: "spring", duration: 0.3 }}
              className="relative w-full max-w-md bg-[#0d0d0d] border border-rose-500/30 rounded-xl p-6 shadow-2xl font-mono overflow-hidden z-10"
              id="delete-user-confirmation-modal"
            >
              {/* Cyberpunk warning scanner line */}
              <div className="absolute top-0 left-0 w-full h-[2px] bg-rose-500 shadow-[0_0_8px_#f43f5e]" />

              <div className="flex items-start space-x-3 text-rose-400 mb-4">
                <ShieldAlert className="h-6 w-6 shrink-0 text-rose-500 animate-pulse" />
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-white">
                    CRITICAL ACCESS ACTION
                  </h3>
                  <p className="text-[9px] text-rose-400 uppercase tracking-widest font-bold">
                    Operator Purge &amp; Deallocation
                  </p>
                </div>
              </div>

              <div className="space-y-3 text-xs text-slate-300 bg-rose-500/5 border border-rose-500/10 rounded-lg p-3.5 mb-5 leading-relaxed">
                <p>
                  You are about to permanently delete the following operator profile from KynrenNetcore directory:
                </p>
                <div className="font-bold text-white bg-black/40 border border-white/5 rounded px-2.5 py-1.5 break-all">
                  <p className="text-xs text-white">{deleteConfirmUser.name}</p>
                  <p className="text-[10px] text-slate-400 font-normal mt-0.5">{deleteConfirmUser.email}</p>
                  <p className="text-[9px] text-indigo-400 uppercase font-bold mt-1">Role: {deleteConfirmUser.role}</p>
                </div>
                <p className="text-[10px] text-slate-500 italic">
                  * Warning: This operation is irreversible and will revoke all network configuration permissions, RADIUS authentication keys, and diagnostic cabinet logs associated with this operator.
                </p>
              </div>

              <div className="flex space-x-2.5 justify-end">
                <button
                  type="button"
                  onClick={() => setDeleteConfirmUser(null)}
                  className="px-4 py-2 bg-white/5 hover:bg-white/10 text-slate-300 border border-white/5 rounded-lg text-[11px] font-bold transition cursor-pointer"
                >
                  ABORT PURGE
                </button>
                <button
                  type="button"
                  disabled={isDeletingUser}
                  onClick={executeDeleteUser}
                  className="px-4 py-2 bg-rose-955/40 hover:bg-rose-600 border border-rose-500/30 text-rose-200 hover:text-white rounded-lg text-[11px] font-bold transition flex items-center space-x-1.5 shadow-[0_0_10px_rgba(244,63,94,0.15)] cursor-pointer disabled:opacity-50"
                >
                  <Trash2 className="h-3.5 w-3.5 animate-pulse" />
                  <span>{isDeletingUser ? "DELETING..." : "CONFIRM PURGE"}</span>
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
