import { initializeApp } from "firebase/app";
import { 
  getFirestore, 
  collection, 
  getDocs, 
  writeBatch, 
  doc, 
  getDocFromServer,
  setDoc,
  collectionGroup
} from "firebase/firestore";
import config from "../../firebase-applet-config.json" with { type: "json" };

const firebaseConfig = {
  apiKey: config.apiKey,
  authDomain: config.authDomain,
  projectId: config.projectId,
  storageBucket: config.storageBucket,
  messagingSenderId: config.messagingSenderId,
  appId: config.appId
};

import { getAuth } from "firebase/auth";

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, config.firestoreDatabaseId);
export const auth = getAuth(app);

// Strict validation of Firestore connection
async function testConnection() {
  try {
    await getDocFromServer(doc(db, "test", "connection"));
  } catch (error) {
    if (error instanceof Error && error.message.includes("the client is offline")) {
      console.error("Please check your Firebase configuration or network status.", error);
    }
  }
}
testConnection();

// Initial data seeder to automatically populate database collections
export async function seedDatabaseIfEmpty() {
  try {
    const assetsSnap = await getDocs(collection(db, "assets"));
    if (assetsSnap.empty) {
      console.log("[Firebase] Seeding initial IT Asset Management database...");
      const batch = writeBatch(db);

      // 1. Initial Assets
      const initialAssets = [
        {
          id: "asset_pc_01",
          name: "Core-PC-Admin",
          type: "computer",
          status: "active",
          serial: "SN-PC-7781-OP",
          ipAddress: "192.168.1.100",
          macAddress: "00:1A:2B:3C:4D:5E",
          ping: 3,
          latency: 4,
          assignedTo: "admin@company.com",
          acceptanceStatus: "accepted",
          location: "HQ - 1st Floor Admin Area",
          ports: Array(24).fill(true).map((_, i) => i !== 3 && i !== 11),
          lastSeen: new Date().toISOString()
        },
        {
          id: "asset_switch_01",
          name: "Core-Switch-01",
          type: "network_device",
          status: "active",
          serial: "SN-SW-8822-SW",
          ipAddress: "192.168.1.1",
          macAddress: "A1:B2:C3:D4:E5:F6",
          ping: 1,
          latency: 2,
          assignedTo: "tech@company.com",
          acceptanceStatus: "accepted",
          location: "Server Room A - Rack 1",
          ports: Array(24).fill(true).map((_, i) => i < 18),
          lastSeen: new Date().toISOString()
        },
        {
          id: "asset_phone_01",
          name: "CEO-VoIP-Phone",
          type: "phone",
          status: "active",
          serial: "SN-PH-1102-VP",
          ipAddress: "192.168.1.102",
          macAddress: "3C:D9:2B:A4:5E:12",
          ping: 12,
          latency: 14,
          assignedTo: "ceo@company.com",
          acceptanceStatus: "pending",
          location: "Executive Office",
          ports: [true, false],
          lastSeen: new Date().toISOString()
        },
        {
          id: "asset_printer_01",
          name: "Main-Xerox-Printer",
          type: "printer",
          status: "maintenance",
          serial: "SN-PR-5521-XR",
          ipAddress: "192.168.1.20",
          macAddress: "AA:BB:CC:DD:EE:FF",
          ping: 0,
          latency: 0,
          assignedTo: "office-floor-2@company.com",
          acceptanceStatus: "none",
          location: "Floor 2 Printer Bay",
          ports: [true],
          lastSeen: new Date().toISOString()
        },
        {
          id: "asset_till_01",
          name: "Reception-POS-Till",
          type: "till",
          status: "active",
          serial: "SN-TL-4040-TL",
          ipAddress: "192.168.1.50",
          macAddress: "88:77:66:55:44:33",
          ping: 5,
          latency: 7,
          assignedTo: "receptionist@company.com",
          acceptanceStatus: "accepted",
          location: "Front Desk Reception",
          ports: [true, true],
          lastSeen: new Date().toISOString()
        },
        {
          id: "asset_rack_01",
          name: "Operations Rack-A",
          type: "rack",
          status: "active",
          serial: "SN-RK-9001-RK",
          ipAddress: "192.168.1.2",
          macAddress: "55:55:55:55:55:55",
          ping: 2,
          latency: 3,
          assignedTo: "admin@company.com",
          acceptanceStatus: "none",
          location: "Server Room B",
          ports: Array(12).fill(true),
          lastSeen: new Date().toISOString()
        }
      ];

      initialAssets.forEach(a => {
        batch.set(doc(db, "assets", a.id), a);
      });

      // 2. Initial Helpdesk Tickets
      const initialTickets = [
        {
          id: "ticket_01",
          title: "VPN Authentication Failure",
          description: "Cannot connect to company intranet from remote access gateway. Receives TLS error.",
          status: "new",
          priority: "high",
          requesterEmail: "ceo@company.com",
          assignedTo: "Tech Supervisor",
          category: "Networking / Security",
          isRecurring: false,
          createdAt: new Date(Date.now() - 3600000 * 2).toISOString(),
          updatedAt: new Date(Date.now() - 3600000 * 2).toISOString()
        },
        {
          id: "ticket_02",
          title: "Weekly Scheduled Server Mirroring",
          description: "Routine scheduled backup mirroring check for database persistence logs.",
          status: "processing",
          priority: "low",
          requesterEmail: "system-scheduler@company.com",
          assignedTo: "Auto Worker",
          category: "Database / System",
          isRecurring: true,
          recurrenceInterval: "weekly",
          createdAt: new Date(Date.now() - 3600000 * 10).toISOString(),
          updatedAt: new Date().toISOString()
        },
        {
          id: "ticket_03",
          title: "Front Desk Till Jam",
          description: "Printer and cash register on POS Till #1 occasionally jam during transactions.",
          status: "pending",
          priority: "medium",
          requesterEmail: "receptionist@company.com",
          assignedTo: "Junior Tech",
          category: "Hardware",
          isRecurring: false,
          createdAt: new Date(Date.now() - 3600000 * 24).toISOString(),
          updatedAt: new Date(Date.now() - 3600000 * 20).toISOString()
        }
      ];

      initialTickets.forEach(t => {
        batch.set(doc(db, "tickets", t.id), t);
      });

      // 3. Initial Problems
      const initialProblems = [
        {
          id: "prob_01",
          title: "Core Switch Port Saturation",
          description: "Core Switch 1 port levels exceeding 95% bandwidth capacity during shift changes.",
          status: "investigating",
          impact: "high",
          createdAt: new Date(Date.now() - 3600000 * 48).toISOString()
        },
        {
          id: "prob_02",
          title: "SSL/TLS Root Cert Expiration",
          description: "Legacy printer servers and software systems fails SSL handshake because of deprecated TLS 1.0/1.1 protocols.",
          status: "workaround",
          impact: "medium",
          createdAt: new Date(Date.now() - 3600000 * 72).toISOString()
        }
      ];

      initialProblems.forEach(p => {
        batch.set(doc(db, "problems", p.id), p);
      });

      // 4. Initial Changes
      const initialChanges = [
        {
          id: "change_01",
          title: "Core Switch VLAN Splitting",
          description: "Split the core switch VLAN 10 into 10 (VoIP) and 20 (Data) to reduce broadcast noise.",
          status: "scheduled",
          risk: "high",
          isRecurring: false,
          plannedStart: new Date(Date.now() + 86400000 * 2).toISOString(),
          plannedEnd: new Date(Date.now() + 86400000 * 2 + 7200000).toISOString(),
          createdAt: new Date().toISOString()
        },
        {
          id: "change_02",
          title: "Recurring Log Aggregation Pruning",
          description: "Pruning old diagnostic connection logs to prevent disk saturation.",
          status: "implemented",
          risk: "low",
          isRecurring: true,
          recurrenceInterval: "monthly",
          plannedStart: new Date(Date.now() - 86400000 * 3).toISOString(),
          plannedEnd: new Date(Date.now() - 86400000 * 3 + 3600000).toISOString(),
          createdAt: new Date(Date.now() - 86400000 * 5).toISOString()
        }
      ];

      initialChanges.forEach(c => {
        batch.set(doc(db, "changes", c.id), c);
      });

      // 5. Initial Projects
      const initialProjects = [
        {
          id: "proj_01",
          name: "VLAN Broadcast Segmentation",
          description: "Analyze, plan, and deploy segmented IP blocks for administrative devices.",
          status: "active",
          progress: 65,
          dueDate: new Date(Date.now() + 86400000 * 15).toISOString()
        },
        {
          id: "proj_02",
          name: "WPA3 Enterprise Access Points Upgrade",
          description: "Replace standard WPA2 routers with high security enterprise pings.",
          status: "planning",
          progress: 15,
          dueDate: new Date(Date.now() + 86400000 * 60).toISOString()
        }
      ];

      initialProjects.forEach(p => {
        batch.set(doc(db, "projects", p.id), p);
      });

      // 6. Initial Users
      const initialUsers = [
        { id: "usr_01", name: "Sarah Connor", email: "admin@company.com", role: "admin", group: "Systems & Admin", entity: "HQ Corporate" },
        { id: "usr_02", name: "Miles Dyson", email: "tech@company.com", role: "technician", group: "Network Operations", entity: "HQ Labs" },
        { id: "usr_03", name: "John Connor", email: "ceo@company.com", role: "user", group: "Management", entity: "HQ Corporate" },
        { id: "usr_04", name: "Kate Brewster", email: "receptionist@company.com", role: "user", group: "Front Desk Support", entity: "HQ Operations" }
      ];

      initialUsers.forEach(u => {
        batch.set(doc(db, "users", u.id), u);
      });

      // 7. Initial Knowledge Base
      const initialKB = [
        {
          id: "kb_01",
          title: "How to resolve SSL handshake timeouts on office printers",
          content: "1. Navigate to Web UI of the printer via printer IP.\n2. Click Setup -> Security -> Authentications.\n3. Verify TLS 1.2 is enabled. Toggle SSL Certificate refresh to bypass connection timeouts.",
          category: "Hardware / Printer",
          views: 34,
          createdAt: new Date(Date.now() - 86400000 * 10).toISOString()
        },
        {
          id: "kb_02",
          title: "Troubleshooting Intermittent Switch Connection Dropping",
          content: "If any switch port experiences frequent drop-offs:\n- Check the real-time ping diagnostics.\n- Verify if field uniqueness or rule triggers are colliding.\n- Ensure the port has not been turned off remotely.",
          category: "Networking / Diagnostic",
          views: 78,
          createdAt: new Date(Date.now() - 86400000 * 20).toISOString()
        }
      ];

      initialKB.forEach(k => {
        batch.set(doc(db, "knowledge_base", k.id), k);
      });

      await batch.commit();
      console.log("[Firebase] Seeding completed successfully!");
    }

    // Check & seed stacks separately
    const stacksSnap = await getDocs(collection(db, "stacks"));
    if (stacksSnap.empty) {
      console.log("[Firebase] Seeding initial Stack Systems...");
      const batch = writeBatch(db);
      const initialStacks = [
        {
          id: "stack_core_01",
          name: "HQ Core Switch Stack",
          type: "switch_stack",
          description: "Primary high-capacity core switch stack managing VLAN routing and server room backbone links.",
          ipAddress: "10.0.1.1",
          status: "healthy",
          memberAssetIds: ["asset_switch_01"],
          location: "Server Room A - Rack 1",
          vlanId: 10,
          updatedAt: new Date().toISOString(),
          createdAt: new Date().toISOString()
        },
        {
          id: "stack_server_01",
          name: "Backup Server Cluster Stack",
          type: "server_cluster",
          description: "Distributed redundancy stack running database mirrors and high-availability backup storage.",
          ipAddress: "10.0.1.20",
          status: "healthy",
          memberAssetIds: ["asset_rack_01"],
          location: "Server Room B",
          vlanId: 20,
          updatedAt: new Date().toISOString(),
          createdAt: new Date().toISOString()
        }
      ];
      initialStacks.forEach(s => {
        batch.set(doc(db, "stacks", s.id), s);
      });
      await batch.commit();
      console.log("[Firebase] Stack Systems seeded successfully!");
    }

    // Check & seed stocks separately
    const stocksSnap = await getDocs(collection(db, "stocks"));
    if (stocksSnap.empty) {
      console.log("[Firebase] Seeding initial Stock Register...");
      const batch = writeBatch(db);
      const initialStocks = [
        {
          id: "STK-001",
          name: "Cat6 Ethernet Cable (1000ft spool)",
          category: "Cables",
          quantity: 12,
          unit: "spools",
          minLimit: 5,
          location: "Warehouse Shelf A3",
          price: 159.99,
          updatedAt: new Date().toISOString(),
          addedBy: "System Seeder",
          addedAt: new Date(Date.now() - 3600000 * 24 * 5).toISOString(), // 5 days ago
          modifiedBy: "System Seeder",
          modifiedAt: new Date(Date.now() - 3600000 * 24 * 5).toISOString(),
          updatedBy: "System Seeder"
        },
        {
          id: "STK-002",
          name: "Gigabit PoE Switch 24-Port",
          category: "Network Devices",
          quantity: 3,
          unit: "units",
          minLimit: 4,
          location: "Server Depot Storage B",
          price: 349.50,
          updatedAt: new Date().toISOString(),
          addedBy: "System Seeder",
          addedAt: new Date(Date.now() - 3600000 * 24 * 4).toISOString(), // 4 days ago
          modifiedBy: "System Seeder",
          modifiedAt: new Date(Date.now() - 3600000 * 24 * 4).toISOString(),
          updatedBy: "System Seeder"
        },
        {
          id: "STK-003",
          name: "Enterprise Wireless Access Point",
          category: "Network Devices",
          quantity: 8,
          unit: "units",
          minLimit: 3,
          location: "Warehouse Shelf B1",
          price: 210.00,
          updatedAt: new Date().toISOString(),
          addedBy: "System Seeder",
          addedAt: new Date(Date.now() - 3600000 * 24 * 3).toISOString(), // 3 days ago
          modifiedBy: "System Seeder",
          modifiedAt: new Date(Date.now() - 3600000 * 24 * 3).toISOString(),
          updatedBy: "System Seeder"
        },
        {
          id: "STK-004",
          name: "SFP+ 10G Transceiver Optic",
          category: "Optics",
          quantity: 15,
          unit: "units",
          minLimit: 5,
          location: "Admin Closet Drawers",
          price: 45.00,
          updatedAt: new Date().toISOString(),
          addedBy: "System Seeder",
          addedAt: new Date(Date.now() - 3600000 * 24 * 2).toISOString(), // 2 days ago
          modifiedBy: "System Seeder",
          modifiedAt: new Date(Date.now() - 3600000 * 24 * 2).toISOString(),
          updatedBy: "System Seeder"
        },
        {
          id: "STK-005",
          name: "NVR Security Storage HDD 8TB",
          category: "Storage",
          quantity: 2,
          unit: "units",
          minLimit: 3,
          location: "Server Depot Storage B",
          price: 229.00,
          updatedAt: new Date().toISOString(),
          addedBy: "System Seeder",
          addedAt: new Date(Date.now() - 3600000 * 24 * 1).toISOString(), // 1 day ago
          modifiedBy: "System Seeder",
          modifiedAt: new Date(Date.now() - 3600000 * 24 * 1).toISOString(),
          updatedBy: "System Seeder"
        }
      ];
      initialStocks.forEach(s => {
        batch.set(doc(db, "stocks", s.id), s);
      });
      await batch.commit();
      console.log("[Firebase] Stock Register seeded successfully!");
    }
  } catch (error) {
    console.error("[Firebase] Error seeding initial data:", error);
  }
}
