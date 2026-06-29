import React, { useState, useEffect, useRef } from "react";
import { 
  Mail, Send, CheckCircle2, AlertCircle, Clock, Inbox, Outbox, 
  MessageSquare, User, Package, Layers, Shield, Volume2, Search, Bell
} from "lucide-react";
import { 
  collection, addDoc, onSnapshot, query, where, orderBy, 
  doc, updateDoc, setDoc, getDocs 
} from "firebase/firestore";
import { db } from "../lib/firebase";
import { InAppMessage, User as SystemUser, Asset } from "../types";

interface InAppMessagingProps {
  userProfile: {
    name: string;
    email: string;
    role: string;
  };
  users: SystemUser[];
  onAddLog: (log: { type: string; severity: string; message: string; details?: string }) => void;
}

// Synthesize a beautiful double-tone chime sound using Web Audio API
export const playIncomingChime = () => {
  try {
    const AudioContext = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioContext) return;
    const ctx = new AudioContext();
    const now = ctx.currentTime;
    
    // Primary Tone (higher clear chime pitch)
    const osc1 = ctx.createOscillator();
    const gain1 = ctx.createGain();
    osc1.type = "sine";
    osc1.frequency.setValueAtTime(880, now); // A5
    osc1.frequency.exponentialRampToValueAtTime(1320, now + 0.15); // E6
    gain1.gain.setValueAtTime(0.15, now);
    gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
    osc1.connect(gain1);
    gain1.connect(ctx.destination);
    
    // Sub Tone (warm supporting bell tone)
    const osc2 = ctx.createOscillator();
    const gain2 = ctx.createGain();
    osc2.type = "triangle";
    osc2.frequency.setValueAtTime(440, now); // A4
    osc2.frequency.exponentialRampToValueAtTime(660, now + 0.15); // E5
    gain2.gain.setValueAtTime(0.08, now);
    gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.7);
    osc2.connect(gain2);
    gain2.connect(ctx.destination);
    
    osc1.start(now);
    osc1.stop(now + 0.5);
    osc2.start(now);
    osc2.stop(now + 0.7);
  } catch (err) {
    console.warn("Failed to play synthesized audio chime:", err);
  }
};

