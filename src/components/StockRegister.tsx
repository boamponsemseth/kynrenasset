import React, { useState, useEffect } from "react";
import { 
  Package, AlertTriangle, Plus, Edit3, Trash2, Search, Filter, 
  RefreshCw, TrendingDown, Bell, MapPin, DollarSign, ArrowUpRight, 
  CheckCircle, ShieldAlert, FileSpreadsheet, Truck, ClipboardList, Info,
  User as UserIcon, Calendar, Clock, History, X, Sparkles, FileText, ArrowDown,
  Activity, Download, Send, Check
} from "lucide-react";
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend
} from "recharts";
import { doc, setDoc, deleteDoc, collection, onSnapshot, addDoc } from "firebase/firestore";
import { db } from "../lib/firebase";
import { Stock, Log } from "../types";
import { dispatchStockIssueEmail } from "../lib/emailService";

interface StockRegisterProps {
  stocks: Stock[];
  onAddLog: (log: Omit<Log, "id" | "timestamp">) => void;
  deviceIp: string;
  userProfile?: any;
  onSendEmail?: (details: any) => void;
  users?: any[];
}

export default function StockRegister({ stocks, onAddLog, deviceIp, userProfile, onSendEmail, users }: StockRegisterProps) {
  // Local state for stock search and filter
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [selectedStatus, setSelectedStatus] = useState("all"); // all, low, normal

  // State for Add/Edit Form Modal
  const [showFormModal, setShowFormModal] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [formId, setFormId] = useState("");
  const [formName, setFormName] = useState("");
  const [formCategory, setFormCategory] = useState("Cables");
  const [formQuantity, setFormQuantity] = useState(10);
  const [formUnit, setFormUnit] = useState("units");
  const [formMinLimit, setFormMinLimit] = useState(5);
  const [formLocation, setFormLocation] = useState("");
  const [formPrice, setFormPrice] = useState(0);

  // Custom modals/popups state
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; name: string } | null>(null);
  const [selectedStockDetails, setSelectedStockDetails] = useState<Stock | null>(null);

  // Smart View States
  const [activeView, setActiveView] = useState<"catalog" | "reports" | "disbursements">("catalog");
  const [isGeneratingAiReport, setIsGeneratingAiReport] = useState(false);
  const [aiReport, setAiReport] = useState<any | null>(null);
  const [aiLogs, setAiLogs] = useState<string[]>([]);
  const [reorderedItemsMap, setReorderedItemsMap] = useState<Record<string, boolean>>({});

  // Stock Out / Disbursements states
  const [stockIssues, setStockIssues] = useState<any[]>([]);
  const [showIssueModal, setShowIssueModal] = useState(false);
  const [issueStockItem, setIssueStockItem] = useState<Stock | null>(null);
  const [issueTo, setIssueTo] = useState("");
  const [issueQuantity, setIssueQuantity] = useState(1);
  const [issueDate, setIssueDate] = useState("");
  const [issueNotes, setIssueNotes] = useState("");
  const [issueError, setIssueError] = useState("");
  const [issueSubmitting, setIssueSubmitting] = useState(false);
  
  const [relatedArea, setRelatedArea] = useState("");
  const [receiverEmail, setReceiverEmail] = useState("");
  const [selectedIssueDetails, setSelectedIssueDetails] = useState<any | null>(null);

  // Subscribe to live disbursements
  useEffect(() => {
    const unsubscribeIssues = onSnapshot(collection(db, "stock_issues"), (snap) => {
      const issues: any[] = [];
      snap.forEach(doc => {
        issues.push({ id: doc.id, ...doc.data() });
      });
      // Sort issues by issuedAt descending (to put the newest at the top)
      issues.sort((a, b) => new Date(b.issuedAt).getTime() - new Date(a.issuedAt).getTime());
      setStockIssues(issues);
    });

    return () => unsubscribeIssues();
  }, []);

  // Quick Stats State
  const [stats, setStats] = useState({
    totalItems: 0,
    totalQuantity: 0,
    lowStockCount: 0,
    totalValue: 0
  });

  // Calculate statistics whenever stocks update
  useEffect(() => {
    const totalItems = stocks.length;
    const totalQuantity = stocks.reduce((sum, item) => sum + item.quantity, 0);
    const lowStockCount = stocks.filter(item => item.quantity <= item.minLimit).length;
    const totalValue = stocks.reduce((sum, item) => sum + (item.quantity * item.price), 0);

    setStats({
      totalItems,
      totalQuantity,
      lowStockCount,
      totalValue
    });
  }, [stocks]);

  // Handle Add or Edit form submission
  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim() || !formLocation.trim()) return;

    const stockId = isEditing ? formId : `STK-${Math.floor(100 + Math.random() * 900)}`;
    const operator = userProfile?.name || userProfile?.email || "Unknown Operator";
    const nowIso = new Date().toISOString();

    let addedBy = operator;
    let addedAt = nowIso;
    let modifiedBy = operator;
    let modifiedAt = nowIso;
    let updatedBy = operator;
    let updatedAt = nowIso;

    if (isEditing) {
      const originalStock = stocks.find(s => s.id === formId);
      addedBy = originalStock?.addedBy || originalStock?.updatedBy || "System Seeder";
      addedAt = originalStock?.addedAt || originalStock?.updatedAt || nowIso;
      modifiedBy = operator;
      modifiedAt = nowIso;

      // Check if quantity changed to update 'updatedBy' & 'updatedAt', otherwise keep previous update values
      const isQtyChanged = originalStock ? originalStock.quantity !== Number(formQuantity) : true;
      if (isQtyChanged) {
        updatedBy = operator;
        updatedAt = nowIso;
      } else {
        updatedBy = originalStock?.updatedBy || originalStock?.addedBy || "System Seeder";
        updatedAt = originalStock?.updatedAt || originalStock?.addedAt || nowIso;
      }
    }

    const newStock: Stock = {
      id: stockId,
      name: formName,
      category: formCategory,
      quantity: Number(formQuantity),
      unit: formUnit,
      minLimit: Number(formMinLimit),
      location: formLocation,
      price: Number(formPrice) || 0,
      addedBy,
      addedAt,
      modifiedBy,
      modifiedAt,
      updatedBy,
      updatedAt
    };

    try {
      await setDoc(doc(db, "stocks", stockId), newStock);

      // Check for low stock condition
      const isLow = newStock.quantity <= newStock.minLimit;
      if (isLow) {
        onAddLog({
          type: "active_session",
          severity: "warning",
          message: `Low Stock Warning Triggered: ${newStock.name}`,
          details: `Inventory alert on [${newStock.id}]. Quantity [${newStock.quantity} ${newStock.unit}] is at or below the minimum safe threshold limit of [${newStock.minLimit}]. Location: ${newStock.location} (Handled by operator: ${operator})`
        });
      } else {
        onAddLog({
          type: "active_session",
          severity: "info",
          message: isEditing ? `Stock Item Modified: ${newStock.name}` : `New Stock Added: ${newStock.name}`,
          details: `Stock register record synchronized: ${newStock.name} (Qty: ${newStock.quantity} ${newStock.unit}) by operator: ${operator}`
        });
      }

      // Reset Form and close modal
      resetForm();
      setShowFormModal(false);
    } catch (error) {
      console.error("Error saving stock item:", error);
    }
  };

  // Reset form fields
  const resetForm = () => {
    setFormId("");
    setFormName("");
    setFormCategory("Cables");
    setFormQuantity(10);
    setFormUnit("units");
    setFormMinLimit(5);
    setFormLocation("");
    setFormPrice(0);
    setIsEditing(false);
  };

  // Open form for editing
  const handleEditItem = (item: Stock) => {
    setFormId(item.id);
    setFormName(item.name);
    setFormCategory(item.category);
    setFormQuantity(item.quantity);
    setFormUnit(item.unit);
    setFormMinLimit(item.minLimit);
    setFormLocation(item.location);
    setFormPrice(item.price);
    setIsEditing(true);
    setShowFormModal(true);
  };

  // Confirm and delete a stock item from modal
  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    const { id, name } = deleteTarget;
    try {
      await deleteDoc(doc(db, "stocks", id));
      onAddLog({
        type: "active_session",
        severity: "critical",
        message: `Stock Item Erased: ${name}`,
        details: `Operator [${userProfile?.name || userProfile?.email || "Unknown"}] removed stock item ${id} (${name}) from the secure inventory catalog.`
      });
      setDeleteTarget(null);
    } catch (error) {
      console.error("Error deleting stock item:", error);
    }
  };

  // Quick adjust stock quantity with audit logging
  const handleUpdateQuantity = async (stock: Stock, change: number) => {
    const newQty = Math.max(0, stock.quantity + change);
    const operator = userProfile?.name || userProfile?.email || "Unknown Operator";
    const nowIso = new Date().toISOString();

    const updatedStock: Stock = {
      ...stock,
      quantity: newQty,
      updatedBy: operator,
      updatedAt: nowIso
    };

    try {
      await setDoc(doc(db, "stocks", stock.id), updatedStock);
      
      // Update selectedStockDetails state if we are currently looking at it
      if (selectedStockDetails && selectedStockDetails.id === stock.id) {
        setSelectedStockDetails(updatedStock);
      }

      onAddLog({
        type: "active_session",
        severity: "info",
        message: `Stock Level Quick-Adjusted: ${stock.name}`,
        details: `Quantity altered to ${newQty} ${stock.unit} (${change > 0 ? "+" : ""}${change}) by operator: ${operator}`
      });
    } catch (error) {
      console.error("Error quick-adjusting stock quantity:", error);
    }
  };

  // Simulating Restock Request Dispatches
  const handleDispatchRestock = (item: Stock) => {
    const requestQty = Math.max(item.minLimit * 3 - item.quantity, 10);
    onAddLog({
      type: "active_session",
      severity: "info",
      message: `Restock Order Dispatched: ${item.name}`,
      details: `Automated supply chain webhook triggered from client terminal ${deviceIp}. Requested lease order for [${requestQty} ${item.unit}] of ${item.name} at price $${item.price}/unit.`
    });
    alert(`Restock Dispatch Envelope sent for ${requestQty} ${item.unit} of ${item.name}.`);
  };

  // Handlers for Issuing Stock Out and Returning Issued Items
  const handleOpenIssueModal = (item: Stock) => {
    setIssueStockItem(item);
    setIssueTo("");
    setIssueQuantity(1);
    setRelatedArea("");
    setReceiverEmail("");
    
    // Create local ISO-like string compatible with <input type="datetime-local" />
    const now = new Date();
    const pad = (num: number) => num.toString().padStart(2, "0");
    const localDateTimeString = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(now.getMinutes())}`;
    
    setIssueDate(localDateTimeString);
    setIssueNotes("");
    setIssueError("");
    setShowIssueModal(true);
  };

  const handleConfirmIssue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!issueStockItem) return;
    if (!issueTo.trim()) {
      setIssueError("Please specify who the stock is being issued to.");
      return;
    }
    if (!receiverEmail.trim()) {
      setIssueError("Please specify the receiver's email address.");
      return;
    }
    if (issueQuantity <= 0) {
      setIssueError("Quantity must be greater than zero.");
      return;
    }
    if (issueQuantity > issueStockItem.quantity) {
      setIssueError(`Insufficient stock. Only ${issueStockItem.quantity} ${issueStockItem.unit} are currently available.`);
      return;
    }
    if (!issueDate) {
      setIssueError("Please select a valid disbursement timestamp.");
      return;
    }

    setIssueSubmitting(true);
    setIssueError("");
    const operator = userProfile?.name || userProfile?.email || "Unknown Operator";
    const nowIso = new Date().toISOString();
    
    const newQuantity = issueStockItem.quantity - issueQuantity;
    const updatedStock: Stock = {
      ...issueStockItem,
      quantity: newQuantity,
      updatedBy: operator,
      updatedAt: nowIso
    };

    const issueId = `ISS-${Math.floor(1000 + Math.random() * 9000)}`;
    const issueRecord = {
      id: issueId,
      stockId: issueStockItem.id,
      stockName: issueStockItem.name,
      category: issueStockItem.category,
      issuedTo: issueTo,
      quantity: Number(issueQuantity),
      unit: issueStockItem.unit,
      price: issueStockItem.price,
      issuedBy: operator,
      issuedAt: new Date(issueDate).toISOString(),
      createdAt: nowIso,
      notes: issueNotes || "",
      stockLevelBefore: Number(issueStockItem.quantity),
      relatedArea: relatedArea || "Not Specified",
      receiverEmail: receiverEmail
    };

    try {
      await setDoc(doc(db, "stocks", issueStockItem.id), updatedStock);
      await setDoc(doc(db, "stock_issues", issueId), issueRecord);

      // Audit logs
      onAddLog({
        type: "active_session",
        severity: "info",
        message: `Stock Disbursed: ${issueStockItem.name} (x${issueQuantity})`,
        details: `Disbursed ${issueQuantity} ${issueStockItem.unit} of ${issueStockItem.name} [${issueStockItem.id}] to ${issueTo} (Area: ${relatedArea || "N/A"}) on ${new Date(issueDate).toLocaleString()}. Handled by operator: ${operator}. Notes: ${issueNotes || "N/A"}`
      });

      // Format and dispatch SMTP confirmation email via email service
      try {
        const emailDetails = await dispatchStockIssueEmail(
          receiverEmail,
          issueStockItem.name,
          issueStockItem.id,
          issueStockItem.category,
          Number(issueQuantity),
          issueStockItem.unit,
          issueStockItem.price,
          issueStockItem.quantity, // stock level before
          relatedArea || "Not Specified",
          operator
        );

        if (onSendEmail) {
          onSendEmail(emailDetails);
        } else {
          // Fallback to sending POST to Express server
          await fetch("/api/send-email", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(emailDetails)
          });
        }
      } catch (mailErr) {
        console.error("Failed sending stock issue notification email:", mailErr);
      }

      // Create and store in-app notification message
      try {
        const messageContent = `SUPPLY DISBURSEMENT ALERTS: Stock item "${issueStockItem.name}" (ID: ${issueStockItem.id}) has been issued to you.
