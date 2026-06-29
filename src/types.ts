export interface Asset {
  id: string;
  name: string;
  type: "computer" | "phone" | "software" | "network_device" | "printer" | "rack" | "enclosure" | "till";
  status: "active" | "inactive" | "maintenance" | "issue";
  serial: string;
  ipAddress: string;
  macAddress: string;
  ping: number;
  latency: number;
  assignedTo: string; // User Email or Name
  acceptanceStatus: "pending" | "accepted" | "declined" | "none";
  location: string;
  ports: boolean[]; // true = up, false = down
  lastSeen: string;
  rackPosition?: number; // 1 to 42 slot
  rackUHeight?: number;  // unit height, e.g., 1, 2, 4
  // Live Client Telemetry
  isLiveDevice?: boolean;
  browserSpecs?: string;
  cpuCores?: number;
  memoryGB?: number;
  latitude?: number;
  longitude?: number;
  networkSpeed?: string;
  batteryLevel?: number;
  ispName?: string;
}

export interface Ticket {
  id: string;
  title: string;
  description: string;
  status: "new" | "processing" | "pending" | "solved" | "closed";
  priority: "low" | "medium" | "high" | "urgent";
  requesterEmail: string;
  assignedTo: string;
  category: string;
  isRecurring: boolean;
  recurrenceInterval?: string; // daily, weekly, monthly
  createdAt: string;
  updatedAt: string;
}

export interface Problem {
  id: string;
  title: string;
  description: string;
  status: "open" | "investigating" | "workaround" | "resolved";
  impact: "low" | "medium" | "high" | "critical";
  createdAt: string;
}

export interface Change {
  id: string;
  title: string;
  description: string;
  status: "draft" | "pending_approval" | "scheduled" | "implemented" | "rejected";
  risk: "low" | "medium" | "high";
  isRecurring: boolean;
  recurrenceInterval?: string;
  plannedStart: string;
  plannedEnd: string;
  createdAt: string;
}

export interface Project {
  id: string;
  name: string;
  description: string;
  status: "planning" | "active" | "completed" | "on_hold";
  progress: number; // 0 - 100
  dueDate: string;
}

export interface Log {
  id: string;
  type: "security_alert" | "diagnostic" | "connection_failure" | "active_session" | "unauthorized_access";
  severity: "info" | "warning" | "critical";
  message: string;
  timestamp: string;
  details: string;
}

export interface User {
  id: string;
  name: string;
  email: string;
  role: "admin" | "technician" | "user";
  group: string;
  entity: string;
}

export interface Group {
  id: string;
  name: string;
  description: string;
}

export interface Entity {
  id: string;
  name: string;
  description: string;
}

export interface Rule {
  id: string;
  name: string;
  trigger: string;
  action: string;
  active: boolean;
}

export interface SLA {
  id: string;
  name: string;
  responseTime: number; // hours
  resolutionTime: number; // hours
}

export interface Reservation {
  id: string;
  assetId: string;
  assetName: string;
  userEmail: string;
  startTime: string;
  endTime: string;
  status: "pending" | "approved" | "rejected";
}

export interface KBArticle {
  id: string;
  title: string;
  content: string;
  category: string;
  views: number;
  createdAt: string;
}

export interface RSSFeed {
  id: string;
  title: string;
  url: string;
  category: string;
}

export interface SavedSearch {
  id: string;
  name: string;
  query: string;
  filters: string;
}

export interface Stack {
  id: string;
  name: string;
  type: "switch_stack" | "server_cluster" | "router_stack" | "storage_array";
  description: string;
  ipAddress: string;
  status: "healthy" | "degraded" | "offline" | "maintenance";
  memberAssetIds: string[];
  location: string;
  vlanId: number;
  updatedAt: string;
  createdAt: string;
}

export interface SMTPSettings {
  host: string;
  port: number;
  username: string;
  security: "none" | "ssl" | "tls";
  senderEmail: string;
  senderName: string;
  testRecipient?: string;
  enabledAlerts: {
    criticalSecurity: boolean;
    connectionFailure: boolean;
    unauthorizedAccess: boolean;
  };
}

export interface NVR {
  id: string;
  name: string;
  ipAddress: string;
  port: number;
  username: string;
  password?: string;
  channelCount: number;
  status: "online" | "offline" | "connecting";
  location: string;
  model: string;
  serialNumber: string;
  cpuTemp?: number;
  networkIn?: number;
  networkOut?: number;
  storageCapacityGB?: number;
  storageUsedGB?: number;
}

export interface Camera {
  id: string;
  nvrId: string;
  channel: number;
  name: string;
  status: "online" | "offline";
  ipAddress: string;
  resolution: string;
  fps: number;
  bitrateKbps: number;
  isRecording: boolean;
  ptzSupported: boolean;
  motionDetected: boolean;
  osdOverlay: {
    showName: boolean;
    showTime: boolean;
    customText: string;
  };
  ipAddressing?: "dhcp" | "static";
  subnetMask?: string;
  defaultGateway?: string;
  httpPort?: number;
  rtspPort?: number;
  tcpPort?: number;
  username?: string;
  password?: string;
  streamProtocol?: "rtsp" | "mjpeg" | "webrtc" | "onvif" | "hls";
  transportMode?: "udp" | "tcp";
  streamType?: "main" | "sub";
  streamPath?: string;
}

export interface Stock {
  id: string;
  name: string;
  category: string;
  quantity: number;
  unit: string;
  minLimit: number;
  location: string;
  price: number;
  updatedAt: string;
  addedBy?: string;
  addedAt?: string;
  updatedBy?: string;
  modifiedBy?: string;
  modifiedAt?: string;
}

export interface StockIssue {
  id: string;
  stockId: string;
  stockName: string;
  category: string;
  issuedTo: string;
  quantity: number;
  unit: string;
  price: number;
  issuedBy: string;
  issuedAt: string;
  createdAt: string;
  notes: string;
  stockLevelBefore: number;
  relatedArea: string;
  receiverEmail: string;
}

export interface InAppMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderEmail: string;
  receiverId: string;
  receiverEmail: string;
  receiverName: string;
  content: string;
  timestamp: string;
  isRead: boolean;
  isSystem: boolean;
  acknowledgementStatus: "pending" | "acknowledged" | "none";
  acknowledgedAt?: string;
  relatedAssetId?: string;
  relatedAssetName?: string;
  relatedStockIssueId?: string;
  relatedStockIssueName?: string;
  quantity?: number;
}