export default function InAppMessaging({ userProfile, users, onAddLog }: InAppMessagingProps) {
  const [messages, setMessages] = useState<InAppMessage[]>([]);
  const [currentTab, setCurrentTab] = useState<"inbox" | "sent" | "system">("inbox");
  const [selectedUserEmail, setSelectedUserEmail] = useState("");
  const [newMessageText, setNewMessageText] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [activeMessageId, setActiveMessageId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);

  const prevMessagesLengthRef = useRef<number | null>(null);
  const playedChimesSet = useRef<Set<string>>(new Set());

  // Subscribe to messages in Firestore
  useEffect(() => {
    const q = query(
      collection(db, "messages"),
      orderBy("timestamp", "desc")
    );

    const unsubscribe = onSnapshot(q, (snap) => {
      const fetchedMessages: InAppMessage[] = [];
      snap.forEach((doc) => {
        fetchedMessages.push({ id: doc.id, ...doc.data() } as InAppMessage);
      });

      // Filter messages where the current user is either sender or receiver
      const filtered = fetchedMessages.filter(
        (m) =>
          m.receiverEmail.toLowerCase() === userProfile.email.toLowerCase() ||
          m.senderEmail.toLowerCase() === userProfile.email.toLowerCase()
      );

      // Trigger synthesized audio chime for newly received, unread messages
      if (prevMessagesLengthRef.current !== null && soundEnabled) {
        const receivedUnread = filtered.filter(
          (m) =>
            m.receiverEmail.toLowerCase() === userProfile.email.toLowerCase() &&
            !m.isRead &&
            !playedChimesSet.current.has(m.id)
        );

        if (receivedUnread.length > 0) {
          // Add them to the set of chimed IDs to avoid repeating on state re-renders
          receivedUnread.forEach((m) => playedChimesSet.current.add(m.id));
          playIncomingChime();
        }
      }

      // If it's the initial load, populate the set with existing unread messages so we don't chime retrospectively
      if (prevMessagesLengthRef.current === null) {
        filtered
          .filter((m) => m.receiverEmail.toLowerCase() === userProfile.email.toLowerCase() && !m.isRead)
          .forEach((m) => playedChimesSet.current.add(m.id));
      }

      prevMessagesLengthRef.current = filtered.length;
      setMessages(filtered);
    });

    return () => unsubscribe();
  }, [userProfile.email, soundEnabled]);

  // Handle Mark as Read when a message is clicked or viewed
  const handleViewMessage = async (msg: InAppMessage) => {
    setActiveMessageId(msg.id);
    if (msg.receiverEmail.toLowerCase() === userProfile.email.toLowerCase() && !msg.isRead) {
      try {
        await updateDoc(doc(db, "messages", msg.id), { isRead: true });
      } catch (err) {
        console.error("Failed to mark message as read:", err);
      }
    }
  };

  // Send Direct Message
  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUserEmail) {
      alert("Please select a recipient first.");
      return;
    }
    if (!newMessageText.trim()) return;

    setIsLoading(true);
    const recipient = users.find(u => u.email.toLowerCase() === selectedUserEmail.toLowerCase());
    const recipientName = recipient ? recipient.name : selectedUserEmail.split("@")[0];

    const messageData: Omit<InAppMessage, "id"> = {
      senderId: userProfile.email,
      senderName: userProfile.name,
      senderEmail: userProfile.email,
      receiverId: selectedUserEmail,
      receiverEmail: selectedUserEmail,
      receiverName: recipientName,
      content: newMessageText.trim(),
      timestamp: new Date().toISOString(),
      isRead: false,
      isSystem: false,
      acknowledgementStatus: "none"
    };

    try {
      await addDoc(collection(db, "messages"), messageData);
      setNewMessageText("");
      
      // Log event
      onAddLog({
        type: "active_session",
        severity: "info",
        message: `In-App Message dispatched to ${recipientName}`,
        details: `Direct secure courier chat message transmitted. Recipient: <${selectedUserEmail}>. Character weight: ${newMessageText.length}.`
      });
    } catch (err) {
      console.error("Error sending message:", err);
      alert("Failed to send message. Please check connection.");
    } finally {
      setIsLoading(false);
    }
  };

  // Acknowledge Receipt of Stock or Asset
  const handleAcknowledgeReceipt = async (msg: InAppMessage) => {
    try {
      setIsLoading(true);
      const nowIso = new Date().toISOString();

      // 1. Update the message's acknowledgementStatus to 'acknowledged'
      await updateDoc(doc(db, "messages", msg.id), {
        acknowledgementStatus: "acknowledged",
        acknowledgedAt: nowIso,
        isRead: true
      });

      // 2. If it is an Asset Issue, update the Asset's acceptanceStatus to 'accepted' in Firestore
      if (msg.relatedAssetId) {
        const assetRef = doc(db, "assets", msg.relatedAssetId);
        await updateDoc(assetRef, {
          acceptanceStatus: "accepted",
          lastSeen: nowIso
        });

        // Add to audit logs
        onAddLog({
          type: "diagnostic",
          severity: "info",
          message: `IT Asset Acknowledged: ${msg.relatedAssetName}`,
          details: `Custodian user ${userProfile.name} (<${userProfile.email}>) confirmed visual receipt & custody acceptance of hardware node [${msg.relatedAssetId}].`
        });
      }

      // 3. If it is a Stock Issue, update the stock_issues collection record (if present)
      if (msg.relatedStockIssueId) {
        const issueRef = doc(db, "stock_issues", msg.relatedStockIssueId);
        // We'll update the issue record to note it was acknowledged
        await updateDoc(issueRef, {
          acknowledgementStatus: "acknowledged",
          acknowledgedAt: nowIso,
          acknowledgedBy: userProfile.name
        }).catch(err => {
          // If the document doesn't support the field yet, let's merge/set it
          console.warn("Retrying stock issue update as merge...", err);
          setDoc(issueRef, {
            acknowledgementStatus: "acknowledged",
            acknowledgedAt: nowIso,
            acknowledgedBy: userProfile.name
          }, { merge: true });
        });

        onAddLog({
          type: "active_session",
          severity: "info",
          message: `Stock Delivery Acknowledged: ${msg.relatedStockIssueName}`,
          details: `Recipient ${userProfile.name} confirmed physical delivery acknowledgement for disbursement code [${msg.relatedStockIssueId}]. Quantity: ${msg.quantity || 1} units.`
        });
      }

      // Send a confirmation system reply back to the sender
      const confirmReply: Omit<InAppMessage, "id"> = {
        senderId: "system",
        senderName: "SYSTEM GATEWAY",
        senderEmail: "gateway@kynrennetcore.corp",
        receiverId: msg.senderEmail,
        receiverEmail: msg.senderEmail,
        receiverName: msg.senderName,
        content: `CONFIRMATION RECEIPT RECEIVED: Operator ${userProfile.name} has officially acknowledged the receipt of "${msg.relatedAssetName || msg.relatedStockIssueName}" (Disbursement ID: ${msg.relatedAssetId || msg.relatedStockIssueId}) at ${new Date(nowIso).toLocaleString()}. Custody record has updated.`,
        timestamp: nowIso,
        isRead: false,
        isSystem: true,
        acknowledgementStatus: "none"
      };
      await addDoc(collection(db, "messages"), confirmReply);

      alert(`Acknowledge confirmed! Registered in enterprise custody database.`);
    } catch (err) {
      console.error("Failed to acknowledge receipt:", err);
      alert("Failed to record custody acceptance. Check network connection.");
    } finally {
      setIsLoading(false);
    }
  };

  // Filter messages based on tab and search
  const filteredMessages = messages.filter((msg) => {
    const isReceived = msg.receiverEmail.toLowerCase() === userProfile.email.toLowerCase();
    const isSent = msg.senderEmail.toLowerCase() === userProfile.email.toLowerCase();
    
    // Tab Filter
    let tabMatch = false;
    if (currentTab === "inbox") {
      tabMatch = isReceived && !msg.isSystem;
    } else if (currentTab === "sent") {
      tabMatch = isSent;
    } else if (currentTab === "system") {
      tabMatch = isReceived && msg.isSystem;
    }

    // Search Query Filter
    const searchLower = searchQuery.toLowerCase();
    const searchMatch = 
      msg.content.toLowerCase().includes(searchLower) ||
      msg.senderName.toLowerCase().includes(searchLower) ||
      msg.receiverName.toLowerCase().includes(searchLower) ||
      (msg.relatedAssetId && msg.relatedAssetId.toLowerCase().includes(searchLower)) ||
      (msg.relatedStockIssueId && msg.relatedStockIssueId.toLowerCase().includes(searchLower));

    return tabMatch && searchMatch;
  });

  const activeMessage = messages.find(m => m.id === activeMessageId);
  const unreadInboxCount = messages.filter(m => m.receiverEmail.toLowerCase() === userProfile.email.toLowerCase() && !m.isRead && !m.isSystem).length;
  const unreadSystemCount = messages.filter(m => m.receiverEmail.toLowerCase() === userProfile.email.toLowerCase() && !m.isRead && m.isSystem).length;

  return (
    <div className="bg-[#050507] border border-white/5 rounded-2xl overflow-hidden font-mono text-xs shadow-2xl animate-fade-in grid grid-cols-1 lg:grid-cols-12 min-h-[580px]">
      
      {/* LEFT COLUMN: NAVIGATION & LISTING (lg:col-span-4) */}
      <div className="lg:col-span-5 border-r border-white/5 flex flex-col bg-[#08080a]">
        
        {/* Header Controller */}
        <div className="p-4 border-b border-white/5 flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <MessageSquare className="h-5 w-5 text-amber-500 shrink-0" />
            <h3 className="text-white font-extrabold tracking-wider uppercase text-xs">Secure Courier Terminal</h3>
          </div>
          <button 
            onClick={() => {
              setSoundEnabled(!soundEnabled);
              if (!soundEnabled) playIncomingChime();
            }}
            className={`p-2 rounded-lg border transition ${
              soundEnabled 
                ? "bg-amber-500/10 border-amber-500/20 text-amber-400" 
                : "bg-black border-white/5 text-slate-500 hover:text-slate-300"
            }`}
            title={soundEnabled ? "Chime sound enabled" : "Chime sound muted"}
          >
            <Volume2 className="h-4 w-4" />
          </button>
        </div>

        {/* Search bar */}
        <div className="p-3 border-b border-white/5 bg-black/40">
          <div className="relative">
            <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-500" />
            <input 
              type="text" 
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search secure database archives..."
              className="w-full bg-black border border-white/10 rounded-xl pl-9 pr-4 py-2 text-[11px] text-slate-200 placeholder-slate-600 focus:outline-none focus:border-amber-500"
            />
          </div>
        </div>

        {/* Tab Selection */}
        <div className="grid grid-cols-3 border-b border-white/5 bg-black/20 text-center font-bold text-[10px]">
          <button 
            onClick={() => { setCurrentTab("inbox"); setActiveMessageId(null); }}
            className={`py-3 flex items-center justify-center space-x-1.5 transition border-b-2 uppercase tracking-wider ${
              currentTab === "inbox" 
                ? "border-amber-500 text-white bg-white/[0.02]" 
                : "border-transparent text-slate-400 hover:text-slate-200"
            }`}
          >
            <Inbox className="h-3.5 w-3.5 shrink-0" />
            <span>Inbox</span>
            {unreadInboxCount > 0 && (
              <span className="bg-amber-500 text-black text-[9px] px-1.5 py-0.2 rounded-full font-extrabold animate-pulse">
                {unreadInboxCount}
              </span>
            )}
          </button>

          <button 
            onClick={() => { setCurrentTab("system"); setActiveMessageId(null); }}
            className={`py-3 flex items-center justify-center space-x-1.5 transition border-b-2 uppercase tracking-wider ${
              currentTab === "system" 
                ? "border-emerald-500 text-white bg-white/[0.02]" 
                : "border-transparent text-slate-400 hover:text-slate-200"
            }`}
          >
            <Bell className="h-3.5 w-3.5 shrink-0" />
            <span>Custodian</span>
            {unreadSystemCount > 0 && (
              <span className="bg-emerald-500 text-black text-[9px] px-1.5 py-0.2 rounded-full font-extrabold animate-pulse">
                {unreadSystemCount}
              </span>
            )}
          </button>

          <button 
            onClick={() => { setCurrentTab("sent"); setActiveMessageId(null); }}
            className={`py-3 flex items-center justify-center space-x-1.5 transition border-b-2 uppercase tracking-wider ${
              currentTab === "sent" 
                ? "border-indigo-500 text-white bg-white/[0.02]" 
                : "border-transparent text-slate-400 hover:text-slate-200"
            }`}
          >
            <Outbox className="h-3.5 w-3.5 shrink-0" />
            <span>Sent Log</span>
          </button>
        </div>

        {/* Message scroll list */}
        <div className="flex-1 overflow-y-auto divide-y divide-white/5 bg-black/10 max-h-[400px] lg:max-h-[unset]">
          {filteredMessages.length === 0 ? (
            <div className="p-8 text-center text-slate-500 font-sans space-y-2">
              <Mail className="h-8 w-8 text-slate-700 mx-auto" />
              <p className="text-[11px] uppercase tracking-wider font-mono">No communication packets stored</p>
              <p className="text-[10px] text-slate-600">The secure channel is vacant of records matching this filter.</p>
            </div>
          ) : (
            filteredMessages.map((msg) => {
              const isActive = msg.id === activeMessageId;
              const isUnread = msg.receiverEmail.toLowerCase() === userProfile.email.toLowerCase() && !msg.isRead;
              const isCustody = msg.acknowledgementStatus !== "none";

              return (
                <div 
                  key={msg.id}
                  onClick={() => handleViewMessage(msg)}
                  className={`p-4 transition cursor-pointer flex flex-col space-y-2 ${
                    isActive 
                      ? "bg-[#101015]/60 border-l-4 border-amber-500" 
                      : isUnread 
                        ? "bg-white/[0.02] hover:bg-white/[0.04]" 
                        : "hover:bg-white/[0.01]"
                  }`}
                >
                  <div className="flex justify-between items-center">
                    <div className="flex items-center space-x-2">
                      {msg.isSystem ? (
                        <span className="text-[9px] font-extrabold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 px-1.5 py-0.5 rounded flex items-center space-x-1">
                          <Shield className="h-2.5 w-2.5 shrink-0" />
                          <span>SYSTEM</span>
                        </span>
                      ) : isCustody ? (
                        <span className="text-[9px] font-extrabold bg-amber-500/10 text-amber-400 border border-amber-500/20 px-1.5 py-0.5 rounded flex items-center space-x-1">
                          <Package className="h-2.5 w-2.5 shrink-0" />
                          <span>CUSTODY</span>
                        </span>
                      ) : (
                        <span className="text-white font-bold text-[11px]">
                          {msg.senderEmail.toLowerCase() === userProfile.email.toLowerCase() ? msg.receiverName : msg.senderName}
                        </span>
                      )}
                      
                      {isUnread && (
                        <span className="h-2 w-2 rounded-full bg-amber-500 animate-pulse" />
                      )}
                    </div>
                    
                    <span className="text-[9px] text-slate-500">
                      {new Date(msg.timestamp).toLocaleDateString([], { month: "short", day: "numeric" })}{" "}
                      {new Date(msg.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                    </span>
                  </div>

                  <p className="text-[11px] text-slate-400 line-clamp-2 leading-relaxed">
                    {msg.content}
                  </p>

                  <div className="flex items-center justify-between pt-1">
                    <span className="text-[9px] text-slate-600 block">
                      {msg.senderEmail.toLowerCase() === userProfile.email.toLowerCase() ? `To: ${msg.receiverEmail}` : `From: ${msg.senderEmail}`}
                    </span>
                    
                    {isCustody && (
                      <span className={`text-[9px] font-bold px-1.5 py-0.2 rounded-full ${
                        msg.acknowledgementStatus === "acknowledged" 
                          ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20" 
                          : "bg-yellow-500/10 text-yellow-400 border border-yellow-500/20 animate-pulse"
                      }`}>
                        {msg.acknowledgementStatus === "acknowledged" ? "Acknowledged" : "Pending Receipt"}
                      </span>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* RIGHT COLUMN: ACTIVE CONVERSATION / DETAILED VIEW (lg:col-span-8) */}
      <div className="lg:col-span-7 flex flex-col bg-[#030304]">
        
        {activeMessage ? (
          <div className="flex-1 flex flex-col h-full">
            {/* Header */}
            <div className="p-4 border-b border-white/5 bg-[#08080a] flex justify-between items-center">
              <div>
                <p className="text-[10px] text-slate-500 uppercase tracking-widest font-extrabold">Envelope Details</p>
                <h4 className="text-white font-bold text-xs mt-0.5">
                  {activeMessage.isSystem ? "Automated Secure Network Agent" : `Secure Dispatch: ${activeMessage.senderName}`}
                </h4>
              </div>
              
              <div className="text-right text-[10px] text-slate-500 font-mono">
                <span>Timestamp: </span>
                <span className="text-slate-300 font-bold">{new Date(activeMessage.timestamp).toLocaleString()}</span>
              </div>
            </div>

            {/* Content view */}
            <div className="p-6 flex-1 overflow-y-auto space-y-6">
              
              {/* Routing Header */}
              <div className="bg-black/60 border border-white/5 p-4 rounded-xl font-mono text-[11px] space-y-1.5 text-slate-400 select-text">
                <div className="flex justify-between">
                  <span className="text-slate-500">SECURE_ROUTE_FROM:</span>
                  <span className="text-slate-200 font-bold">{activeMessage.senderName} &lt;{activeMessage.senderEmail}&gt;</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">SECURE_ROUTE_TO:</span>
                  <span className="text-slate-200 font-bold">{activeMessage.receiverName} &lt;{activeMessage.receiverEmail}&gt;</span>
                </div>
                {activeMessage.isSystem && (
                  <div className="flex justify-between text-emerald-400">
                    <span className="text-emerald-500/60 font-bold">SECURITY_VERIFIED:</span>
                    <span className="font-extrabold">CRYPTOGRAPHIC LOGISTIC DAEMON SIGNATURE</span>
                  </div>
                )}
              </div>

              {/* Message Payload Body */}
              <div className="space-y-2">
                <p className="text-[10px] text-slate-500 uppercase font-extrabold tracking-wider">Payload Content</p>
                <div className="p-5 bg-[#07070a] border border-white/5 rounded-xl text-slate-200 text-xs font-mono leading-relaxed whitespace-pre-wrap select-text">
                  {activeMessage.content}
                </div>
              </div>

              {/* Receipt Acknowledgement interactive panel */}
              {activeMessage.acknowledgementStatus !== "none" && (
                <div className={`p-5 rounded-xl border flex flex-col md:flex-row md:items-center justify-between gap-4 ${
                  activeMessage.acknowledgementStatus === "acknowledged"
                    ? "bg-emerald-500/5 border-emerald-500/20 text-emerald-400"
                    : "bg-amber-500/5 border-amber-500/20 text-amber-400 animate-pulse"
                }`}>
                  <div className="space-y-1">
                    <div className="flex items-center space-x-2">
                      {activeMessage.acknowledgementStatus === "acknowledged" ? (
                        <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0" />
                      ) : (
                        <AlertCircle className="h-5 w-5 text-amber-400 shrink-0" />
                      )}
                      <h5 className="font-extrabold uppercase text-[11px] tracking-wider">
                        {activeMessage.acknowledgementStatus === "acknowledged" 
                          ? "Disbursement Acknowledged" 
                          : "Official Delivery Acknowledgement Required"}
                      </h5>
                    </div>
                    
                    <p className="text-[10px] text-slate-400 leading-normal font-sans">
                      {activeMessage.acknowledgementStatus === "acknowledged"
                        ? `Receipt verified and logged by operator on ${new Date(activeMessage.acknowledgedAt!).toLocaleString()}. All custody maps updated.`
                        : `Please confirm visual inspection and physical receipt of "${activeMessage.relatedAssetName || activeMessage.relatedStockIssueName}" (Disbursement ID: ${activeMessage.relatedAssetId || activeMessage.relatedStockIssueId}).`}
                    </p>
                  </div>

                  {activeMessage.acknowledgementStatus === "pending" && (
                    <button
                      onClick={() => handleAcknowledgeReceipt(activeMessage)}
                      disabled={isLoading}
                      className="bg-amber-600 hover:bg-amber-700 text-black font-extrabold font-mono text-[10px] px-5 py-3 rounded-lg transition duration-150 tracking-wider uppercase shrink-0 flex items-center space-x-2 justify-center cursor-pointer shadow-lg shadow-amber-500/10"
                    >
                      <CheckCircle2 className="h-4 w-4 text-black" />
                      <span>Acknowledge Receipt</span>
                    </button>
                  )}
                </div>
              )}

              {/* Related entity information tag */}
              {(activeMessage.relatedAssetId || activeMessage.relatedStockIssueId) && (
                <div className="bg-black/40 border border-white/5 p-4 rounded-xl flex items-center justify-between text-[11px]">
                  <div className="flex items-center space-x-3">
                    <div className="p-2 bg-white/5 rounded-lg border border-white/10">
                      {activeMessage.relatedAssetId ? (
                        <Layers className="h-4 w-4 text-sky-400" />
                      ) : (
                        <Package className="h-4 w-4 text-emerald-400" />
                      )}
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-500 block uppercase font-extrabold">Linked Equipment Ledger</span>
                      <span className="text-white font-bold">{activeMessage.relatedAssetName || activeMessage.relatedStockIssueName}</span>
                      <span className="text-slate-500 text-[10px] ml-1.5">({activeMessage.relatedAssetId || activeMessage.relatedStockIssueId})</span>
                    </div>
                  </div>
                  
                  {activeMessage.quantity && (
                    <div className="text-right">
                      <span className="text-[10px] text-slate-500 block uppercase font-extrabold">Quantity</span>
                      <span className="text-amber-400 font-extrabold">{activeMessage.quantity} units</span>
                    </div>
                  )}
                </div>
              )}

            </div>
          </div>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-slate-500 font-sans space-y-4 h-full">
            <div className="relative">
              <Mail className="h-12 w-12 text-slate-800" />
              <div className="absolute -top-1.5 -right-1.5 flex h-3 w-3">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-3 w-3 bg-amber-500"></span>
              </div>
            </div>
            
            <div className="space-y-1.5">
              <h4 className="text-slate-300 font-bold text-xs uppercase tracking-widest font-mono">Operations Courier terminal</h4>
              <p className="text-[11px] text-slate-500 max-w-sm leading-relaxed">
                Select a message or system alert from the left panel to display transmission parameters, verify payloads, or authorize physical delivery acknowledgements.
              </p>
            </div>

            {/* Direct Message Quick Send interface */}
            <div className="w-full max-w-sm border border-white/5 bg-black/40 rounded-xl p-4 mt-6 text-left font-mono">
              <h5 className="text-slate-300 font-extrabold text-[10px] uppercase tracking-wider mb-3 flex items-center space-x-1.5">
                <Send className="h-3.5 w-3.5 text-amber-500" />
                <span>Transmit Secure Memo</span>
              </h5>
              
              <form onSubmit={handleSendMessage} className="space-y-3">
                <div className="space-y-1">
                  <label className="text-[9px] text-slate-500 uppercase font-bold">Recipient Operator*</label>
                  <select
                    value={selectedUserEmail}
                    onChange={(e) => setSelectedUserEmail(e.target.value)}
                    required
                    className="w-full bg-black border border-white/10 rounded-lg p-2 text-xs text-slate-200 focus:outline-none focus:border-amber-500 font-mono"
                  >
                    <option value="" disabled>-- Select System Recipient --</option>
                    {users
                      .filter(u => u.email.toLowerCase() !== userProfile.email.toLowerCase())
                      .map(u => (
                        <option key={u.id} value={u.email}>{u.name} ({u.email})</option>
                      ))}
                    {/* Add default company contacts if database is clean */}
                    <option value="sethboaamponsem@gmail.com">Seth Boa Amponsem (sethboaamponsem@gmail.com)</option>
                    <option value="staff@company.com">General Staff (staff@company.com)</option>
                    <option value="tech@company.com">Tech Support (tech@company.com)</option>
                    <option value="wh_ops@company.com">Warehouse Operations (wh_ops@company.com)</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[9px] text-slate-500 uppercase font-bold">Message Content Payload*</label>
                  <textarea
                    rows={3}
                    value={newMessageText}
                    onChange={(e) => setNewMessageText(e.target.value)}
                    required
                    placeholder="Type encrypted courier text here..."
                    className="w-full bg-black border border-white/10 rounded-lg p-2.5 text-xs text-slate-200 placeholder-slate-700 focus:outline-none focus:border-amber-500 font-mono"
                  />
                </div>

                <button
                  type="submit"
                  disabled={isLoading || !selectedUserEmail}
                  className="w-full bg-amber-600 hover:bg-amber-700 disabled:opacity-40 text-black font-extrabold text-[10px] py-2 px-4 rounded-lg tracking-wider uppercase transition flex items-center justify-center space-x-2 cursor-pointer shadow-lg shadow-amber-500/5"
                >
                  <Send className="h-3 w-3 text-black" />
                  <span>Transmit Memo</span>
                </button>
              </form>
            </div>
          </div>
        )}

      </div>
    </div>
  );
}
