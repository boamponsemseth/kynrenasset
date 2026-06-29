import React, { useState, useEffect } from "react";
import { 
  Briefcase, Rss, BookOpen, Calendar, Search, PlusCircle, Bookmark, Star, ExternalLink, ThumbsUp, CheckCircle2
} from "lucide-react";
import { Project, KBArticle, RSSFeed, SavedSearch, Reservation } from "../types";

interface ToolsSuiteProps {
  projects: Project[];
  onAddProject: (project: Omit<Project, "id">) => void;
  kbArticles: KBArticle[];
  onAddKBArticle: (article: Omit<KBArticle, "id" | "views" | "createdAt">) => void;
  rssFeeds: RSSFeed[];
  onAddRSSFeed: (feed: Omit<RSSFeed, "id">) => void;
  reservations: Reservation[];
  onAddReservation: (reservation: Omit<Reservation, "id" | "status">) => void;
  savedSearches: SavedSearch[];
  onAddSavedSearch: (saved: Omit<SavedSearch, "id">) => void;
  assetsList: { id: string; name: string }[];
}

export default function ToolsSuite({
  projects,
  onAddProject,
  kbArticles,
  onAddKBArticle,
  rssFeeds,
  onAddRSSFeed,
  reservations,
  onAddReservation,
  savedSearches,
  onAddSavedSearch,
  assetsList
}: ToolsSuiteProps) {
  const [activeTab, setActiveTab] = useState<"projects" | "rss" | "kb" | "reservations" | "saved_searches">("projects");
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Projects Form
  const [projName, setProjName] = useState("");
  const [projDesc, setProjDesc] = useState("");
  const [projDueDate, setProjDueDate] = useState("");

  // KB Articles Form
  const [kbTitle, setKbTitle] = useState("");
  const [kbContent, setKbContent] = useState("");
  const [kbCategory, setKbCategory] = useState("Hardware / Hardware");
  const [kbSearch, setKbSearch] = useState("");

  // RSS Feed states
  const [feedTitle, setFeedTitle] = useState("");
  const [feedUrl, setFeedUrl] = useState("");
  const [feedCategory, setFeedCategory] = useState("Security Advisories");
  const [feedItems, setFeedItems] = useState<{ title: string; link: string; date: string; source: string }[]>([]);

  // Reservation states
  const [reserveAsset, setReserveAsset] = useState("");
  const [reserveEmail, setReserveEmail] = useState("");
  const [reserveStart, setReserveStart] = useState("");
  const [reserveEnd, setReserveEnd] = useState("");

  // Saved Search states
  const [searchName, setSearchName] = useState("");
  const [searchQuery, setSearchQuery] = useState("");

  // Seed default feed items on mount
  useEffect(() => {
    setFeedItems([
      {
        title: "CVE-2026-9041: Critical SSH Remote Code Execution vulnerability resolved",
        link: "https://cve.mitre.org",
        date: "2026-06-20",
        source: "US-CERT Bulletins"
      },
      {
        title: "Microsoft Security Patch June 2026: Out of Band release for LDAP systems",
        link: "https://microsoft.com",
        date: "2026-06-18",
        source: "Microsoft Advisories"
      },
      {
        title: "STP Loop Prevention Best Practices on Core Networks",
        link: "https://cisco.com",
        date: "2026-06-15",
        source: "Cisco Technical Blog"
      }
    ]);
  }, []);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage(null);
    }, 4500);
  };

  const handleCreateProject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!projName.trim()) return;
    onAddProject({
      name: projName,
      description: projDesc,
      status: "planning",
      progress: 0,
      dueDate: projDueDate || new Date(Date.now() + 86400000 * 30).toISOString()
    });
    setProjName("");
    setProjDesc("");
    setProjDueDate("");
    showToast("Project milestone successfully recorded!");
  };

  const handleCreateKB = (e: React.FormEvent) => {
    e.preventDefault();
    if (!kbTitle.trim() || !kbContent.trim()) return;
    onAddKBArticle({
      title: kbTitle,
      content: kbContent,
      category: kbCategory
    });
    setKbTitle("");
    setKbContent("");
    showToast("Knowledge base article successfully saved!");
  };

  const handleCreateReservation = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reserveAsset || !reserveEmail || !reserveStart) return;
    const assetObj = assetsList.find(a => a.id === reserveAsset);
    onAddReservation({
      assetId: reserveAsset,
      assetName: assetObj ? assetObj.name : "Hardware Resource",
      userEmail: reserveEmail,
      startTime: reserveStart,
      endTime: reserveEnd || new Date(Date.now() + 3600000 * 2).toISOString()
    });
    setReserveEmail("");
    showToast("Hardware asset reservation saved successfully!");
  };

  const handleCreateSavedSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchName.trim() || !searchQuery.trim()) return;
    onAddSavedSearch({
      name: searchName,
      query: searchQuery,
      filters: "status:active"
    });
    setSearchName("");
    setSearchQuery("");
    showToast("Custom query filter bookmark successfully saved!");
  };

  return (
    <div className="bg-[#0A0A0A] border border-white/5 rounded-xl shadow-sm overflow-hidden flex flex-col md:flex-row min-h-[500px] relative">
      {/* Toast Banner */}
      {toastMessage && (
        <div className="absolute top-4 right-4 bg-emerald-500/10 border border-emerald-500/25 text-emerald-300 px-4 py-2.5 rounded-lg text-xs font-mono font-bold flex items-center space-x-2 shadow-2xl z-50 animate-bounce">
          <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Tools side sub-nav */}
      <div className="w-full md:w-64 bg-black/40 border-r border-white/5 p-4 flex flex-col space-y-1 shrink-0">
        <div className="flex items-center space-x-2 pb-3 mb-4 border-b border-white/5">
          <Briefcase className="h-5 w-5 text-indigo-400" />
          <span className="font-semibold text-white text-sm font-sans">Administrative Tools</span>
        </div>

        <button
          onClick={() => setActiveTab("projects")}
          className={`flex items-center justify-between px-3 py-2 rounded-lg text-xs font-mono font-medium transition cursor-pointer ${
            activeTab === "projects" ? "bg-white/5 border border-white/10 text-white" : "text-slate-500 hover:text-slate-300"
          }`}
        >
          <span className="flex items-center space-x-2">
            <Briefcase className="h-4 w-4" />
            <span>IT Milestone Projects</span>
          </span>
        </button>

        <button
          onClick={() => setActiveTab("rss")}
          className={`flex items-center justify-between px-3 py-2 rounded-lg text-xs font-mono font-medium transition cursor-pointer ${
            activeTab === "rss" ? "bg-white/5 border border-white/10 text-white" : "text-slate-500 hover:text-slate-300"
          }`}
        >
          <span className="flex items-center space-x-2">
            <Rss className="h-4 w-4" />
            <span>Live RSS Advisories</span>
          </span>
        </button>

        <button
          onClick={() => setActiveTab("kb")}
          className={`flex items-center justify-between px-3 py-2 rounded-lg text-xs font-mono font-medium transition cursor-pointer ${
            activeTab === "kb" ? "bg-white/5 border border-white/10 text-white" : "text-slate-500 hover:text-slate-300"
          }`}
        >
          <span className="flex items-center space-x-2">
            <BookOpen className="h-4 w-4" />
            <span>Knowledge Base (Wiki)</span>
          </span>
        </button>

        <button
          onClick={() => setActiveTab("reservations")}
          className={`flex items-center justify-between px-3 py-2 rounded-lg text-xs font-mono font-medium transition cursor-pointer ${
            activeTab === "reservations" ? "bg-white/5 border border-white/10 text-white" : "text-slate-500 hover:text-slate-300"
          }`}
        >
          <span className="flex items-center space-x-2">
            <Calendar className="h-4 w-4" />
            <span>Asset Reservations</span>
          </span>
        </button>

        <button
          onClick={() => setActiveTab("saved_searches")}
          className={`flex items-center justify-between px-3 py-2 rounded-lg text-xs font-mono font-medium transition cursor-pointer ${
            activeTab === "saved_searches" ? "bg-white/5 border border-white/10 text-white" : "text-slate-500 hover:text-slate-300"
          }`}
        >
          <span className="flex items-center space-x-2">
            <Search className="h-4 w-4" />
            <span>Saved Search Queries</span>
          </span>
        </button>
      </div>

      {/* Tools Content viewport */}
      <div className="flex-1 p-6 overflow-y-auto max-h-[600px] scrollbar-thin">
        {/* Projects Tab */}
        {activeTab === "projects" && (
          <div className="space-y-6">
            <div className="border-b border-white/5 pb-3">
              <h3 className="text-sm font-semibold text-white uppercase tracking-wider">IT Infrastructure Projects Planner</h3>
              <p className="text-[10px] text-slate-500 font-mono">Deployments, security hardening milestones, and company rollouts.</p>
            </div>

            {/* Create Project Form */}
            <form onSubmit={handleCreateProject} className="bg-black/40 border border-white/5 p-4 rounded-xl space-y-3">
              <h4 className="text-xs font-mono font-bold text-slate-300 uppercase flex items-center space-x-1">
                <PlusCircle className="h-4 w-4 text-emerald-400" />
                <span>Initialize a New Strategic Project</span>
              </h4>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <input
                  type="text"
                  placeholder="Project Name (e.g. WPA3 Upgrade)"
                  value={projName}
                  onChange={(e) => setProjName(e.target.value)}
                  required
                  className="bg-black border border-white/5 text-xs text-slate-100 rounded-lg px-3 py-2 font-mono focus:outline-none focus:border-white/10"
                />

                <input
                  type="date"
                  value={projDueDate}
                  onChange={(e) => setProjDueDate(e.target.value)}
                  className="bg-black border border-white/5 text-xs text-slate-300 rounded-lg px-3 py-2 font-mono focus:outline-none"
                />
              </div>

              <textarea
                placeholder="Scope statement, expected downtime mitigation plans, resource lists..."
                value={projDesc}
                onChange={(e) => setProjDesc(e.target.value)}
                rows={2}
                className="w-full bg-black border border-white/5 text-xs text-slate-100 rounded-lg p-3 font-mono focus:outline-none focus:border-white/10"
              />

              <div className="flex justify-end">
                <button
                  type="submit"
                  className="bg-white/5 border border-white/10 hover:bg-white/10 text-white text-xs font-mono font-bold px-4 py-2 rounded-lg transition cursor-pointer"
                >
                  SAVE PROJECT
                </button>
              </div>
            </form>

            {/* Projects list */}
            <div className="space-y-4">
              {projects.map((proj) => (
                <div key={proj.id} className="bg-black border border-white/5 rounded-xl p-4">
                  <div className="flex justify-between items-start mb-2">
                    <div>
                      <h4 className="font-semibold text-xs uppercase tracking-wider text-white">{proj.name}</h4>
                      <p className="text-xs text-slate-400 leading-relaxed font-sans">{proj.description}</p>
                    </div>
                    <span className="text-[10px] font-mono text-indigo-400 bg-white/5 border border-white/10 px-2 py-0.5 rounded font-bold uppercase">
                      {proj.status}
                    </span>
                  </div>

                  {/* Progress bar container */}
                  <div className="mt-4 space-y-1 font-mono text-[10px]">
                    <div className="flex justify-between text-slate-400">
                      <span>Deployment Completion: {proj.progress}%</span>
                      <span>Target Due: {new Date(proj.dueDate).toLocaleDateString()}</span>
                    </div>
                    <div className="w-full bg-white/5 h-2 rounded-full overflow-hidden">
                      <div className="bg-indigo-500 h-full" style={{ width: `${proj.progress}%` }} />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* RSS Tab */}
        {activeTab === "rss" && (
          <div className="space-y-6">
            <div className="border-b border-white/5 pb-3">
              <h3 className="text-sm font-semibold text-white uppercase tracking-wider">Live RSS Security Advisories Feed</h3>
              <p className="text-[10px] text-slate-500 font-mono">Consolidated RSS advisories for CVE alarms, zero day loops, and Microsoft threat vectors.</p>
            </div>

            {/* Mock Register RSS Feed */}
            <div className="bg-black p-4 border border-white/5 rounded-xl space-y-2 text-xs font-mono text-slate-400">
              <p className="text-amber-400 font-bold">// SECURE FEED LISTENER</p>
              <p>&gt; Custom XML syndication endpoints parse automatically in background loops.</p>
            </div>

            {/* Feed List Items */}
            <div className="space-y-3">
              {feedItems.map((item, idx) => (
                <div key={idx} className="bg-black border border-white/5 rounded-xl p-4 flex justify-between items-start hover:border-white/10 transition">
                  <div className="space-y-1.5">
                    <span className="text-[9px] font-mono font-bold text-amber-500 uppercase tracking-wide bg-amber-500/5 border border-amber-500/10 px-1.5 py-0.5 rounded">
                      {item.source}
                    </span>
                    <h4 className="font-semibold text-xs uppercase tracking-wider text-white">{item.title}</h4>
                    <p className="text-[10px] font-mono text-slate-500">Advisory Date: {item.date}</p>
                  </div>

                  <a
                    href={item.link}
                    target="_blank"
                    rel="noreferrer referrer"
                    className="text-slate-400 hover:text-slate-100 p-1 bg-white/5 border border-white/10 rounded transition shrink-0 ml-4 cursor-pointer"
                  >
                    <ExternalLink className="h-4 w-4" />
                  </a>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* KB Tab */}
        {activeTab === "kb" && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between border-b border-white/5 pb-3 gap-2">
              <div>
                <h3 className="text-sm font-semibold text-white uppercase tracking-wider">Operations Knowledge Base Wiki</h3>
                <p className="text-[10px] text-slate-500 font-mono">Internal procedures, setup guidelines, and diagnostic solutions.</p>
              </div>
              <input
                type="text"
                placeholder="Search wiki articles..."
                value={kbSearch}
                onChange={(e) => setKbSearch(e.target.value)}
                className="bg-black border border-white/5 text-xs text-slate-200 rounded-lg px-3 py-1.5 font-mono focus:outline-none focus:border-white/10"
              />
            </div>

            {/* Create Wiki Article */}
            <form onSubmit={handleCreateKB} className="bg-black/40 border border-white/5 p-4 rounded-xl space-y-3">
              <h4 className="text-xs font-mono font-bold text-slate-300 uppercase flex items-center space-x-1">
                <PlusCircle className="h-4 w-4 text-emerald-400" />
                <span>Register a New Helpdesk SOP Wiki Article</span>
              </h4>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <input
                  type="text"
                  placeholder="Wiki Article Title (e.g. Switch STP Troubleshooting)"
                  value={kbTitle}
                  onChange={(e) => setKbTitle(e.target.value)}
                  required
                  className="bg-black border border-white/5 text-xs text-slate-100 rounded-lg px-3 py-2 font-mono focus:outline-none focus:border-white/10"
                />

                <select
                  value={kbCategory}
                  onChange={(e) => setKbCategory(e.target.value)}
                  className="bg-black border border-white/5 text-xs text-slate-300 rounded-lg px-3 py-2 font-mono focus:outline-none"
                >
                  <option value="Hardware / Printer">Hardware / Printer SOPs</option>
                  <option value="Networking / Diagnostic">Networking / Diagnostic SOPs</option>
                  <option value="Database / System">Database / Software Wiki</option>
                </select>
              </div>

              <textarea
                placeholder="Detailed troubleshooting guidelines, CLI override commands, links, steps, and expected outputs..."
                value={kbContent}
                onChange={(e) => setKbContent(e.target.value)}
                rows={3}
                className="w-full bg-black border border-white/5 text-xs text-slate-100 rounded-lg p-3 font-mono focus:outline-none focus:border-white/10"
              />

              <div className="flex justify-end">
                <button
                  type="submit"
                  className="bg-white/5 border border-white/10 hover:bg-white/10 text-white text-xs font-mono font-bold px-4 py-2 rounded-lg transition cursor-pointer"
                >
                  SAVE SOP ARTICLE
                </button>
              </div>
            </form>

            {/* Article lists */}
            <div className="space-y-3">
              {kbArticles
                .filter(a => a.title.toLowerCase().includes(kbSearch.toLowerCase()) || a.content.toLowerCase().includes(kbSearch.toLowerCase()))
                .map((art) => (
                  <div key={art.id} className="bg-black border border-white/5 rounded-xl p-4">
                    <div className="flex justify-between items-start mb-2 font-mono text-[10px] text-slate-500">
                      <span>Category: {art.category}</span>
                      <span>Views: {art.views} clicks</span>
                    </div>
                    <h4 className="font-semibold text-xs uppercase tracking-wider text-white mb-1">{art.title}</h4>
                    <p className="text-xs text-slate-400 whitespace-pre-wrap leading-relaxed font-mono bg-[#0A0A0A] p-3 rounded-lg border border-white/5 mt-2">
                      {art.content}
                    </p>
                  </div>
                ))}
            </div>
          </div>
        )}

        {/* Reservations Tab */}
        {activeTab === "reservations" && (
          <div className="space-y-6">
            <div className="border-b border-white/5 pb-3">
              <h3 className="text-sm font-semibold text-white uppercase tracking-wider">Company Hardware &amp; Technology Reservations Planner</h3>
              <p className="text-[10px] text-slate-500 font-mono">Reserve testing pods, corporate projectors, or testing rack switches safely.</p>
            </div>

            {/* Register Reservation Form */}
            <form onSubmit={handleCreateReservation} className="bg-black/40 border border-white/5 p-4 rounded-xl space-y-3">
              <h4 className="text-xs font-mono font-bold text-slate-300 uppercase flex items-center space-x-1">
                <PlusCircle className="h-4 w-4 text-emerald-400" />
                <span>Book a Hardware Reservation Window</span>
              </h4>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <select
                  value={reserveAsset}
                  onChange={(e) => setReserveAsset(e.target.value)}
                  required
                  className="bg-black border border-white/5 text-xs text-slate-300 rounded-lg px-3 py-2 font-mono focus:outline-none"
                >
                  <option value="">-- Choose Asset to Reserve --</option>
                  {assetsList.map(a => (
                    <option key={a.id} value={a.id}>{a.name}</option>
                  ))}
                </select>

                <input
                  type="email"
                  placeholder="Reserver Email (staff@company.com)"
                  value={reserveEmail}
                  onChange={(e) => setReserveEmail(e.target.value)}
                  required
                  className="bg-black border border-white/5 text-xs text-slate-100 rounded-lg px-3 py-2 font-mono focus:outline-none focus:border-white/10"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] text-slate-500 font-mono mb-1">RESERVATION START TIME</label>
                  <input
                    type="datetime-local"
                    value={reserveStart}
                    onChange={(e) => setReserveStart(e.target.value)}
                    required
                    className="w-full bg-black border border-white/5 text-xs text-slate-300 rounded-lg px-3 py-2 font-mono focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-slate-500 font-mono mb-1">RESERVATION END TIME (ESTIMATED)</label>
                  <input
                    type="datetime-local"
                    value={reserveEnd}
                    onChange={(e) => setReserveEnd(e.target.value)}
                    className="w-full bg-black border border-white/5 text-xs text-slate-300 rounded-lg px-3 py-2 font-mono focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  className="bg-white/5 border border-white/10 hover:bg-white/10 text-white text-xs font-mono font-bold px-4 py-2 rounded-lg transition cursor-pointer"
                >
                  CONFIRM BOOKING
                </button>
              </div>
            </form>

            {/* Bookings List */}
            <div className="space-y-3">
              {reservations.map((res) => (
                <div key={res.id} className="bg-black border border-white/5 rounded-xl p-4 flex justify-between items-center">
                  <div className="space-y-1">
                    <h4 className="font-semibold text-xs uppercase tracking-wider text-white">Device: {res.assetName}</h4>
                    <p className="text-xs text-slate-400 font-mono">Reserved By: <span className="text-slate-200">{res.userEmail}</span></p>
                    <p className="text-[10px] text-slate-500 font-mono">
                      Window: {new Date(res.startTime).toLocaleString()} - {new Date(res.endTime).toLocaleString()}
                    </p>
                  </div>

                  <span className="bg-white/5 text-slate-300 border border-white/10 px-2.5 py-0.5 rounded text-[10px] font-mono font-bold uppercase">
                    {res.status}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Saved Searches Tab */}
        {activeTab === "saved_searches" && (
          <div className="space-y-6">
            <div className="border-b border-white/5 pb-3">
              <h3 className="text-sm font-semibold text-white uppercase tracking-wider">Saved Operations Queries &amp; Filter Bookmarks</h3>
              <p className="text-[10px] text-slate-500 font-mono">Save specific search query chains to monitor device groups, SLA outliers or priority spikes instantly.</p>
            </div>

            {/* Create Saved search */}
            <form onSubmit={handleCreateSavedSearch} className="bg-black/40 border border-white/5 p-4 rounded-xl space-y-3">
              <h4 className="text-xs font-mono font-bold text-slate-300 uppercase flex items-center space-x-1">
                <Bookmark className="h-4 w-4 text-emerald-400" />
                <span>Bookmark a Custom Filter Chain</span>
              </h4>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <input
                  type="text"
                  placeholder="Bookmark Name (e.g. Broken Printers...)"
                  value={searchName}
                  onChange={(e) => setSearchName(e.target.value)}
                  required
                  className="bg-black border border-white/5 text-xs text-slate-100 rounded-lg px-3 py-2 font-mono focus:outline-none focus:border-white/10"
                />

                <input
                  type="text"
                  placeholder="Query parameters (e.g. type:printer status:maintenance)"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  required
                  className="bg-black border border-white/5 text-xs text-slate-100 rounded-lg px-3 py-2 font-mono focus:outline-none focus:border-white/10"
                />
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  className="bg-white/5 border border-white/10 hover:bg-white/10 text-white text-xs font-mono font-bold px-4 py-2 rounded-lg transition cursor-pointer"
                >
                  SAVE QUERY FILTER
                </button>
              </div>
            </form>

            {/* Saved Queries list */}
            <div className="space-y-2">
              {savedSearches.map((saved) => (
                <div key={saved.id} className="bg-black border border-white/5 rounded-xl p-3.5 flex items-center justify-between">
                  <div className="flex items-center space-x-3">
                    <Star className="h-4 w-4 text-amber-500 fill-amber-500" />
                    <div>
                      <h4 className="font-semibold text-xs uppercase tracking-wider text-white">{saved.name}</h4>
                      <p className="text-[10px] text-indigo-400 font-mono mt-0.5">{saved.query}</p>
                    </div>
                  </div>
                  <button className="text-[10px] font-mono text-slate-500 hover:text-slate-200 underline cursor-pointer">Apply Filter</button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
