import React, { useState, useEffect, useRef } from "react";
import { 
  Sparkles, ShieldAlert, CheckCircle, AlertTriangle, RefreshCw, Cpu, 
  Send, Terminal, Table, Layers, FileText, PlusCircle, Bookmark, Download, Bot, User
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { Asset, User as AppUser, Stack, Log, Ticket } from "../types";

interface AICopilotMatrixProps {
  assets: Asset[];
  users: AppUser[];
  stacks: Stack[];
  logs: Log[];
  tickets: Ticket[];
  onAddTicket: (ticket: Omit<Ticket, "id" | "createdAt" | "updatedAt">) => void;
  onAddLog: (log: { type: string; severity: string; message: string; details?: string }) => void;
}

interface Anomaly {
  id: string;
  title: string;
  severity: "critical" | "warning" | "info";
  category: string;
  targetDevice: string;
  description: string;
  remediation: string;
}

interface DiagnosticReport {
  summary: string;
  healthScore: number;
  vulnerabilitiesDetected: number;
  anomalies: Anomaly[];
  remediationPlan: string;
}

interface VLANSuggestion {
  vlanId: number;
  name: string;
  subnet: string;
  assignedDevices: string[];
  purpose: string;
}

interface OrganizationReport {
  organizationScore: number;
  summary: string;
  vlanMapSuggestions: VLANSuggestion[];
  assetLabelingInconsistencies: string[];
  rackLayoutOptimization: string;
}

interface ExplainedLog {
  pattern: string;
  frequency: number;
  severity: string;
  explanation: string;
  remediation: string;
}

interface LogsReport {
  incidentCount: number;
  topIssueCategory: string;
  explainedLogs: ExplainedLog[];
  sopActionPlan: string;
}

interface ChatMessage {
  id: string;
  sender: "ai" | "admin";
  text: string;
  timestamp: string;
  suggestedActions?: string[];
}

export default function AICopilotMatrix({
  assets,
  users,
  stacks,
  logs,
  tickets,
  onAddTicket,
  onAddLog
}: AICopilotMatrixProps) {
  const [activeTab, setActiveTab] = useState<"diagnose" | "organize" | "logs" | "chat">("diagnose");
  const [loading, setLoading] = useState(false);
  const [loadingPhase, setLoadingPhase] = useState("");
  const [toast, setToast] = useState<string | null>(null);

  // AI Diagnostic Outputs
  const [diagnostics, setDiagnostics] = useState<DiagnosticReport | null>(null);
  const [orgReport, setOrgReport] = useState<OrganizationReport | null>(null);
  const [logsReport, setLogsReport] = useState<LogsReport | null>(null);

  // Chat copilot states
  const [chatHistory, setChatHistory] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState("");
  const terminalEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Seed standard chat greeting
    if (chatHistory.length === 0) {
      setChatHistory([
        {
          id: "welcome",
          sender: "ai",
          text: "### System Initialized\n\nWelcome back, Administrator. I am **KynrenNetcore AI-Ops Matrix**. I am fully bound to your current infrastructure context, including **" + assets.length + " assets**, **" + stacks.length + " stacks**, **" + logs.length + " logs**, and **" + tickets.length + " open tickets**.\n\nAsk me anything about loop risks, server rack distribution, or creating custom standard operating procedures (SOPs) based on your hardware layout.",
          timestamp: new Date().toLocaleTimeString()
        }
      ]);
    }
  }, [assets, stacks, logs, tickets]);

  useEffect(() => {
    // Auto-scroll chat terminal
    terminalEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chatHistory]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
  };

  // Simulated Loader Sequence for premium Ops aesthetic
  const runSimulator = (phases: string[], callback: () => Promise<void>) => {
    setLoading(true);
    let index = 0;
    setLoadingPhase(phases[0]);

    const interval = setInterval(() => {
      index++;
      if (index < phases.length) {
        setLoadingPhase(phases[index]);
      } else {
        clearInterval(interval);
        callback()
          .then(() => setLoading(false))
          .catch((err) => {
            console.error(err);
            setLoading(false);
            showToast("AI Request Failed: Check settings for GEMINI_API_KEY.");
          });
      }
    }, 1200);
  };

  // 1. Run Diagnostic Scan
  const handleRunDiagnostics = () => {
    const phases = [
      "Accessing Firestore DB cluster nodes...",
      "Parsing real-time ICMP telemetry packets...",
      "Aggregating warning logs and SLA tickets...",
      "Analyzing Spanning Tree topology loops...",
      "Invoking Gemini AI-Ops Scan Matrix..."
    ];

    runSimulator(phases, async () => {
      const res = await fetch("/api/gemini/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "diagnose-network", assets, users, stacks, logs, tickets })
      });

      if (!res.ok) throw new Error("Service unavailable");
      const data: DiagnosticReport = await res.json();
      setDiagnostics(data);
      onAddLog({
        type: "diagnostic",
        severity: "info",
        message: "AI Diagnostics Matrix Scan Completed",
        details: `Overall Health Score calculated: ${data.healthScore}%. Total Vulnerabilities / Anomalies logged: ${data.vulnerabilitiesDetected}.`
      });
      showToast("Diagnostics system scan finished successfully!");
    });
  };

  // 2. Generate Organizational Blueprint
  const handleGenerateOrganization = () => {
    const phases = [
      "Fetching hardware rack assets...",
      "Validating IP configurations & subnets...",
      "Analyzing logical grouping assignments...",
      "Querying optimization schemas..."
    ];

    runSimulator(phases, async () => {
      const res = await fetch("/api/gemini/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "organize-assets", assets, users, stacks, logs, tickets })
      });

      if (!res.ok) throw new Error("Service unavailable");
      const data: OrganizationReport = await res.json();
      setOrgReport(data);
      onAddLog({
        type: "diagnostic",
        severity: "info",
        message: "AI Logical Asset Organization Blueprint Generated",
        details: `Organization Score: ${data.organizationScore}%. Sugested VLAN mapping count: ${data.vlanMapSuggestions.length}.`
      });
      showToast("VLAN and Asset optimization layout ready!");
    });
  };

  // 3. Analyze Incidents & Logs
  const handleAnalyzeLogs = () => {
    const phases = [
      "Collating live WebSocket log streams...",
      "Cross-referencing active incident tickets...",
      "Grouping error patterns & frequencies...",
      "Formulating emergency standard operating procedures..."
    ];

    runSimulator(phases, async () => {
      const res = await fetch("/api/gemini/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "explain-logs", assets, users, stacks, logs, tickets })
      });

      if (!res.ok) throw new Error("Service unavailable");
      const data: LogsReport = await res.json();
      setLogsReport(data);
      onAddLog({
        type: "security_alert",
        severity: "info",
        message: "AI Logs & Emergency SOP Synthesis Completed",
        details: `Incident patterns explained: ${data.incidentCount}. Main category: ${data.topIssueCategory}.`
      });
      showToast("Log analysis and SOP playbook synthesized!");
    });
  };

  // 4. Copilot Chat submission
  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim() || loading) return;

    const userMessage: ChatMessage = {
      id: `msg_${Date.now()}`,
      sender: "admin",
      text: chatInput,
      timestamp: new Date().toLocaleTimeString()
    };

    setChatHistory(prev => [...prev, userMessage]);
    const currentQuery = chatInput;
    setChatInput("");

    setLoading(true);
    setLoadingPhase("Consulting AI Command Cluster...");

    try {
      const res = await fetch("/api/gemini/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "smart-copilot",
          query: currentQuery,
          assets,
          users,
          stacks,
          logs,
          tickets
        })
      });

      if (!res.ok) throw new Error("Failed to communicate");
      const data = await res.json();

      const aiMessage: ChatMessage = {
        id: `ai_${Date.now()}`,
        sender: "ai",
        text: data.response,
        timestamp: new Date().toLocaleTimeString(),
        suggestedActions: data.suggestedActions
      };

      setChatHistory(prev => [...prev, aiMessage]);
    } catch (err) {
      console.error(err);
      setChatHistory(prev => [
        ...prev,
        {
          id: `ai_error_${Date.now()}`,
          sender: "ai",
          text: "**ERROR**: Failed to receive a response from KynrenNetcore AI-Ops. Please verify your internet connection and make sure your `GEMINI_API_KEY` is added to Settings > Secrets.",
          timestamp: new Date().toLocaleTimeString()
        }
      ]);
    } finally {
      setLoading(false);
    }
  };

  // Automated Ticket Creation based on AI anomalies
  const handleLogAnomalyAsTicket = (anomaly: Anomaly) => {
    onAddTicket({
      title: `[AI Diagnosed] ${anomaly.title}`,
      description: `${anomaly.description}\n\nREMEDIATION PATH:\n${anomaly.remediation}\n\nDetected automatically by KynrenNetcore AI-Ops Matrix.`,
      status: "new",
      priority: anomaly.severity === "critical" ? "urgent" : anomaly.severity === "warning" ? "high" : "medium",
      requesterEmail: "ai-ops-matrix@kynrennetcore.corp",
      assignedTo: "Network Engineering Cluster",
      category: anomaly.category,
      isRecurring: false
    });
    showToast(`Support Ticket logged successfully for Anomaly: ${anomaly.title}`);
  };

  // Helper to parse simple markdown to clean HTML element structures
  const renderFormattedText = (text: string) => {
    return text.split("\n").map((line, i) => {
      let trimmed = line.trim();
      
      // Headers
      if (trimmed.startsWith("###")) {
        return <h4 key={i} className="text-sm font-bold text-indigo-300 mt-4 mb-2 tracking-wide uppercase">{trimmed.replace("###", "").trim()}</h4>;
      }
      if (trimmed.startsWith("##")) {
        return <h3 key={i} className="text-base font-extrabold text-white mt-5 mb-3 tracking-wide">{trimmed.replace("##", "").trim()}</h3>;
      }
      if (trimmed.startsWith("#")) {
        return <h2 key={i} className="text-lg font-black text-indigo-400 mt-6 mb-4">{trimmed.replace("#", "").trim()}</h2>;
      }

      // Bullet points
      if (trimmed.startsWith("-") || trimmed.startsWith("*")) {
        const content = trimmed.substring(1).trim();
        return (
          <li key={i} className="ml-5 list-disc text-slate-300 text-xs mb-1.5 leading-relaxed">
            {parseBold(content)}
          </li>
        );
      }

      // Plain paragraphs
      if (trimmed === "") return <div key={i} className="h-2" />;

      return <p key={i} className="text-xs text-slate-300 leading-relaxed mb-2">{parseBold(trimmed)}</p>;
    });
  };

  const parseBold = (str: string) => {
    const parts = str.split(/\*\*(.*?)\*\*/g);
    return parts.map((part, index) => {
      if (index % 2 === 1) {
        return <strong key={index} className="text-white font-bold">{part}</strong>;
      }
      return part;
    });
  };

  return (
    <div className="flex-1 overflow-hidden flex flex-col p-6 space-y-6 bg-black min-h-screen font-sans">
      
      {/* Toast Alert */}
      <AnimatePresence>
        {toast && (
          <motion.div 
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="fixed top-6 right-6 bg-indigo-950 border border-indigo-500/30 text-indigo-200 px-5 py-3 rounded-xl shadow-2xl flex items-center space-x-3 z-50 text-xs font-mono"
          >
            <Sparkles className="h-4 w-4 text-indigo-400 animate-pulse" />
            <span>{toast}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Screen Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center border-b border-white/5 pb-5">
        <div>
          <div className="flex items-center space-x-2 text-indigo-400 text-xs font-mono tracking-widest uppercase">
            <Sparkles className="h-3.5 w-3.5 animate-pulse" />
            <span>AI Enterprise Operations Hub</span>
          </div>
          <h1 className="text-xl font-black text-white tracking-tight uppercase mt-1">
            KynrenNetcore AI Co-Pilot Matrix
          </h1>
          <p className="text-[11px] text-slate-500 font-mono tracking-wide mt-1">
            Military-grade scanner, vulnerability diagnosing &amp; topology organization center powered by Gemini 3.5
          </p>
        </div>

        {/* Live stats summary */}
        <div className="flex space-x-4 mt-4 md:mt-0">
          <div className="bg-[#090909] border border-white/5 px-4 py-2.5 rounded-xl font-mono text-center min-w-[90px]">
            <p className="text-[9px] text-slate-500 uppercase">Nodes Monitored</p>
            <p className="text-sm font-bold text-indigo-400 mt-0.5">{assets.length}</p>
          </div>
          <div className="bg-[#090909] border border-white/5 px-4 py-2.5 rounded-xl font-mono text-center min-w-[90px]">
            <p className="text-[9px] text-slate-500 uppercase">Live Stacks</p>
            <p className="text-sm font-bold text-cyan-400 mt-0.5">{stacks.length}</p>
          </div>
          <div className="bg-[#090909] border border-white/5 px-4 py-2.5 rounded-xl font-mono text-center min-w-[90px]">
            <p className="text-[9px] text-slate-500 uppercase">Ticketing Backlog</p>
            <p className="text-sm font-bold text-amber-500 mt-0.5">{tickets.length}</p>
          </div>
        </div>
      </div>

      {/* Primary Navigation Tabs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 bg-[#090909] p-1.5 rounded-xl border border-white/5">
        <button
          onClick={() => setActiveTab("diagnose")}
          className={`flex items-center justify-center space-x-2 px-4 py-2.5 rounded-lg text-xs font-bold transition ${
            activeTab === "diagnose" 
              ? "bg-white/5 border border-white/10 text-indigo-300 shadow-md" 
              : "text-slate-400 hover:text-white"
          }`}
        >
          <ShieldAlert className="h-4 w-4" />
          <span>Topology Diagnostics</span>
        </button>

        <button
          onClick={() => setActiveTab("organize")}
          className={`flex items-center justify-center space-x-2 px-4 py-2.5 rounded-lg text-xs font-bold transition ${
            activeTab === "organize" 
              ? "bg-white/5 border border-white/10 text-indigo-300 shadow-md" 
              : "text-slate-400 hover:text-white"
          }`}
        >
          <Layers className="h-4 w-4" />
          <span>VLAN &amp; Layout Optimizer</span>
        </button>

        <button
          onClick={() => setActiveTab("logs")}
          className={`flex items-center justify-center space-x-2 px-4 py-2.5 rounded-lg text-xs font-bold transition ${
            activeTab === "logs" 
              ? "bg-white/5 border border-white/10 text-indigo-300 shadow-md" 
              : "text-slate-400 hover:text-white"
          }`}
        >
          <FileText className="h-4 w-4" />
          <span>Log &amp; Incident Analyst</span>
        </button>

        <button
          onClick={() => setActiveTab("chat")}
          className={`flex items-center justify-center space-x-2 px-4 py-2.5 rounded-lg text-xs font-bold transition ${
            activeTab === "chat" 
              ? "bg-white/5 border border-white/10 text-indigo-300 shadow-md" 
              : "text-slate-400 hover:text-white"
          }`}
        >
          <Terminal className="h-4 w-4" />
          <span>Interactive Co-Pilot</span>
        </button>
      </div>

      {/* Main Panel Content with Loading Overlay */}
      <div className="relative flex-1 bg-[#050505] border border-white/5 rounded-2xl p-6 overflow-y-auto min-h-[450px]">
        
        {/* Loading overlay */}
        <AnimatePresence>
          {loading && (
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-black/90 flex flex-col items-center justify-center space-y-4 z-40 rounded-2xl p-6"
            >
              <RefreshCw className="h-10 w-10 text-indigo-500 animate-spin" />
              <div className="text-center space-y-1">
                <p className="text-xs font-mono text-indigo-400 animate-pulse uppercase tracking-widest font-bold">
                  {loadingPhase}
                </p>
                <p className="text-[10px] text-slate-500 font-mono">
                  Synthesizing enterprise graph data against Gemini-3.5-Flash
                </p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* TAB 1: DIAGNOSTIC SYSTEMS */}
        {activeTab === "diagnose" && (
          <div className="space-y-6">
            {!diagnostics ? (
              <div className="flex flex-col items-center justify-center py-16 text-center space-y-4">
                <div className="p-4 bg-indigo-950/20 border border-indigo-500/20 rounded-full">
                  <ShieldAlert className="h-10 w-10 text-indigo-400" />
                </div>
                <div className="space-y-1.5 max-w-md">
                  <h3 className="text-sm font-bold text-white uppercase tracking-wider">No Active Scan Data</h3>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Execute a real-time logical loop and vulnerability diagnostic scan of your entire network switch topology, hardware status logs, and active ticket backlogs.
                  </p>
                </div>
                <button
                  onClick={handleRunDiagnostics}
                  className="bg-indigo-600 hover:bg-indigo-500 active:bg-indigo-700 text-white font-bold text-xs px-6 py-3 rounded-xl transition duration-150 flex items-center space-x-2"
                >
                  <Cpu className="h-4 w-4 animate-pulse" />
                  <span>TRIGGER COMPREHENSIVE AI SCAN</span>
                </button>
              </div>
            ) : (
              <div className="space-y-6">
                
                {/* Score & summary card */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  
                  {/* Gauge indicator */}
                  <div className="bg-[#090909] border border-white/5 p-5 rounded-2xl flex flex-col items-center justify-center text-center">
                    <p className="text-[10px] text-slate-500 uppercase tracking-widest font-mono">Infrastructure Health Score</p>
                    <div className="relative flex items-center justify-center mt-4">
                      {/* Circle path */}
                      <svg className="w-32 h-32 transform -rotate-90">
                        <circle cx="64" cy="64" r="54" stroke="rgba(255,255,255,0.02)" strokeWidth="10" fill="transparent" />
                        <circle cx="64" cy="64" r="54" stroke={diagnostics.healthScore > 80 ? "#10b981" : diagnostics.healthScore > 50 ? "#f59e0b" : "#ef4444"} strokeWidth="10" fill="transparent" 
                          strokeDasharray={2 * Math.PI * 54}
                          strokeDashoffset={2 * Math.PI * 54 * (1 - diagnostics.healthScore / 100)}
                          strokeLinecap="round"
                        />
                      </svg>
                      <div className="absolute flex flex-col items-center">
                        <span className="text-2xl font-black text-white">{diagnostics.healthScore}%</span>
                        <span className={`text-[9px] uppercase font-mono tracking-wider ${
                          diagnostics.healthScore > 80 ? "text-emerald-400" : diagnostics.healthScore > 50 ? "text-amber-400" : "text-rose-500"
                        }`}>
                          {diagnostics.healthScore > 80 ? "Nominal" : diagnostics.healthScore > 50 ? "Degraded" : "Critical"}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* High level description */}
                  <div className="md:col-span-2 bg-[#090909] border border-white/5 p-5 rounded-2xl flex flex-col justify-between space-y-4">
                    <div>
                      <span className="bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 font-mono text-[9px] px-2.5 py-1 rounded-full uppercase tracking-wider">
                        Executive Summary
                      </span>
                      <p className="text-sm font-bold text-white mt-3 leading-relaxed">
                        {diagnostics.summary}
                      </p>
                    </div>
                    <div className="flex justify-between items-center pt-4 border-t border-white/5">
                      <div className="flex items-center space-x-2">
                        <span className="w-2.5 h-2.5 bg-rose-500 rounded-full animate-ping" />
                        <span className="text-xs font-mono text-slate-400">
                          {diagnostics.vulnerabilitiesDetected} Vulnerabilities Detected
                        </span>
                      </div>
                      <button
                        onClick={handleRunDiagnostics}
                        className="bg-white/5 border border-white/10 hover:bg-white/10 text-white font-mono text-[10px] px-4 py-2 rounded-xl transition flex items-center space-x-2"
                      >
                        <RefreshCw className="h-3 w-3" />
                        <span>RE-SCAN NODE GRAPH</span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* Anomalies and Vulnerabilities */}
                <div className="space-y-4">
                  <h3 className="text-xs font-mono uppercase tracking-widest text-slate-500">Detected Anomalies ({diagnostics.anomalies.length})</h3>
                  <div className="grid grid-cols-1 gap-4">
                    {diagnostics.anomalies.map((anomaly, idx) => (
                      <div 
                        key={idx}
                        className={`bg-[#080808] border rounded-2xl p-5 flex flex-col md:flex-row justify-between items-start md:items-center space-y-4 md:space-y-0 md:space-x-4 transition ${
                          anomaly.severity === "critical" 
                            ? "border-rose-500/20 hover:border-rose-500/40" 
                            : anomaly.severity === "warning" 
                            ? "border-amber-500/20 hover:border-amber-500/40" 
                            : "border-cyan-500/20 hover:border-cyan-500/40"
                        }`}
                      >
                        <div className="space-y-2 flex-1">
                          <div className="flex items-center space-x-2">
                            <span className={`px-2 py-0.5 rounded text-[8px] font-mono tracking-widest uppercase ${
                              anomaly.severity === "critical" 
                                ? "bg-rose-500/10 text-rose-400" 
                                : anomaly.severity === "warning" 
                                ? "bg-amber-500/10 text-amber-400" 
                                : "bg-cyan-500/10 text-cyan-400"
                            }`}>
                              {anomaly.severity}
                            </span>
                            <span className="bg-white/5 border border-white/10 px-2 py-0.5 rounded text-[8px] font-mono text-slate-400">
                              {anomaly.category}
                            </span>
                            <span className="text-xs font-bold text-slate-300 font-mono">
                              Device: {anomaly.targetDevice}
                            </span>
                          </div>
                          <h4 className="text-sm font-bold text-white">{anomaly.title}</h4>
                          <p className="text-xs text-slate-400 leading-relaxed">{anomaly.description}</p>
                          <div className="bg-white/[0.01] border border-white/5 p-3 rounded-xl font-mono text-[10px] text-indigo-300 leading-relaxed">
                            <strong className="text-white">REMEDIATION:</strong> {anomaly.remediation}
                          </div>
                        </div>

                        {/* Action parameters */}
                        <div className="shrink-0 flex space-x-2 md:flex-col md:space-x-0 md:space-y-2">
                          <button
                            onClick={() => handleLogAnomalyAsTicket(anomaly)}
                            className="bg-indigo-600/10 hover:bg-indigo-600 border border-indigo-500/20 hover:border-indigo-500 text-indigo-300 hover:text-white font-bold text-[10px] px-3.5 py-2.5 rounded-xl transition flex items-center space-x-1.5"
                          >
                            <PlusCircle className="h-3.5 w-3.5" />
                            <span>LOG AS TICKET</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Detailed remediation blueprint */}
                <div className="bg-[#090909] border border-white/5 p-6 rounded-2xl space-y-4">
                  <div className="flex items-center justify-between border-b border-white/5 pb-3">
                    <div className="flex items-center space-x-2">
                      <Cpu className="h-4 w-4 text-indigo-400 animate-pulse" />
                      <h3 className="text-xs font-mono uppercase tracking-widest text-slate-300">Enterprise Stabilization Blueprint</h3>
                    </div>
                  </div>
                  <div className="space-y-1.5 prose prose-invert max-w-none text-xs">
                    {renderFormattedText(diagnostics.remediationPlan)}
                  </div>
                </div>

              </div>
            )}
          </div>
        )}

        {/* TAB 2: LOGICAL ASSET ORGANIZER */}
        {activeTab === "organize" && (
          <div className="space-y-6">
            {!orgReport ? (
              <div className="flex flex-col items-center justify-center py-16 text-center space-y-4">
                <div className="p-4 bg-indigo-950/20 border border-indigo-500/20 rounded-full">
                  <Layers className="h-10 w-10 text-indigo-400" />
                </div>
                <div className="space-y-1.5 max-w-md">
                  <h3 className="text-sm font-bold text-white uppercase tracking-wider">No Optimization Blueprint</h3>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Generate an AI logical arrangement blueprint. Optimize IP groupings, VLAN partition mapping schemes, and cabinet heat profiles based on active assets.
                  </p>
                </div>
                <button
                  onClick={handleGenerateOrganization}
                  className="bg-indigo-600 hover:bg-indigo-500 active:bg-indigo-700 text-white font-bold text-xs px-6 py-3 rounded-xl transition duration-150 flex items-center space-x-2"
                >
                  <Cpu className="h-4 w-4 animate-pulse" />
                  <span>GENERATE LOGICAL ORGANIZATION BLUEPRINT</span>
                </button>
              </div>
            ) : (
              <div className="space-y-6">
                
                {/* Score Card */}
                <div className="bg-[#090909] border border-white/5 p-5 rounded-2xl flex flex-col md:flex-row justify-between items-start md:items-center space-y-4 md:space-y-0">
                  <div className="space-y-2">
                    <span className="bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 font-mono text-[9px] px-2.5 py-1 rounded-full uppercase tracking-wider">
                      Grouping Score: {orgReport.organizationScore}/100
                    </span>
                    <h3 className="text-sm font-bold text-white uppercase tracking-wider">Inventory Distribution Summary</h3>
                    <p className="text-xs text-slate-400 leading-relaxed max-w-2xl">{orgReport.summary}</p>
                  </div>
                  <button
                    onClick={handleGenerateOrganization}
                    className="bg-white/5 border border-white/10 hover:bg-white/10 text-white font-mono text-[10px] px-4 py-2 rounded-xl transition flex items-center space-x-2"
                  >
                    <RefreshCw className="h-3 w-3" />
                    <span>REFRESH SCHEMAS</span>
                  </button>
                </div>

                {/* Suggested VLAN Partitioning Table */}
                <div className="space-y-3">
                  <div className="flex items-center space-x-2">
                    <Table className="h-4 w-4 text-cyan-400" />
                    <h3 className="text-xs font-mono uppercase tracking-widest text-slate-400">Propose Segregated VLAN Partitions</h3>
                  </div>
                  <div className="overflow-x-auto border border-white/5 rounded-2xl bg-[#080808]">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-white/5 bg-white/[0.02] text-slate-400 font-mono text-[10px] tracking-wider uppercase">
                          <th className="p-4 font-bold">VLAN ID</th>
                          <th className="p-4 font-bold">Label / Name</th>
                          <th className="p-4 font-bold">Subnet Range</th>
                          <th className="p-4 font-bold">Target Hardware</th>
                          <th className="p-4 font-bold">Operational Purpose</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/5">
                        {orgReport.vlanMapSuggestions.map((v, idx) => (
                          <tr key={idx} className="hover:bg-white/[0.01] transition font-mono">
                            <td className="p-4 text-indigo-400 font-bold">VLAN {v.vlanId}</td>
                            <td className="p-4 text-white font-bold">{v.name}</td>
                            <td className="p-4 text-cyan-400 font-medium">{v.subnet}</td>
                            <td className="p-4 text-slate-300">
                              <div className="flex flex-wrap gap-1 max-w-xs">
                                {v.assignedDevices.map((d, dIdx) => (
                                  <span key={dIdx} className="bg-white/5 border border-white/10 px-1.5 py-0.5 rounded text-[9px] text-slate-400 font-mono">
                                    {d}
                                  </span>
                                ))}
                              </div>
                            </td>
                            <td className="p-4 text-slate-400 text-[11px] font-sans">{v.purpose}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Naming anomalies */}
                {orgReport.assetLabelingInconsistencies.length > 0 && (
                  <div className="bg-[#090909] border border-rose-500/10 p-5 rounded-2xl space-y-3">
                    <div className="flex items-center space-x-2 text-rose-400">
                      <AlertTriangle className="h-4 w-4" />
                      <h4 className="text-xs font-mono uppercase tracking-widest font-bold">Tagging Inconsistencies Detected</h4>
                    </div>
                    <ul className="space-y-1">
                      {orgReport.assetLabelingInconsistencies.map((item, idx) => (
                        <li key={idx} className="text-xs text-slate-300 flex items-start space-x-2">
                          <span className="text-rose-500 font-bold">•</span>
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Rack Optimization layout */}
                <div className="bg-[#090909] border border-white/5 p-6 rounded-2xl space-y-4">
                  <div className="flex items-center space-x-2 border-b border-white/5 pb-3">
                    <Cpu className="h-4 w-4 text-indigo-400 animate-pulse" style={{ animationDuration: '3s' }} />
                    <h3 className="text-xs font-mono uppercase tracking-widest text-slate-300">Hardware Stacking &amp; Rack Optimizations</h3>
                  </div>
                  <div className="space-y-1.5 prose prose-invert max-w-none text-xs">
                    {renderFormattedText(orgReport.rackLayoutOptimization)}
                  </div>
                </div>

              </div>
            )}
          </div>
        )}

        {/* TAB 3: LOG & INCIDENT ANALYST */}
        {activeTab === "logs" && (
          <div className="space-y-6">
            {!logsReport ? (
              <div className="flex flex-col items-center justify-center py-16 text-center space-y-4">
                <div className="p-4 bg-indigo-950/20 border border-indigo-500/20 rounded-full">
                  <FileText className="h-10 w-10 text-indigo-400" />
                </div>
                <div className="space-y-1.5 max-w-md">
                  <h3 className="text-sm font-bold text-white uppercase tracking-wider">No Log Synthesis Report</h3>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Aggregate raw network syslog triggers and unassigned helpdesk tickets to diagnose recursive patterns, translate terminal errors, and compile live SOP instructions.
                  </p>
                </div>
                <button
                  onClick={handleAnalyzeLogs}
                  className="bg-indigo-600 hover:bg-indigo-500 active:bg-indigo-700 text-white font-bold text-xs px-6 py-3 rounded-xl transition duration-150 flex items-center space-x-2"
                >
                  <Cpu className="h-4 w-4 animate-pulse" />
                  <span>ANALYZE OPERATIONS LOGS &amp; SLA ISSUES</span>
                </button>
              </div>
            ) : (
              <div className="space-y-6">
                
                {/* Stats Summary cards */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="bg-[#090909] border border-white/5 p-5 rounded-2xl flex items-center space-x-4">
                    <div className="p-3 bg-indigo-500/10 rounded-xl text-indigo-400 font-bold font-mono text-xl">
                      {logsReport.incidentCount}
                    </div>
                    <div>
                      <p className="text-[10px] text-slate-500 font-mono uppercase tracking-wider">Total Incident Threads Grouped</p>
                      <h4 className="text-xs font-bold text-white mt-1">Unique problem vectors compiled</h4>
                    </div>
                  </div>
                  <div className="bg-[#090909] border border-white/5 p-5 rounded-2xl flex items-center space-x-4">
                    <div className="p-3 bg-amber-500/10 rounded-xl text-amber-400 font-bold font-mono text-xs uppercase">
                      Alert
                    </div>
                    <div>
                      <p className="text-[10px] text-slate-500 font-mono uppercase tracking-wider">Top Incident Pattern</p>
                      <h4 className="text-xs font-bold text-white mt-1">{logsReport.topIssueCategory}</h4>
                    </div>
                  </div>
                </div>

                {/* Explained Raw Logs */}
                <div className="space-y-4">
                  <h3 className="text-xs font-mono uppercase tracking-widest text-slate-500">Translated Event Patterns</h3>
                  <div className="grid grid-cols-1 gap-4">
                    {logsReport.explainedLogs.map((item, idx) => (
                      <div key={idx} className="bg-[#080808] border border-white/5 p-5 rounded-2xl space-y-3 hover:border-indigo-500/20 transition">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center space-x-3">
                            <span className="bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 px-2.5 py-1 rounded-xl text-[10px] font-mono">
                              Pattern: {item.pattern}
                            </span>
                            <span className="bg-white/5 px-2 py-0.5 rounded text-[9px] font-mono text-slate-400">
                              Freq: {item.frequency}x
                            </span>
                          </div>
                          <span className={`px-2 py-0.5 rounded text-[9px] font-mono uppercase ${
                            item.severity === "high" 
                              ? "bg-rose-500/10 text-rose-400" 
                              : "bg-amber-500/10 text-amber-400"
                          }`}>
                            Severity: {item.severity}
                          </span>
                        </div>
                        <div className="space-y-1">
                          <p className="text-[10px] text-slate-500 uppercase tracking-widest font-mono">Operational Explanation</p>
                          <p className="text-xs text-slate-300 leading-relaxed font-sans">{item.explanation}</p>
                        </div>
                        <div className="bg-white/[0.01] border border-white/5 p-3 rounded-xl font-mono text-[10px] text-cyan-400">
                          <strong className="text-white">SUGGESTED MITIGATION CLI:</strong> {item.remediation}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Action Playbook SOP */}
                <div className="bg-[#090909] border border-white/5 p-6 rounded-2xl space-y-4">
                  <div className="flex items-center justify-between border-b border-white/5 pb-3">
                    <div className="flex items-center space-x-2">
                      <FileText className="h-4 w-4 text-indigo-400 animate-pulse" />
                      <h3 className="text-xs font-mono uppercase tracking-widest text-slate-300">Emergency Incident SOP Playbook</h3>
                    </div>
                  </div>
                  <div className="space-y-1.5 prose prose-invert max-w-none text-xs">
                    {renderFormattedText(logsReport.sopActionPlan)}
                  </div>
                </div>

              </div>
            )}
          </div>
        )}

        {/* TAB 4: INTERACTIVE COPILOT CHAT */}
        {activeTab === "chat" && (
          <div className="flex flex-col h-[500px]">
            
            {/* Terminal Window content */}
            <div className="flex-1 bg-black/60 border border-white/5 rounded-xl p-4 overflow-y-auto space-y-4 font-mono text-xs">
              
              {chatHistory.map((msg) => (
                <div 
                  key={msg.id} 
                  className={`flex space-x-3 p-3 rounded-xl ${
                    msg.sender === "ai" 
                      ? "bg-indigo-950/10 border border-indigo-500/10 text-slate-300" 
                      : "bg-white/[0.02] border border-white/5 text-slate-300"
                  }`}
                >
                  <div className="shrink-0">
                    {msg.sender === "ai" ? (
                      <div className="w-7 h-7 bg-indigo-600 rounded-lg flex items-center justify-center text-white">
                        <Bot className="h-4 w-4" />
                      </div>
                    ) : (
                      <div className="w-7 h-7 bg-slate-800 rounded-lg flex items-center justify-center text-slate-300">
                        <User className="h-4 w-4" />
                      </div>
                    )}
                  </div>

                  <div className="flex-1 space-y-3 overflow-x-auto">
                    <div className="flex justify-between items-center border-b border-white/5 pb-1">
                      <span className="font-bold text-white text-[10px]">
                        {msg.sender === "ai" ? "KYNRENNETCORE AI-OPS" : "OPERATOR"}
                      </span>
                      <span className="text-[9px] text-slate-500">
                        {msg.timestamp}
                      </span>
                    </div>
                    
                    {/* Message Text formatted */}
                    <div className="space-y-1.5 leading-relaxed font-sans text-xs">
                      {renderFormattedText(msg.text)}
                    </div>

                    {/* Suggested triggers */}
                    {msg.suggestedActions && msg.suggestedActions.length > 0 && (
                      <div className="pt-2">
                        <p className="text-[9px] text-slate-500 uppercase tracking-widest mb-1.5">Suggested Action Blocks:</p>
                        <div className="flex flex-wrap gap-2">
                          {msg.suggestedActions.map((act, aIdx) => (
                            <button
                              key={aIdx}
                              onClick={() => {
                                setChatInput(act);
                                showToast(`Loaded query template: "${act}"`);
                              }}
                              className="bg-white/5 hover:bg-white/10 border border-white/10 text-white font-mono text-[9px] px-2.5 py-1.5 rounded-lg transition"
                            >
                              {act}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              ))}
              <div ref={terminalEndRef} />
            </div>

            {/* Chat Input form */}
            <form onSubmit={handleSendChat} className="mt-4 flex items-center space-x-2">
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Ask AI-Ops Copilot: 'Explain SSH warning log' or 'Suggest naming conventions'..."
                className="flex-1 bg-[#090909] border border-white/10 rounded-xl px-4 py-3 text-xs text-white focus:outline-none focus:border-indigo-500 font-mono"
                disabled={loading}
              />
              <button
                type="submit"
                className="bg-indigo-600 hover:bg-indigo-500 text-white font-bold px-5 py-3 rounded-xl transition flex items-center justify-center disabled:opacity-50 h-full"
                disabled={loading || !chatInput.trim()}
              >
                <Send className="h-4 w-4" />
              </button>
            </form>

          </div>
        )}

      </div>
    </div>
  );
}