Disbursed Quantity: ${issueQuantity} ${issueStockItem.unit}
Unit Price: $${issueStockItem.price.toFixed(2)}
Total Valuation: $${(issueQuantity * issueStockItem.price).toFixed(2)}
Related deployment area: "${relatedArea || "Not Specified"}"
Stock Level Before Issue: ${issueStockItem.quantity} ${issueStockItem.unit}
Authorized Operator: ${operator}
Timestamp: ${new Date(issueDate).toLocaleString()}

Please verify receipt of these supplies and click Acknowledge Receipt below.`;

        const messageRecord = {
          senderId: userProfile?.email || "system",
          senderName: operator,
          senderEmail: userProfile?.email || "system@kynrennetcore.corp",
          receiverId: receiverEmail,
          receiverEmail: receiverEmail,
          receiverName: issueTo,
          content: messageContent,
          timestamp: nowIso,
          isRead: false,
          isSystem: true,
          acknowledgementStatus: "pending",
          relatedStockIssueId: issueId,
          relatedStockIssueName: issueStockItem.name,
          quantity: Number(issueQuantity)
        };

        await addDoc(collection(db, "messages"), messageRecord);
      } catch (msgErr) {
        console.error("Failed to generate in-app notification message for recipient:", msgErr);
      }

      // Threshold check
      if (newQuantity <= issueStockItem.minLimit) {
        onAddLog({
          type: "active_session",
          severity: "warning",
          message: `Supply Shortage Warning: ${issueStockItem.name}`,
          details: `Post-disbursement safety level warning on item [${issueStockItem.id}]. Remaining stock: [${newQuantity} ${issueStockItem.unit}] is at or below threshold limit of [${issueStockItem.minLimit}].`
        });
      }

      setShowIssueModal(false);
      setIssueStockItem(null);
    } catch (err) {
      console.error("Error confirming stock issue:", err);
      setIssueError("Database transaction failed. Please retry.");
    } finally {
      setIssueSubmitting(false);
    }
  };

  const handleReturnIssue = async (issue: any) => {
    const confirmReturn = window.confirm(`Are you sure you want to return ${issue.quantity} ${issue.unit} of "${issue.stockName}" back to stock?`);
    if (!confirmReturn) return;

    const operator = userProfile?.name || userProfile?.email || "Unknown Operator";
    const originalStock = stocks.find(s => s.id === issue.stockId);

    try {
      if (originalStock) {
        const newQuantity = originalStock.quantity + issue.quantity;
        await setDoc(doc(db, "stocks", issue.stockId), {
          ...originalStock,
          quantity: newQuantity,
          updatedBy: operator,
          updatedAt: new Date().toISOString()
        });
        
        onAddLog({
          type: "active_session",
          severity: "info",
          message: `Disbursed Stock Returned: ${issue.stockName}`,
          details: `Reverted disbursement [${issue.id}]. Returned ${issue.quantity} ${issue.unit} of ${issue.stockName} [${issue.stockId}] back to general inventory. Available stock is now ${newQuantity}. Handled by operator: ${operator}`
        });
      } else {
        const recreatedStock: Stock = {
          id: issue.stockId,
          name: issue.stockName,
          category: issue.category || "Cables",
          quantity: issue.quantity,
          unit: issue.unit,
          minLimit: 5,
          location: "Returned Storage",
          price: issue.price || 0,
          updatedAt: new Date().toISOString(),
          addedBy: operator,
          addedAt: new Date().toISOString(),
          updatedBy: operator
        };
        await setDoc(doc(db, "stocks", issue.stockId), recreatedStock);
        
        onAddLog({
          type: "active_session",
          severity: "info",
          message: `Stock Recreated via Return: ${issue.stockName}`,
          details: `Recreated deleted stock item [${issue.stockId}] with returned quantity of ${issue.quantity} ${issue.unit}. Action by operator: ${operator}`
        });
      }

      await deleteDoc(doc(db, "stock_issues", issue.id));
    } catch (err) {
      console.error("Error returning stock issue:", err);
      alert("Failed to execute rollback. Please check database connectivity.");
    }
  };

  // Generate Cognitive AI Stock Assessment Report
  const handleGenerateAiReport = async () => {
    setIsGeneratingAiReport(true);
    setAiLogs([]);
    setAiReport(null);

    const logsList = [
      "🔄 Initializing inventory data extract...",
      "📦 Gathering catalog records and calculating asset valuation balances...",
      "🔬 Formatting stock data for Gemini optimization model...",
      "🧠 Contacting KynrenNetcore Cognitive Analytics cluster...",
      "🧬 Running replenishment forecasts and assessing consumption curves...",
      "📋 Mapping supplier chains & detecting operational dead-weight anomalies...",
      "✨ Optimization report rendering complete!"
    ];

    let logIdx = 0;
    const interval = setInterval(() => {
      if (logIdx < logsList.length) {
        setAiLogs(prev => [...prev, logsList[logIdx]]);
        logIdx++;
      } else {
        clearInterval(interval);
      }
    }, 350);

    try {
      const response = await fetch("/api/gemini/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "stock-report",
          assets: stocks
        })
      });

      if (!response.ok) {
        throw new Error("HTTP error on stock-report generation");
      }

      const data = await response.json();
      
      clearInterval(interval);
      setAiLogs(logsList);
      setAiReport(data);
      
      onAddLog({
        type: "diagnostic",
        severity: "info",
        message: "Cognitive Stock Audit Completed",
        details: `KynrenNetcore AI successfully optimized stock level forecasts. Health score resolved to ${data.inventoryHealthScore || 100}/100.`
      });
    } catch (error) {
      console.error("AI Stock report generation failed:", error);
      clearInterval(interval);
      setAiLogs(prev => [...prev, "❌ Diagnostic failure: Unable to establish server handshake."]);
    } finally {
      setIsGeneratingAiReport(false);
    }
  };

  // Categories list
  const categories = ["Cables", "Network Devices", "Peripherals", "Hardware Mounting", "Optics", "Storage", "Tools", "Power Units"];

  // Filter and search stocks
  const filteredStocks = stocks.filter(item => {
    const matchesSearch = item.name.toLowerCase().includes(searchQuery.toLowerCase()) || 
                          item.id.toLowerCase().includes(searchQuery.toLowerCase()) ||
                          item.location.toLowerCase().includes(searchQuery.toLowerCase());
    
    const matchesCategory = selectedCategory === "all" || item.category === selectedCategory;
    
    const isLow = item.quantity <= item.minLimit;
    const matchesStatus = selectedStatus === "all" || 
                          (selectedStatus === "low" && isLow) || 
                          (selectedStatus === "normal" && !isLow);

    return matchesSearch && matchesCategory && matchesStatus;
  });

  return (
    <div className="space-y-6">
      {/* HEADER SECTION */}
      <div className="bg-black/60 border border-white/5 rounded-2xl p-6 relative overflow-hidden backdrop-blur-md">
        <div className="absolute top-0 right-0 w-80 h-80 bg-indigo-500/5 rounded-full blur-3xl -z-10"></div>
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex items-center space-x-4">
            <div className="w-12 h-12 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center shrink-0">
              <Package className="h-6 w-6 text-indigo-400" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h1 className="text-lg font-bold text-white tracking-tight">IT Operations Stock Register</h1>
                <span className="bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 text-[9px] font-bold px-2 py-0.5 rounded font-mono uppercase tracking-widest">
                  Secure Stockpile
                </span>
              </div>
              <p className="text-xs text-slate-400 font-mono mt-1">
                Real-time tracking of mission-critical hardware inventories, fiber cables, and switch gear replacements.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => {
                resetForm();
                setShowFormModal(true);
              }}
              className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs px-4 py-2.5 rounded-xl transition flex items-center space-x-2 cursor-pointer border border-indigo-500/20 shadow-md shadow-indigo-600/10"
            >
              <Plus className="h-4 w-4" />
              <span>CATALOG NEW STOCK</span>
            </button>
          </div>
        </div>
      </div>

      {/* VIEW SUB-NAV SWITCHER */}
      <div className="flex border-b border-white/5 pb-1 gap-4 font-mono text-[11px] font-extrabold uppercase shrink-0">
        <button
          onClick={() => setActiveView("catalog")}
          className={`pb-2.5 px-1 relative transition-colors cursor-pointer ${
            activeView === "catalog" 
              ? "text-indigo-400 border-b-2 border-indigo-500 font-black" 
              : "text-slate-500 hover:text-slate-300"
          }`}
        >
          📦 Catalog Register ({stocks.length})
        </button>
        <button
          onClick={() => setActiveView("disbursements")}
          className={`pb-2.5 px-1 relative transition-colors cursor-pointer ${
            activeView === "disbursements" 
              ? "text-indigo-400 border-b-2 border-indigo-500 font-black" 
              : "text-slate-500 hover:text-slate-300"
          }`}
        >
          📤 Issued Out Register ({stockIssues.length})
        </button>
        <button
          onClick={() => setActiveView("reports")}
          className={`pb-2.5 px-1 relative transition-colors cursor-pointer ${
            activeView === "reports" 
              ? "text-indigo-400 border-b-2 border-indigo-500 font-black" 
              : "text-slate-500 hover:text-slate-300"
          }`}
        >
          📊 Reports & AI Forecasting
        </button>
      </div>

      {activeView === "catalog" && (
        <>
          {/* DYNAMIC LOW STOCK NOTIFICATION BAR */}
          {stats.lowStockCount > 0 && (
            <div className="bg-amber-500/10 border-2 border-amber-500/20 rounded-2xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 font-mono text-xs text-amber-300">
              <div className="flex items-start sm:items-center space-x-3">
                <div className="p-2 rounded-lg bg-amber-500/10 text-amber-400 shrink-0 border border-amber-500/20 animate-pulse">
                  <AlertTriangle className="h-5 w-5" />
                </div>
                <div>
                  <span className="font-extrabold uppercase tracking-widest block text-amber-400">Inventory Supply Alarms Active</span>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    There are currently <strong className="text-amber-300 font-bold">{stats.lowStockCount}</strong> critical item(s) below minimal limit levels. Immediate ordering is suggested.
                  </p>
                </div>
              </div>
              <div className="flex items-center space-x-2 shrink-0">
                <span className="text-[9px] bg-amber-500/15 border border-amber-500/25 px-2 py-1 rounded font-black text-amber-400 uppercase tracking-widest">
                  ALARM STATUS: CRITICAL
                </span>
              </div>
            </div>
          )}

      {/* 4-GRID QUICK STATS SHEET */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 font-mono">
        <div className="bg-black/40 border border-white/5 rounded-xl p-4 space-y-1.5 relative overflow-hidden">
          <div className="text-slate-500 text-[10px] uppercase font-bold tracking-tight">Total Catalog Items</div>
          <div className="text-2xl font-black text-white">{stats.totalItems}</div>
          <span className="text-[8.5px] text-slate-500 block">Unique part numbers</span>
          <ClipboardList className="absolute right-3.5 bottom-3.5 h-10 w-10 text-white/[0.01]" />
        </div>

        <div className="bg-black/40 border border-white/5 rounded-xl p-4 space-y-1.5 relative overflow-hidden">
          <div className="text-slate-500 text-[10px] uppercase font-bold tracking-tight">Total Physical Stockpile</div>
          <div className="text-2xl font-black text-white">{stats.totalQuantity}</div>
          <span className="text-[8.5px] text-slate-500 block">Individual pooled pieces</span>
          <Package className="absolute right-3.5 bottom-3.5 h-10 w-10 text-white/[0.01]" />
        </div>

        <div className="bg-black/40 border border-white/5 rounded-xl p-4 space-y-1.5 relative overflow-hidden">
          <div className="text-slate-500 text-[10px] uppercase font-bold tracking-tight">Low Stock Warnings</div>
          <div className={`text-2xl font-black ${stats.lowStockCount > 0 ? "text-amber-400 animate-pulse" : "text-emerald-400"}`}>
            {stats.lowStockCount}
          </div>
          <span className="text-[8.5px] text-slate-500 block">Items below safety limits</span>
          <TrendingDown className="absolute right-3.5 bottom-3.5 h-10 w-10 text-white/[0.01]" />
        </div>

        <div className="bg-black/40 border border-white/5 rounded-xl p-4 space-y-1.5 relative overflow-hidden">
          <div className="text-slate-500 text-[10px] uppercase font-bold tracking-tight">Inventory Capital Value</div>
          <div className="text-2xl font-black text-white">${stats.totalValue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
          <span className="text-[8.5px] text-slate-500 block">Current ledger valuation</span>
          <DollarSign className="absolute right-3.5 bottom-3.5 h-10 w-10 text-white/[0.01]" />
        </div>
      </div>

      {/* CONTROLS FILTERS SECTION */}
      <div className="bg-black/40 border border-white/5 rounded-2xl p-5 space-y-4 font-mono text-xs">
        <div className="flex flex-col md:flex-row gap-3">
          <div className="flex-1 relative">
            <Search className="absolute left-3.5 top-3.5 h-4 w-4 text-slate-500" />
            <input
              type="text"
              placeholder="Search stock catalog by item name, SKU code or shelf location..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-black/50 border border-white/5 focus:border-indigo-500 focus:outline-none rounded-xl pl-10 pr-4 py-3 text-slate-200 placeholder-slate-600"
            />
          </div>

          <div className="flex flex-wrap gap-2">
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="bg-black/50 border border-white/5 text-slate-300 px-3.5 py-3 rounded-xl focus:outline-none focus:border-indigo-500 cursor-pointer"
            >
              <option value="all">ALL CATEGORIES</option>
              {categories.map(cat => (
                <option key={cat} value={cat}>{cat.toUpperCase()}</option>
              ))}
            </select>

            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              className="bg-black/50 border border-white/5 text-slate-300 px-3.5 py-3 rounded-xl focus:outline-none focus:border-indigo-500 cursor-pointer"
            >
              <option value="all">ALL LEDGER STATUSES</option>
              <option value="low">LOW STOCK LEVEL ALARMS</option>
              <option value="normal">OPTIMAL / SECURE LEVELS</option>
            </select>
          </div>
        </div>
      </div>

      {/* CATALOG REGISTER TABLE */}
      <div className="bg-black/40 border border-white/5 rounded-2xl overflow-hidden font-mono text-xs">
        <div className="p-5 border-b border-white/5 flex items-center justify-between bg-black/20">
          <div className="flex items-center space-x-2">
            <ClipboardList className="h-4 w-4 text-indigo-400" />
            <span className="font-bold text-white uppercase tracking-wider">Catalog Inventory Records</span>
          </div>
          <span className="text-[10px] text-slate-500">
            Showing {filteredStocks.length} of {stocks.length} results
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-black/60 text-slate-500 font-bold border-b border-white/5 text-[9px] uppercase tracking-wider">
                <th className="p-4 pl-5">SKU ID</th>
                <th className="p-4">Item Details</th>
                <th className="p-4">Category</th>
                <th className="p-4">Shelf Location</th>
                <th className="p-4 text-center">In Stock</th>
                <th className="p-4 text-center">Safety Limit</th>
                <th className="p-4 text-right">Unit Cost</th>
                <th className="p-4 text-right">Total Cost</th>
                <th className="p-4 text-center">Status</th>
                <th className="p-4 pr-5 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {filteredStocks.map((item) => {
                const isLow = item.quantity <= item.minLimit;
                const statusColor = isLow 
                  ? "bg-rose-500/10 text-rose-400 border border-rose-500/20" 
                  : "bg-emerald-500/10 text-emerald-400 border border-emerald-500/10";

                const isSelected = selectedStockDetails?.id === item.id;

                return (
                  <tr 
                    key={item.id} 
                    className={`transition duration-150 group cursor-pointer ${
                      isSelected 
                        ? "bg-indigo-950/20 border-l-2 border-indigo-500/80 animate-row-pulse" 
                        : "hover:bg-white/[0.03] border-l-2 border-transparent"
                    }`}
                    onClick={() => setSelectedStockDetails(item)}
                    id={`stock-row-${item.id}`}
                  >
                    <td className="p-4 pl-5 font-bold text-indigo-400">
                      {item.id}
                    </td>
                    <td className="p-4">
                      <div>
                        <span className="font-bold text-white text-[13px] block group-hover:text-indigo-300 transition-colors">{item.name}</span>
                        <span className="text-[9px] text-slate-500 block mt-0.5">Updated: {new Date(item.updatedAt).toLocaleString()}</span>
                      </div>
                    </td>
                    <td className="p-4">
                      <span className="bg-white/5 px-2 py-0.5 rounded text-[10px] font-semibold text-slate-400 uppercase">
                        {item.category}
                      </span>
                    </td>
                    <td className="p-4">
                      <div className="flex items-center space-x-1.5 text-slate-300">
                        <MapPin className="h-3 w-3 text-slate-500 shrink-0" />
                        <span>{item.location}</span>
                      </div>
                    </td>
                    <td className="p-4 text-center font-extrabold text-[13px]">
                      <span className={isLow ? "text-rose-400 animate-pulse font-black" : "text-slate-100"}>
                        {item.quantity}
                      </span>
                      <span className="text-[10px] text-slate-500 font-normal ml-1">{item.unit}</span>
                    </td>
                    <td className="p-4 text-center text-slate-400">
                      {item.minLimit} <span className="text-[9px] text-slate-600">{item.unit}</span>
                    </td>
                    <td className="p-4 text-right font-semibold text-slate-300">
                      ${item.price.toFixed(2)}
                    </td>
                    <td className="p-4 text-right font-bold text-white">
                      ${(item.quantity * item.price).toFixed(2)}
                    </td>
                    <td className="p-4 text-center">
                      <span className={`px-2 py-1 rounded text-[9px] font-extrabold uppercase tracking-wider inline-block ${statusColor}`}>
                        {isLow ? "⚠️ LOW LEVEL" : "▲ OPTIMAL"}
                      </span>
                    </td>
                    <td className="p-4 pr-5">
                      <div className="flex items-center justify-center space-x-1.5">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleOpenIssueModal(item);
                          }}
                          className="p-1.5 bg-amber-500/10 border border-amber-500/15 hover:bg-amber-500 hover:text-white text-amber-400 rounded-lg transition hover:border-amber-500/30 cursor-pointer"
                          title="Issue stock out to user/department"
                          id={`btn-issue-${item.id}`}
                          disabled={item.quantity <= 0}
                        >
                          <Send className="h-3.5 w-3.5" />
                        </button>

                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleEditItem(item);
                          }}
                          className="p-1.5 bg-white/5 border border-white/5 hover:bg-indigo-600 hover:text-white text-indigo-400 rounded-lg transition hover:border-indigo-500/30 cursor-pointer"
                          title="Modify stock item details"
                          id={`btn-edit-${item.id}`}
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>

                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDispatchRestock(item);
                          }}
                          className="p-1.5 bg-indigo-600/10 border border-indigo-500/10 hover:bg-indigo-600 text-white rounded-lg transition cursor-pointer"
                          title="Trigger supply restock requisition"
                          id={`btn-restock-${item.id}`}
                        >
                          <Truck className="h-3.5 w-3.5 text-indigo-400 group-hover:text-white" />
                        </button>

                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setDeleteTarget({ id: item.id, name: item.name });
                          }}
                          className="p-1.5 bg-red-950/20 border border-red-500/10 hover:bg-red-600 hover:text-white text-red-400 rounded-lg transition cursor-pointer"
                          title="Erase stock catalog record"
                          id={`btn-delete-${item.id}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}

              {filteredStocks.length === 0 && (
                <tr>
                  <td colSpan={10} className="p-10 text-center text-slate-500 italic">
                    No matching stock items discovered in the ledger workspace database.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
        </>
      )}

      {activeView === "disbursements" && (
        <div className="space-y-6 animate-fade-in font-mono text-xs flex-1 min-h-0 flex flex-col">
          {/* DISBURSEMENT QUICK STATS */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 shrink-0">
            <div className="bg-black/40 border border-white/5 p-4 rounded-2xl flex flex-col justify-between h-24">
              <div className="flex justify-between items-start text-slate-500 text-[10px] uppercase font-extrabold">
                <span>Total Issued Items</span>
                <Package className="h-4 w-4 text-amber-500" />
              </div>
              <div>
                <span className="text-xl font-black text-white">
                  {stockIssues.reduce((sum, i) => sum + i.quantity, 0)}
                </span>
                <p className="text-[9px] text-slate-500 mt-0.5">Disbursed to personnel</p>
              </div>
            </div>

            <div className="bg-black/40 border border-white/5 p-4 rounded-2xl flex flex-col justify-between h-24">
              <div className="flex justify-between items-start text-slate-500 text-[10px] uppercase font-extrabold">
                <span>Disbursed Value</span>
                <DollarSign className="h-4 w-4 text-emerald-500" />
              </div>
              <div>
                <span className="text-xl font-black text-white">
                  ${stockIssues.reduce((sum, i) => sum + (i.quantity * (i.price || 0)), 0).toFixed(2)}
                </span>
                <p className="text-[9px] text-emerald-400 mt-0.5">Value out of warehouse</p>
              </div>
            </div>

            <div className="bg-black/40 border border-white/5 p-4 rounded-2xl flex flex-col justify-between h-24">
              <div className="flex justify-between items-start text-slate-500 text-[10px] uppercase font-extrabold">
                <span>Unique Recipients</span>
                <UserIcon className="h-4 w-4 text-indigo-500" />
              </div>
              <div>
                <span className="text-xl font-black text-white">
                  {new Set(stockIssues.map(i => i.issuedTo.toLowerCase())).size}
                </span>
                <p className="text-[9px] text-slate-500 mt-0.5">Active field engineers / staff</p>
              </div>
            </div>

            <div className="bg-black/40 border border-white/5 p-4 rounded-2xl flex flex-col justify-between h-24">
              <div className="flex justify-between items-start text-slate-500 text-[10px] uppercase font-extrabold">
                <span>Log Count</span>
                <ClipboardList className="h-4 w-4 text-cyan-500" />
              </div>
              <div>
                <span className="text-xl font-black text-white">
                  {stockIssues.length}
                </span>
                <p className="text-[9px] text-slate-500 mt-0.5">Total recorded events</p>
              </div>
            </div>
          </div>

          {/* DISBURSEMENT SEARCH BAR */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 bg-black/30 border border-white/5 p-4 rounded-2xl shrink-0">
            <div className="relative w-full sm:w-80">
              <span className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none">
                <Search className="h-4 w-4 text-slate-500" />
              </span>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search recipient, item name, ID..."
                className="w-full pl-9 pr-4 py-2 bg-black/60 border border-white/10 rounded-xl focus:border-indigo-500 focus:ring-0 text-[11px] text-slate-300 placeholder-slate-600 font-mono"
              />
            </div>
            <div className="text-[10px] text-slate-500 uppercase tracking-widest font-extrabold">
              Showing {stockIssues.length} Recorded Stock disbursements
            </div>
          </div>

          {/* TABLE CONTAINER */}
          <div className="bg-black/40 border border-white/5 rounded-2xl overflow-hidden flex-1 min-h-0 flex flex-col shadow-inner">
            <div className="overflow-auto flex-1">
              <table className="w-full text-left border-collapse">
                <thead className="bg-white/[0.02] border-b border-white/5 sticky top-0 z-10 text-[9px] uppercase tracking-wider text-indigo-400 font-black">
                  <tr>
                    <th className="p-4 pl-5">Issue ID</th>
                    <th className="p-4">Stock Item</th>
                    <th className="p-4">Issued To</th>
                    <th className="p-4 text-center">Quantity</th>
                    <th className="p-4 text-right">Value</th>
                    <th className="p-4">Issued By</th>
                    <th className="p-4">Timestamp (Custom)</th>
                    <th className="p-4">Notes</th>
                    <th className="p-4 pr-5 text-center">Rollback</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {stockIssues
                    .filter(i => {
                      const q = searchQuery.toLowerCase();
                      return (
                        i.id.toLowerCase().includes(q) ||
                        i.stockId.toLowerCase().includes(q) ||
                        i.stockName.toLowerCase().includes(q) ||
                        i.issuedTo.toLowerCase().includes(q) ||
                        (i.notes && i.notes.toLowerCase().includes(q))
                      );
                    })
                    .map((issue) => (
                      <tr 
                        key={issue.id} 
                        onClick={() => setSelectedIssueDetails(issue)}
                        className="hover:bg-white/[0.04] transition duration-100 cursor-pointer select-none"
                      >
                        <td className="p-4 pl-5 font-bold text-amber-500">{issue.id}</td>
                        <td className="p-4">
                          <div>
                            <span className="font-bold text-slate-200 block text-[12px]">{issue.stockName}</span>
                            <span className="text-[9px] text-slate-600 block mt-0.5">ID: {issue.stockId} // {issue.category}</span>
                          </div>
                        </td>
                        <td className="p-4">
                          <span className="text-white font-semibold text-[11px] bg-slate-800/40 px-2 py-0.5 rounded border border-white/5">
                            {issue.issuedTo}
                          </span>
                        </td>
                        <td className="p-4 text-center font-extrabold text-[12px] text-amber-400">
                          {issue.quantity} <span className="text-[10px] text-slate-500 font-normal">{issue.unit}</span>
                        </td>
                        <td className="p-4 text-right text-slate-300 font-bold">
                          ${(issue.quantity * (issue.price || 0)).toFixed(2)}
                          <span className="block text-[8px] text-slate-600 font-normal">at ${issue.price?.toFixed(2)}/u</span>
                        </td>
                        <td className="p-4 text-slate-400 font-medium">{issue.issuedBy}</td>
                        <td className="p-4 text-slate-400">
                          <div className="flex items-center space-x-1.5">
                            <Calendar className="h-3.5 w-3.5 text-indigo-500 shrink-0" />
                            <span>{new Date(issue.issuedAt).toLocaleString()}</span>
                          </div>
                        </td>
                        <td className="p-4 max-w-[200px] truncate text-slate-500 font-normal italic" title={issue.notes}>
                          {issue.notes || "—"}
                        </td>
                        <td className="p-4 pr-5">
                          <div className="flex items-center justify-center">
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                handleReturnIssue(issue);
                              }}
                              className="p-1.5 bg-rose-500/10 border border-rose-500/20 hover:bg-rose-600 hover:text-white text-rose-400 rounded-lg transition cursor-pointer"
                              title="Rollback disbursement & return stock to warehouse"
                              id={`btn-return-${issue.id}`}
                            >
                              <History className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  {stockIssues.length === 0 && (
                    <tr>
                      <td colSpan={9} className="p-10 text-center text-slate-500 italic">
                        No stock disbursements have been authorized yet. Use the "Send" icon in the Catalog Register to issue items out.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {activeView === "reports" && (
        <div className="space-y-6 animate-fade-in font-mono text-xs">
          
          {/* KPI OVERVIEW GRID */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-black/40 border border-white/5 p-5 rounded-2xl relative overflow-hidden flex flex-col justify-between h-28">
              <div className="flex justify-between items-start text-slate-500">
                <span className="font-extrabold text-[10px] uppercase tracking-wider">Total Capitalized Assets</span>
                <DollarSign className="h-4 w-4 text-emerald-400" />
              </div>
              <div>
                <span className="text-2xl font-black text-white">${stats.totalValue.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})}</span>
                <div className="flex items-center space-x-1.5 text-[9px] text-emerald-400 mt-1">
                  <ArrowUpRight className="h-3 w-3" />
                  <span>100% Fully Audited</span>
                </div>
              </div>
            </div>

            <div className="bg-black/40 border border-white/5 p-5 rounded-2xl relative overflow-hidden flex flex-col justify-between h-28">
              <div className="flex justify-between items-start text-slate-500">
                <span className="font-extrabold text-[10px] uppercase tracking-wider">SKU Catalog Diversity</span>
                <Package className="h-4 w-4 text-indigo-400" />
              </div>
              <div>
                <span className="text-2xl font-black text-white">{stats.totalItems} Varieties</span>
                <div className="flex items-center space-x-1.5 text-[9px] text-slate-400 mt-1">
                  <Activity className="h-3 w-3 text-indigo-400" />
                  <span>Across {categories.length} Core Categories</span>
                </div>
              </div>
            </div>

            <div className="bg-black/40 border border-white/5 p-5 rounded-2xl relative overflow-hidden flex flex-col justify-between h-28">
              <div className="flex justify-between items-start text-slate-500">
                <span className="font-extrabold text-[10px] uppercase tracking-wider">Active Depletion Alarms</span>
                <AlertTriangle className="h-4 w-4 text-rose-400" />
              </div>
              <div>
                <span className={`text-2xl font-black ${stats.lowStockCount > 0 ? "text-rose-400 animate-pulse" : "text-emerald-400"}`}>
                  {stats.lowStockCount} SKUs Low
                </span>
                <div className="flex items-center space-x-1.5 text-[9px] text-slate-400 mt-1">
                  <TrendingDown className="h-3 w-3 text-rose-400" />
                  <span>Requires restock attention</span>
                </div>
              </div>
            </div>

            <div className="bg-black/40 border border-white/5 p-5 rounded-2xl relative overflow-hidden flex flex-col justify-between h-28">
              <div className="flex justify-between items-start text-slate-500">
                <span className="font-extrabold text-[10px] uppercase tracking-wider">Mean Unit SKU Price</span>
                <DollarSign className="h-4 w-4 text-slate-400" />
              </div>
              <div>
                <span className="text-2xl font-black text-white">
                  ${stocks.length > 0 ? (stocks.reduce((sum, s) => sum + s.price, 0) / stocks.length).toFixed(2) : "0.00"}
                </span>
                <div className="flex items-center space-x-1.5 text-[9px] text-slate-400 mt-1">
                  <Info className="h-3 w-3 text-slate-500" />
                  <span>Average across item types</span>
                </div>
              </div>
            </div>
          </div>

          {/* RECHARTS CHART & CRITICAL LIST */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            
            {/* Chart Card */}
            <div className="bg-black/40 border border-white/5 p-6 rounded-2xl lg:col-span-7 flex flex-col">
              <div className="flex items-center justify-between mb-6">
                <div className="flex items-center space-x-2">
                  <Activity className="h-4 w-4 text-indigo-400" />
                  <span className="font-bold text-white uppercase tracking-wider">Category Capital Valuation & Volume</span>
                </div>
              </div>
              
              <div className="h-64 w-full">
                {(() => {
                  const chartData = categories.map(cat => {
                    const itemsInCat = stocks.filter(s => s.category === cat);
                    const totalQty = itemsInCat.reduce((sum, s) => sum + s.quantity, 0);
                    const totalVal = itemsInCat.reduce((sum, s) => sum + (s.quantity * s.price), 0);
                    return {
                      name: cat,
                      "Quantity": totalQty,
                      "Valuation ($)": Math.round(totalVal)
                    };
                  }).filter(data => data.Quantity > 0 || data["Valuation ($)"] > 0);

                  if (chartData.length > 0) {
                    return (
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 5 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#222" vertical={false} />
                          <XAxis dataKey="name" stroke="#64748b" fontSize={9} tickLine={false} />
                          <YAxis stroke="#64748b" fontSize={9} tickLine={false} />
                          <Tooltip 
                            contentStyle={{ backgroundColor: "#09090b", borderColor: "#333", borderRadius: "12px", fontFamily: "monospace" }}
                            itemStyle={{ color: "#a5b4fc" }}
                          />
                          <Legend wrapperStyle={{ fontSize: 9 }} />
                          <Bar dataKey="Valuation ($)" fill="#6366f1" radius={[4, 4, 0, 0]} />
                          <Bar dataKey="Quantity" fill="#10b981" radius={[4, 4, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    );
                  }
                  return (
                    <div className="h-full flex items-center justify-center text-slate-500 italic">
                      Incomplete stock data to render charts. Add item details first.
                    </div>
                  );
                })()}
              </div>
            </div>

            {/* Critical Replenishment Board */}
            <div className="bg-black/40 border border-white/5 rounded-2xl lg:col-span-5 flex flex-col overflow-hidden">
              <div className="p-5 border-b border-white/5 bg-black/20 flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <AlertTriangle className="h-4 w-4 text-amber-400" />
                  <span className="font-bold text-white uppercase tracking-wider">Supply Deficit Pipeline ({stats.lowStockCount})</span>
                </div>
              </div>

              <div className="p-4 flex-1 overflow-y-auto max-h-[260px] divide-y divide-white/5">
                {stocks.filter(s => s.quantity <= s.minLimit).map((item) => (
                  <div key={item.id} className="py-3 flex items-center justify-between group">
                    <div className="space-y-1">
                      <span className="font-bold text-white text-[12px] block">{item.name}</span>
                      <div className="flex items-center space-x-2 text-[9px] text-slate-500">
                        <span className="text-indigo-400 font-bold">{item.id}</span>
                        <span>•</span>
                        <span>Qty: <strong className="text-rose-400">{item.quantity}</strong> / {item.minLimit} {item.unit}</span>
                        <span>•</span>
                        <span>Value: ${(item.quantity * item.price).toFixed(2)}</span>
                      </div>
                    </div>

                    <button
                      onClick={() => handleDispatchRestock(item)}
                      className="p-2 bg-indigo-600/10 hover:bg-indigo-600 text-indigo-400 hover:text-white rounded-lg transition border border-indigo-500/15 cursor-pointer flex items-center space-x-1 font-bold text-[9px]"
                    >
                      <Truck className="h-3 w-3" />
                      <span>RESTOCK</span>
                    </button>
                  </div>
                ))}

                {stats.lowStockCount === 0 && (
                  <div className="h-full flex flex-col items-center justify-center text-center p-8 space-y-2 text-slate-500 italic">
                    <CheckCircle className="h-8 w-8 text-emerald-400 shrink-0" />
                    <span className="font-bold text-slate-300">All stock levels optimal!</span>
                    <span>No deficits identified.</span>
                  </div>
                )}
              </div>
            </div>

          </div>

          {/* COGNITIVE AI OPERATIONS HUB */}
          <div className="bg-gradient-to-r from-indigo-950/20 to-purple-950/20 border border-indigo-500/20 rounded-2xl p-6 relative overflow-hidden">
            <div className="absolute top-0 right-0 w-96 h-96 bg-indigo-500/5 rounded-full blur-3xl -z-10"></div>
            
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 pb-6 border-b border-white/5">
              <div className="space-y-1">
                <div className="flex items-center space-x-2">
                  <Sparkles className="h-4 w-4 text-indigo-400 animate-pulse" />
                  <span className="font-extrabold text-sm text-white uppercase tracking-wider">KynrenNetcore AI Supply Chain Intelligence</span>
                </div>
                <p className="text-slate-400 text-xs">
                  Utilize server-side Gemini 3.5 Flash cognitive networks to compile multi-factor audits, demand trends, and cost optimization.
                </p>
              </div>

              <button
                onClick={handleGenerateAiReport}
                disabled={isGeneratingAiReport || stocks.length === 0}
                className="bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white font-bold py-3 px-6 rounded-xl transition cursor-pointer flex items-center justify-center space-x-2.5 shadow-lg shadow-indigo-600/10 select-none border border-indigo-500/20 self-start lg:self-center font-mono uppercase tracking-wider"
              >
                <Sparkles className="h-4 w-4 text-amber-300 animate-spin" />
                <span>{isGeneratingAiReport ? "COGNITIVE SYSTEM PARSING..." : "GENERATE SMART COGNITIVE REPORT"}</span>
              </button>
            </div>

            {/* AI Loader Panel */}
            {isGeneratingAiReport && (
              <div className="mt-6 bg-black/60 border border-indigo-500/10 rounded-xl p-5 space-y-3 font-mono text-[10px] text-indigo-400">
                <div className="flex items-center space-x-3 text-[11px] font-bold text-slate-100">
                  <Activity className="h-3.5 w-3.5 text-indigo-400 animate-pulse shrink-0" />
                  <span>Establishing Neural Cognitive Telemetry Link...</span>
                </div>
                <div className="space-y-1.5 pl-6 border-l border-indigo-500/20">
                  {aiLogs.map((log, index) => (
                    <p key={index} className="animate-fade-in">{log}</p>
                  ))}
                </div>
                <div className="h-1 bg-indigo-950 rounded-full overflow-hidden w-48 mt-2">
                  <div className="h-full bg-indigo-500 animate-loading-bar rounded-full"></div>
                </div>
              </div>
            )}

            {/* Compiled AI Report Results */}
            {aiReport && !isGeneratingAiReport && (
              <div className="mt-6 space-y-6 animate-fade-in text-xs">
                
                {/* Executive Summary Row */}
                <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                  
                  {/* Health Score Panel */}
                  <div className="bg-black/50 border border-white/5 p-5 rounded-xl md:col-span-3 flex flex-col items-center justify-center text-center space-y-3">
                    <span className="font-bold text-[9px] text-slate-500 uppercase tracking-widest">STOCKPILE HEALTH INDEX</span>
                    <div className="relative flex items-center justify-center h-24 w-24">
                      <svg className="absolute transform -rotate-90 h-full w-full">
                        <circle cx="48" cy="48" r="40" stroke="#1e1b4b" strokeWidth="8" fill="transparent" />
                        <circle cx="48" cy="48" r="40" stroke="#6366f1" strokeWidth="8" fill="transparent" 
                          strokeDasharray={`${2 * Math.PI * 40}`}
                          strokeDashoffset={`${2 * Math.PI * 40 * (1 - (aiReport.inventoryHealthScore || 85) / 100)}`}
                          className="transition-all duration-1000"
                        />
                      </svg>
                      <span className="text-2xl font-black text-white">{aiReport.inventoryHealthScore || 85}%</span>
                    </div>
                    <span className="text-[10px] text-slate-400 font-bold uppercase">SUPPLY SECURITY SCORE</span>
                  </div>

                  {/* Audit Executive Summary text */}
                  <div className="bg-black/50 border border-white/5 p-5 rounded-xl md:col-span-9 flex flex-col justify-between">
                    <div className="space-y-2">
                      <div className="flex items-center space-x-1.5 text-[9px] font-black text-indigo-400 uppercase tracking-wider">
                        <FileText className="h-3 w-3" />
                        <span>Executive Smart Assessment Summary</span>
                      </div>
                      <p className="text-slate-200 leading-relaxed text-[12px]">
                        {aiReport.summary}
                      </p>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 pt-4 border-t border-white/5 mt-4 text-[11px]">
                      <div>
                        <span className="text-slate-500 block text-[9px] font-bold">VALUATION AUDIT</span>
                        <strong className="text-white">${aiReport.valuationAudit?.totalValue?.toLocaleString() || stats.totalValue.toLocaleString()}</strong>
                      </div>
                      <div>
                        <span className="text-slate-500 block text-[9px] font-bold">AVG SKU PRICE</span>
                        <strong className="text-white">${aiReport.valuationAudit?.averageUnitPrice?.toFixed(2) || "0.00"}</strong>
                      </div>
                      <div>
                        <span className="text-slate-500 block text-[9px] font-bold">HIGHEST VALUE TYPE</span>
                        <strong className="text-white text-indigo-400 uppercase truncate block">{aiReport.valuationAudit?.highestValueCategory || "N/A"}</strong>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Capital Efficiency and Procurement Forecast */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="bg-black/50 border border-white/5 p-5 rounded-xl space-y-2">
                    <span className="text-indigo-400 font-bold text-[10px] uppercase block">Capital Efficiency Critique</span>
                    <p className="text-slate-300 leading-relaxed">
                      {aiReport.valuationAudit?.capitalDistributionCritique}
                    </p>
                  </div>

                  <div className="bg-black/50 border border-white/5 p-5 rounded-xl space-y-2">
                    <div className="flex justify-between items-center">
                      <span className="text-indigo-400 font-bold text-[10px] uppercase block">Demand & Burn Rate Forecast</span>
                      <span className={`px-2 py-0.5 rounded text-[8.5px] font-black uppercase ${
                        aiReport.procurementForecast?.trend === "CRITICAL_REPLENISH" || aiReport.procurementForecast?.trend === "SHORTAGE_RISK"
                          ? "bg-rose-500/10 text-rose-400 border border-rose-500/15"
                          : "bg-emerald-500/10 text-emerald-400 border border-emerald-500/15"
                      }`}>
                        Trend: {aiReport.procurementForecast?.trend || "STABLE"}
                      </span>
                    </div>
                    <p className="text-slate-300 leading-relaxed">
                      {aiReport.procurementForecast?.analysis}
                    </p>
                  </div>
                </div>

                {/* AI REORDER PROPOSALS BOARD */}
                <div className="bg-black/50 border border-white/5 rounded-xl overflow-hidden">
                  <div className="p-4 border-b border-white/5 bg-black/30 flex justify-between items-center">
                    <span className="font-bold text-white uppercase tracking-wider">AI Procurement & Replenishment Reorder Suggestions</span>
                    <span className="text-[10px] text-slate-500">Suggested total cost: ${(aiReport.reorderRecommendations || []).reduce((sum: number, r: any) => sum + (r.estimatedCost || 0), 0).toLocaleString()} USD</span>
                  </div>
                  
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse font-mono text-xs">
                      <thead>
                        <tr className="bg-black/50 text-slate-500 font-bold border-b border-white/5 text-[9px] uppercase tracking-wider">
                          <th className="p-3 pl-4">Target SKU ID</th>
                          <th className="p-3">Item Name</th>
                          <th className="p-3 text-center">Safety / Current</th>
                          <th className="p-3 text-center">Order Qty</th>
                          <th className="p-3 text-right">Est Cost</th>
                          <th className="p-3 text-center">Priority</th>
                          <th className="p-3 pr-4 text-center">AI Webhook</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/5">
                        {(aiReport.reorderRecommendations || []).map((rec: any, idx: number) => {
                          const isDispatched = reorderedItemsMap[rec.id];
                          return (
                            <tr key={idx} className="hover:bg-white/[0.02]">
                              <td className="p-3 pl-4 font-bold text-indigo-400">{rec.id}</td>
                              <td className="p-3">
                                <div>
                                  <span className="font-bold text-white block">{rec.name}</span>
                                  <span className="text-[9px] text-slate-500 block mt-0.5">{rec.reasoning}</span>
                                </div>
                              </td>
                              <td className="p-3 text-center text-slate-300">{rec.minLimit} / <strong className="text-rose-400">{rec.currentQty}</strong></td>
                              <td className="p-3 text-center font-bold text-emerald-400">+{rec.recommendedQty}</td>
                              <td className="p-3 text-right font-semibold text-slate-200">${rec.estimatedCost?.toFixed(2)}</td>
                              <td className="p-3 text-center">
                                <span className={`px-2 py-0.5 rounded text-[8px] font-black uppercase tracking-wider ${
                                  rec.urgency === "critical"
                                    ? "bg-rose-500/15 text-rose-400 border border-rose-500/20"
                                    : rec.urgency === "high"
                                      ? "bg-amber-500/15 text-amber-400 border border-amber-500/20"
                                      : "bg-indigo-500/15 text-indigo-400 border border-indigo-500/20"
                                }`}>
                                  {rec.urgency}
                                </span>
                              </td>
                              <td className="p-3 pr-4 text-center">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setReorderedItemsMap(prev => ({ ...prev, [rec.id]: true }));
                                    onAddLog({
                                      type: "active_session",
                                      severity: "info",
                                      message: `Smart Restock Initiated: ${rec.name}`,
                                      details: `AI recommendation approved. Transmitted automated webhook procurement envelope for ${rec.recommendedQty} units. Est cost: $${rec.estimatedCost?.toFixed(2)}.`
                                    });
                                    alert(`Procurement Restock order dispatched successfully for ${rec.recommendedQty} units of ${rec.name}.`);
                                  }}
                                  disabled={isDispatched}
                                  className={`px-2.5 py-1 rounded transition text-[9px] font-bold uppercase tracking-wider border cursor-pointer ${
                                    isDispatched
                                      ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
                                      : "bg-indigo-600 hover:bg-indigo-700 text-white border-indigo-500/20"
                                  }`}
                                >
                                  {isDispatched ? "✓ DISPATCHED" : "APPROVE RESTOCK"}
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                        {(aiReport.reorderRecommendations || []).length === 0 && (
                          <tr>
                            <td colSpan={7} className="p-4 text-center text-slate-500 italic">No replenishment reorders recommended at this time.</td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Cost-Saving Anomalies & Leaks */}
                <div className="space-y-3">
                  <span className="font-bold text-white text-[11px] uppercase block tracking-wider">AI Capital Leaks & Anomalies Identified</span>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {(aiReport.costSavingAnomalies || []).map((anomaly: any, index: number) => (
                      <div key={index} className="bg-amber-500/5 border border-amber-500/10 p-5 rounded-xl space-y-2">
                        <div className="flex justify-between items-center">
                          <span className="font-extrabold text-[12px] text-amber-400 block">{anomaly.title}</span>
                          <span className="text-[8px] bg-amber-500/10 text-amber-300 px-1.5 py-0.5 rounded font-black border border-amber-500/20">
                            {anomaly.severity?.toUpperCase()}
                          </span>
                        </div>
                        <p className="text-slate-300 leading-relaxed">{anomaly.description}</p>
                        <div className="bg-black/30 p-2.5 rounded border border-white/5 text-[10px] text-slate-400 mt-2">
                          <strong className="text-amber-400 font-bold block mb-0.5">Remediation Protocol:</strong>
                          {anomaly.remediation}
                        </div>
                      </div>
                    ))}
                    {(aiReport.costSavingAnomalies || []).length === 0 && (
                      <p className="p-4 bg-black/20 text-center rounded-xl text-slate-500 italic col-span-2">No anomalies detected by Gemini in inventory registers.</p>
                    )}
                  </div>
                </div>

                {/* Long-Term Optimization Plan */}
                <div className="bg-black/50 border border-white/5 p-5 rounded-xl space-y-3">
                  <div className="flex items-center space-x-2 text-indigo-400">
                    <FileText className="h-4 w-4" />
                    <span className="font-bold text-[11px] uppercase tracking-wider">Long-Term Strategic Inventory Optimization Plan</span>
                  </div>
                  <div className="text-slate-300 leading-relaxed text-[11.5px] whitespace-pre-line border-t border-white/5 pt-3 space-y-2 font-sans">
                    {aiReport.longTermOptimizationPlan}
                  </div>
                </div>

                {/* Report Controls */}
                <div className="flex justify-end space-x-2 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      const jsonString = `data:text/json;charset=utf-8,${encodeURIComponent(JSON.stringify(aiReport, null, 2))}`;
                      const downloadAnchor = document.createElement("a");
                      downloadAnchor.setAttribute("href", jsonString);
                      downloadAnchor.setAttribute("download", `kynren_inventory_report_${Date.now()}.json`);
                      document.body.appendChild(downloadAnchor);
                      downloadAnchor.click();
                      downloadAnchor.remove();
                    }}
                    className="bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 font-bold px-4 py-2.5 rounded-xl transition cursor-pointer flex items-center space-x-1.5 uppercase"
                  >
                    <Download className="h-4 w-4" />
                    <span>EXPORT RAW REPORT (JSON)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const printContent = `
========================================================================
KYNRENNETCORE COGNITIVE STOCK AUDIT REPORT
========================================================================
Generated on: ${new Date().toLocaleString()}
Valuation Audit total: $${aiReport.valuationAudit?.totalValue?.toLocaleString() || stats.totalValue.toLocaleString()} USD
Health Score resolved to: ${aiReport.inventoryHealthScore || 85}%

Summary Assessment:
${aiReport.summary}

Capital Efficiency:
${aiReport.valuationAudit?.capitalDistributionCritique}

Demand Forecast:
${aiReport.procurementForecast?.analysis}

Reorder Recommendations:
${(aiReport.reorderRecommendations || []).map((r: any) => `- SKU: ${r.id} | ${r.name} (${r.category}) | Current: ${r.currentQty} (Min: ${r.minLimit}) | Suggested Order: +${r.recommendedQty} (Est cost: $${r.estimatedCost})`).join("\n")}

Strategic Long-Term Optimization Protocol:
${aiReport.longTermOptimizationPlan}
========================================================================
                      `;
                      const link = document.createElement("a");
                      const file = new Blob([printContent], { type: "text/plain" });
                      link.href = URL.createObjectURL(file);
                      link.download = `cognitive_inventory_audit_report_${Date.now()}.txt`;
                      link.click();
                      URL.revokeObjectURL(link.href);
                    }}
                    className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold px-5 py-2.5 rounded-xl transition cursor-pointer flex items-center space-x-1.5 uppercase"
                  >
                    <FileText className="h-4 w-4" />
                    <span>DOWNLOAD TEXT FILE (.TXT)</span>
                  </button>
                </div>

              </div>
            )}
          </div>

        </div>
      )}

      {/* FORM MODAL (ADD / EDIT) */}
      {showFormModal && (
        <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50 p-4 font-mono select-none backdrop-blur-sm animate-fade-in">
          <div className="w-full max-w-lg bg-[#0a0a0c] border border-white/10 rounded-2xl overflow-hidden shadow-2xl relative">
            
            <div className="bg-indigo-600/10 border-b border-white/10 px-5 py-4 flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <Package className="h-4 w-4 text-indigo-400" />
                <span className="text-xs font-bold text-white uppercase tracking-wider">
                  {isEditing ? "Modify Stockpile Record" : "Catalog New Stock Record"}
                </span>
              </div>
              <span className="text-[8.5px] bg-indigo-500/20 text-indigo-400 border border-indigo-500/30 px-1.5 py-0.5 rounded font-bold uppercase tracking-widest font-mono">
                {isEditing ? "UPDATE" : "CREATE"}
              </span>
            </div>

            <form onSubmit={handleSubmitForm} className="p-6 space-y-4 text-xs">
              <div className="space-y-1.5">
                <label className="text-[10px] text-slate-400 uppercase font-bold block">Stock Name / Designation</label>
                <input
                  type="text"
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="e.g. Cisco Gigabit Switch 24-Port v2"
                  className="w-full bg-black/60 border border-white/10 rounded-xl px-3.5 py-2.5 text-white placeholder-slate-600 focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-[10px] text-slate-400 uppercase font-bold block">Category</label>
                  <select
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value)}
                    className="w-full bg-black/60 border border-white/10 rounded-xl px-3 py-2.5 text-slate-300 focus:outline-none focus:border-indigo-500 cursor-pointer"
                  >
                    {categories.map(cat => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[10px] text-slate-400 uppercase font-bold block">Shelf Location</label>
                  <input
                    type="text"
                    required
                    value={formLocation}
                    onChange={(e) => setFormLocation(e.target.value)}
                    placeholder="e.g. Shelf B-Floor 2"
                    className="w-full bg-black/60 border border-white/10 rounded-xl px-3.5 py-2.5 text-white placeholder-slate-600 focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-1.5">
                  <label className="text-[10px] text-slate-400 uppercase font-bold block">Stock Level Qty</label>
                  <input
                    type="number"
                    required
                    min={0}
                    value={formQuantity}
                    onChange={(e) => setFormQuantity(Number(e.target.value))}
                    className="w-full bg-black/60 border border-white/10 rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:border-indigo-500"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[10px] text-slate-400 uppercase font-bold block">Unit Type</label>
                  <input
                    type="text"
                    required
                    value={formUnit}
                    onChange={(e) => setFormUnit(e.target.value)}
                    placeholder="e.g. units, spools, sp"
                    className="w-full bg-black/60 border border-white/10 rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:border-indigo-500"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[10px] text-slate-400 uppercase font-bold block">Min Safe Threshold</label>
                  <input
                    type="number"
                    required
                    min={0}
                    value={formMinLimit}
                    onChange={(e) => setFormMinLimit(Number(e.target.value))}
                    className="w-full bg-black/60 border border-white/10 rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-[10px] text-slate-400 uppercase font-bold block">Unit Price (USD)</label>
                <div className="relative">
                  <span className="absolute left-3 top-2.5 text-slate-500 font-bold">$</span>
                  <input
                    type="number"
                    step="0.01"
                    min={0}
                    required
                    value={formPrice}
                    onChange={(e) => setFormPrice(Number(e.target.value))}
                    className="w-full bg-black/60 border border-white/10 rounded-xl pl-7 pr-3.5 py-2.5 text-white focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              <div className="flex justify-end space-x-2 pt-4 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => setShowFormModal(false)}
                  className="bg-white/5 hover:bg-white/10 text-slate-300 font-bold px-4 py-2.5 rounded-xl transition cursor-pointer"
                >
                  CANCEL
                </button>
                <button
                  type="submit"
                  className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold px-5 py-2.5 rounded-xl transition cursor-pointer border border-indigo-500/20"
                >
                  {isEditing ? "SAVE LEDGER RECORD" : "COMMENCE STOCK ENTRY"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CUSTOM DELETE CONFIRMATION POPUP */}
      {deleteTarget && (
        <div className="fixed inset-0 bg-black/85 flex items-center justify-center z-50 p-4 font-mono select-none backdrop-blur-sm animate-fade-in">
          <div className="w-full max-w-md bg-[#0d0202] border border-red-500/20 rounded-2xl overflow-hidden shadow-2xl relative">
            <div className="bg-red-500/10 border-b border-red-500/20 px-5 py-4 flex items-center space-x-2.5">
              <AlertTriangle className="h-5 w-5 text-red-500 animate-pulse" />
              <span className="text-xs font-bold text-red-400 uppercase tracking-widest">
                CRITICAL: DESTRUCTIVE ACTION
              </span>
            </div>
            
            <div className="p-6 space-y-4 text-xs">
              <p className="text-slate-300 leading-relaxed">
                You are about to permanently erase the following stockpile record from the secure database:
              </p>
              
              <div className="bg-red-500/5 border border-red-500/10 p-3.5 rounded-xl space-y-1">
                <span className="text-[8.5px] text-red-400 uppercase font-bold block">Target Item Designation</span>
                <span className="text-white text-[13px] font-black block">{deleteTarget.name}</span>
                <span className="text-[9px] text-slate-500 font-bold block">SKU ID Code: {deleteTarget.id}</span>
              </div>

              <div className="text-[10px] text-red-400/70 italic flex items-center space-x-1.5 bg-red-500/5 p-2 rounded-lg border border-red-500/5">
                <span>⚠️</span>
                <span>Warning: This database deletion is immediate and irreversible.</span>
              </div>

              <div className="flex justify-end space-x-2 pt-2">
                <button
                  type="button"
                  onClick={() => setDeleteTarget(null)}
                  className="bg-white/5 hover:bg-white/10 text-slate-300 font-bold px-4 py-2.5 rounded-xl transition cursor-pointer text-[10px] uppercase"
                >
                  CANCEL
                </button>
                <button
                  type="button"
                  onClick={handleConfirmDelete}
                  className="bg-red-600 hover:bg-red-700 text-white font-bold px-4 py-2.5 rounded-xl transition cursor-pointer text-[10px] uppercase border border-red-500/20"
                >
                  CONFIRM ERASURE
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* STOCK ITEM DETAILS & AUDIT HISTORIC LEDGER MODAL */}
      {selectedStockDetails && (
        <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-40 p-4 font-mono select-none backdrop-blur-sm animate-fade-in">
          <div className="w-full max-w-2xl bg-[#0a0a0c] border border-white/10 rounded-2xl overflow-hidden shadow-2xl relative">
            
            {/* Header */}
            <div className="bg-indigo-600/10 border-b border-white/10 px-6 py-5 flex items-center justify-between">
              <div className="flex items-center space-x-3">
                <div className="p-2 bg-indigo-500/10 rounded-xl border border-indigo-500/20">
                  <Package className="h-5 w-5 text-indigo-400" />
                </div>
                <div>
                  <span className="text-[10px] text-indigo-400 font-black tracking-widest block">STOCK AUDIT & LEDGER</span>
                  <span className="text-white font-bold text-sm tracking-tight">{selectedStockDetails.name}</span>
                </div>
              </div>
              <button
                onClick={() => setSelectedStockDetails(null)}
                className="p-1.5 hover:bg-white/10 text-slate-400 hover:text-white rounded-lg transition cursor-pointer"
                title="Close Audit Panel"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Content Body */}
            <div className="p-6 space-y-6 text-xs max-h-[80vh] overflow-y-auto">
              
              {/* Quick Status Bar */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <div className="bg-white/[0.01] border border-white/5 p-3 rounded-xl space-y-1">
                  <span className="text-[8px] text-slate-500 uppercase font-bold block">Ledger ID Code</span>
                  <span className="text-indigo-300 font-extrabold text-[12px] block">{selectedStockDetails.id}</span>
                </div>
                <div className="bg-white/[0.01] border border-white/5 p-3 rounded-xl space-y-1">
                  <span className="text-[8px] text-slate-500 uppercase font-bold block">Shelf Location</span>
                  <span className="text-slate-200 font-bold text-[12px] block truncate">{selectedStockDetails.location}</span>
                </div>
                <div className="bg-white/[0.01] border border-white/5 p-3 rounded-xl space-y-1">
                  <span className="text-[8px] text-slate-500 uppercase font-bold block">Unit Cost (USD)</span>
                  <span className="text-white font-bold text-[12px] block">${selectedStockDetails.price.toFixed(2)}</span>
                </div>
                <div className="bg-white/[0.01] border border-white/5 p-3 rounded-xl space-y-1">
                  <span className="text-[8px] text-slate-500 uppercase font-bold block">Total Asset Value</span>
                  <span className="text-emerald-400 font-extrabold text-[12px] block">
                    ${(selectedStockDetails.quantity * selectedStockDetails.price).toFixed(2)}
                  </span>
                </div>
              </div>

              {/* Quantity Stock Level Adjuster */}
              <div className="bg-black/40 border border-white/5 p-4 rounded-xl space-y-3">
                <div className="flex items-center justify-between">
                  <div className="space-y-0.5">
                    <span className="font-bold text-white text-[11px] block uppercase tracking-wider">Dynamic Inventory Level Adjuster</span>
                    <span className="text-[9px] text-slate-500 block">Modify physical count with audit footprint logging.</span>
                  </div>
                  <span className={`px-2 py-0.5 rounded text-[8.5px] font-extrabold uppercase ${
                    selectedStockDetails.quantity <= selectedStockDetails.minLimit
                      ? "bg-rose-500/10 text-rose-400 border border-rose-500/15 animate-pulse"
                      : "bg-emerald-500/10 text-emerald-400 border border-emerald-500/15"
                  }`}>
                    {selectedStockDetails.quantity <= selectedStockDetails.minLimit ? "⚠️ Level Warning" : "▲ Optimal State"}
                  </span>
                </div>

                <div className="flex flex-col sm:flex-row items-center justify-between gap-4 bg-black/60 p-3 rounded-xl border border-white/5">
                  <div className="flex items-baseline space-x-1">
                    <span className="text-3xl font-black text-white">{selectedStockDetails.quantity}</span>
                    <span className="text-slate-400 text-xs font-bold">{selectedStockDetails.unit}</span>
                    <span className="text-slate-600 text-[10px] ml-2"> (Min: {selectedStockDetails.minLimit})</span>
                  </div>

                  <div className="flex items-center space-x-1">
                    <button
                      onClick={() => handleUpdateQuantity(selectedStockDetails, -10)}
                      disabled={selectedStockDetails.quantity <= 0}
                      className="px-2.5 py-1.5 bg-white/5 hover:bg-rose-500/10 hover:text-rose-400 border border-white/5 disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-slate-400 rounded-lg text-[9px] font-black transition cursor-pointer"
                      title="Subtract 10"
                    >
                      -10
                    </button>
                    <button
                      onClick={() => handleUpdateQuantity(selectedStockDetails, -1)}
                      disabled={selectedStockDetails.quantity <= 0}
                      className="px-2.5 py-1.5 bg-white/5 hover:bg-rose-500/10 hover:text-rose-400 border border-white/5 disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-slate-400 rounded-lg text-[9px] font-black transition cursor-pointer"
                      title="Subtract 1"
                    >
                      -1
                    </button>
                    <div className="h-6 w-px bg-white/10 mx-1" />
                    <button
                      onClick={() => handleUpdateQuantity(selectedStockDetails, 1)}
                      className="px-2.5 py-1.5 bg-white/5 hover:bg-emerald-500/10 hover:text-emerald-400 border border-white/5 rounded-lg text-[9px] font-black transition cursor-pointer"
                      title="Add 1"
                    >
                      +1
                    </button>
                    <button
                      onClick={() => handleUpdateQuantity(selectedStockDetails, 10)}
                      className="px-2.5 py-1.5 bg-white/5 hover:bg-emerald-500/10 hover:text-emerald-400 border border-white/5 rounded-lg text-[9px] font-black transition cursor-pointer"
                      title="Add 10"
                    >
                      +10
                    </button>
                  </div>
                </div>
              </div>

              {/* Historic Audit Timeline */}
              <div className="space-y-3">
                <div className="flex items-center space-x-2">
                  <History className="h-4 w-4 text-indigo-400" />
                  <span className="font-bold text-white text-[11px] uppercase tracking-wider">Item Audit Timeline Log</span>
                </div>

                <div className="relative border-l border-white/5 ml-3 pl-5 space-y-5 py-1">
                  
                  {/* Timeline 1: Added By */}
                  <div className="relative">
                    <div className="absolute -left-[25px] top-1 bg-[#0a0a0c] p-0.5 rounded-full border border-indigo-500/40">
                      <div className="h-1.5 w-1.5 bg-indigo-400 rounded-full" />
                    </div>
                    <div className="space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-bold text-white uppercase tracking-wide">Record Registered (Added)</span>
                        <span className="text-[9px] text-slate-500">
                          {selectedStockDetails.addedAt ? new Date(selectedStockDetails.addedAt).toLocaleString() : "Initial Seed Setup"}
                        </span>
                      </div>
                      <div className="bg-white/[0.01] border border-white/5 px-3 py-2 rounded-lg flex items-center justify-between">
                        <div className="flex items-center space-x-1.5">
                          <UserIcon className="h-3 w-3 text-slate-500" />
                          <span className="text-slate-300 font-semibold">{selectedStockDetails.addedBy || "System Seeder"}</span>
                        </div>
                        <span className="text-[8px] bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 px-1 py-0.5 rounded font-bold uppercase">
                          CREATED
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Timeline 2: Modified By */}
                  <div className="relative">
                    <div className="absolute -left-[25px] top-1 bg-[#0a0a0c] p-0.5 rounded-full border border-amber-500/40">
                      <div className="h-1.5 w-1.5 bg-amber-400 rounded-full" />
                    </div>
                    <div className="space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-bold text-white uppercase tracking-wide">Configuration Modified</span>
                        <span className="text-[9px] text-slate-500">
                          {selectedStockDetails.modifiedAt ? new Date(selectedStockDetails.modifiedAt).toLocaleString() : "No structural modifications logged"}
                        </span>
                      </div>
                      <div className="bg-white/[0.01] border border-white/5 px-3 py-2 rounded-lg flex items-center justify-between">
                        <div className="flex items-center space-x-1.5">
                          <UserIcon className="h-3 w-3 text-slate-500" />
                          <span className="text-slate-300 font-semibold">{selectedStockDetails.modifiedBy || selectedStockDetails.addedBy || "System Seeder"}</span>
                        </div>
                        <span className="text-[8px] bg-amber-500/10 text-amber-400 border border-amber-500/20 px-1 py-0.5 rounded font-bold uppercase">
                          MODIFIED
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Timeline 3: Updated By */}
                  <div className="relative">
                    <div className="absolute -left-[25px] top-1 bg-[#0a0a0c] p-0.5 rounded-full border border-emerald-500/40">
                      <div className="h-1.5 w-1.5 bg-emerald-400 rounded-full" />
                    </div>
                    <div className="space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-bold text-white uppercase tracking-wide">Stock Levels Updated</span>
                        <span className="text-[9px] text-slate-500">
                          {new Date(selectedStockDetails.updatedAt).toLocaleString()}
                        </span>
                      </div>
                      <div className="bg-white/[0.01] border border-white/5 px-3 py-2 rounded-lg flex items-center justify-between">
                        <div className="flex items-center space-x-1.5">
                          <UserIcon className="h-3 w-3 text-slate-500" />
                          <span className="text-slate-300 font-semibold">{selectedStockDetails.updatedBy || selectedStockDetails.addedBy || "System Seeder"}</span>
                        </div>
                        <span className="text-[8px] bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 px-1 py-0.5 rounded font-bold uppercase">
                          UPDATED
                        </span>
                      </div>
                    </div>
                  </div>

                </div>
              </div>

            </div>

            {/* Footer Actions */}
            <div className="bg-[#0e0e11] border-t border-white/10 px-6 py-4 flex justify-between items-center">
              <span className="text-[9px] text-slate-500 italic">
                Device IP: {deviceIp} (Verified Session)
              </span>
              <button
                type="button"
                onClick={() => setSelectedStockDetails(null)}
                className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold px-5 py-2.5 rounded-xl transition cursor-pointer text-[10px] uppercase border border-indigo-500/20"
              >
                CLOSE DISPATCH LEDGER
              </button>
            </div>

          </div>
        </div>
      )}

      {/* DISBURSEMENT LOGS / DETAILS MODAL */}
      {selectedIssueDetails && (
        <div className="fixed inset-0 bg-black/85 flex items-center justify-center z-50 p-4 font-mono select-none backdrop-blur-sm animate-fade-in">
          <div className="w-full max-w-2xl bg-[#08080a] border border-white/10 rounded-2xl overflow-hidden shadow-2xl relative">
            
            {/* Header */}
            <div className="bg-[#0e0e12] border-b border-white/15 px-6 py-4 flex items-center justify-between">
              <div className="flex items-center space-x-2.5">
                <ClipboardList className="h-4 w-4 text-amber-500" />
                <span className="text-xs font-bold text-white uppercase tracking-wider">
                  Disbursement Details & Supply Custody Audit
                </span>
              </div>
              <span className="text-[9px] bg-amber-500/15 text-amber-400 border border-amber-500/25 px-2 py-0.5 rounded font-bold uppercase tracking-widest">
                {selectedIssueDetails.id}
              </span>
            </div>

            {/* Grid Split Content */}
            <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-6 text-xs max-h-[70vh] overflow-y-auto">
              
              {/* Left Column: Supply Item Ledger */}
              <div className="space-y-4">
                <h4 className="text-[10px] text-slate-500 uppercase font-extrabold tracking-wider border-b border-white/5 pb-1">
                  1. Supply Item Ledger
                </h4>

                <div className="bg-black/40 border border-white/5 p-4 rounded-xl space-y-3">
                  <div className="space-y-0.5">
                    <span className="text-[9px] text-slate-500 uppercase font-bold">Item Name</span>
                    <span className="text-white font-extrabold block text-sm">{selectedIssueDetails.stockName}</span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-[11px]">
                    <div>
                      <span className="text-[9px] text-slate-500 uppercase block">Category</span>
                      <span className="text-slate-300 font-bold">{selectedIssueDetails.category}</span>
                    </div>
                    <div>
                      <span className="text-[9px] text-slate-500 uppercase block">Stock Item ID</span>
                      <span className="text-slate-400 font-mono">{selectedIssueDetails.stockId}</span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-[11px] pt-1.5 border-t border-white/5">
                    <div>
                      <span className="text-[9px] text-slate-500 uppercase block">Unit Valuation</span>
                      <span className="text-amber-500 font-extrabold">${selectedIssueDetails.price?.toFixed(2)}</span>
                    </div>
                    <div>
                      <span className="text-[9px] text-slate-500 uppercase block">Total Value Disbursed</span>
                      <span className="text-white font-extrabold">${(selectedIssueDetails.quantity * (selectedIssueDetails.price || 0)).toFixed(2)}</span>
                    </div>
                  </div>
                </div>

                <div className="bg-[#0e0e11] border border-white/5 p-3.5 rounded-xl space-y-1 text-[11px]">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Warehouse Unit of Measure:</span>
                    <span className="text-slate-300 font-bold">{selectedIssueDetails.unit || "units"}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Receipt Verification:</span>
                    <span className={`font-bold ${
                      selectedIssueDetails.acknowledgementStatus === "acknowledged" ? "text-emerald-400" : "text-yellow-400 animate-pulse"
                    }`}>
                      {selectedIssueDetails.acknowledgementStatus === "acknowledged" ? "● ACKNOWLEDGED" : "○ PENDING"}
                    </span>
                  </div>
                </div>
              </div>

              {/* Right Column: Custody Logs */}
              <div className="space-y-4">
                <h4 className="text-[10px] text-slate-500 uppercase font-extrabold tracking-wider border-b border-white/5 pb-1">
                  2. Custody & Authorization Logs
                </h4>

                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-4">
                    <div className="bg-black/30 border border-white/5 p-2.5 rounded-xl">
                      <span className="text-[8.5px] text-slate-500 uppercase font-bold block">Quantity Issued</span>
                      <span className="text-lg text-amber-500 font-black">{selectedIssueDetails.quantity}</span>
                      <span className="text-[9px] text-slate-600 font-normal"> {selectedIssueDetails.unit || "units"}</span>
                    </div>

                    <div className="bg-black/30 border border-white/5 p-2.5 rounded-xl">
                      <span className="text-[8.5px] text-slate-500 uppercase font-bold block">Stock Level Before</span>
                      <span className="text-lg text-indigo-400 font-black">
                        {selectedIssueDetails.stockLevelBefore !== undefined 
                          ? selectedIssueDetails.stockLevelBefore 
                          : "—"
                        }
                      </span>
                      <span className="text-[9px] text-slate-600 font-normal"> {selectedIssueDetails.unit || "units"}</span>
                    </div>
                  </div>

                  <div className="bg-black/50 border border-white/5 rounded-xl p-3.5 space-y-2 text-[11px]">
                    <div className="flex justify-between">
                      <span className="text-slate-500">Recipient:</span>
                      <span className="text-white font-bold">{selectedIssueDetails.issuedTo}</span>
                    </div>
                    
                    <div className="flex justify-between">
                      <span className="text-slate-500">Receiver's Email:</span>
                      <span className="text-slate-300 font-mono select-all font-semibold">{selectedIssueDetails.receiverEmail || "sethboaamponsem@gmail.com"}</span>
                    </div>

                    <div className="flex justify-between">
                      <span className="text-slate-500">Deployment Area:</span>
                      <span className="text-emerald-400 font-bold">{selectedIssueDetails.relatedArea || "Server Room Operations"}</span>
                    </div>

                    <div className="flex justify-between">
                      <span className="text-slate-500">Authorized By:</span>
                      <span className="text-slate-300 font-semibold">{selectedIssueDetails.issuedBy}</span>
                    </div>

                    <div className="flex justify-between">
                      <span className="text-slate-500">Disbursed At:</span>
                      <span className="text-slate-400">{new Date(selectedIssueDetails.issuedAt).toLocaleString()}</span>
                    </div>
                  </div>

                  {selectedIssueDetails.notes && (
                    <div className="space-y-1">
                      <span className="text-[9px] text-slate-500 uppercase font-bold">Operator Dispatch Notes</span>
                      <p className="p-2.5 bg-black/40 border border-white/5 rounded-lg text-slate-400 text-[10.5px] leading-relaxed italic">
                        "{selectedIssueDetails.notes}"
                      </p>
                    </div>
                  )}
                </div>

              </div>

            </div>

            {/* Footer */}
            <div className="bg-[#0e0e12] border-t border-white/10 px-6 py-4 flex justify-between items-center text-[10px] text-slate-500">
              <span>Verified Session Security: AES-256</span>
              <button
                onClick={() => setSelectedIssueDetails(null)}
                className="bg-amber-600 hover:bg-amber-700 text-black font-extrabold px-5 py-2 rounded-xl transition cursor-pointer text-[10px] uppercase tracking-wider"
              >
                CLOSE AUDIT REPORT
              </button>
            </div>

          </div>
        </div>
      )}

      {/* ISSUE STOCK OUT MODAL */}
      {showIssueModal && issueStockItem && (
        <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50 p-4 font-mono select-none backdrop-blur-sm animate-fade-in">
          <div className="w-full max-w-md bg-[#0a0a0c] border border-white/10 rounded-2xl overflow-hidden shadow-2xl relative">
            
            <div className="bg-amber-600/10 border-b border-white/10 px-5 py-4 flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <Send className="h-4 w-4 text-amber-400" />
                <span className="text-xs font-bold text-white uppercase tracking-wider">
                  Issue Stock Out (Disbursement)
                </span>
              </div>
              <span className="text-[8.5px] bg-amber-500/20 text-amber-400 border border-amber-500/30 px-1.5 py-0.5 rounded font-bold uppercase tracking-widest font-mono">
                DISBURSE
              </span>
            </div>

            <form onSubmit={handleConfirmIssue} className="p-6 space-y-4 text-xs">
              {issueError && (
                <div className="p-3 bg-rose-500/10 border border-rose-500/20 text-rose-400 rounded-xl font-bold flex items-center space-x-2 animate-pulse">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>{issueError}</span>
                </div>
              )}

              <div className="bg-[#0e0e11] border border-white/5 p-3 rounded-xl space-y-1">
                <p className="text-[9px] text-slate-500 uppercase font-extrabold tracking-wider">Item Details</p>
                <div className="flex justify-between items-baseline">
                  <span className="text-white font-bold">{issueStockItem.name}</span>
                  <span className="text-slate-400 font-semibold">({issueStockItem.id})</span>
                </div>
                <div className="flex justify-between text-[10px] text-slate-500 pt-1">
                  <span>Available stock: <strong className="text-emerald-400">{issueStockItem.quantity} {issueStockItem.unit}</strong></span>
                  <span>Price: <strong className="text-white">${issueStockItem.price.toFixed(2)}</strong></span>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-[10px] text-slate-400 uppercase font-bold block">Recipient Profile (From Team / Users)</label>
                <select
                  onChange={(e) => {
                    const email = e.target.value;
                    if (!email) return;
                    setReceiverEmail(email);
                    const selectedUser = (users || []).find(u => u.email === email);
                    if (selectedUser) {
                      setIssueTo(selectedUser.name);
                    } else if (email === "sethboaamponsem@gmail.com") {
                      setIssueTo("Seth Boa Amponsem");
                    }
                  }}
                  className="w-full bg-black/60 border border-white/10 rounded-xl px-3 py-2.5 text-slate-300 focus:outline-none focus:border-amber-500 font-mono"
                >
                  <option value="">-- Choose Registered User --</option>
                  {(users || []).map(u => (
                    <option key={u.id} value={u.email}>{u.name} ({u.email})</option>
                  ))}
                  <option value="sethboaamponsem@gmail.com">Seth Boa Amponsem (sethboaamponsem@gmail.com)</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-[10px] text-slate-400 uppercase font-bold block">Issue To (Name)*</label>
                  <input
                    type="text"
                    required
                    value={issueTo}
                    onChange={(e) => setIssueTo(e.target.value)}
                    placeholder="e.g. John Doe"
                    className="w-full bg-black/60 border border-white/10 rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:border-amber-500 font-mono"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[10px] text-slate-400 uppercase font-bold block">Receiver's Email*</label>
                  <input
                    type="email"
                    required
                    value={receiverEmail}
                    onChange={(e) => setReceiverEmail(e.target.value)}
                    placeholder="e.g. sethboaamponsem@gmail.com"
                    className="w-full bg-black/60 border border-white/10 rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:border-amber-500 font-mono"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-[10px] text-slate-400 uppercase font-bold block">Related Area / Region*</label>
                <input
                  type="text"
                  required
                  value={relatedArea}
                  onChange={(e) => setRelatedArea(e.target.value)}
                  placeholder="e.g. Server Room A, Floor 2, Rack Cluster C"
                  className="w-full bg-black/60 border border-white/10 rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:border-amber-500 font-mono"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-[10px] text-slate-400 uppercase font-bold block">Quantity to Issue*</label>
                  <input
                    type="number"
                    required
                    min={1}
                    max={issueStockItem.quantity}
                    value={issueQuantity}
                    onChange={(e) => setIssueQuantity(Math.min(issueStockItem.quantity, Math.max(1, Number(e.target.value))))}
                    className="w-full bg-black/60 border border-white/10 rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:border-amber-500 font-mono"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[10px] text-slate-400 uppercase font-bold block">Disbursement Date*</label>
                  <input
                    type="datetime-local"
                    required
                    value={issueDate}
                    onChange={(e) => setIssueDate(e.target.value)}
                    className="w-full bg-black/60 border border-white/10 rounded-xl px-3 py-2.5 text-slate-300 focus:outline-none focus:border-amber-500 cursor-pointer"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-[10px] text-slate-400 uppercase font-bold block">Disbursement Notes / Purpose</label>
                <textarea
                  value={issueNotes}
                  onChange={(e) => setIssueNotes(e.target.value)}
                  placeholder="Describe where the item will be deployed or the purpose of deployment..."
                  rows={2}
                  className="w-full bg-black/60 border border-white/10 rounded-xl px-3.5 py-2.5 text-white placeholder-slate-600 focus:outline-none focus:border-amber-500 resize-none font-mono"
                />
              </div>

              <div className="bg-[#0e0e11] -mx-6 -mb-6 px-6 py-4 border-t border-white/10 flex justify-end space-x-3">
                <button
                  type="button"
                  onClick={() => {
                    setShowIssueModal(false);
                    setIssueStockItem(null);
                  }}
                  className="bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 font-bold px-4 py-2 rounded-xl transition cursor-pointer text-[10px] uppercase"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={issueSubmitting || issueStockItem.quantity <= 0}
                  className="bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white font-bold px-5 py-2 rounded-xl transition cursor-pointer text-[10px] uppercase flex items-center space-x-1.5 border border-amber-500/20"
                >
                  {issueSubmitting ? (
                    <>
                      <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                      <span>Processing...</span>
                    </>
                  ) : (
                    <>
                      <Send className="h-3.5 w-3.5" />
                      <span>Confirm Disbursement</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}
