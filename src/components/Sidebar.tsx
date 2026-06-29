import React from "react";
import { 
  BarChart3, Server, Network, LifeBuoy, Briefcase, ShieldCheck, 
  Settings, Terminal, HelpCircle, Layers, User, Video, Sparkles, Package
} from "lucide-react";

interface SidebarProps {
  activeMenu: string;
  setActiveMenu: (menu: string) => void;
}

export default function Sidebar({ activeMenu, setActiveMenu }: SidebarProps) {
  const menus = [
    {
      id: "ops_dashboard",
      label: "Operations Dashboard",
      icon: <BarChart3 className="h-4 w-4" />,
      desc: "Network & User Control Matrix"
    },
    {
      id: "ai_copilot",
      label: "AI Co-Pilot Matrix",
      icon: <Sparkles className="h-4 w-4 text-indigo-400" />,
      desc: "Scan, Diagnose & Optimize"
    },
    {
      id: "dashboard",
      label: "Asset Register",
      icon: <Layers className="h-4 w-4" />,
      desc: "IT Asset Inventory Hub"
    },
    {
      id: "stock_register",
      label: "Stock Register",
      icon: <Package className="h-4 w-4 text-emerald-400" />,
      desc: "Ledger stockpile & levels"
    },
    {
      id: "nvr",
      label: "NVR VIDEO HUB",
      icon: <Video className="h-4 w-4" />,
      desc: "CCTV Feeds & PTZ Dome"
    },
    {
      id: "racks",
      label: "Rack & Switch Monitor",
      icon: <Server className="h-4 w-4" />,
      desc: "Physical Port Toggles"
    },
    {
      id: "topology",
      label: "Network Topology Map",
      icon: <Network className="h-4 w-4" />,
      desc: "Paths & ICMP Pinger"
    },
    {
      id: "stacks",
      label: "Switch & Device Stacks",
      icon: <Layers className="h-4 w-4" />,
      desc: "Logical Core Stacks CRUD"
    },
    {
      id: "assistance",
      label: "Helpdesk Assistance",
      icon: <LifeBuoy className="h-4 w-4" />,
      desc: "Tickets, Changes & SLAs"
    },
    {
      id: "tools",
      label: "Operations Tools",
      icon: <Briefcase className="h-4 w-4" />,
      desc: "SOPs, Feeds & Bookings"
    },
    {
      id: "profile",
      label: "User Profile Cabinet",
      icon: <User className="h-4 w-4" />,
      desc: "Theme & Message Broker"
    },
    {
      id: "admin",
      label: "Admin & Setup",
      icon: <ShieldCheck className="h-4 w-4" />,
      desc: "Rules, Logs & Profiles"
    }
  ];

  return (
    <aside className="w-full lg:w-64 bg-[#080808] border-r border-white/5 p-5 shrink-0 flex flex-col justify-between">
      <div className="space-y-6">
        <div className="text-[10px] uppercase tracking-widest text-slate-500 pl-2">
          Management Console
        </div>

        <nav className="space-y-1">
          {menus.map((m) => {
            const isActive = activeMenu === m.id;

            return (
              <button
                key={m.id}
                onClick={() => setActiveMenu(m.id)}
                className={`w-full text-left px-3.5 py-3 rounded-xl transition duration-150 flex items-start space-x-3 group border ${
                  isActive 
                    ? "bg-white/5 text-white border-white/10 shadow-sm" 
                    : "text-slate-400 hover:bg-white/5 hover:text-white border-transparent"
                }`}
              >
                <span className={`p-1.5 rounded-lg shrink-0 transition border ${
                  isActive 
                    ? "bg-[#111111] text-indigo-400 border-white/10" 
                    : "bg-black/20 text-slate-500 group-hover:bg-[#111111] group-hover:text-indigo-400 border-white/5"
                }`}>
                  {m.icon}
                </span>

                <div className="space-y-0.5">
                  <p className="font-sans font-bold text-xs">{m.label}</p>
                  <p className={`text-[10px] font-mono ${isActive ? "text-indigo-400/80" : "text-slate-500 group-hover:text-slate-400"}`}>
                    {m.desc}
                  </p>
                </div>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Sidebar Footer signature */}
      <div className="pt-6 border-t border-white/5 mt-6 pl-2">
        <div className="flex items-center space-x-2 text-[10px] font-mono text-slate-500">
          <Settings className="h-3.5 w-3.5 text-indigo-400/80 animate-spin" style={{ animationDuration: '6s' }} />
          <span>V1.4.0 Live Engine</span>
        </div>
      </div>
    </aside>
  );
}
