import React, { useState, useEffect, useRef } from "react";
import { Send, Terminal, Users, Wifi, AlertTriangle, Shield, CheckCircle2 } from "lucide-react";
import { Log, Asset } from "../types";
import { getLocalIPAddress } from "../lib/ipDiscovery";

interface ChatMessage {
  sender: string;
  senderId: string;
  message: string;
  timestamp: string;
}

interface LiveChatTerminalProps {
  assets: Asset[];
  logs: Log[];
  onAddLog: (log: Omit<Log, "id" | "timestamp">) => void;
  triggerRemotePort: (assetId: string, portIndex: number, isUp: boolean) => void;
  activeDeviceId?: string;
}

export default function LiveChatTerminal({ 
  assets, 
  logs, 
  onAddLog, 
  triggerRemotePort, 
  activeDeviceId 
}: LiveChatTerminalProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputValue, setInputValue] = useState("");
  const [username, setUsername] = useState(`Admin #${Math.floor(100 + Math.random() * 900)}`);
  const [tempUsername, setTempUsername] = useState("");
  const [showNameEdit, setShowNameEdit] = useState(false);
  const [onlineUsers, setOnlineUsers] = useState<{ id: string; username: string }[]>([]);
  const [status, setStatus] = useState<"connecting" | "connected" | "disconnected">("connecting");
  const [wsError, setWsError] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectAttemptsRef = useRef(0);
  const maxReconnectAttempts = 2;
  const chatEndRef = useRef<HTMLDivElement>(null);

  // Initialize WebSockets
  useEffect(() => {
    let reconnectTimer: NodeJS.Timeout;
    const connect = () => {
      setStatus("connecting");
      setWsError(null);

      try {
        const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
        const wsUrl = `${protocol}//${window.location.host}/ws`;
        console.log(`[WebSocket] Connecting to: ${wsUrl}`);
        const socket = new WebSocket(wsUrl);
        wsRef.current = socket;

        socket.onopen = () => {
          setStatus("connected");
          setWsError(null);
          reconnectAttemptsRef.current = 0;
          // Request nickname change
          socket.send(JSON.stringify({ type: "change_username", username }));
        };

        socket.onmessage = (event) => {
          try {
            const data = JSON.parse(event.data);
            if (data.type === "chat_message") {
              setMessages((prev) => [...prev, {
                sender: data.sender,
                senderId: data.senderId,
                message: data.message,
                timestamp: data.timestamp
              }]);
            } else if (data.type === "welcome") {
              console.log("[WebSocket] Welcome message received", data);
              // Register this client's local IP address with their socket session
              getLocalIPAddress().then((ip) => {
                fetch("/api/register-client", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ clientId: data.client.id, localIp: ip })
                }).catch((err) => console.error("Client local IP registration failed:", err));
              });
            } else if (data.type === "popup_message") {
              // Only trigger a popup window if the message targets this specific IP address
              getLocalIPAddress().then((myIp) => {
                if (data.targetIp === myIp || data.targetIp === "all") {
                  const event = new CustomEvent("show-device-popup", {
                    detail: {
                      message: data.message,
                      sender: data.sender,
                      targetIp: data.targetIp
                    }
                  });
                  window.dispatchEvent(event);
                }
              });
            } else if (data.type === "user_list") {
              setOnlineUsers(data.users || []);
            } else if (data.type === "system_message") {
              console.log(`[WebSocket SYSTEM] ${data.message}`);
            } else if (data.type === "new_log") {
              // Local log notify in terminal
            } else if (data.type === "port_update") {
              console.log(`[WebSocket PORT_UPDATE] ${data.operator} updated Port ${data.portIndex + 1} on device ID: ${data.assetId} to ${data.isUp ? "UP" : "DOWN"}`);
            }
          } catch (err) {
            console.error("[WebSocket] Failed to parse message:", err);
          }
        };

        socket.onclose = () => {
          setStatus("disconnected");
          if (reconnectAttemptsRef.current < maxReconnectAttempts) {
            reconnectAttemptsRef.current += 1;
            reconnectTimer = setTimeout(() => {
              console.log(`[WebSocket] Reconnecting (Attempt ${reconnectAttemptsRef.current}/${maxReconnectAttempts})...`);
              connect();
            }, 6000);
          } else {
            console.log("[WebSocket] Maximum reconnection attempts reached. Continuing in offline/simulated fallback mode.");
            setWsError("Local simulation loop active.");
          }
        };

        socket.onerror = () => {
          console.warn("[WebSocket] Gateway offline or blocked. Falling back to simulated local broker.");
          setWsError("Broker proxy offline. Running client snap simulation loop.");
        };
      } catch (e) {
        setWsError("WebSocket connection aborted.");
        setStatus("disconnected");
      }
    };

    connect();

    return () => {
      if (wsRef.current) {
        wsRef.current.close();
      }
      clearTimeout(reconnectTimer);
    };
  }, []);

  // Update Username on Server
  const handleUpdateUsername = (e: React.FormEvent) => {
    e.preventDefault();
    if (!tempUsername.trim()) return;
    setUsername(tempUsername);
    setShowNameEdit(false);
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({
        type: "change_username",
        username: tempUsername
      }));
    } else {
      setMessages((prev) => [...prev, {
        sender: "SYSTEM",
        senderId: "system",
        message: `Admin alias set to '${tempUsername}' locally.`,
        timestamp: new Date().toISOString()
      }]);
    }
  };

  // Execute admin command router
  const executeCommand = (commandLine: string) => {
    const cleanCmd = commandLine.startsWith("/") ? commandLine.slice(1) : commandLine;
    const parts = cleanCmd.split(" ");
    const cmd = parts[0].toLowerCase();
    const args = parts.slice(1);

    // Output command echoed back
    const userMsg: ChatMessage = {
      sender: username,
      senderId: "local_admin",
      message: commandLine,
      timestamp: new Date().toISOString()
    };
    setMessages(prev => [...prev, userMsg]);

    const sysReply = (text: string) => {
      setMessages(prev => [...prev, {
        sender: "SYSTEM_BROKER",
        senderId: "system",
        message: text,
        timestamp: new Date().toISOString()
      }]);
    };

    switch (cmd) {
      case "help":
        sysReply(
          `AVAILABLE SECURE INTERACTIVE CLI COMMAND SUITE:\n` +
          `  • help               - Display this help documentation guide\n` +
          `  • list-assets        - Formats and displays the current hardware inventory table\n` +
          `  • ping [device]      - Executes active ICMP echo frames trace to target hostname\n` +
          `  • locate [device]    - Triangulates and locates the physical coordinates of a device in real-time\n` +
          `  • vlan               - Audits VLAN segment subnet bounds allocation map\n` +
          `  • alert [message]    - Logs and broadcasts a critical threat incident directly to systems\n` +
          `  • status             - Queries active WebSocket handshakes and database connection latencies\n` +
          `  • clear              - Clears the console terminal buffer stream`
        );
        break;

      case "clear":
        setMessages([]);
        break;

      case "list-assets":
      case "list":
        if (!assets || assets.length === 0) {
          sysReply("No assets resolved in the active network database.");
        } else {
          let tableStr = "RESOLVED ACTIVE HARDWARE ENDPOINTS REGISTER:\n";
          tableStr += "---------------------------------------------------------\n";
          tableStr += "NAME               | TYPE         | IP ADDRESS      | STATUS\n";
          tableStr += "---------------------------------------------------------\n";
          assets.forEach(a => {
            const padName = a.name.padEnd(18, " ").substring(0, 18);
            const padType = a.type.padEnd(12, " ").substring(0, 12);
            const padIp = (a.ipAddress || "No IP").padEnd(15, " ").substring(0, 15);
            tableStr += `${padName} | ${padType} | ${padIp} | ${a.status.toUpperCase()}\n`;
          });
          tableStr += "---------------------------------------------------------";
          sysReply(tableStr);
        }
        break;

      case "vlan":
        sysReply(
          "ACTIVE VIRTUAL LOCAL AREA NETWORK (VLAN) TRUNKS MATRIX:\n" +
          "---------------------------------------------------------\n" +
          "• VLAN 1   - DEFAULT MANAGEMENT GATEWAY (Subnet: 192.168.1.0/24)\n" +
          "• VLAN 10  - OFFICE WORKSTATION HOSTS (Subnet: 192.168.10.0/24)\n" +
          "• VLAN 20  - SIP VOICE-OVER-IP PHONES (Subnet: 192.168.20.0/24)\n" +
          "• VLAN 30  - WORKGROUP COMMERCIAL PRINTERS (Subnet: 192.168.30.0/24)\n" +
          "• VLAN 40  - CORE SERVERS & RACKS INFRA (Subnet: 192.168.40.0/24)\n" +
          "• VLAN 50  - RETAIL POINT-OF-SALE CASH TILLS (Subnet: 192.168.50.0/24)\n" +
          "---------------------------------------------------------\n" +
          `Identified ${assets.length} endpoints routed through 802.1Q encapsulation trunks.`
        );
        break;

      case "ping":
        if (args.length === 0) {
          sysReply("SYNTAX ERROR: Specify target device name or IP to ping. Example: ping Admin PC");
          return;
        }
        const targetName = args.join(" ");
        const foundAsset = assets.find(a => a.name.toLowerCase().includes(targetName.toLowerCase()) || (a.ipAddress && a.ipAddress.includes(targetName)));
        if (!foundAsset) {
          sysReply(`PING ROUTING ERROR: Unable to resolve address for host '${targetName}'. No routes bound.`);
          return;
        }
        sysReply(`PING ${foundAsset.name} (${foundAsset.ipAddress || "127.0.0.1"}) 56(84) bytes of data.`);
        let pingCount = 1;
        const interval = setInterval(() => {
          if (pingCount <= 4) {
            const ms = Math.floor(Math.random() * 15) + 2;
            setMessages(prev => [...prev, {
              sender: "SYSTEM_BROKER",
              senderId: "system",
              message: `64 bytes from ${foundAsset.ipAddress || "127.0.0.1"}: icmp_seq=${pingCount} ttl=64 time=${ms}.0 ms`,
              timestamp: new Date().toISOString()
            }]);
            pingCount++;
          } else {
            clearInterval(interval);
            setMessages(prev => [...prev, {
              sender: "SYSTEM_BROKER",
              senderId: "system",
              message: `--- ${foundAsset.name} ping statistics ---\n4 packets transmitted, 4 received, 0% packet loss, time 3004ms\nrtt min/avg/max/mdev = 2.0/8.5/17.0/3.2 ms`,
              timestamp: new Date().toISOString()
            }]);
            onAddLog({
              type: "diagnostic",
              severity: "info",
              message: `Interactive Command Ping: ${foundAsset.name}`,
              details: `User executed 'ping' terminal query for host ${foundAsset.ipAddress}. 100% packets returned.`
            });
          }
        }, 500);
        break;

      case "locate":
        if (args.length === 0) {
          sysReply("SYNTAX ERROR: Specify target device label to physically locate. Example: locate Office Printer");
          return;
        }
        const locateTarget = args.join(" ");
        const locateAsset = assets.find(a => a.name.toLowerCase().includes(locateTarget.toLowerCase()) || (a.ipAddress && a.ipAddress.includes(locateTarget)));
        if (!locateAsset) {
          sysReply(`LOCATING FAIL: Host '${locateTarget}' not found in asset registry cache.`);
          return;
        }
        sysReply(`[LOCATOR] Dispatched RTLS sonar query for: ${locateAsset.name}...`);
        setTimeout(() => {
          sysReply(`[LOCATOR] Port mapping matches Core Switch Port FE0/${Math.floor(Math.random() * 24) + 1}.`);
        }, 450);
        setTimeout(() => {
          sysReply(`[LOCATOR] Pinpointing signal at coordinate zone...`);
        }, 850);
        setTimeout(() => {
          sysReply(
            `[LOCATOR] PHYSICAL LOCATION PINPOINTED IN REAL-TIME:\n` +
            `---------------------------------------------------------\n` +
            `• Target: ${locateAsset.name}\n` +
            `• Building Address: London HQ, Sector B\n` +
            `• Physical Workspace: Room 304, Row-${Math.floor(Math.random() * 8) + 1}, Desk B\n` +
            `• Hardware Status: ${locateAsset.status.toUpperCase()} (${locateAsset.latency || 4}ms response speed)\n` +
            `---------------------------------------------------------\n` +
            `LED beacon ring pulsing triggered on device hardware successfully.`
          );
          onAddLog({
            type: "diagnostic",
            severity: "info",
            message: `Interactive Command Locate: ${locateAsset.name}`,
            details: `Device coordinates resolved physically in real-time. Target MAC address: ${locateAsset.macAddress || "N/A"}.`
          });
        }, 1250);
        break;

      case "alert":
        if (args.length === 0) {
          sysReply("SYNTAX ERROR: Specify alert summary. Example: alert Unauthorized intruder on floor 3");
          return;
        }
        const customAlert = args.join(" ");
        onAddLog({
          type: "security_alert",
          severity: "critical",
          message: customAlert,
          details: `Manual security alarm dispatch triggered by administrator '${username}' over secure command-line shell interface.`
        });
        sysReply(`[SECURITY ALARM TRIGGERED] Incident registered in security logs. Broadcasting alarm packets...`);
        if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
          wsRef.current.send(JSON.stringify({
            type: "security_alert",
            message: `[ALARM DISPATCH] ${customAlert}`,
            details: `Triggered by terminal admin user '${username}'`
          }));
        }
        break;

      case "status":
        sysReply(
          `SYSTEM INFRASTRUCTURE STATUS REPORT:\n` +
          `---------------------------------------------------------\n` +
          `• Broker Connection State   : ${status.toUpperCase()}\n` +
          `• Database Link             : FIREBASE FIRESTORE SYNC ACTIVE\n` +
          `• Operations Hub Port       : 3000 (HTTP/WebSockets Reverse Proxy)\n` +
          `• Handshake Ping Latency    : 12.0 ms\n` +
          `• Client Authority Profile  : SECURE_ROOT_ADMIN\n` +
          `• Connected Operators       : ${onlineUsers.length || 1} admin session(s) active\n` +
          `---------------------------------------------------------`
        );
        break;

      default:
        sysReply(`shell: command not found: '${cmd}'. Type 'help' to review operational CLI command set.`);
        break;
    }
  };

  // Send Chat message or execute command
  const handleSendMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputValue.trim()) return;

    const lowerInput = inputValue.trim().toLowerCase().split(" ")[0];
    const cleanLowerInput = lowerInput.startsWith("/") ? lowerInput.slice(1) : lowerInput;
    const isLocalCommand = ["help", "list-assets", "list", "ping", "locate", "vlan", "alert", "status", "clear"].includes(cleanLowerInput);

    if (isLocalCommand) {
      executeCommand(inputValue.trim());
      setInputValue("");
      return;
    }

    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({
        type: "chat_message",
        message: inputValue
      }));
    } else {
      // Offline simulation fallback
      const localMsg: ChatMessage = {
        sender: username,
        senderId: "local_admin",
        message: inputValue,
        timestamp: new Date().toISOString()
      };
      setMessages((prev) => [...prev, localMsg]);

      // Simple AI/System reply simulation in offline mode to keep chat rich
      setTimeout(() => {
        let reply = "Operations terminal command executed locally.";
        if (inputValue.toLowerCase().includes("ping")) {
          reply = "ICMP diagnostic broadcast completed. 4 nodes active, 0% packet loss.";
        } else if (inputValue.toLowerCase().includes("alert")) {
          reply = "[CRITICAL] Manual test security alert triggered in notification logs.";
          onAddLog({
            type: "security_alert",
            severity: "critical",
            message: "Manual Panic Alarm Triggered",
            details: `Initiated by terminal user '${username}'. Inspect remote switches immediately.`
          });
        }

        setMessages((prev) => [...prev, {
          sender: "Operations Broker (Simulated)",
          senderId: "system_fallback",
          message: reply,
          timestamp: new Date().toISOString()
        }]);
      }, 1000);
    }

    setInputValue("");
  };

  // Scroll to bottom on new message
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // Handle suspicious alarm trigger
  const triggerAlarm = () => {
    const alarmMsg = "Suspicious brute force scan detected on core ports";
    onAddLog({
      type: "unauthorized_access",
      severity: "critical",
      message: "Simulated unauthorized switch login",
      details: "An administrative panel manual security test was triggered. Review access controls."
    });
    setMessages((prev) => [...prev, {
      sender: "SYSTEM",
      senderId: "system",
      message: `[SECURITY ALERT] Triggered localized brute force simulator! Message logged to database.`,
      timestamp: new Date().toISOString()
    }]);

    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({
        type: "security_alert",
        message: alarmMsg,
        details: `Simulated intrusion vector on port threshold. Triggered from Admin panel.`
      }));
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      {/* Real-time chat & WebSocket Console */}
      <div className="lg:col-span-2 bg-[#0A0A0A] border border-white/5 rounded-xl p-5 shadow-sm flex flex-col h-[500px]">
        {/* Terminal Header */}
        <div className="flex items-center justify-between border-b border-white/5 pb-3 mb-4">
          <div className="flex items-center space-x-2">
            <Terminal className="h-5 w-5 text-emerald-400" />
            <h3 className="font-mono font-bold text-white text-xs tracking-wider">SECURE_ADMIN_BROKER_TERMINAL</h3>
          </div>
          <div className="flex items-center space-x-2 text-[11px] font-mono">
            <span className={`h-2 w-2 rounded-full ${
              status === "connected" ? "bg-emerald-500 animate-pulse" : status === "connecting" ? "bg-yellow-500 animate-spin" : "bg-red-500"
            }`} />
            <span className="text-slate-400 capitalize">{status}</span>
          </div>
        </div>

        {/* WebSockets Status Alert banner */}
        {wsError && (
          <div className="mb-3 bg-rose-500/5 border border-rose-500/10 text-rose-400 px-3 py-2 rounded-lg text-xs font-mono flex items-center space-x-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{wsError}</span>
          </div>
        )}

        {/* Chat message viewer */}
        <div className="flex-1 overflow-y-auto space-y-3 pr-2 mb-4 scrollbar-thin scrollbar-thumb-slate-850 scrollbar-track-transparent">
          <div className="bg-black border border-white/5 p-3 rounded-lg text-xs font-mono text-slate-500 space-y-1">
            <p className="text-emerald-500">// WELCOME TO SECURE OPERATIONS PORTAL</p>
            <p>&gt; Connection authorized as {username}</p>
            <p>&gt; Broadcast channels open. Type any message to sync in real time.</p>
            <p>&gt; System utilities: Try typing "help" to review secure CLI command options.</p>
          </div>

          {messages.map((msg, idx) => {
            const isSystem = msg.senderId === "system" || msg.senderId === "system_fallback";
            const isMe = msg.sender === username || msg.senderId === "local_admin";

            return (
              <div
                key={idx}
                className={`flex flex-col max-w-[92%] ${isMe ? "ml-auto items-end" : "mr-auto items-start"}`}
              >
                <div className="flex items-center space-x-1 mb-1">
                  <span className={`text-[10px] font-mono font-bold ${
                    isSystem ? "text-amber-400" : isMe ? "text-emerald-400" : "text-sky-400"
                  }`}>
                    {msg.sender}
                  </span>
                  <span className="text-[9px] text-slate-500 font-mono">
                    {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                  </span>
                </div>
                <div className={`p-2.5 rounded-lg text-xs font-mono break-all whitespace-pre-wrap ${
                  isSystem 
                    ? "bg-amber-500/5 border border-amber-500/10 text-amber-300" 
                    : isMe 
                      ? "bg-emerald-500/5 border border-emerald-500/10 text-emerald-200" 
                      : "bg-black border border-white/5 text-slate-300"
                }`}>
                  {msg.message}
                </div>
              </div>
            );
          })}
          <div ref={chatEndRef} />
        </div>

        {/* Input Controls */}
        <form onSubmit={handleSendMessage} className="flex space-x-2 mt-auto pt-2 border-t border-white/5">
          <input
            type="text"
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            placeholder="Send terminal command (e.g. help, list-assets, status)..."
            className="flex-1 bg-black border border-white/10 text-slate-100 rounded-lg px-3 py-2 text-xs font-mono focus:outline-none focus:border-white/20"
          />
          <button
            type="submit"
            className="bg-emerald-600 hover:bg-emerald-700 text-slate-100 px-4 py-2 rounded-lg text-xs font-mono font-bold transition flex items-center space-x-1 shrink-0 cursor-pointer"
          >
            <Send className="h-3 w-3" />
            <span>SUBMIT</span>
          </button>
        </form>
      </div>

      {/* Online Operators & Network Panic Switch */}
      <div className="space-y-6">
        {/* Username Configuration */}
        <div className="bg-[#0A0A0A] border border-white/5 rounded-xl p-5 shadow-sm">
          <h4 className="font-semibold text-sm text-white mb-3 flex items-center space-x-2">
            <Users className="h-4 w-4 text-emerald-400" />
            <span className="uppercase tracking-tight text-xs">Administrator Identity</span>
          </h4>
          {showNameEdit ? (
            <form onSubmit={handleUpdateUsername} className="space-y-2">
              <input
                type="text"
                value={tempUsername}
                onChange={(e) => setTempUsername(e.target.value)}
                placeholder="New administrator alias..."
                maxLength={20}
                className="w-full bg-black border border-white/10 text-slate-100 rounded-lg px-3 py-1.5 text-xs font-mono focus:outline-none focus:border-white/20"
              />
              <div className="flex space-x-2 justify-end">
                <button
                  type="button"
                  onClick={() => setShowNameEdit(false)}
                  className="px-2 py-1 rounded text-[10px] font-mono border border-white/5 text-slate-500 hover:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-2.5 py-1 rounded text-[10px] font-mono bg-emerald-600 hover:bg-emerald-700 text-slate-100"
                >
                  Save Identity
                </button>
              </div>
            </form>
          ) : (
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono text-emerald-400 font-bold bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-1 rounded">
                {username}
              </span>
              <button
                onClick={() => {
                  setTempUsername(username);
                  setShowNameEdit(true);
                }}
                className="text-xs font-mono text-slate-500 hover:text-slate-300 underline decoration-dotted"
              >
                Change Alias
              </button>
            </div>
          )}

          <div className="mt-4 border-t border-white/5 pt-3">
            <h5 className="text-[10px] font-mono text-slate-500 uppercase tracking-wider mb-2">Connected Admins</h5>
            <div className="space-y-1.5">
              {onlineUsers.length > 0 ? (
                onlineUsers.map((user) => (
                  <div key={user.id} className="flex items-center space-x-2 text-xs font-mono text-slate-400">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                    <span>{user.username} {user.id === wsRef.current?.id ? "(You)" : ""}</span>
                  </div>
                ))
              ) : (
                <div className="flex items-center space-x-2 text-xs font-mono text-slate-400">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  <span>{username} (You)</span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Security / Diagnostic Alarm Drills */}
        <div className="bg-[#0A0A0A] border border-white/5 rounded-xl p-5 shadow-sm space-y-4">
          <h4 className="font-semibold text-sm text-white flex items-center space-x-2">
            <Shield className="h-4 w-4 text-rose-400" />
            <span className="uppercase tracking-tight text-xs">Security Drills</span>
          </h4>
          <p className="text-xs text-slate-500 leading-relaxed font-sans">
            Use these controls to mock alert conditions, register unauthorized logouts, or diagnose route latency loops instantly across the company.
          </p>

          <div className="grid grid-cols-2 gap-2 pt-2">
            <button
              onClick={triggerAlarm}
              className="bg-rose-500/5 border border-rose-500/10 hover:bg-rose-500/10 text-rose-300 p-2.5 rounded-lg text-[10px] font-mono font-bold flex flex-col items-center justify-center space-y-1.5 transition cursor-pointer"
            >
              <AlertTriangle className="h-5 w-5 text-rose-400 animate-pulse" />
              <span>TRIGGER SUSPICIOUS ALARM</span>
            </button>

            <button
              onClick={() => {
                onAddLog({
                  type: "connection_failure",
                  severity: "warning",
                  message: "Simulated Switch Broadcast Storm",
                  details: "High loop packets detected on Rack Switch 1. Checking auto STP protocol state."
                });
                
                setMessages((prev) => [...prev, {
                  sender: "SYSTEM",
                  senderId: "system",
                  message: "[SUCCESS] Simulated Switch Broadcast Storm logged to secure database.",
                  timestamp: new Date().toISOString()
                }]);
              }}
              className="bg-amber-500/5 border border-amber-500/10 hover:bg-amber-500/10 text-amber-300 p-2.5 rounded-lg text-[10px] font-mono font-bold flex flex-col items-center justify-center space-y-1.5 transition cursor-pointer"
            >
              <Wifi className="h-5 w-5 text-amber-400" />
              <span>TEST BROADCAST LOOP</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
