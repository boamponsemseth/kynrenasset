import React, { useState, useEffect } from "react";
import { 
  LifeBuoy, FileText, PlusCircle, AlertOctagon, HelpCircle, GitPullRequest, 
  Calendar, BarChart3, Clock, CheckCircle2, RefreshCw, Eye, ThumbsUp, Trash2
} from "lucide-react";
import { Ticket, Problem, Change, Asset, User } from "../types";

interface AssistanceHubProps {
  tickets: Ticket[];
  problems: Problem[];
  changes: Change[];
  assets: Asset[];
  users: User[];
  onAddTicket: (ticket: Omit<Ticket, "id" | "createdAt" | "updatedAt">) => void;
  onUpdateTicketStatus: (ticketId: string, status: Ticket["status"]) => void;
  onAddProblem: (problem: Omit<Problem, "id" | "createdAt">) => void;
  onAddChange: (change: Omit<Change, "id" | "createdAt">) => void;
  onConfirmAssetAcceptance: (assetId: string) => void;
  highlightedTicketId?: string | null;
}

export default function AssistanceHub({
  tickets,
  problems,
  changes,
  assets,
  users,
  onAddTicket,
  onUpdateTicketStatus,
  onAddProblem,
  onAddChange,
  onConfirmAssetAcceptance,
  highlightedTicketId
}: AssistanceHubProps) {
  const [activeTab, setActiveTab] = useState<"dashboard" | "tickets" | "problems" | "changes" | "device_acceptance">("dashboard");
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  
  // Form States
  const [newTicketTitle, setNewTicketTitle] = useState("");
  const [newTicketDesc, setNewTicketDesc] = useState("");
  const [newTicketPriority, setNewTicketPriority] = useState<Ticket["priority"]>("medium");
  const [newTicketRequester, setNewTicketRequester] = useState("");
  const [newTicketCat, setNewTicketCat] = useState("Hardware");
  const [newTicketIsRecurring, setNewTicketIsRecurring] = useState(false);
  const [newTicketRecurrence, setNewTicketRecurrence] = useState("weekly");

  const [newProbTitle, setNewProbTitle] = useState("");
  const [newProbDesc, setNewProbDesc] = useState("");
  const [newProbImpact, setNewProbImpact] = useState<Problem["impact"]>("medium");

  const [newChangeTitle, setNewChangeTitle] = useState("");
  const [newChangeDesc, setNewChangeDesc] = useState("");
  const [newChangeRisk, setNewChangeRisk] = useState<Change["risk"]>("medium");
  const [newChangeIsRecurring, setNewChangeIsRecurring] = useState(false);
  const [newChangeRecurrence, setNewChangeRecurrence] = useState("weekly");

  // Filter values
  const [filterPriority, setFilterPriority] = useState<string>("all");

  useEffect(() => {
    if (highlightedTicketId) {
      setActiveTab("tickets");
      setFilterPriority("all");
      setTimeout(() => {
        const element = document.getElementById(`ticket-card-${highlightedTicketId}`);
        if (element) {
          element.scrollIntoView({ behavior: "smooth", block: "center" });
          element.classList.add("ring-2", "ring-indigo-500", "ring-offset-4", "ring-offset-black");
          setTimeout(() => {
            element.classList.remove("ring-2", "ring-indigo-500", "ring-offset-4", "ring-offset-black");
          }, 4000);
        }
      }, 300);
    }
  }, [highlightedTicketId]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage(null);
    }, 4500);
  };

  const handleCreateTicketSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTicketTitle.trim()) return;

    onAddTicket({
      title: newTicketTitle,
      description: newTicketDesc,
      status: "new",
      priority: newTicketPriority,
      requesterEmail: newTicketRequester || "guest@company.com",
      assignedTo: "Tech Support Team",
      category: newTicketCat,
      isRecurring: newTicketIsRecurring,
      recurrenceInterval: newTicketIsRecurring ? newTicketRecurrence : undefined
    });

    setNewTicketTitle("");
    setNewTicketDesc("");
    setNewTicketRequester("");
    showToast("Support incident ticket successfully logged in the database!");
  };

  const handleCreateProblemSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProbTitle.trim()) return;

    onAddProblem({
      title: newProbTitle,
      description: newProbDesc,
      status: "open",
      impact: newProbImpact
    });

    setNewProbTitle("");
    setNewProbDesc("");
    showToast("Problem Root Cause record logged for system investigations!");
  };

  const handleCreateChangeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newChangeTitle.trim()) return;

    onAddChange({
      title: newChangeTitle,
      description: newChangeDesc,
      status: "draft",
      risk: newChangeRisk,
      isRecurring: newChangeIsRecurring,
      recurrenceInterval: newChangeIsRecurring ? newChangeRecurrence : undefined,
      plannedStart: new Date(Date.now() + 86400000 * 3).toISOString(),
      plannedEnd: new Date(Date.now() + 86400000 * 3 + 7200000).toISOString()
    });

    setNewChangeTitle("");
    setNewChangeDesc("");
    showToast("RFC Scheduled: System modification registered on change calendar.");
  };

  // Stats Counters
  const totalTickets = tickets.length;
  const activeTicketsCount = tickets.filter(t => t.status !== "solved" && t.status !== "closed").length;
  const recurringTicketsCount = tickets.filter(t => t.isRecurring).length;
  const solvedCount = tickets.filter(t => t.status === "solved").length;
  const openProblems = problems.filter(p => p.status !== "resolved").length;
  const plannedChanges = changes.filter(c => c.status === "scheduled").length;

  // Assets with assignment
  const assignedAssets = assets.filter(a => a.assignedTo && a.acceptanceStatus !== "none");

  return (
    <div className="bg-[#0A0A0A] border border-white/5 rounded-xl shadow-sm overflow-hidden min-h-[500px] flex flex-col md:flex-row relative">
      {/* Toast Banner */}
      {toastMessage && (
        <div className="absolute top-4 right-4 bg-emerald-500/10 border border-emerald-500/25 text-emerald-300 px-4 py-2.5 rounded-lg text-xs font-mono font-bold flex items-center space-x-2 shadow-2xl z-50 animate-bounce">
          <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Sub-navigation panel */}
      <div className="w-full md:w-64 bg-black/40 border-r border-white/5 p-4 flex flex-col space-y-1 shrink-0">
        <div className="flex items-center space-x-2 pb-3 mb-4 border-b border-white/5">
          <LifeBuoy className="h-5 w-5 text-indigo-400" />
          <span className="font-semibold text-white text-sm">Assistance Center</span>
        </div>

        <button
          onClick={() => setActiveTab("dashboard")}
          className={`flex items-center justify-between px-3 py-2 rounded-lg text-xs font-mono font-medium transition cursor-pointer ${
            activeTab === "dashboard" ? "bg-white/5 border border-white/10 text-white" : "text-slate-500 hover:text-slate-300"
          }`}
        >
          <span className="flex items-center space-x-2">
            <BarChart3 className="h-4 w-4" />
            <span>IT Operations Hub</span>
          </span>
        </button>

        <button
          onClick={() => setActiveTab("tickets")}
          className={`flex items-center justify-between px-3 py-2 rounded-lg text-xs font-mono font-medium transition cursor-pointer ${
            activeTab === "tickets" ? "bg-white/5 border border-white/10 text-white" : "text-slate-500 hover:text-slate-300"
          }`}
        >
          <span className="flex items-center space-x-2">
            <FileText className="h-4 w-4" />
            <span>Trouble Tickets</span>
          </span>
          <span className="bg-white/5 border border-white/10 text-slate-300 text-[10px] px-1.5 py-0.5 rounded-full font-bold">
            {totalTickets}
          </span>
        </button>

        <button
          onClick={() => setActiveTab("problems")}
          className={`flex items-center justify-between px-3 py-2 rounded-lg text-xs font-mono font-medium transition cursor-pointer ${
            activeTab === "problems" ? "bg-white/5 border border-white/10 text-white" : "text-slate-500 hover:text-slate-300"
          }`}
        >
          <span className="flex items-center space-x-2">
            <AlertOctagon className="h-4 w-4" />
            <span>Problem Records</span>
          </span>
          <span className="bg-white/5 border border-white/10 text-slate-300 text-[10px] px-1.5 py-0.5 rounded-full font-bold">
            {openProblems}
          </span>
        </button>

        <button
          onClick={() => setActiveTab("changes")}
          className={`flex items-center justify-between px-3 py-2 rounded-lg text-xs font-mono font-medium transition cursor-pointer ${
            activeTab === "changes" ? "bg-white/5 border border-white/10 text-white" : "text-slate-500 hover:text-slate-300"
          }`}
        >
          <span className="flex items-center space-x-2">
            <GitPullRequest className="h-4 w-4" />
            <span>Change Schedules</span>
          </span>
          <span className="bg-white/5 border border-white/10 text-slate-300 text-[10px] px-1.5 py-0.5 rounded-full font-bold">
            {changes.length}
          </span>
        </button>

        <button
          onClick={() => setActiveTab("device_acceptance")}
          className={`flex items-center justify-between px-3 py-2 rounded-lg text-xs font-mono font-medium transition cursor-pointer ${
            activeTab === "device_acceptance" ? "bg-white/5 border border-white/10 text-white" : "text-slate-500 hover:text-slate-300"
          }`}
        >
          <span className="flex items-center space-x-2">
            <ThumbsUp className="h-4 w-4" />
            <span>Device Assignments</span>
          </span>
          <span className="bg-white/5 border border-white/10 text-slate-300 text-[10px] px-1.5 py-0.5 rounded-full font-bold">
            {assignedAssets.filter(a => a.acceptanceStatus === "pending").length}
          </span>
        </button>
      </div>

      {/* Primary content card */}
      <div className="flex-1 p-6 overflow-y-auto max-h-[600px] scrollbar-thin">
        {/* Tab 1: Dashboard / statistics */}
        {activeTab === "dashboard" && (
          <div className="space-y-6">
            <div className="border-b border-white/5 pb-3">
              <h3 className="text-sm font-semibold text-white uppercase tracking-wider">IT Assistance Operations Dashboard</h3>
              <p className="text-[10px] text-slate-500 font-mono">Real-time indicators, recurring workloads and queue health.</p>
            </div>

            {/* Numbers metrics */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-black border border-white/5 p-4 rounded-xl flex flex-col justify-between">
                <span className="text-[10px] font-mono text-slate-500 uppercase tracking-wider">Active Incidents</span>
                <span className="text-2xl font-mono font-bold text-indigo-400 mt-2">{activeTicketsCount}</span>
                <span className="text-[9px] text-slate-600 mt-1 font-mono">Assigned to queue</span>
              </div>

              <div className="bg-black border border-white/5 p-4 rounded-xl flex flex-col justify-between">
                <span className="text-[10px] font-mono text-slate-500 uppercase tracking-wider">Resolved Tickets</span>
                <span className="text-2xl font-mono font-bold text-emerald-400 mt-2">{solvedCount}</span>
                <span className="text-[9px] text-slate-600 mt-1 font-mono">Completed SLAs</span>
              </div>

              <div className="bg-black border border-white/5 p-4 rounded-xl flex flex-col justify-between">
                <span className="text-[10px] font-mono text-slate-500 uppercase tracking-wider">Recurring Jobs</span>
                <span className="text-2xl font-mono font-bold text-amber-400 mt-2">{recurringTicketsCount}</span>
                <span className="text-[9px] text-slate-600 mt-1 font-mono">Automated ticket tasks</span>
              </div>

              <div className="bg-black border border-white/5 p-4 rounded-xl flex flex-col justify-between">
                <span className="text-[10px] font-mono text-slate-500 uppercase tracking-wider">Scheduled Changes</span>
                <span className="text-2xl font-mono font-bold text-teal-400 mt-2">{plannedChanges}</span>
                <span className="text-[9px] text-slate-600 mt-1 font-mono">Next 7 days changes</span>
              </div>
            </div>

            {/* Simple workflow pipeline overview */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-2">
              <div className="bg-black border border-white/5 p-4 rounded-xl">
                <h4 className="text-xs font-mono font-bold text-slate-300 uppercase tracking-wider mb-3">Live Service Level Targets</h4>
                <div className="space-y-3 font-mono text-xs">
                  <div>
                    <div className="flex justify-between text-[11px] mb-1">
                      <span className="text-slate-500">Response SLA (Under 2 hours)</span>
                      <span className="text-emerald-400">96.4% Compliance</span>
                    </div>
                    <div className="w-full bg-white/5 h-1.5 rounded-full overflow-hidden">
                      <div className="bg-emerald-500 h-full" style={{ width: "96.4%" }} />
                    </div>
                  </div>

                  <div>
                    <div className="flex justify-between text-[11px] mb-1">
                      <span className="text-slate-500">Resolution SLA (Under 8 hours)</span>
                      <span className="text-indigo-400">88.1% Compliance</span>
                    </div>
                    <div className="w-full bg-white/5 h-1.5 rounded-full overflow-hidden">
                      <div className="bg-indigo-500 h-full" style={{ width: "88.1%" }} />
                    </div>
                  </div>
                </div>
              </div>

              <div className="bg-black border border-white/5 p-4 rounded-xl flex flex-col justify-between">
                <div>
                  <h4 className="text-xs font-mono font-bold text-slate-300 uppercase tracking-wider mb-2">Upcoming Operations Milestones</h4>
                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    VLAN segmentation scheduled for deployment over next maintenance window. Ensure all client acceptance receipts are checked.
                  </p>
                </div>
                <div className="text-[10px] font-mono text-indigo-400 mt-4 border-t border-white/5 pt-2 flex justify-between">
                  <span>Authorized by Sarah Connor</span>
                  <span>June 2026</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Tab 2: Trouble Tickets */}
        {activeTab === "tickets" && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between border-b border-white/5 pb-3 gap-2">
              <div>
                <h3 className="text-sm font-semibold text-white uppercase tracking-wider">Company Assistance Incident Logs</h3>
                <p className="text-[10px] text-slate-500 font-mono">All incoming and assigned support incidents.</p>
              </div>
              <div className="flex space-x-2">
                <select
                  value={filterPriority}
                  onChange={(e) => setFilterPriority(e.target.value)}
                  className="bg-black border border-white/5 text-slate-300 text-xs font-mono rounded-lg px-2.5 py-1.5 focus:outline-none"
                >
                  <option value="all">All Priorities</option>
                  <option value="high">High &amp; Urgent</option>
                  <option value="medium">Medium</option>
                  <option value="low">Low</option>
                </select>
              </div>
            </div>

            {/* Register New Ticket Form */}
            <form onSubmit={handleCreateTicketSubmit} className="bg-black/40 border border-white/5 p-4 rounded-xl space-y-3">
              <h4 className="text-xs font-mono font-bold text-slate-300 uppercase flex items-center space-x-1">
                <PlusCircle className="h-4 w-4 text-emerald-400" />
                <span>Log a New Support Incident Ticket</span>
              </h4>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <input
                  type="text"
                  placeholder="Ticket title (e.g. Printer cannot print...)"
                  value={newTicketTitle}
                  onChange={(e) => setNewTicketTitle(e.target.value)}
                  required
                  className="bg-black border border-white/5 text-xs text-slate-100 rounded-lg px-3 py-2 font-mono focus:outline-none focus:border-white/10"
                />

                <input
                  type="email"
                  placeholder="Requester email (ceo@company.com)"
                  value={newTicketRequester}
                  onChange={(e) => setNewTicketRequester(e.target.value)}
                  className="bg-black border border-white/5 text-xs text-slate-100 rounded-lg px-3 py-2 font-mono focus:outline-none focus:border-white/10"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <select
                  value={newTicketPriority}
                  onChange={(e) => setNewTicketPriority(e.target.value as Ticket["priority"])}
                  className="bg-black border border-white/5 text-xs text-slate-300 rounded-lg px-3 py-2 font-mono focus:outline-none"
                >
                  <option value="low">Low Priority</option>
                  <option value="medium">Medium Priority</option>
                  <option value="high">High Priority</option>
                  <option value="urgent">Urgent Priority</option>
                </select>

                <select
                  value={newTicketCat}
                  onChange={(e) => setNewTicketCat(e.target.value)}
                  className="bg-black border border-white/5 text-xs text-slate-300 rounded-lg px-3 py-2 font-mono focus:outline-none"
                >
                  <option value="Hardware">Hardware Failure</option>
                  <option value="Networking / Security">Networking / Security</option>
                  <option value="Database / System">Database / Software</option>
                </select>

                <div className="flex items-center space-x-2 px-1">
                  <input
                    type="checkbox"
                    id="recTicket"
                    checked={newTicketIsRecurring}
                    onChange={(e) => setNewTicketIsRecurring(e.target.checked)}
                    className="rounded text-indigo-600 focus:ring-indigo-500 h-4 w-4 bg-black border-white/5"
                  />
                  <label htmlFor="recTicket" className="text-xs text-slate-300 font-mono cursor-pointer">Recurring Job Routine?</label>
                </div>
              </div>

              {newTicketIsRecurring && (
                <div className="flex items-center space-x-2 bg-black p-2 rounded-lg border border-white/5">
                  <Clock className="h-4 w-4 text-amber-500" />
                  <span className="text-[11px] font-mono text-slate-500">Recurrence Interval:</span>
                  <select
                    value={newTicketRecurrence}
                    onChange={(e) => setNewTicketRecurrence(e.target.value)}
                    className="bg-black border border-white/5 text-[11px] text-slate-300 rounded px-2 py-0.5 font-mono"
                  >
                    <option value="daily">Daily Workload</option>
                    <option value="weekly">Weekly Workload</option>
                    <option value="monthly">Monthly Workload</option>
                  </select>
                </div>
              )}

              <textarea
                placeholder="Full description of incident, error messages, and system impacts..."
                value={newTicketDesc}
                onChange={(e) => setNewTicketDesc(e.target.value)}
                rows={2}
                className="w-full bg-black border border-white/5 text-xs text-slate-100 rounded-lg p-3 font-mono focus:outline-none focus:border-white/10"
              />

              <div className="flex justify-end">
                <button
                  type="submit"
                  className="bg-white/5 border border-white/10 hover:bg-white/10 text-white text-xs font-mono font-bold px-4 py-2 rounded-lg transition cursor-pointer"
                >
                  SUBMIT TICKET
                </button>
              </div>
            </form>

            {/* Tickets Grid list */}
            <div className="space-y-3 pt-2">
              {tickets
                .filter(t => filterPriority === "all" || t.priority === filterPriority || (filterPriority === "high" && t.priority === "urgent"))
                .map((ticket) => (
                  <div key={ticket.id} id={`ticket-card-${ticket.id}`} className="bg-black border border-white/5 rounded-xl p-4 flex flex-col justify-between hover:border-white/10 transition">
                    <div className="flex items-start justify-between">
                      <div className="space-y-1">
                        <div className="flex items-center space-x-2">
                          <span className={`h-2 w-2 rounded-full ${
                            ticket.status === "new" ? "bg-red-500 animate-pulse" : ticket.status === "processing" ? "bg-amber-500" : "bg-emerald-500"
                          }`} />
                          <h4 className="font-semibold text-xs uppercase tracking-wider text-white">{ticket.title}</h4>
                        </div>
                        <p className="text-xs text-slate-400 leading-relaxed font-sans">{ticket.description}</p>
                      </div>

                      <div className="flex flex-col items-end space-y-1.5 text-[10px] font-mono shrink-0 ml-4">
                        <span className={`px-2 py-0.5 rounded font-bold uppercase border ${
                          ticket.priority === "urgent" || ticket.priority === "high" 
                            ? "bg-rose-500/5 border-rose-500/10 text-rose-400" 
                            : "bg-white/5 border-white/10 text-slate-400"
                        }`}>
                          {ticket.priority}
                        </span>
                        <span className="text-slate-500">{ticket.category}</span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between border-t border-white/5 mt-4 pt-3 text-[11px] font-mono text-slate-500">
                      <div className="flex items-center space-x-4">
                        <span>From: {ticket.requesterEmail}</span>
                        <span>Assignee: {ticket.assignedTo}</span>
                        {ticket.isRecurring && (
                          <span className="flex items-center space-x-1 text-amber-500 bg-amber-500/5 border border-amber-500/10 px-1.5 py-0.5 rounded">
                            <Clock className="h-3 w-3" />
                            <span className="capitalize">{ticket.recurrenceInterval}</span>
                          </span>
                        )}
                      </div>

                      {ticket.status !== "closed" && ticket.status !== "solved" && (
                        <button
                          onClick={() => onUpdateTicketStatus(ticket.id, "solved")}
                          className="bg-emerald-500/5 text-emerald-400 border border-emerald-500/10 hover:bg-emerald-500/10 hover:text-emerald-300 px-3 py-1 rounded text-[10px] font-mono transition cursor-pointer"
                        >
                          Mark Solved
                        </button>
                      )}
                    </div>
                  </div>
                ))}
            </div>
          </div>
        )}

        {/* Tab 3: Problems */}
        {activeTab === "problems" && (
          <div className="space-y-6">
            <div className="border-b border-white/5 pb-3">
              <h3 className="text-sm font-semibold text-white uppercase tracking-wider">ITIL Problem Management &amp; Root Cause Registry</h3>
              <p className="text-[10px] text-slate-500 font-mono">Consolidate multiple recurring incident tickets into a single core problem file for high level resolution.</p>
            </div>

            {/* Problem Create form */}
            <form onSubmit={handleCreateProblemSubmit} className="bg-black/40 border border-white/5 p-4 rounded-xl space-y-3">
              <h4 className="text-xs font-mono font-bold text-slate-300 uppercase flex items-center space-x-1">
                <PlusCircle className="h-4 w-4 text-emerald-400" />
                <span>Log a New System Problem Record</span>
              </h4>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <input
                  type="text"
                  placeholder="Problem Subject (e.g. SSL handshakes expiring)"
                  value={newProbTitle}
                  onChange={(e) => setNewProbTitle(e.target.value)}
                  required
                  className="bg-black border border-white/5 text-xs text-slate-100 rounded-lg px-3 py-2 font-mono focus:outline-none focus:border-white/10"
                />

                <select
                  value={newProbImpact}
                  onChange={(e) => setNewProbImpact(e.target.value as Problem["impact"])}
                  className="bg-black border border-white/5 text-xs text-slate-300 rounded-lg px-3 py-2 font-mono focus:outline-none"
                >
                  <option value="low">Low Impact</option>
                  <option value="medium">Medium Impact</option>
                  <option value="high">High System Impact</option>
                  <option value="critical">Critical Outage Impact</option>
                </select>
              </div>

              <textarea
                placeholder="Root cause hypothesis, diagnostic triggers, workaround guidelines and prevention plan..."
                value={newProbDesc}
                onChange={(e) => setNewProbDesc(e.target.value)}
                rows={2}
                className="w-full bg-black border border-white/5 text-xs text-slate-100 rounded-lg p-3 font-mono focus:outline-none focus:border-white/10"
              />

              <div className="flex justify-end">
                <button
                  type="submit"
                  className="bg-white/5 border border-white/10 hover:bg-white/10 text-white text-xs font-mono font-bold px-4 py-2 rounded-lg transition cursor-pointer"
                >
                  LOG PROBLEM
                </button>
              </div>
            </form>

            {/* Problem List */}
            <div className="space-y-3">
              {problems.map((prob) => (
                <div key={prob.id} className="bg-black border border-white/5 rounded-xl p-4 flex justify-between items-start hover:border-white/10 transition">
                  <div className="space-y-1.5">
                    <div className="flex items-center space-x-2">
                      <AlertOctagon className="h-4 w-4 text-amber-500" />
                      <h4 className="font-semibold text-xs uppercase tracking-wider text-white">{prob.title}</h4>
                    </div>
                    <p className="text-xs text-slate-400 leading-relaxed font-sans">{prob.description}</p>
                    <p className="text-[10px] font-mono text-slate-500">Log Timestamp: {new Date(prob.createdAt).toLocaleString()}</p>
                  </div>

                  <div className="flex flex-col items-end space-y-1 shrink-0 ml-4 text-[10px] font-mono">
                    <span className="bg-amber-500/5 text-amber-400 border border-amber-500/10 px-2.5 py-0.5 rounded uppercase font-bold">{prob.status}</span>
                    <span className="text-rose-400">Impact: {prob.impact}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Tab 4: Changes */}
        {activeTab === "changes" && (
          <div className="space-y-6">
            <div className="border-b border-white/5 pb-3">
              <h3 className="text-sm font-semibold text-white uppercase tracking-wider">Infrastructure Change Requests &amp; Rollout Calendars</h3>
              <p className="text-[10px] text-slate-500 font-mono">Plan risk-analyzed network modifications, router firmware rollouts or recurring log aggregators.</p>
            </div>

            {/* Change request form */}
            <form onSubmit={handleCreateChangeSubmit} className="bg-black/40 border border-white/5 p-4 rounded-xl space-y-3">
              <h4 className="text-xs font-mono font-bold text-slate-300 uppercase flex items-center space-x-1">
                <PlusCircle className="h-4 w-4 text-emerald-400" />
                <span>Submit a New RFC (Request for Change)</span>
              </h4>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <input
                  type="text"
                  placeholder="Change Title (e.g. Firmware patch router x)"
                  value={newChangeTitle}
                  onChange={(e) => setNewChangeTitle(e.target.value)}
                  required
                  className="bg-black border border-white/5 text-xs text-slate-100 rounded-lg px-3 py-2 font-mono focus:outline-none focus:border-white/10"
                />

                <select
                  value={newChangeRisk}
                  onChange={(e) => setNewChangeRisk(e.target.value as Change["risk"])}
                  className="bg-black border border-white/5 text-xs text-slate-300 rounded-lg px-3 py-2 font-mono focus:outline-none"
                >
                  <option value="low">Low Risk Level</option>
                  <option value="medium">Medium Risk Level</option>
                  <option value="high">High System Risk</option>
                </select>
              </div>

              <div className="flex items-center space-x-4">
                <div className="flex items-center space-x-2">
                  <input
                    type="checkbox"
                    id="recChange"
                    checked={newChangeIsRecurring}
                    onChange={(e) => setNewChangeIsRecurring(e.target.checked)}
                    className="rounded text-indigo-600 focus:ring-indigo-500 h-4 w-4 bg-black border-white/5"
                  />
                  <label htmlFor="recChange" className="text-xs text-slate-300 font-mono cursor-pointer">Recurring System Change Schedule?</label>
                </div>

                {newChangeIsRecurring && (
                  <select
                    value={newChangeRecurrence}
                    onChange={(e) => setNewChangeRecurrence(e.target.value)}
                    className="bg-black border border-white/5 text-xs text-slate-300 rounded px-2 py-1 font-mono focus:outline-none"
                  >
                    <option value="daily">Daily Schedule</option>
                    <option value="weekly">Weekly Schedule</option>
                    <option value="monthly">Monthly Schedule</option>
                  </select>
                )}
              </div>

              <textarea
                placeholder="Full change description, roll-back procedures, verified risk mitigation steps, and downtime requirements..."
                value={newChangeDesc}
                onChange={(e) => setNewChangeDesc(e.target.value)}
                rows={2}
                className="w-full bg-black border border-white/5 text-xs text-slate-100 rounded-lg p-3 font-mono focus:outline-none focus:border-white/10"
              />

              <div className="flex justify-end">
                <button
                  type="submit"
                  className="bg-white/5 border border-white/10 hover:bg-white/10 text-white text-xs font-mono font-bold px-4 py-2 rounded-lg transition cursor-pointer"
                >
                  SUBMIT RFC
                </button>
              </div>
            </form>

            {/* Changes Schedule Grid */}
            <div className="space-y-3">
              {changes.map((change) => (
                <div key={change.id} className="bg-black border border-white/5 rounded-xl p-4 hover:border-white/10 transition">
                  <div className="flex justify-between items-start">
                    <div className="space-y-1">
                      <div className="flex items-center space-x-2">
                        <Calendar className="h-4 w-4 text-teal-400" />
                        <h4 className="font-semibold text-xs uppercase tracking-wider text-white">{change.title}</h4>
                      </div>
                      <p className="text-xs text-slate-400 leading-relaxed font-sans">{change.description}</p>
                    </div>

                    <div className="flex flex-col items-end space-y-1.5 shrink-0 ml-4 text-[10px] font-mono">
                      <span className="bg-teal-500/5 text-teal-300 border border-teal-500/10 px-2 py-0.5 rounded uppercase font-bold">{change.status}</span>
                      <span className="text-amber-400">Risk: {change.risk}</span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between border-t border-white/5 mt-4 pt-3 text-[10px] font-mono text-slate-500">
                    <div className="flex space-x-4">
                      <span>Start: {new Date(change.plannedStart).toLocaleString()}</span>
                      <span>End: {new Date(change.plannedEnd).toLocaleString()}</span>
                    </div>

                    {change.isRecurring && (
                      <span className="flex items-center space-x-1 text-amber-500 bg-amber-500/5 border border-amber-500/10 px-1.5 py-0.5 rounded text-[9px] uppercase font-bold">
                        <Clock className="h-3 w-3" />
                        <span>Recurring {change.recurrenceInterval}</span>
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Tab 5: Device Assignment acceptance tracker */}
        {activeTab === "device_acceptance" && (
          <div className="space-y-6">
            <div className="border-b border-white/5 pb-3">
              <h3 className="text-sm font-semibold text-white uppercase tracking-wider">Device Assignments &amp; Direct User Acceptance Log</h3>
              <p className="text-[10px] text-slate-500 font-mono">
                When a technician assigns an asset computer, phone, software, etc., to a company employee, the recipient must confirm acceptance receipt. 
              </p>
            </div>

            <div className="bg-black p-4 border border-white/5 rounded-xl font-mono text-xs text-slate-500 leading-relaxed space-y-1.5">
              <p className="text-indigo-400 font-bold">// INTEGRATED MAIL DAEMON SIMULATION</p>
              <p>&gt; Device assignments automatically trigger a company SMTP email notification.</p>
              <p>&gt; acceptanceStatus changes instantly from <span className="text-rose-400">pending</span> to <span className="text-emerald-400">accepted</span> in Firebase once the recipient responds.</p>
            </div>

            <div className="space-y-3">
              {assignedAssets.map((asset) => {
                const isPending = asset.acceptanceStatus === "pending";

                return (
                  <div key={asset.id} className="bg-black border border-white/5 rounded-xl p-4 flex flex-col md:flex-row md:items-center md:justify-between hover:border-white/10 transition">
                    <div className="space-y-1">
                      <div className="flex items-center space-x-2">
                        <span className="h-2 w-2 rounded bg-indigo-500" />
                        <h4 className="font-semibold text-xs uppercase tracking-wider text-white">{asset.name} ({asset.type})</h4>
                      </div>
                      <p className="text-xs text-slate-400 font-mono">Assigned Recipient: <span className="text-slate-200 font-bold">{asset.assignedTo}</span></p>
                      <p className="text-[10px] text-slate-500 font-mono">Serial: {asset.serial} | IP: {asset.ipAddress}</p>
                    </div>

                    <div className="flex items-center space-x-3 mt-3 md:mt-0 font-mono shrink-0">
                      <span className={`px-2.5 py-1 rounded text-[10px] font-bold uppercase border ${
                        isPending 
                          ? "bg-amber-500/5 text-amber-400 border-amber-500/10" 
                          : "bg-emerald-500/5 text-emerald-400 border-emerald-500/10"
                      }`}>
                        {asset.acceptanceStatus}
                      </span>

                      {isPending && (
                        <button
                          onClick={() => {
                            onConfirmAssetAcceptance(asset.id);
                            showToast(`Acceptance receipt confirmed! Email acknowledgment logged for user '${asset.assignedTo}'.`);
                          }}
                          className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-3 py-1.5 rounded-lg transition flex items-center space-x-1 cursor-pointer"
                        >
                          <ThumbsUp className="h-3 w-3" />
                          <span>Accept &amp; Acknowledge</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
