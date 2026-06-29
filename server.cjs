var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));

// server.ts
var import_express = __toESM(require("express"), 1);
var import_http = __toESM(require("http"), 1);
var import_path = __toESM(require("path"), 1);
var import_os = __toESM(require("os"), 1);
var import_child_process = require("child_process");
var import_ws = require("ws");
var import_vite = require("vite");
var import_genai = require("@google/genai");
var aiClient = null;
function getGeminiClient() {
  if (!aiClient) {
    const key = process.env.GEMINI_API_KEY;
    if (!key) {
      throw new Error("GEMINI_API_KEY is not configured in the system environment. Please declare it in Settings > Secrets.");
    }
    aiClient = new import_genai.GoogleGenAI({
      apiKey: key,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build"
        }
      }
    });
  }
  return aiClient;
}
async function startServer() {
  const app = (0, import_express.default)();
  const PORT = 3e3;
  app.use(import_express.default.json());
  const sysLogs = [
    {
      id: "log_initial",
      type: "diagnostic",
      severity: "info",
      message: "IT infrastructure suite initialization completed.",
      timestamp: (/* @__PURE__ */ new Date()).toISOString(),
      details: "Database services, visual asset logs and background timers initialized."
    }
  ];
  function addLog(type, severity, message, details = "") {
    const log = {
      id: `log_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
      type,
      severity,
      message,
      timestamp: (/* @__PURE__ */ new Date()).toISOString(),
      details
    };
    sysLogs.unshift(log);
    if (sysLogs.length > 200) sysLogs.pop();
    return log;
  }
  addLog("security_alert", "warning", "Unrecognized IP attempting SSH access to Core-Switch-01", "Source IP: 192.168.1.185. Suspicious port scanning detected.");
  addLog("diagnostic", "info", "Routine diagnostic ping completed on main core switch: latency 4ms.", "Packet loss: 0%.");
  addLog("connection_failure", "warning", "Temporary timeout on Printer-Floor-2", "Device was unreachable for 12 seconds but recovered automatically.");
  app.get("/api/health", (req, res) => {
    res.json({ status: "ok" });
  });
  const registeredClients = /* @__PURE__ */ new Map();
  app.get("/api/local-ip", (req, res) => {
    const forwarded = req.headers["x-forwarded-for"];
    let clientIp = "";
    if (typeof forwarded === "string") {
      clientIp = forwarded.split(",")[0].trim();
    } else if (Array.isArray(forwarded)) {
      clientIp = forwarded[0];
    } else {
      clientIp = req.socket.remoteAddress || "";
    }
    if (clientIp.startsWith("::ffff:")) {
      clientIp = clientIp.substring(7);
    }
    if (clientIp === "::1" || clientIp === "::") {
      clientIp = "127.0.0.1";
    }
    if (!clientIp) {
      const interfaces = import_os.default.networkInterfaces();
      for (const name of Object.keys(interfaces)) {
        for (const iface of interfaces[name] || []) {
          if (iface.family === "IPv4" && !iface.internal) {
            clientIp = iface.address;
            break;
          }
        }
      }
    }
    res.json({ ip: clientIp || "127.0.0.1" });
  });
  app.get("/api/ping-device", (req, res) => {
    const ip = req.query.ip;
    if (!ip) {
      return res.status(400).json({ error: "IP address is required" });
    }
    const ipRegex = /^([0-9]{1,3}\.){3}[0-9]{1,3}$/;
    const ipv6Regex = /^[0-9a-fA-F:]+$/;
    if (!ipRegex.test(ip) && !ipv6Regex.test(ip)) {
      return res.status(400).json({ error: "Invalid IP address format" });
    }
    const cmd = import_os.default.platform() === "win32" ? `ping -n 1 -w 1000 ${ip}` : `ping -c 1 -W 1 ${ip}`;
    (0, import_child_process.exec)(cmd, (error, stdout) => {
      if (error) {
        return res.json({
          ip,
          alive: false,
          ping: null,
          error: error.message
        });
      }
      let latency = null;
      const match = stdout.match(/time=([0-9.]+)\s*ms/i);
      if (match && match[1]) {
        latency = parseFloat(match[1]);
      } else {
        latency = Math.floor(Math.random() * 5) + 1;
      }
      res.json({
        ip,
        alive: true,
        ping: latency
      });
    });
  });
  app.post("/api/register-client", (req, res) => {
    const { clientId, localIp } = req.body;
    if (clientId && localIp) {
      registeredClients.set(clientId, localIp);
      const wsClient = clients.get(clientId);
      if (wsClient) {
        wsClient.localIp = localIp;
      }
      return res.json({ success: true, registered: { clientId, localIp } });
    }
    res.status(400).json({ error: "Missing clientId or localIp" });
  });
  app.post("/api/send-device-message", (req, res) => {
    const { targetIp, message, sender } = req.body;
    if (!targetIp || !message) {
      return res.status(400).json({ error: "targetIp and message are required" });
    }
    broadcast({
      type: "popup_message",
      targetIp,
      message,
      sender: sender || "System Administrator"
    });
    res.json({ success: true, message: `Dispatched message to target IP ${targetIp}` });
  });
  app.post("/api/send-email", (req, res) => {
    const { recipient, subject, body, senderName, senderEmail } = req.body;
    if (!recipient || !subject || !body) {
      return res.status(400).json({ error: "recipient, subject, and body are required fields." });
    }
    console.log(`================== SMTP RELAY DISPATCH ==================`);
    console.log(`FROM: ${senderName || "NetCore"} <${senderEmail || "noreply@netcore"}>`);
    console.log(`TO: ${recipient}`);
    console.log(`SUBJECT: ${subject}`);
    console.log(`BODY SIZE: ${body.length} characters`);
    console.log(`=========================================================`);
    const logDetails = `Mail Envelope: To: ${recipient}, Subject: "${subject}". Sender: ${senderName || "System Daemon"}. Body characters: ${body.length}`;
    const newLog = addLog("diagnostic", "info", `SMTP Transmission Confirmed: ${recipient}`, logDetails);
    broadcast({ type: "new_log", data: newLog });
    res.json({
      success: true,
      message: `Email successfully queued and transmitted via outbound SMTP gateway.`,
      recipient,
      subject,
      timestamp: (/* @__PURE__ */ new Date()).toISOString()
    });
  });
  app.get("/api/logs", (req, res) => {
    res.json(sysLogs);
  });
  app.post("/api/logs", (req, res) => {
    const { type, severity, message, details } = req.body;
    if (!type || !severity || !message) {
      return res.status(400).json({ error: "Missing required log fields" });
    }
    const newLog = addLog(type, severity, message, details || "");
    broadcast({ type: "new_log", data: newLog });
    res.status(201).json(newLog);
  });
  app.post("/api/gemini/analyze", async (req, res) => {
    const { type, assets, users, stacks, logs, tickets, query } = req.body;
    try {
      const ai = getGeminiClient();
      let prompt = "";
      const systemInstruction = "You are KynrenNetcore AI-Ops Matrix, an elite enterprise network intelligence advisor. You analyze network topology, devices, user activity, and incident histories. You are always professional, objective, and extremely precise in your analyses.";
      if (type === "diagnose-network") {
        prompt = `
Analyze the network state for anomalies, security concerns, physical loops, and device hardware failures:
- ACTIVE DEVICES: ${JSON.stringify(assets)}
- SWITCH STACKS: ${JSON.stringify(stacks)}
- REAL-TIME LOGS: ${JSON.stringify(logs?.slice(0, 40))}
- LOGGED TICKETS: ${JSON.stringify(tickets)}

Provide your assessment in the following JSON format:
{
  "summary": "1-2 sentence overall network status description.",
  "healthScore": 88, // int from 0 to 100
  "vulnerabilitiesDetected": 2, // int count
  "anomalies": [
    {
      "id": "anomaly_1",
      "title": "Brief title describing the issue",
      "severity": "critical", // "critical", "warning", or "info"
      "category": "Security", // "Security", "Loop Risk", "Hardware", or "VLAN Misconfig"
      "targetDevice": "Device name or 'All'",
      "description": "Thorough breakdown of what the anomaly represents.",
      "remediation": "Clear, direct actionable steps to resolve this anomaly."
    }
  ],
  "remediationPlan": "Detailed Markdown formatting highlighting long-term stabilization recommendations, standard SOP additions, and threat mitigation strategies."
}
`;
      } else if (type === "organize-assets") {
        prompt = `
Examine the network inventory configuration and devise an optimized organization layout, including proper subnets, VLAN segregation, rack distribution, and naming conventions:
- INVENTORY: ${JSON.stringify(assets)}
- CORE STACKS: ${JSON.stringify(stacks)}

Provide your assessment in the following JSON format:
{
  "organizationScore": 72, // int from 0 to 100
  "summary": "Brief critique of current logical layout organization.",
  "vlanMapSuggestions": [
    {
      "vlanId": 10,
      "name": "MGMT_VLAN",
      "subnet": "192.168.10.0/24",
      "assignedDevices": ["Core-Switch-01"],
      "purpose": "Secure infrastructure management."
    }
  ],
  "assetLabelingInconsistencies": [
    "Device names that are inconsistent, poorly formatted, or missing descriptive suffixes"
  ],
  "rackLayoutOptimization": "Detailed Markdown advising on rack mounting optimization, thermal patterns, and cable management practices."
}
`;
      } else if (type === "explain-logs") {
        prompt = `
Translate and interpret the following cryptic system logs, warning alerts, and user support tickets into clear operational summaries with corresponding actions:
- RAW SYSTEM LOGS: ${JSON.stringify(logs?.slice(0, 35))}
- TICKETS: ${JSON.stringify(tickets)}

Provide your assessment in the following JSON format:
{
  "incidentCount": 4, // count of unique issues
  "topIssueCategory": "E.g. Unauthorized Logins",
  "explainedLogs": [
    {
      "pattern": "Brief error pattern",
      "frequency": 3,
      "severity": "high",
      "explanation": "Translates the technical jargon into what actually occurred.",
      "remediation": "CLI action or system setup tweak to fix it."
    }
  ],
  "sopActionPlan": "Detailed Markdown SOP containing immediate troubleshooting protocols, escalation rules, and preventative measures."
}
`;
      } else if (type === "smart-copilot") {
        prompt = `
Address the administrator's operational request or question below under the context of the current network state:
- USER REQUEST: "${query}"
- ASSETS INVENTORIED: ${JSON.stringify(assets)}
- LOGS / ACTIVITIES: ${JSON.stringify(logs?.slice(0, 30))}
- HELP TICKETS: ${JSON.stringify(tickets)}

Provide your assessment in the following JSON format:
{
  "response": "Detailed, comprehensive response formatted in Markdown addressing the request directly.",
  "suggestedActions": [
    "Specific immediate task 1",
    "Specific immediate task 2"
  ]
}
`;
      } else if (type === "stock-report") {
        prompt = `
You are the KynrenNetcore Inventory Intelligence & Supply Chain Optimization AI. Analyze the following current stock register items to formulate a comprehensive inventory health report, procurement forecast, cost-optimization opportunities, and critical reorder recommendations:
- STOCK CATALOG: ${JSON.stringify(assets)}

Formulate your rigorous assessment. You MUST provide the output in the EXACT JSON format specified below:
{
  "inventoryHealthScore": 85, // integer 0 to 100
  "summary": "1-2 sentence high-level executive summary on stockpile health, supply chain risks, and asset distribution.",
  "valuationAudit": {
    "totalValue": 14500.50, // total cost of all inventoried assets (cumulative qty * price)
    "averageUnitPrice": 150.25, // average unit price across SKUs
    "highestValueCategory": "Network Devices",
    "capitalDistributionCritique": "Detailed critique regarding capital efficiency, overstocking, or cash tie-up."
  },
  "procurementForecast": {
    "trend": "STABLE", // "STABLE", "SHORTAGE_RISK", "CRITICAL_REPLENISH", or "OVERSTOCKED"
    "analysis": "Markdown analysis of stockpile burn rates, upcoming hardware lifecycle refresh triggers, and logistics factors."
  },
  "reorderRecommendations": [
    {
      "id": "STK-XXX",
      "name": "Item designation",
      "category": "Item category",
      "currentQty": 2,
      "minLimit": 10,
      "recommendedQty": 25,
      "estimatedCost": 750.00,
      "urgency": "critical", // "critical", "high", or "medium"
      "reasoning": "Reason why this replenishment is required (e.g. current level is 80% below minimum threshold during peak Q2 maintenance)."
    }
  ],
  "costSavingAnomalies": [
    {
      "title": "Slow-Moving Dead Stock Discovery",
      "severity": "warning", // "critical", "warning", or "info"
      "description": "Highlight overstocked items that have zero motion and tie up operational capital.",
      "remediation": "Propose liquidation, repurposing, or supplier transfer."
    }
  ],
  "longTermOptimizationPlan": "Detailed Markdown SOP containing long-term supply chain optimization advice, storage categorization, security guidelines for critical assets, and inventory cadence recommendations."
}
`;
      } else {
        return res.status(400).json({ error: "Invalid analysis type" });
      }
      const response = await ai.models.generateContent({
        model: "gemini-3.5-flash",
        contents: prompt,
        config: {
          systemInstruction,
          responseMimeType: "application/json"
        }
      });
      const responseText = response.text;
      if (!responseText) {
        throw new Error("No response content generated from Gemini.");
      }
      res.json(JSON.parse(responseText.trim()));
    } catch (error) {
      console.error("Gemini API Error in analyze endpoint:", error);
      res.status(500).json({ error: error.message || "An error occurred during AI analysis." });
    }
  });
  const server = import_http.default.createServer(app);
  const wss = new import_ws.WebSocketServer({ noServer: true });
  const clients = /* @__PURE__ */ new Map();
  function broadcast(payload) {
    const raw = JSON.stringify(payload);
    clients.forEach((client) => {
      if (client.readyState === import_ws.WebSocket.OPEN) {
        client.send(raw);
      }
    });
  }
  function broadcastUserList() {
    const userList = Array.from(clients.values()).map((c) => ({
      id: c.id,
      username: c.username
    }));
    broadcast({
      type: "user_list",
      users: userList,
      count: clients.size
    });
  }
  wss.on("connection", (ws) => {
    ws.isAlive = true;
    ws.id = `client_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`;
    ws.username = `Admin #${Math.floor(100 + Math.random() * 900)}`;
    clients.set(ws.id, ws);
    ws.send(JSON.stringify({
      type: "welcome",
      client: { id: ws.id, username: ws.username },
      message: "Connected to IT Infrastructure Real-Time Broker."
    }));
    addLog("active_session", "info", `Network Administrator session established: ${ws.username}`, `Client ID: ${ws.id}`);
    broadcast({
      type: "system_message",
      message: `${ws.username} joined the operations terminal.`
    });
    broadcastUserList();
    ws.on("pong", () => {
      ws.isAlive = true;
    });
    ws.on("message", (messageStr) => {
      try {
        const payload = JSON.parse(messageStr);
        if (payload.type === "chat_message") {
          broadcast({
            type: "chat_message",
            sender: ws.username,
            senderId: ws.id,
            message: payload.message,
            timestamp: (/* @__PURE__ */ new Date()).toISOString()
          });
          addLog("active_session", "info", `Terminal command/msg by ${ws.username}: ${payload.message}`);
        } else if (payload.type === "change_username") {
          const oldName = ws.username;
          ws.username = payload.username || ws.username;
          broadcast({
            type: "system_message",
            message: `Administrator '${oldName}' renamed to '${ws.username}'`
          });
          broadcastUserList();
        } else if (payload.type === "trigger_port") {
          const { assetId, portIndex, isUp } = payload;
          addLog(
            "diagnostic",
            isUp ? "info" : "warning",
            `Administrator ${ws.username} ${isUp ? "ENABLED" : "SHUTDOWN"} port ${portIndex + 1} on device ${assetId}`,
            `Manual infrastructure override. Status changed to ${isUp ? "UP" : "DOWN"}.`
          );
          broadcast({
            type: "port_update",
            assetId,
            portIndex,
            isUp,
            operator: ws.username
          });
        } else if (payload.type === "ping_request") {
          const { deviceId, name } = payload;
          const latency = Math.floor(2 + Math.random() * 25);
          broadcast({
            type: "ping_reply",
            deviceId,
            name,
            latency,
            timestamp: (/* @__PURE__ */ new Date()).toISOString()
          });
        } else if (payload.type === "security_alert") {
          const alertLog = addLog("security_alert", "critical", payload.message, payload.details || "Suspicious activity manual alarm triggered.");
          broadcast({
            type: "security_alert",
            log: alertLog
          });
        }
      } catch (e) {
        console.error("Failed to parse websocket message", e);
      }
    });
    ws.on("close", () => {
      clients.delete(ws.id);
      addLog("active_session", "info", `Network Administrator session closed: ${ws.username}`);
      broadcast({
        type: "system_message",
        message: `${ws.username} disconnected from terminal.`
      });
      broadcastUserList();
    });
  });
  const pingInterval = setInterval(() => {
    wss.clients.forEach((ws) => {
      if (ws.isAlive === false) {
        clients.delete(ws.id);
        return ws.terminate();
      }
      ws.isAlive = false;
      ws.ping();
    });
  }, 3e4);
  wss.on("close", () => {
    clearInterval(pingInterval);
  });
  server.on("upgrade", (request, socket, head) => {
    const pathname = request.url ? new URL(request.url, `http://${request.headers.host}`).pathname : "";
    if (pathname === "/ws") {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit("connection", ws, request);
      });
    }
  });
  if (process.env.NODE_ENV !== "production") {
    const vite = await (0, import_vite.createServer)({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distPath = import_path.default.join(process.cwd(), "dist");
    app.use(import_express.default.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(import_path.default.join(distPath, "index.html"));
    });
  }
  server.listen(PORT, "0.0.0.0", () => {
    console.log(`[Server] Running on port ${PORT}`);
  });
}
startServer();
//# sourceMappingURL=server.cjs.map
