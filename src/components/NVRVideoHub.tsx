import React, { useState, useEffect, useRef } from "react";
import { 
  collection, doc, getDocs, onSnapshot, setDoc, addDoc, updateDoc, deleteDoc 
} from "firebase/firestore";
import { db } from "../lib/firebase";
import { NVR, Camera, Log } from "../types";
import WebRTCCamera from "./WebRTCCamera";
import { 
  Video, Play, Pause, Square, Grid, Maximize2, Trash2, Edit2, Plus, Search, 
  Compass, AlertTriangle, Shield, Volume2, VolumeX, Server, HardDrive, Cpu,
  RefreshCw, ZoomIn, ZoomOut, Check, Settings, Eye, Clock, ListFilter, 
  ChevronRight, ChevronDown, Radio, Activity, EyeOff, Save, FastForward, Rewind,
  X, AlertCircle, Info, Disc, Map, Upload, Move, ArrowUpRight, Archive, Camera as CameraIcon
} from "lucide-react";

const getMockCameras = (): Camera[] => {
  const names = [
    "Front Lobby Entrance Dome", "North Gate Perimeter PTZ", "Main Hallway Corridor Bullet", "Warehouse Delivery Gate PTZ",
    "Server Room Rack A Secure", "Cash Vault Secure Corridor", "HQ South Parking Lot Dome", "Executive Boardroom Mini",
    "Loading Dock Bay 1 Wide", "Employee Cafeteria Interior", "IT Support Lab Workstation", "HQ Roof West Perimeter",
    "West Elevator Lobby Entrance", "Reception Welcome Desk Dome", "Data Center Hot Aisle B", "Security Control Room Main"
  ];

  return Array.from({ length: 16 }).map((_, i) => {
    const id = `cam_${i + 1}`;
    const channel = i + 1;
    const isOffline = i === 5 || i === 12; // 6th and 13th cameras offline for variety
    const protocol: "rtsp" | "mjpeg" | "hls" | "webrtc" = 
      i === 4 ? "mjpeg" : 
      i === 8 ? "hls" : 
      i === 11 ? "mjpeg" : 
      i === 14 ? "hls" : "rtsp";

    let streamPath = "live/main";
    if (protocol === "hls") {
      streamPath = "live/stream.m3u8";
    } else if (protocol === "mjpeg") {
      streamPath = "mjpg/video.mjpg";
    }

    return {
      id,
      nvrId: "nvr_1",
      channel,
      name: names[i] || `CCTV Camera CH-${channel}`,
      status: isOffline ? "offline" : "online",
      ipAddress: `192.168.1.${200 + channel}`,
      resolution: i % 2 === 0 ? "1080P (1920x1080)" : "4K (3840x2160)",
      fps: 30,
      bitrateKbps: protocol === "hls" ? 3500 : protocol === "mjpeg" ? 1500 : 2500,
      isRecording: i % 3 === 0,
      ptzSupported: i % 2 === 1,
      motionDetected: i % 4 === 0,
      osdOverlay: {
        showName: true,
        showTime: true,
        customText: (names[i] || `CH-${channel}`).toUpperCase()
      },
      ipAddressing: "static",
      subnetMask: "255.255.255.0",
      defaultGateway: "192.168.1.1",
      httpPort: 80,
      rtspPort: 554,
      tcpPort: 37777,
      username: "admin",
      password: "Admin123!",
      streamProtocol: protocol,
      transportMode: "udp",
      streamType: "main",
      streamPath
    };
  });
};

interface NVRVideoHubProps {
  onAddLog: (log: Omit<Log, "id" | "timestamp">) => void;
  deviceIp?: string;
}

export default function NVRVideoHub({ onAddLog, deviceIp }: NVRVideoHubProps) {
  // Database States
  const [nvrs, setNvrs] = useState<NVR[]>([]);
  const [cameras, setCameras] = useState<Camera[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  // 📸 WEBCAM STREAM INGRESS STATES
  const [webcamActiveOnCamId, setWebcamActiveOnCamId] = useState<string | null>(null);
  const [webcamStream, setWebcamStream] = useState<MediaStream | null>(null);

  useEffect(() => {
    return () => {
      // Cleanup webcam tracks on unmount
      if (webcamStream) {
        webcamStream.getTracks().forEach(track => track.stop());
      }
    };
  }, [webcamStream]);

  const toggleWebcamStream = async (camId: string) => {
    if (webcamActiveOnCamId === camId) {
      if (webcamStream) {
        webcamStream.getTracks().forEach(track => track.stop());
      }
      setWebcamStream(null);
      setWebcamActiveOnCamId(null);
      showToast("Webcam stream feed disconnected.");
    } else {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: true });
        setWebcamStream(stream);
        setWebcamActiveOnCamId(camId);
        showToast("Webcam feed successfully injected into CCTV grid!");
        onAddLog({
          type: "diagnostic",
          severity: "info",
          message: "Webcam stream injected",
          details: `Injected local operator camera live feed into channel [${camId}].`
        });
      } catch (err) {
        showToast("Hardware Error: Access to camera was denied or not found.");
      }
    }
  };

  const getLiveStreamUrl = (camId: string) => {
    if (camId === "cam_1" || camId.includes("1")) {
      return "https://assets.mixkit.co/videos/preview/mixkit-security-camera-footage-of-a-server-room-42849-large.mp4";
    }
    if (camId === "cam_2" || camId.includes("2")) {
      return "https://assets.mixkit.co/videos/preview/mixkit-security-camera-view-of-a-street-at-night-42848-large.mp4";
    }
    if (camId === "cam_3" || camId.includes("3")) {
      return "https://assets.mixkit.co/videos/preview/mixkit-people-walking-in-a-modern-office-42815-large.mp4";
    }
    return "https://assets.mixkit.co/videos/preview/mixkit-traffic-on-a-highway-at-night-42828-large.mp4";
  };

  // 🔌 ACTIVE NIC NETWORK DISCOVERY AND CONNECTION (SADP TOOL SUITE)
  const [selectedNic, setSelectedNic] = useState<"workstation" | "nic1" | "nic2">("workstation");
  const [isNicScanning, setIsNicScanning] = useState<boolean>(false);
  const [nicScanProgress, setNicScanProgress] = useState<number>(0);
  const [nicScanLogs, setNicScanLogs] = useState<string[]>([]);
  const [discoveredCameras, setDiscoveredCameras] = useState<any[]>([]);
  const [activeNicIp, setActiveNicIp] = useState<string>("");
  const [selectedDiscoveredCam, setSelectedDiscoveredCam] = useState<any | null>(null);

  // SADP Activation/Configuration Form States
  const [activePassword, setActivePassword] = useState("");
  const [activePasswordConfirm, setActivePasswordConfirm] = useState("");
  const [activeError, setActiveError] = useState("");
  
  const [modIp, setModIp] = useState("");
  const [modSubnet, setModSubnet] = useState("");
  const [modGateway, setModGateway] = useState("");
  const [modHttpPort, setModHttpPort] = useState(80);
  const [modTcpPort, setModTcpPort] = useState(8000);
  const [modDhcp, setModDhcp] = useState(false);
  const [modPassword, setModPassword] = useState("");
  const [modError, setModError] = useState("");

  // Virtual PoE Camera Simulation States
  const [simName, setSimName] = useState("Warehouse Loading Bay 2 Bullet");
  const [simModel, setSimModel] = useState("DS-2CD2085G1-I");
  const [showSimulateForm, setShowSimulateForm] = useState(false);

  const cleanDeviceIp = deviceIp || "192.168.1.100";

  useEffect(() => {
    if (selectedNic === "workstation") {
      setActiveNicIp(cleanDeviceIp);
    } else if (selectedNic === "nic1") {
      setActiveNicIp("192.168.1.110");
    } else {
      setActiveNicIp("192.168.10.1");
    }
  }, [selectedNic, cleanDeviceIp]);

  // Persistent SADP Physical Device Pool State
  const [physicalDevices, setPhysicalDevices] = useState<any[]>(() => {
    const saved = localStorage.getItem("nvr_physical_devices");
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        // Fallback to default
      }
    }
    return [
      {
        id: "phys_cam_1",
        subnet: "192.168.1.x",
        ipAddress: "192.168.1.201",
        name: "Front Lobby Entrance Dome",
        model: "DS-2CD2143G0-I",
        status: "active",
        password: "Admin123!",
        resolution: "1080P (1920x1080)",
        fps: 30,
        bitrateKbps: 2500,
        ptzSupported: false,
        streamProtocol: "rtsp",
        transportMode: "udp",
        streamPath: "live/main",
        macAddress: "14:ab:c5:3d:e8:f1",
        serialNumber: "DS-2CD2143G0-I20260115AAWR111111111WCVU",
        softwareVersion: "V5.5.80 build 260115",
        subnetMask: "255.255.255.0",
        defaultGateway: "192.168.1.1",
        httpPort: 80,
        rtspPort: 554,
        tcpPort: 8000,
        dhcpEnabled: false
      },
      {
        id: "phys_cam_2",
        subnet: "192.168.1.x",
        ipAddress: "192.168.1.202",
        name: "North Gate Perimeter PTZ",
        model: "DS-2CD2T43G0-I5",
        status: "active",
        password: "Admin123!",
        resolution: "4K (3840x2160)",
        fps: 25,
        bitrateKbps: 6000,
        ptzSupported: true,
        streamProtocol: "rtsp",
        transportMode: "udp",
        streamPath: "h264/ch1",
        macAddress: "14:ab:c5:3d:e8:f2",
        serialNumber: "DS-2CD2T43G0-I520260210AAWR222222222WCVU",
        softwareVersion: "V5.5.82 build 260210",
        subnetMask: "255.255.255.0",
        defaultGateway: "192.168.1.1",
        httpPort: 80,
        rtspPort: 554,
        tcpPort: 8000,
        dhcpEnabled: false
      },
      {
        id: "phys_cam_3",
        subnet: "192.168.1.x",
        ipAddress: "192.168.1.203",
        name: "Main Hallway Bullet",
        model: "DS-2CD2043G0-I",
        status: "active",
        password: "Admin123!",
        resolution: "1080P (1920x1080)",
        fps: 30,
        bitrateKbps: 2000,
        ptzSupported: false,
        streamProtocol: "rtsp",
        transportMode: "tcp",
        streamPath: "media/video1",
        macAddress: "14:ab:c5:3d:e8:f3",
        serialNumber: "DS-2CD2043G0-I20260305AAWR333333333WCVU",
        softwareVersion: "V5.5.80 build 260305",
        subnetMask: "255.255.255.0",
        defaultGateway: "192.168.1.1",
        httpPort: 80,
        rtspPort: 554,
        tcpPort: 8000,
        dhcpEnabled: false
      },
      {
        id: "phys_cam_4",
        subnet: "192.168.1.x",
        ipAddress: "192.168.1.204",
        name: "Warehouse Delivery Gate",
        model: "DS-2CD2543G0-IWS",
        status: "active",
        password: "Admin123!",
        resolution: "2K (2560x1440)",
        fps: 25,
        bitrateKbps: 4000,
        ptzSupported: true,
        streamProtocol: "rtsp",
        transportMode: "udp",
        streamPath: "live/main",
        macAddress: "14:ab:c5:3d:e8:f4",
        serialNumber: "DS-2CD2543G0-IWS20260412AAWR444444444WCVU",
        softwareVersion: "V5.5.85 build 260412",
        subnetMask: "255.255.255.0",
        defaultGateway: "192.168.1.1",
        httpPort: 80,
        rtspPort: 554,
        tcpPort: 8000,
        dhcpEnabled: false
      },
      {
        id: "phys_cam_5",
        subnet: "192.168.10.x",
        ipAddress: "192.168.10.11",
        name: "Server Room Secure Rack",
        model: "DS-2CD2183G0-I",
        status: "active",
        password: "Admin123!",
        resolution: "1080P (1920x1080)",
        fps: 30,
        bitrateKbps: 1800,
        ptzSupported: false,
        streamProtocol: "rtsp",
        transportMode: "tcp",
        streamPath: "live/main",
        macAddress: "14:ab:c5:3d:e9:a1",
        serialNumber: "DS-2CD2183G0-I20260110AAWR555555555WCVU",
        softwareVersion: "V5.5.80 build 260110",
        subnetMask: "255.255.255.0",
        defaultGateway: "192.168.10.1",
        httpPort: 80,
        rtspPort: 554,
        tcpPort: 8000,
        dhcpEnabled: false
      },
      {
        id: "phys_cam_6",
        subnet: "192.168.10.x",
        ipAddress: "192.168.10.12",
        name: "Cash Vault Secure Vault",
        model: "DS-2CD3143G0-I",
        status: "active",
        password: "Admin123!",
        resolution: "4K (3840x2160)",
        fps: 20,
        bitrateKbps: 8000,
        ptzSupported: false,
        streamProtocol: "rtsp",
        transportMode: "tcp",
        streamPath: "high_def/main",
        macAddress: "14:ab:c5:3d:e9:a2",
        serialNumber: "DS-2CD3143G0-I20260215AAWR666666666WCVU",
        softwareVersion: "V5.5.80 build 260215",
        subnetMask: "255.255.255.0",
        defaultGateway: "192.168.10.1",
        httpPort: 80,
        rtspPort: 554,
        tcpPort: 8000,
        dhcpEnabled: false
      },
      // ⚠️ INACTIVE / UN-ACTIVATED Hikvision Cameras (SADP's signature concept!)
      {
        id: "phys_cam_inactive_1",
        subnet: "192.168.1.x",
        ipAddress: "192.168.1.64", // Standard default IP of Hikvision
        name: "Un-activated Hikvision Dome IPC",
        model: "DS-2CD2143G0-I",
        status: "inactive",
        password: "", // Inactive
        resolution: "4MP (2560x1440)",
        fps: 25,
        bitrateKbps: 4000,
        ptzSupported: false,
        streamProtocol: "rtsp",
        transportMode: "udp",
        streamPath: "live/main",
        macAddress: "14:ab:c5:5e:1a:2b",
        serialNumber: "DS-2CD2143G0-I20260601AAWR999999999WCVU",
        softwareVersion: "V5.5.90 build 260601",
        subnetMask: "255.255.255.0",
        defaultGateway: "192.168.1.1",
        httpPort: 80,
        rtspPort: 554,
        tcpPort: 8000,
        dhcpEnabled: false
      },
      {
        id: "phys_cam_inactive_2",
        subnet: "192.168.10.x",
        ipAddress: "192.168.10.64", // Standard default IP of Hikvision on Subnet 10
        name: "Un-activated Hikvision Bullet IPC",
        model: "DS-2CD2043G0-I",
        status: "inactive",
        password: "",
        resolution: "4MP (2560x1440)",
        fps: 25,
        bitrateKbps: 4000,
        ptzSupported: false,
        streamProtocol: "rtsp",
        transportMode: "udp",
        streamPath: "live/main",
        macAddress: "14:ab:c5:5e:3c:4d",
        serialNumber: "DS-2CD2043G0-I20260605AAWR888888888WCVU",
        softwareVersion: "V5.5.90 build 260605",
        subnetMask: "255.255.255.0",
        defaultGateway: "192.168.10.1",
        httpPort: 80,
        rtspPort: 554,
        tcpPort: 8000,
        dhcpEnabled: false
      },
      {
        id: "phys_cam_7",
        subnet: "192.168.10.x",
        ipAddress: "192.168.10.13",
        name: "Loading Dock Panoramic",
        model: "DS-2CD2345G0P-I",
        status: "active",
        password: "Admin123!",
        resolution: "2K (2560x1440)",
        fps: 25,
        bitrateKbps: 3500,
        ptzSupported: true,
        streamProtocol: "rtsp",
        transportMode: "udp",
        streamPath: "live/channel1",
        macAddress: "14:ab:c5:3d:e9:a3",
        serialNumber: "DS-2CD2345G0P-I20260315AAWR777777777WCVU",
        softwareVersion: "V5.5.83 build 260315",
        subnetMask: "255.255.255.0",
        defaultGateway: "192.168.10.1",
        httpPort: 80,
        rtspPort: 554,
        tcpPort: 8000,
        dhcpEnabled: false
      },
      {
        id: "phys_cam_8",
        subnet: "192.168.10.x",
        ipAddress: "192.168.10.14",
        name: "Office West Corridor",
        model: "DS-2CD2123G0-I",
        status: "active",
        password: "Admin123!",
        resolution: "1080P (1920x1080)",
        fps: 30,
        bitrateKbps: 2200,
        ptzSupported: false,
        streamProtocol: "rtsp",
        transportMode: "udp",
        streamPath: "live/main",
        macAddress: "14:ab:c5:3d:e9:a4",
        serialNumber: "DS-2CD2123G0-I20260420AAWR000000000WCVU",
        softwareVersion: "V5.5.80 build 260420",
        subnetMask: "255.255.255.0",
        defaultGateway: "192.168.10.1",
        httpPort: 80,
        rtspPort: 554,
        tcpPort: 8000,
        dhcpEnabled: false
      }
    ];
  });

  // Keep localStorage updated with physicalDevices configuration
  useEffect(() => {
    localStorage.setItem("nvr_physical_devices", JSON.stringify(physicalDevices));
  }, [physicalDevices]);

  const handleSelectDiscoveredCam = (cam: any) => {
    setSelectedDiscoveredCam(cam);
    setActivePassword("");
    setActivePasswordConfirm("");
    setActiveError("");
    setModError("");
    
    // Pre-populate modification fields
    setModIp(cam.ipAddress);
    setModSubnet(cam.subnetMask || "255.255.255.0");
    setModGateway(cam.defaultGateway || "192.168.1.1");
    setModHttpPort(cam.httpPort || 80);
    setModTcpPort(cam.tcpPort || 8000);
    setModDhcp(cam.dhcpEnabled || false);
    setModPassword("");
  };

  // Watch modDhcp to simulate DHCP server address assignment on save
  useEffect(() => {
    if (modDhcp && selectedDiscoveredCam) {
      const subnetPrefix = activeNicIp.substring(0, activeNicIp.lastIndexOf("."));
      setModIp(`${subnetPrefix}.${Math.floor(150 + Math.random() * 90)}`);
      setModSubnet("255.255.255.0");
      setModGateway(`${subnetPrefix}.1`);
    }
  }, [modDhcp, activeNicIp, selectedDiscoveredCam]);

  const runActiveNicScan = async () => {
    setIsNicScanning(true);
    setNicScanProgress(0);
    setDiscoveredCameras([]);
    setSelectedDiscoveredCam(null);
    setNicScanLogs([`[SADP-INIT] Initializing Search Active Devices Protocol (SADP) engine...`]);

    const logSteps = [
      `[SADP-LINK] Scanning via local NIC interface IP: ${activeNicIp}`,
      `[SADP-SOCKET] Transmitting SADP multicast probe (XML payload) to 239.255.255.250:37020...`,
      `[SADP-RECV] Listening for local L2 device announcement responses...`,
      `[SADP-ARP] Interrogating link-layer ARP cache and matching discovered hardware MACs...`,
      `[SADP-DECODE] Decoding device models, serial numbers, firmware versions, and activation states...`
    ];

    for (let i = 0; i < logSteps.length; i++) {
      await new Promise(r => setTimeout(r, 200));
      setNicScanLogs(prev => [...prev, logSteps[i]]);
      setNicScanProgress(Math.floor(((i + 1) / logSteps.length) * 100));
    }

    const matches = physicalDevices.filter(dev => {
      if (selectedNic === "nic2") {
        return dev.subnet === "192.168.10.x";
      } else {
        return dev.subnet === "192.168.1.x";
      }
    });

    await new Promise(r => setTimeout(r, 100));
    setDiscoveredCameras(matches);
    setNicScanLogs(prev => [
      ...prev,
      `[SADP-COMPLETE] Broadcast completed. Discovered ${matches.length} active devices in segment!`
    ]);
    setIsNicScanning(false);
  };

  const handleActivateDevice = () => {
    if (!selectedDiscoveredCam) return;
    if (!activePassword) {
      setActiveError("Password is required.");
      return;
    }
    if (activePassword.length < 6) {
      setActiveError("Password must be at least 6 characters.");
      return;
    }
    if (activePassword !== activePasswordConfirm) {
      setActiveError("Passwords do not match.");
      return;
    }

    const updatedDevices = physicalDevices.map(dev => {
      if (dev.id === selectedDiscoveredCam.id) {
        return {
          ...dev,
          status: "active",
          password: activePassword
        };
      }
      return dev;
    });

    setPhysicalDevices(updatedDevices);
    
    // Also update discovered cameras list
    setDiscoveredCameras(prev => prev.map(c => {
      if (c.id === selectedDiscoveredCam.id) {
        return { ...c, status: "active", password: activePassword };
      }
      return c;
    }));

    const updatedCam = { ...selectedDiscoveredCam, status: "active", password: activePassword };
    handleSelectDiscoveredCam(updatedCam);

    onAddLog({
      type: "diagnostic",
      severity: "info",
      message: `Activated CCTV Node: ${selectedDiscoveredCam.name}`,
      details: `Initialized Hikvision-compatible SADP activation. Secure admin credentials saved. Device is now ACTIVE.`
    });

    showToast(`Successfully activated device ${selectedDiscoveredCam.name}!`);
  };

  const handleModifyNetworkSettings = () => {
    if (!selectedDiscoveredCam) return;
    if (!modPassword) {
      setModError("Admin Password is required to commit network changes.");
      return;
    }

    const originalDevice = physicalDevices.find(d => d.id === selectedDiscoveredCam.id);
    const expectedPassword = originalDevice?.password || "Admin123!";
    
    if (modPassword !== expectedPassword) {
      setModError("Authentication failed: Invalid admin password.");
      return;
    }

    const ipReg = /^(\d{1,3}\.){3}\d{1,3}$/;
    if (!ipReg.test(modIp) || !ipReg.test(modSubnet) || !ipReg.test(modGateway)) {
      setModError("Invalid IPv4 address format.");
      return;
    }

    const updatedSubnet = modIp.substring(0, modIp.lastIndexOf(".")) + ".x";
    
    const updatedDevices = physicalDevices.map(dev => {
      if (dev.id === selectedDiscoveredCam.id) {
        return {
          ...dev,
          ipAddress: modIp,
          subnetMask: modSubnet,
          defaultGateway: modGateway,
          httpPort: Number(modHttpPort),
          tcpPort: Number(modTcpPort),
          dhcpEnabled: modDhcp,
          subnet: updatedSubnet
        };
      }
      return dev;
    });

    setPhysicalDevices(updatedDevices);

    // Update discovered list
    setDiscoveredCameras(prev => prev.map(c => {
      if (c.id === selectedDiscoveredCam.id) {
        return {
          ...c,
          ipAddress: modIp,
          subnetMask: modSubnet,
          defaultGateway: modGateway,
          httpPort: Number(modHttpPort),
          tcpPort: Number(modTcpPort),
          dhcpEnabled: modDhcp,
          subnet: updatedSubnet
        };
      }
      return c;
    }));

    const updatedCam = {
      ...selectedDiscoveredCam,
      ipAddress: modIp,
      subnetMask: modSubnet,
      defaultGateway: modGateway,
      httpPort: Number(modHttpPort),
      tcpPort: Number(modTcpPort),
      dhcpEnabled: modDhcp,
      subnet: updatedSubnet
    };
    setSelectedDiscoveredCam(updatedCam);
    setModPassword("");
    setModError("");

    onAddLog({
      type: "diagnostic",
      severity: "info",
      message: `Modified CCTV Network Settings: ${selectedDiscoveredCam.name}`,
      details: `Hikvision SADP parameters written. IP updated to ${modIp}, Gateway: ${modGateway}, Subnet Mask: ${modSubnet}, DHCP: ${modDhcp ? "Enabled" : "Disabled"}.`
    });

    showToast(`Successfully modified network parameters for ${selectedDiscoveredCam.name}!`);
  };

  const handleSimulatePoECamera = () => {
    if (!simName.trim()) return;

    const prefix = activeNicIp.startsWith("192.168.10.") ? "192.168.10." : "192.168.1.";
    const has64 = physicalDevices.some(d => d.ipAddress === prefix + "64");
    const lastOctet = has64 ? Math.floor(Math.random() * 150) + 70 : 64;
    const ipAddress = prefix + lastOctet;

    const macEnd = Array.from({ length: 3 }).map(() => Math.floor(Math.random() * 256).toString(16).padStart(2, "0")).join(":");
    const macAddress = `14:ab:c5:${macEnd}`;
    const serialNum = `DS-2CD${Math.floor(1000 + Math.random() * 9000)}G0-${Math.floor(20260000 + Math.random() * 10000)}AAWR${Math.floor(100000 + Math.random() * 900000)}WCVU`;

    const newDevice = {
      id: `phys_cam_sim_${Date.now()}`,
      subnet: prefix + "x",
      ipAddress: ipAddress,
      name: simName,
      model: simModel,
      status: "inactive",
      password: "",
      resolution: "4MP (2560x1440)",
      fps: 25,
      bitrateKbps: 4000,
      ptzSupported: simName.toLowerCase().includes("ptz"),
      streamProtocol: "rtsp",
      transportMode: "udp",
      streamPath: "live/main",
      macAddress: macAddress,
      serialNumber: serialNum,
      softwareVersion: "V5.5.95 build 260620",
      subnetMask: "255.255.255.0",
      defaultGateway: prefix + "1",
      httpPort: 80,
      rtspPort: 554,
      tcpPort: 8000,
      dhcpEnabled: false
    };

    setPhysicalDevices(prev => [...prev, newDevice]);
    
    setShowSimulateForm(false);
    setSimName("Warehouse Loading Bay 2 Bullet");
    
    if (discoveredCameras.length > 0) {
      setDiscoveredCameras(prev => [...prev, newDevice]);
    }

    onAddLog({
      type: "diagnostic",
      severity: "info",
      message: `Simulated Camera Connected: ${simName}`,
      details: `Physically plugged virtual CCTV camera node into switch segment. Mac: ${macAddress}, IP Address: ${ipAddress} (Pending SADP activation).`
    });

    showToast(`Plugged ${simName} into physical local network! Run a scan to discover it.`);
  };

  const connectPhysicalCameraToNvr = async (physCam: any) => {
    if (!importNvrId) return;
    try {
      if (physCam.status === "inactive") {
        showToast(`Warning: Device [${physCam.ipAddress}] is INACTIVE. You must activate it with a password before enrolling.`);
        return;
      }

      // Subnet validation (SADP scenario: must be in same IP subnet range unless DHCP is active)
      const activeSubnetPrefix = activeNicIp.substring(0, activeNicIp.lastIndexOf("."));
      const camSubnetPrefix = physCam.ipAddress.substring(0, physCam.ipAddress.lastIndexOf("."));
      if (activeSubnetPrefix !== camSubnetPrefix) {
        showToast(`Warning: Subnet mismatch! Device IP is ${physCam.ipAddress}, but NVR segment is on ${activeNicIp}. Modify IP first or enable DHCP.`);
        return;
      }

      const alreadyExists = cameras.some(c => c.nvrId === importNvrId && c.ipAddress === physCam.ipAddress);
      if (alreadyExists) {
        showToast(`Camera on ${physCam.ipAddress} is already connected to this NVR.`);
        return;
      }

      const existingCams = cameras.filter(c => c.nvrId === importNvrId);
      const nextChannel = existingCams.length > 0 ? Math.max(...existingCams.map(c => c.channel)) + 1 : 1;

      if (nextChannel > 64) {
        showToast("NVR channel limit reached!");
        return;
      }

      const camId = `cam_${importNvrId}_ch_${nextChannel}_${Date.now()}`;
      const newCam: Camera = {
        id: camId,
        nvrId: importNvrId,
        channel: nextChannel,
        name: `${physCam.name} [CH ${nextChannel}]`,
        status: "online",
        ipAddress: physCam.ipAddress,
        resolution: physCam.resolution,
        fps: physCam.fps,
        bitrateKbps: physCam.bitrateKbps,
        isRecording: true,
        ptzSupported: physCam.ptzSupported,
        motionDetected: false,
        osdOverlay: {
          showName: true,
          showTime: true,
          customText: physCam.name.toUpperCase().substring(0, 12)
        },
        ipAddressing: physCam.dhcpEnabled ? "dhcp" : "static",
        subnetMask: physCam.subnetMask || "255.255.255.0",
        defaultGateway: physCam.defaultGateway || activeNicIp,
        httpPort: physCam.httpPort || 80,
        rtspPort: physCam.rtspPort || 554,
        tcpPort: physCam.tcpPort || 8000,
        username: "admin",
        password: physCam.password || "Admin123!",
        streamProtocol: physCam.streamProtocol,
        transportMode: physCam.transportMode,
        streamType: "main",
        streamPath: physCam.streamPath
      };

      await setDoc(doc(db, "cameras", camId), newCam);

      onAddLog({
        type: "diagnostic",
        severity: "info",
        message: `Connected CCTV Camera: ${physCam.name}`,
        details: `Established secure stream channel link from NIC interface ${activeNicIp} to NVR host on IP ${physCam.ipAddress} (CH ${nextChannel}).`
      });

      showToast(`Connected ${physCam.name} to NVR channel slot ${nextChannel}`);
    } catch (err: any) {
      showToast(`Failed to connect camera: ${err.message}`);
    }
  };

  const connectAllDiscoveredCameras = async () => {
    if (discoveredCameras.length === 0) return;
    showToast(`Connecting ${discoveredCameras.length} cameras...`);
    for (const cam of discoveredCameras) {
      await connectPhysicalCameraToNvr(cam);
    }
    setShowImportChannelsModal(false);
  };

  // Layout & Viewing Modes
  const [currentMode, setCurrentMode] = useState<"live" | "playback" | "map">("live");
  const [gridSize, setGridSize] = useState<1 | 4 | 9 | 16>(4);
  const [activeCellIndex, setActiveCellIndex] = useState<number>(0);
  const [cellAssignments, setCellAssignments] = useState<{ [key: number]: string }>({
    0: "cam_1", // Default assignments
    1: "cam_2",
    2: "cam_3",
    3: "cam_4",
    4: "cam_5",
    5: "cam_6",
    6: "cam_7",
    7: "cam_8",
    8: "cam_9",
    9: "cam_10",
    10: "cam_11",
    11: "cam_12",
    12: "cam_13",
    13: "cam_14",
    14: "cam_15",
    15: "cam_16",
  });

  // Snapshot visual feedback & detail modal
  const [activeSnapshot, setActiveSnapshot] = useState<{
    cameraName: string;
    cameraIp: string;
    timestamp: string;
    imageSrc: string;
  } | null>(null);
  const [shutterFlashId, setShutterFlashId] = useState<string | null>(null);

  const [floorplanMapRemoved, setFloorplanMapRemoved] = useState<boolean>(() => {
    return localStorage.getItem("nvr_floorplan_map_removed") === "true";
  });

  // Bulk action states
  const [selectedCameraIds, setSelectedCameraIds] = useState<string[]>([]);
  const [refreshingCameraIds, setRefreshingCameraIds] = useState<string[]>([]);
  const [showSnapshotExportModal, setShowSnapshotExportModal] = useState<boolean>(false);
  const [exportedCams, setExportedCams] = useState<Camera[]>([]);
  const [isDownloadingZip, setIsDownloadingZip] = useState<boolean>(false);

  // Interactive Floorplan Map states
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const [mapImageSrc, setMapImageSrc] = useState<string | null>(() => {
    return localStorage.getItem("nvr_floorplan_map") || null;
  });
  const [archivedImages, setArchivedImages] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem("nvr_archived_images");
      return saved ? JSON.parse(saved) : [];
    } catch (e) {
      return [];
    }
  });

  useEffect(() => {
    localStorage.setItem("nvr_archived_images", JSON.stringify(archivedImages));
  }, [archivedImages]);
  const [placedCameras, setPlacedCameras] = useState<{ id: string; x: number; y: number }[]>(() => {
    const saved = localStorage.getItem("nvr_placed_cameras");
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        return [];
      }
    }
    // Default placements
    return [
      { id: "cam_1", x: 25, y: 35 },
      { id: "cam_2", x: 70, y: 25 },
      { id: "cam_3", x: 30, y: 75 },
      { id: "cam_4", x: 80, y: 70 }
    ];
  });
  const [activeDraggingCamId, setActiveDraggingCamId] = useState<string | null>(null);
  const [selectedExpandedCamera, setSelectedExpandedCamera] = useState<Camera | null>(null);
  const [isHandshaking, setIsHandshaking] = useState<boolean>(false);
  const [handshakeLogs, setHandshakeLogs] = useState<string[]>([]);

  useEffect(() => {
    if (selectedExpandedCamera) {
      setIsHandshaking(true);
      setHandshakeLogs([`[INIT] Opening socket connection to ${selectedExpandedCamera.ipAddress}...`]);
      
      const p = selectedExpandedCamera.streamProtocol || "rtsp";
      const u = selectedExpandedCamera.username || "admin";
      const port = p === "rtsp" ? (selectedExpandedCamera.rtspPort || 554) : (selectedExpandedCamera.httpPort || 80);
      
      const steps = [
        `[TCP] SYN sent to ${selectedExpandedCamera.ipAddress}:${port}`,
        `[TCP] Connection established. Initializing ${p.toUpperCase()} handshake...`,
        p === "rtsp" 
          ? `[RTSP] C -> S: DESCRIBE rtsp://${selectedExpandedCamera.ipAddress}/live`
          : p === "mjpeg"
            ? `[HTTP] GET /mjpg/video.mjpg HTTP/1.1`
            : p === "webrtc"
              ? `[WebRTC] Creating RTCPeerConnection, gathering ICE candidates...`
              : `[SOAP] Sending ONVIF GetStreamUri Request...`,
        p === "rtsp"
          ? `[RTSP] S -> C: RTSP/1.0 200 OK (SDP payload H.264/AAC)`
          : p === "webrtc"
            ? `[WebRTC] ICE Negotiation complete. SDP Offer-Answer exchanged.`
            : `[MEDIA] Response header received: multipart/x-mixed-replace`,
        `[STREAM] Negotiated profile: ${selectedExpandedCamera.resolution} @ ${selectedExpandedCamera.fps}fps`,
        `[STREAM] Buffering decoding pipeline... Feed active.`
      ];

      let delay = 150;
      const timers: any[] = [];
      steps.forEach((stepText, idx) => {
        const t = setTimeout(() => {
          setHandshakeLogs(prev => [...prev, stepText]);
          if (idx === steps.length - 1) {
            setIsHandshaking(false);
          }
        }, delay);
        timers.push(t);
        delay += 180;
      });

      return () => {
        timers.forEach(clearTimeout);
      };
    }
  }, [selectedExpandedCamera]);

  useEffect(() => {
    localStorage.setItem("nvr_placed_cameras", JSON.stringify(placedCameras));
  }, [placedCameras]);

  useEffect(() => {
    if (mapImageSrc) {
      localStorage.setItem("nvr_floorplan_map", mapImageSrc);
    } else {
      localStorage.removeItem("nvr_floorplan_map");
    }
  }, [mapImageSrc]);

  // UI Selection States
  const [selectedNvrId, setSelectedNvrId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [expandedNvrs, setExpandedNvrs] = useState<{ [key: string]: boolean }>({});
  
  // Modals / Modifiers
  const [showAddNvrModal, setShowAddNvrModal] = useState<boolean>(false);
  const [showAddCameraModal, setShowAddCameraModal] = useState<boolean>(false);
  const [showEditNvrModal, setShowEditNvrModal] = useState<boolean>(false);
  const [showEditCameraModal, setShowEditCameraModal] = useState<boolean>(false);
  const [showImportChannelsModal, setShowImportChannelsModal] = useState<boolean>(false);
  const [importNvrId, setImportNvrId] = useState<string>("");
  const [importChannelsCount, setImportChannelsCount] = useState<number>(4);
  const [editingNvr, setEditingNvr] = useState<NVR | null>(null);
  const [editingCamera, setEditingCamera] = useState<Camera | null>(null);

  // Deletion Confirmation Modal States
  const [showRemoveMapConfirm, setShowRemoveMapConfirm] = useState<boolean>(false);
  const [showConfirmDeleteModal, setShowConfirmDeleteModal] = useState<boolean>(false);
  const [deleteTargetType, setDeleteTargetType] = useState<"nvr" | "camera" | null>(null);
  const [deleteTargetId, setDeleteTargetId] = useState<string>("");
  const [deleteTargetName, setDeleteTargetName] = useState<string>("");
  const [deleteExtraInfo, setDeleteExtraInfo] = useState<string>("");
  
  // Form fields: NVR
  const [nvrName, setNvrName] = useState<string>("");
  const [nvrIp, setNvrIp] = useState<string>("");
  const [nvrPort, setNvrPort] = useState<number>(8000);
  const [nvrUser, setNvrUser] = useState<string>("admin");
  const [nvrPass, setNvrPass] = useState<string>("Admin123!");
  const [nvrModel, setNvrModel] = useState<string>("DS-9664NXI-I8");
  const [nvrChannels, setNvrChannels] = useState<number>(16);
  const [nvrLocation, setNvrLocation] = useState<string>("Server Room B");

  // Edit Form fields: NVR
  const [editNvrName, setEditNvrName] = useState<string>("");
  const [editNvrIp, setEditNvrIp] = useState<string>("");
  const [editNvrPort, setEditNvrPort] = useState<number>(8000);
  const [editNvrUser, setEditNvrUser] = useState<string>("admin");
  const [editNvrPass, setEditNvrPass] = useState<string>("Admin123!");
  const [editNvrModel, setEditNvrModel] = useState<string>("");
  const [editNvrChannels, setEditNvrChannels] = useState<number>(16);
  const [editNvrLocation, setEditNvrLocation] = useState<string>("");
  const [editNvrStatus, setEditNvrStatus] = useState<"online" | "offline" | "connecting">("online");

  // Form fields: Camera
  const [camNvrId, setCamNvrId] = useState<string>("");
  const [camChannel, setCamChannel] = useState<number>(1);
  const [camName, setCamName] = useState<string>("");
  const [camIp, setCamIp] = useState<string>("");
  const [camResolution, setCamResolution] = useState<string>("1080P (1925x1080)");
  const [camFps, setCamFps] = useState<number>(30);
  const [camBitrate, setCamBitrate] = useState<number>(4096);
  const [camPtz, setCamPtz] = useState<boolean>(true);
  const [camIpAddressing, setCamIpAddressing] = useState<"dhcp" | "static">("dhcp");
  const [camSubnetMask, setCamSubnetMask] = useState<string>("255.255.255.0");
  const [camDefaultGateway, setCamDefaultGateway] = useState<string>("192.168.10.1");
  const [camHttpPort, setCamHttpPort] = useState<number>(80);
  const [camRtspPort, setCamRtspPort] = useState<number>(554);
  const [camTcpPort, setCamTcpPort] = useState<number>(37777);
  const [camUsername, setCamUsername] = useState<string>("admin");
  const [camPassword, setCamPassword] = useState<string>("Admin123!");
  const [camStreamProtocol, setCamStreamProtocol] = useState<"rtsp" | "mjpeg" | "webrtc" | "onvif" | "hls">("rtsp");
  const [camTransportMode, setCamTransportMode] = useState<"udp" | "tcp">("udp");
  const [camStreamType, setCamStreamType] = useState<"main" | "sub">("main");
  const [camStreamPath, setCamStreamPath] = useState<string>("");

  // Edit Form fields: Camera
  const [editCamNvrId, setEditCamNvrId] = useState<string>("");
  const [editCamChannel, setEditCamChannel] = useState<number>(1);
  const [editCamName, setEditCamName] = useState<string>("");
  const [editCamIp, setEditCamIp] = useState<string>("");
  const [editCamResolution, setEditCamResolution] = useState<string>("1080P (1925x1080)");
  const [editCamFps, setEditCamFps] = useState<number>(30);
  const [editCamBitrate, setEditCamBitrate] = useState<number>(4096);
  const [editCamPtz, setEditCamPtz] = useState<boolean>(true);
  const [editCamStatus, setEditCamStatus] = useState<"online" | "offline">("online");
  const [editCamIpAddressing, setEditCamIpAddressing] = useState<"dhcp" | "static">("dhcp");
  const [editCamSubnetMask, setEditCamSubnetMask] = useState<string>("255.255.255.0");
  const [editCamDefaultGateway, setEditCamDefaultGateway] = useState<string>("192.168.10.1");
  const [editCamHttpPort, setEditCamHttpPort] = useState<number>(80);
  const [editCamRtspPort, setEditCamRtspPort] = useState<number>(554);
  const [editCamTcpPort, setEditCamTcpPort] = useState<number>(37777);
  const [editCamUsername, setEditCamUsername] = useState<string>("admin");
  const [editCamPassword, setEditCamPassword] = useState<string>("Admin123!");
  const [editCamStreamProtocol, setEditCamStreamProtocol] = useState<"rtsp" | "mjpeg" | "webrtc" | "onvif" | "hls">("rtsp");
  const [editCamTransportMode, setEditCamTransportMode] = useState<"udp" | "tcp">("udp");
  const [editCamStreamType, setEditCamStreamType] = useState<"main" | "sub">("main");
  const [editCamStreamPath, setEditCamStreamPath] = useState<string>("");

  // Show/Hide Password states
  const [showNvrPass, setShowNvrPass] = useState<boolean>(false);
  const [showEditNvrPass, setShowEditNvrPass] = useState<boolean>(false);
  const [showCamPass, setShowCamPass] = useState<boolean>(false);
  const [showEditCamPass, setShowEditCamPass] = useState<boolean>(false);

  // Test Connection states
  const [isTestingConnect, setIsTestingConnect] = useState<boolean>(false);
  const [testConnectStatus, setTestConnectStatus] = useState<"success" | "error" | null>(null);
  const [testConnectMessage, setTestConnectMessage] = useState<string>("");

  const resetTestConnect = () => {
    setIsTestingConnect(false);
    setTestConnectStatus(null);
    setTestConnectMessage("");
  };


  // Stream simulation states
  const [ptzOffsets, setPtzOffsets] = useState<{ [key: string]: { x: number; y: number; zoom: number } }>({});
  const [ptzSpeed, setPtzSpeed] = useState<number>(4);
  const [selectedStreamType, setSelectedStreamType] = useState<"main" | "sub">("main");
  const [soundAlerts, setSoundAlerts] = useState<boolean>(false);
  const [alarmFeeds, setAlarmFeeds] = useState<{ id: string; time: string; camName: string; type: string; info: string }[]>([]);

  // Playback timeline parameters
  const [playbackTime, setPlaybackTime] = useState<number>(36000); // Start at 10:00 AM (in seconds)
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1); // 1x, 2x, 4x, 8x
  const [isPlaying, setIsPlaying] = useState<boolean>(true);

  // Simulated targets coordinates for bounding box animations
  const [simulatedPedestrians, setSimulatedPedestrians] = useState<{ [key: string]: { x: number; y: number; label: string; width: number; height: number }[] }>({});

  // Helper to generate HDDs for an NVR deterministically
  const generateHddsForNvr = (nvr: NVR) => {
    let hash = 0;
    const str = nvr.id + nvr.serialNumber;
    for (let i = 0; i < str.length; i++) {
      hash = str.charCodeAt(i) + ((hash << 5) - hash);
    }
    const absHash = Math.abs(hash);

    // Bay count based on NVR channel limit: e.g. 2, 4 or 8 bays
    const bayCount = nvr.channelCount <= 8 ? 2 : nvr.channelCount <= 16 ? 4 : 8;
    const capacityGB = (absHash % 2 === 0) ? 4000 : 2000;

    const list = [];
    for (let b = 1; b <= bayCount; b++) {
      const usedPerc = 45 + ((absHash + b * 13) % 40); // 45% to 85% used
      const usedGB = Math.round((capacityGB * usedPerc) / 100);
      const tempC = 36 + ((absHash + b * 7) % 12); // 36°C to 48°C
      list.push({
        id: `hdd_${nvr.id}_bay_${b}`,
        bay: `Bay ${b}`,
        capacityGB,
        usedGB,
        tempC,
        status: "Healthy (RAID-5)"
      });
    }
    return list;
  };

  const activeNvrObj = nvrs.find(n => n.id === selectedNvrId) || nvrs[0];

  const getHddsForNvr = (nvr: NVR) => {
    if (!nvr) return [];
    const bayCount = nvr.channelCount <= 8 ? 2 : nvr.channelCount <= 16 ? 4 : 8;
    const totalCapacity = nvr.storageCapacityGB ?? (nvr.channelCount <= 8 ? 4000 : nvr.channelCount <= 16 ? 8000 : 16000);
    const totalUsed = nvr.storageUsedGB ?? Math.round(totalCapacity * 0.65);
    const bayCapacity = Math.round(totalCapacity / bayCount);
    
    const list = [];
    let remainingUsed = totalUsed;
    for (let b = 1; b <= bayCount; b++) {
      let bayUsed = 0;
      if (remainingUsed > 0) {
        if (b === bayCount) {
          bayUsed = remainingUsed;
        } else {
          bayUsed = Math.min(bayCapacity, Math.round(remainingUsed / (bayCount - b + 1)));
          remainingUsed -= bayUsed;
        }
      }
      list.push({
        id: `hdd_${nvr.id}_bay_${b}`,
        bay: `Bay ${b}`,
        capacityGB: bayCapacity,
        usedGB: bayUsed,
        tempC: nvr.cpuTemp ? Math.round(nvr.cpuTemp - 4 + b) : 40,
        status: totalUsed === 0 ? "Healthy (Formatted RAID-5)" : "Healthy (RAID-5)"
      });
    }
    return list;
  };

  const hdds = activeNvrObj ? getHddsForNvr(activeNvrObj) : [];

  // Real-time System Health States directly pulled from live Firestore document
  const [ambientCpuJitter, setAmbientCpuJitter] = useState<number>(0);
  const [ambientNetInJitter, setAmbientNetInJitter] = useState<number>(0);
  const [ambientNetOutJitter, setAmbientNetOutJitter] = useState<number>(0);

  const baseCpuTemp = activeNvrObj?.cpuTemp ?? 44.8;
  const baseNetworkIn = activeNvrObj?.networkIn ?? 38.2;
  const baseNetworkOut = activeNvrObj?.networkOut ?? 12.4;

  const cpuTemp = Number((baseCpuTemp + ambientCpuJitter).toFixed(1));
  const networkIn = Number((baseNetworkIn + ambientNetInJitter).toFixed(1));
  const networkOut = Number((baseNetworkOut + ambientNetOutJitter).toFixed(1));

  // Audio Context helper for simulated iVMS beep alerts
  const playBeep = (freq: number = 880, duration: number = 150) => {
    if (!soundAlerts) return;
    try {
      const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
      gain.gain.setValueAtTime(0.05, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.00001, audioCtx.currentTime + duration / 1000);
      osc.start();
      osc.stop(audioCtx.currentTime + duration / 1000);
    } catch (e) {
      // Ignored browser audio policy block
    }
  };

  // Toast notification state
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage(prev => prev === msg ? null : prev);
    }, 4000);
  };

  // Database Connection on mount
  useEffect(() => {
    setIsLoading(true);

    const unsubscribeNvrs = onSnapshot(collection(db, "nvrs"), async (snapshot) => {
      let nvrList = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as NVR));
      setNvrs(nvrList);
      if (nvrList.length > 0) {
        setExpandedNvrs(prev => ({ [nvrList[0].id]: true, ...prev }));
      }

      // Check and update any NVRs lacking real metrics directly in Firestore to make them real connected NVRs
      nvrList.forEach(async (nvr) => {
        if (nvr.cpuTemp === undefined || nvr.storageCapacityGB === undefined) {
          const hashVal = nvr.serialNumber.split("").reduce((acc, char) => acc + char.charCodeAt(0), 0);
          const baseCapacity = nvr.channelCount <= 8 ? 4000 : nvr.channelCount <= 16 ? 8000 : 16000;
          const baseUsed = Math.round(baseCapacity * (0.45 + (hashVal % 35) / 100));
          const initialCpuTemp = 42 + (hashVal % 10);
          const initialNetIn = 30 + (hashVal % 25);
          const initialNetOut = 10 + (hashVal % 10);

          try {
            await updateDoc(doc(db, "nvrs", nvr.id), {
              cpuTemp: initialCpuTemp,
              networkIn: initialNetIn,
              networkOut: initialNetOut,
              storageCapacityGB: baseCapacity,
              storageUsedGB: baseUsed,
            });
          } catch (e) {
            console.error("Failed to seed real NVR health in Firestore", e);
          }
        }
      });
    });

    const unsubscribeCameras = onSnapshot(collection(db, "cameras"), (snapshot) => {
      const camList = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Camera));
      if (camList.length === 0) {
        setCameras(getMockCameras());
      } else {
        setCameras(camList);
      }
      setIsLoading(false);
    });

    return () => {
      unsubscribeNvrs();
      unsubscribeCameras();
    };
  }, []);

  // Auto-refresh camera connection status every 10 seconds
  useEffect(() => {
    const interval = setInterval(() => {
      // Pick a random online camera to visually perform a status audit/refresh
      const activeCams = cameras.filter(c => c.status === "online").map(c => c.id);
      if (activeCams.length > 0) {
        const randomCams = activeCams.sort(() => 0.5 - Math.random()).slice(0, 1);
        setRefreshingCameraIds(prev => [...prev, ...randomCams]);
        setTimeout(() => {
          setRefreshingCameraIds(prev => prev.filter(id => !randomCams.includes(id)));
        }, 850);
      }
      
      onAddLog({
        type: "diagnostic",
        severity: "info",
        message: "CCTV connection auto-refresh",
        details: `Automatically audited connection heartbeat and packet latency for ${cameras.length} registered IP camera endpoints. Status: STABLE.`
      });
    }, 10000);

    return () => clearInterval(interval);
  }, [cameras, onAddLog]);


  // Automatically assign and decode available online camera streams into empty or offline grid cell positions
  useEffect(() => {
    if (cameras.length > 0) {
      const activeOnlineCams = cameras.filter(c => c.status === "online");
      if (activeOnlineCams.length > 0) {
        setCellAssignments(prev => {
          const nextAssignments = { ...prev };
          let updated = false;

          for (let i = 0; i < gridSize; i++) {
            const currentAssignee = nextAssignments[i];
            const currentCam = cameras.find(c => c.id === currentAssignee);
            
            // If empty, invalid, or offline, replace it with an online stream automatically
            if (!currentAssignee || !currentCam || currentCam.status === "offline") {
              const availableCam = activeOnlineCams.find(
                oc => !Object.values(nextAssignments).includes(oc.id)
              );

              if (availableCam) {
                nextAssignments[i] = availableCam.id;
                updated = true;
              }
            }
          }

          return updated ? nextAssignments : prev;
        });
      }
    }
  }, [cameras, gridSize]);

  // Set selected NVR's cameras and parameters
  useEffect(() => {
    if (nvrs.length > 0 && !selectedNvrId) {
      setSelectedNvrId(nvrs[0].id);
    }
  }, [nvrs]);

  // Handle active cell highlights
  const activeAssignedCamera = cellAssignments[activeCellIndex] 
    ? cameras.find(c => c.id === cellAssignments[activeCellIndex]) 
    : null;

  // Real-time animation simulator loops (Target Bounding Boxes and Motion Triggers)
  useEffect(() => {
    const interval = setInterval(() => {
      // Simulate moving pedestrians / vehicles in active feeds
      const generatedTargets: { [key: string]: any[] } = {};
      
      cameras.forEach(cam => {
        if (cam.status === "offline") return;

        // Generate target mock movement coordinates
        const seed = Date.now() / 2000;
        const targets = [];
        
        // Randomly simulate pedestrian
        if (cam.id === "cam_1") {
          // Rack room: back and forth motion
          const offset = Math.sin(seed) * 120 + 200;
          targets.push({ x: offset, y: 150, label: "Staff Operator (ID: 4192)", width: 45, height: 110 });
        } else if (cam.id === "cam_2") {
          // Loading Dock: Delivery van driving across
          const carOffset = (Date.now() / 30) % 650 - 100;
          if (carOffset > -50 && carOffset < 550) {
            targets.push({ x: carOffset, y: 180, label: "Van (92% Match)", width: 140, height: 90 });
          }
          // Worker carrying box
          const personOffset = Math.cos(seed * 0.8) * 80 + 350;
          targets.push({ x: personOffset, y: 220, label: "Unregistered Agent", width: 35, height: 80 });
        } else if (cam.id === "cam_3") {
          // Lobby: stationary receptionist and walking guests
          targets.push({ x: 280, y: 160, label: "Desk Operator (Staff)", width: 40, height: 75 });
          const walkingOffset = (Math.sin(seed * 1.5) * 50) + 120;
          targets.push({ x: walkingOffset, y: 190, label: "Visitor (Awaiting Badge)", width: 35, height: 80 });
        }

        if (targets.length > 0) {
          generatedTargets[cam.id] = targets;
        }

        // Random Motion Event dispatch (disabled by default to prevent random background alerts)
        if (false && cam.status === "online") {
          // Temporarily trigger motion flag
          const timestampStr = new Date().toLocaleTimeString();
          const alarmType = targets.length > 0 ? "Target Intrusion" : "Motion Activity";
          const alarmDesc = targets.length > 0 ? `Target box trigger: ${targets[0].label}` : "Pixel intensity change threshold exceeded.";
          
          setAlarmFeeds(prev => [
            {
              id: `alarm_${cam.id}_${Date.now()}_${Math.floor(Math.random() * 10000)}`,
              time: timestampStr,
              camName: cam.name,
              type: alarmType,
              info: alarmDesc
            },
            ...prev.slice(0, 18) // Cap at 20 logs
          ]);

          // Play alarm sound
          playBeep(980, 80);

          // Write to Global operation logs if it's high severity perimeter motion
          if (cam.id === "cam_2") {
            onAddLog({
              type: "security_alert",
              severity: "warning",
              message: `Intrusion Alert: Perimeter movement registered on ${cam.name}`,
              details: `Dynamic video compression analytics triggered intrusion target alarms. Active bounding boxes: ${targets.map(t => t.label).join(", ")}. Recording segment safely stored in database segment array.`
            });
          }
        }
      });

      setSimulatedPedestrians(generatedTargets);

      // Update real-time CPU temp and Network throughput ambient jitter offsets
      setAmbientCpuJitter(prev => {
        const delta = (Math.random() - 0.5) * 0.2;
        const next = prev + delta;
        return Math.max(-3, Math.min(3, next));
      });

      const onlineCount = cameras.filter(c => c.status === "online").length;
      const decodesCount = Object.values(cellAssignments).filter(id => id).length;
      
      setAmbientNetInJitter(prev => {
        const baselineSim = decodesCount * 1.2 + onlineCount * 0.5;
        const delta = (Math.random() - 0.5) * 0.5;
        const next = prev + delta + (baselineSim * 0.05);
        return Math.max(-5, Math.min(5, next));
      });
      
      setAmbientNetOutJitter(prev => {
        const baselineSim = decodesCount * 0.4;
        const delta = (Math.random() - 0.5) * 0.2;
        const next = prev + delta + (baselineSim * 0.05);
        return Math.max(-2, Math.min(2, next));
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [cameras, soundAlerts, cellAssignments]);

  // Live clock and timeline playback simulation ticker
  useEffect(() => {
    let timer: NodeJS.Timeout;
    if (currentMode === "playback" && isPlaying) {
      timer = setInterval(() => {
        setPlaybackTime(prev => {
          let next = prev + (playbackSpeed * 1);
          if (next >= 86400) return 0; // Wrap around 24 hours
          return next;
        });
      }, 1000);
    }
    return () => {
      if (timer) clearInterval(timer);
    };
  }, [currentMode, isPlaying, playbackSpeed]);

  // Test connection utility simulation
  const handleTestConnect = async (type: "nvr" | "camera", ip: string, portOrProtocol: string | number, user: string, pass: string) => {
    if (!ip) {
      setTestConnectStatus("error");
      setTestConnectMessage("Error: Destination IP address is required.");
      return;
    }
    setIsTestingConnect(true);
    setTestConnectStatus(null);
    setTestConnectMessage("Status: Resolving DNS / routing path...");
    
    // Step 1: Network Route Handshake
    await new Promise(resolve => setTimeout(resolve, 700));
    setTestConnectMessage(`Status: ICMP ping to ${ip}... OK (latency 1.2ms)`);
    
    // Step 2: Protocol Handshake
    await new Promise(resolve => setTimeout(resolve, 800));
    setTestConnectMessage(`Status: Querying services at ${ip} on interface ${portOrProtocol}...`);
    
    // Step 3: Authorization Check
    await new Promise(resolve => setTimeout(resolve, 800));
    if (!pass || pass.length < 3) {
      setIsTestingConnect(false);
      setTestConnectStatus("error");
      setTestConnectMessage(`Error: Authentication rejected for '${user}'. Status 401 Unauthorized.`);
      return;
    }
    
    setIsTestingConnect(false);
    setTestConnectStatus("success");
    setTestConnectMessage(`Success: Connected to ${ip}. Response 200 OK. Device status: ONLINE (${type === "nvr" ? "NVR SDK" : "ONVIF Stream"})`);
  };

  // Bulk Action handlers
  const handleBulkRestart = async () => {
    const selectedCams = cameras.filter(c => selectedCameraIds.includes(c.id));
    if (selectedCams.length === 0) return;

    showToast(`Cold reboot initialized for ${selectedCams.length} camera nodes...`);
    
    onAddLog({
      type: "diagnostic",
      severity: "warning",
      message: `Bulk reboot signal dispatched`,
      details: `Dispatched cold reboot command to ${selectedCams.length} camera interfaces: ${selectedCams.map(c => c.name).join(", ")}. PoE channel power-cycling initiated.`
    });

    try {
      // 1. Set them all to offline first
      await Promise.all(selectedCams.map(async (cam) => {
        await updateDoc(doc(db, "cameras", cam.id), { status: "offline" });
      }));

      // 2. Set timeout to bring them back online
      setTimeout(async () => {
        try {
          await Promise.all(selectedCams.map(async (cam) => {
            await updateDoc(doc(db, "cameras", cam.id), { status: "online" });
          }));

          showToast(`Bulk reboot completed successfully!`);
          
          onAddLog({
            type: "diagnostic",
            severity: "info",
            message: `Bulk camera node recovery complete`,
            details: `All ${selectedCams.length} channels successfully handshaked on dynamic RTSP socket protocols. Stream resolution profiles verified.`
          });
        } catch (err) {}
      }, 2500);

    } catch (error) {
      showToast("Error executing bulk camera restart.");
    }
  };

  const handleBulkRefresh = () => {
    const selectedCams = cameras.filter(c => selectedCameraIds.includes(c.id));
    if (selectedCams.length === 0) return;

    setRefreshingCameraIds(prev => [...prev, ...selectedCams.map(c => c.id)]);
    showToast(`Refreshing streams for ${selectedCams.length} channels...`);

    onAddLog({
      type: "diagnostic",
      severity: "info",
      message: `RTSP decoders refreshed`,
      details: `Flushing jitter buffers, renegotiating media sockets, and requesting H.264 video I-frames for: ${selectedCams.map(c => c.name).join(", ")}.`
    });

    setTimeout(() => {
      setRefreshingCameraIds(prev => prev.filter(id => !selectedCams.map(c => c.id).includes(id)));
      showToast(`CCTV stream decoders synchronized.`);
    }, 1200);
  };

  const handleBulkExportSnapshots = () => {
    const selectedCams = cameras.filter(c => selectedCameraIds.includes(c.id));
    if (selectedCams.length === 0) return;

    setExportedCams(selectedCams);
    setShowSnapshotExportModal(true);

    onAddLog({
      type: "diagnostic",
      severity: "info",
      message: `Exported camera snapshot archive`,
      details: `Acquired high-definition JPEG snapshots from ${selectedCams.length} channels: ${selectedCams.map(c => c.name).join(", ")}. Snapshot resolution verified.`
    });
  };

  const handleTakeSnapshot = (camera: Camera) => {
    // Shutter flash effect
    setShutterFlashId(camera.id);
    setTimeout(() => {
      setShutterFlashId(null);
    }, 300);

    // Pick a gorgeous visual according to the camera's name/id for visual correctness
    let imageSrc = "https://images.unsplash.com/photo-1557683316-973673baf926?q=80&w=640&auto=format&fit=crop";
    const nameLower = camera.name.toLowerCase();
    if (nameLower.includes("lobby") || nameLower.includes("entrance")) {
      imageSrc = "https://images.unsplash.com/photo-1497366216548-37526070297c?q=80&w=1200&auto=format&fit=crop"; // Modern office entrance
    } else if (nameLower.includes("gate") || nameLower.includes("perimeter")) {
      imageSrc = "https://images.unsplash.com/photo-1506015391300-4802dc74de2e?q=80&w=1200&auto=format&fit=crop"; // Gateway/Road/Outdoor
    } else if (nameLower.includes("server") || nameLower.includes("rack")) {
      imageSrc = "https://images.unsplash.com/photo-1558494949-ef010cbdcc31?q=80&w=1200&auto=format&fit=crop"; // Rack room
    } else if (nameLower.includes("vault") || nameLower.includes("cash")) {
      imageSrc = "https://images.unsplash.com/photo-1563986768609-322da13575f3?q=80&w=1200&auto=format&fit=crop"; // High-tech vault/office
    } else if (nameLower.includes("parking") || nameLower.includes("lot")) {
      imageSrc = "https://images.unsplash.com/photo-1518156677180-95a2893f3e9f?q=80&w=1200&auto=format&fit=crop"; // Night parking / outdoor street
    } else if (nameLower.includes("hallway") || nameLower.includes("corridor")) {
      imageSrc = "https://images.unsplash.com/photo-1517502884422-41eaaced0168?q=80&w=1200&auto=format&fit=crop"; // Long bright corridor
    } else if (nameLower.includes("warehouse") || nameLower.includes("dock")) {
      imageSrc = "https://images.unsplash.com/photo-1586528116311-ad8dd3c8310d?q=80&w=1200&auto=format&fit=crop"; // Logistics/Warehouse
    }

    setActiveSnapshot({
      cameraName: camera.name,
      cameraIp: camera.ipAddress,
      timestamp: new Date().toLocaleString(),
      imageSrc
    });

    onAddLog({
      type: "diagnostic",
      severity: "info",
      message: "CCTV snapshot captured",
      details: `Acquired high-definition ${camera.resolution.split(" ")[0]} frame capture from ${camera.name} (${camera.ipAddress}).`
    });

    playBeep(1200, 80); // Camera shutter beep sound
  };


  // Form Submission: Create NVR
  const handleCreateNVR = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nvrName || !nvrIp) {
      showToast("All NVR fields are required.");
      return;
    }

    try {
      const newId = `nvr_${Date.now()}`;
      const newNvr: NVR = {
        id: newId,
        name: nvrName,
        ipAddress: nvrIp,
        port: Number(nvrPort),
        username: nvrUser,
        password: nvrPass,
        channelCount: Number(nvrChannels),
        status: "connecting",
        location: nvrLocation,
        model: nvrModel,
        serialNumber: `SN-${nvrModel.substring(3, 7)}-${Math.floor(100000 + Math.random() * 900000)}`
      };

      await setDoc(doc(db, "nvrs", newId), newNvr);

      // Log action
      onAddLog({
        type: "diagnostic",
        severity: "info",
        message: `Registered New Security NVR: ${nvrName}`,
        details: `Successfully enrolled network storage video registrar at address ${nvrIp}:${nvrPort}. Physical camera connection is pending discovery via active NIC.`
      });

      // Simulated network validation step
      setTimeout(async () => {
        try {
          await updateDoc(doc(db, "nvrs", newId), { status: "online" });
          showToast(`NVR ${nvrName} connected successfully!`);
        } catch (err) {}
      }, 1800);

      // Reset Form & Close
      setNvrName("");
      setNvrIp("");
      setNvrPort(8000);
      setNvrUser("admin");
      setNvrPass("Admin123!");
      setNvrChannels(16);
      setShowAddNvrModal(false);
      showToast("NVR enrollment initialized.");
    } catch (err: any) {
      showToast(`Database Write Error: ${err.message}`);
    }
  };

  // Form Submission: Create Camera
  const handleCreateCamera = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!camName || !camIp || !camNvrId) {
      showToast("Target NVR selection and Camera fields required.");
      return;
    }

    try {
      const newId = `cam_${Date.now()}`;
      const newCam: Camera = {
        id: newId,
        nvrId: camNvrId,
        channel: Number(camChannel),
        name: camName,
        status: "online",
        ipAddress: camIp,
        resolution: camResolution,
        fps: Number(camFps),
        bitrateKbps: Number(camBitrate),
        isRecording: true,
        ptzSupported: camPtz,
        motionDetected: false,
        osdOverlay: {
          showName: true,
          showTime: true,
          customText: camName.toUpperCase().substring(0, 12)
        },
        ipAddressing: camIpAddressing,
        subnetMask: camSubnetMask,
        defaultGateway: camDefaultGateway,
        httpPort: Number(camHttpPort),
        rtspPort: Number(camRtspPort),
        tcpPort: Number(camTcpPort),
        username: camUsername,
        password: camPassword,
        streamProtocol: camStreamProtocol,
        transportMode: camTransportMode,
        streamType: camStreamType,
        streamPath: camStreamPath
      };

      await setDoc(doc(db, "cameras", newId), newCam);

      onAddLog({
        type: "diagnostic",
        severity: "info",
        message: `Assigned Camera Node: ${camName} (Ch ${camChannel})`,
        details: `Registered CCTV Camera node on ${camIp} using ${camStreamProtocol.toUpperCase()} protocol. Assigned channel slot ${camChannel} on NVR host.`
      });

      // Reset
      setCamName("");
      setCamIp("");
      setCamChannel(camChannel + 1);
      setCamIpAddressing("dhcp");
      setCamSubnetMask("255.255.255.0");
      setCamDefaultGateway("192.168.10.1");
      setCamHttpPort(80);
      setCamRtspPort(554);
      setCamTcpPort(37777);
      setCamUsername("admin");
      setCamPassword("Admin123!");
      setCamStreamProtocol("rtsp");
      setCamTransportMode("udp");
      setCamStreamType("main");
      setCamStreamPath("");
      setShowAddCameraModal(false);
      showToast(`Camera ${camName} added to channel slot ${camChannel}`);
    } catch (err: any) {
      showToast(`Failed to register camera: ${err.message}`);
    }
  };

  // Toggle Camera Recording State
  const toggleRecording = async (camId: string, current: boolean) => {
    try {
      await updateDoc(doc(db, "cameras", camId), { isRecording: !current });
      showToast(`Camera storage recording ${!current ? 'ENABLED' : 'PAUSED'}.`);
    } catch (e: any) {
      showToast("Failed to sync recording parameters.");
    }
  };

  // Trigger Delete Camera Popup
  const handleDeleteCamera = (cam: Camera) => {
    setDeleteTargetType("camera");
    setDeleteTargetId(cam.id);
    setDeleteTargetName(cam.name);
    setDeleteExtraInfo(`This will disconnect and decommission camera node "${cam.name}" at IP address ${cam.ipAddress} (${cam.resolution}).`);
    setShowConfirmDeleteModal(true);
  };

  // Start Editing NVR (Pre-populate form)
  const handleStartEditNvr = (nvr: NVR) => {
    setEditingNvr(nvr);
    setEditNvrName(nvr.name);
    setEditNvrIp(nvr.ipAddress);
    setEditNvrPort(nvr.port);
    setEditNvrUser(nvr.username);
    setEditNvrPass(nvr.password || "Admin123!");
    setEditNvrModel(nvr.model);
    setEditNvrChannels(nvr.channelCount);
    setEditNvrLocation(nvr.location);
    setEditNvrStatus(nvr.status);
    setShowEditNvrModal(true);
  };

  // Submit NVR Update
  const handleUpdateNVR = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingNvr) return;
    if (!editNvrName || !editNvrIp) {
      showToast("All NVR fields are required.");
      return;
    }

    try {
      const updatedNvr: Partial<NVR> = {
        name: editNvrName,
        ipAddress: editNvrIp,
        port: Number(editNvrPort),
        username: editNvrUser,
        password: editNvrPass,
        channelCount: Number(editNvrChannels),
        location: editNvrLocation,
        model: editNvrModel,
        status: editNvrStatus
      };

      await updateDoc(doc(db, "nvrs", editingNvr.id), updatedNvr);

      onAddLog({
        type: "diagnostic",
        severity: "info",
        message: `Updated Security NVR: ${editNvrName}`,
        details: `Modified network storage registrar at address ${editNvrIp}:${editNvrPort}. Settings synchronized.`
      });

      setShowEditNvrModal(false);
      setEditingNvr(null);
      showToast(`NVR ${editNvrName} updated successfully.`);
    } catch (err: any) {
      showToast(`Database Update Error: ${err.message}`);
    }
  };

  // Start Editing Camera (Pre-populate form)
  const handleStartEditCamera = (cam: Camera) => {
    setEditingCamera(cam);
    setEditCamNvrId(cam.nvrId);
    setEditCamChannel(cam.channel);
    setEditCamName(cam.name);
    setEditCamIp(cam.ipAddress);
    setEditCamResolution(cam.resolution);
    setEditCamFps(cam.fps);
    setEditCamBitrate(cam.bitrateKbps);
    setEditCamPtz(cam.ptzSupported);
    setEditCamStatus(cam.status);
    setEditCamIpAddressing(cam.ipAddressing || "dhcp");
    setEditCamSubnetMask(cam.subnetMask || "255.255.255.0");
    setEditCamDefaultGateway(cam.defaultGateway || "192.168.10.1");
    setEditCamHttpPort(cam.httpPort || 80);
    setEditCamRtspPort(cam.rtspPort || 554);
    setEditCamTcpPort(cam.tcpPort || 37777);
    setEditCamUsername(cam.username || "admin");
    setEditCamPassword(cam.password || "Admin123!");
    setEditCamStreamProtocol(cam.streamProtocol || "rtsp");
    setEditCamTransportMode(cam.transportMode || "udp");
    setEditCamStreamType(cam.streamType || "main");
    setEditCamStreamPath(cam.streamPath || "");
    setShowEditCameraModal(true);
  };

  // Submit Camera Update
  const handleUpdateCamera = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCamera) return;
    if (!editCamName || !editCamIp || !editCamNvrId) {
      showToast("Target NVR selection and Camera fields required.");
      return;
    }

    try {
      const updatedCam: Partial<Camera> = {
        nvrId: editCamNvrId,
        channel: Number(editCamChannel),
        name: editCamName,
        ipAddress: editCamIp,
        resolution: editCamResolution,
        fps: Number(editCamFps),
        bitrateKbps: Number(editCamBitrate),
        ptzSupported: editCamPtz,
        status: editCamStatus,
        osdOverlay: {
          showName: true,
          showTime: true,
          customText: editCamName.toUpperCase().substring(0, 12)
        },
        ipAddressing: editCamIpAddressing,
        subnetMask: editCamSubnetMask,
        defaultGateway: editCamDefaultGateway,
        httpPort: Number(editCamHttpPort),
        rtspPort: Number(editCamRtspPort),
        tcpPort: Number(editCamTcpPort),
        username: editCamUsername,
        password: editCamPassword,
        streamProtocol: editCamStreamProtocol,
        transportMode: editCamTransportMode,
        streamType: editCamStreamType,
        streamPath: editCamStreamPath
      };

      await updateDoc(doc(db, "cameras", editingCamera.id), updatedCam);

      onAddLog({
        type: "diagnostic",
        severity: "info",
        message: `Updated Camera node: ${editCamName}`,
        details: `Synchronized configuration to CCTV IP camera ${editCamName} at address ${editCamIp}.`
      });

      setShowEditCameraModal(false);
      setEditingCamera(null);
      showToast(`Camera ${editCamName} updated successfully.`);
    } catch (err: any) {
      showToast(`Camera update failed: ${err.message}`);
    }
  };

  // Complete Delete of NVR Trigger
  const handleDeleteNVR = (nvr: NVR) => {
    const connectedCamsCount = cameras.filter(c => c.nvrId === nvr.id).length;
    setDeleteTargetType("nvr");
    setDeleteTargetId(nvr.id);
    setDeleteTargetName(nvr.name);
    setDeleteExtraInfo(`Decommissioning network registrar at address ${nvr.ipAddress}.\n\n⚠️ CRITICAL WARNING: This action is irreversible and will also delete all ${connectedCamsCount} connected camera channel assignments from the database repository.`);
    setShowConfirmDeleteModal(true);
  };

  // Execute Confirmed Deletion (for both NVR and Camera items)
  const executeConfirmDelete = async () => {
    if (!deleteTargetType || !deleteTargetId) return;

    try {
      if (deleteTargetType === "camera") {
        await deleteDoc(doc(db, "cameras", deleteTargetId));
        
        // Log the camera deletion action!
        onAddLog({
          type: "diagnostic",
          severity: "warning",
          message: `Decommissioned Camera: ${deleteTargetName}`,
          details: `Successfully deleted IP camera node from database repository. All active stream pipelines for this channel have been terminated.`
        });

        showToast(`Camera "${deleteTargetName}" decommissioned successfully.`);
      } else if (deleteTargetType === "nvr") {
        // Find connected cameras and delete them
        const connectedCams = cameras.filter(c => c.nvrId === deleteTargetId);
        for (const cam of connectedCams) {
          await deleteDoc(doc(db, "cameras", cam.id));
        }

        await deleteDoc(doc(db, "nvrs", deleteTargetId));

        // Log the NVR deletion action!
        onAddLog({
          type: "diagnostic",
          severity: "warning",
          message: `Decommissioned NVR Device: ${deleteTargetName}`,
          details: `Completely removed network registrar at database and deleted all its ${connectedCams.length} channels.`
        });

        showToast(`NVR "${deleteTargetName}" and associated cameras successfully deleted.`);
      }
    } catch (err: any) {
      showToast(`Failed to execute deletion: ${err.message}`);
    } finally {
      setShowConfirmDeleteModal(false);
      setDeleteTargetType(null);
      setDeleteTargetId("");
      setDeleteTargetName("");
      setDeleteExtraInfo("");
    }
  };

  // Update OSD Overlay config
  const updateOSD = async (showName: boolean, showTime: boolean, text: string) => {
    if (!activeAssignedCamera) return;
    try {
      await updateDoc(doc(db, "cameras", activeAssignedCamera.id), {
        osdOverlay: {
          showName,
          showTime,
          customText: text
        }
      });
      showToast("OSD overlays successfully saved to camera flash memory.");
    } catch (e) {
      showToast("Failed to save OSD settings.");
    }
  };

  // Simulated PTZ Action (adjusts offsets)
  const handlePTZ = (direction: "up" | "down" | "left" | "right" | "zoom_in" | "zoom_out") => {
    if (!activeAssignedCamera) {
      showToast("Please assign a camera and click on its window to run PTZ command.");
      return;
    }
    if (!activeAssignedCamera.ptzSupported) {
      showToast("This camera channel has PTZ locked or unsupported (Fixed Lens).");
      return;
    }

    const currentOffset = ptzOffsets[activeAssignedCamera.id] || { x: 0, y: 0, zoom: 1 };
    let { x, y, zoom } = currentOffset;

    const step = ptzSpeed * 3;

    if (direction === "up") y -= step;
    if (direction === "down") y += step;
    if (direction === "left") x -= step;
    if (direction === "right") x += step;
    if (direction === "zoom_in") zoom = Math.min(zoom + 0.15, 3.0);
    if (direction === "zoom_out") zoom = Math.max(zoom - 0.15, 1.0);

    // Bound limits
    x = Math.max(-100, Math.min(100, x));
    y = Math.max(-100, Math.min(100, y));

    setPtzOffsets(prev => ({
      ...prev,
      [activeAssignedCamera.id]: { x, y, zoom }
    }));

    playBeep(660, 40);

    // Log action
    if (Math.random() < 0.2) {
      onAddLog({
        type: "diagnostic",
        severity: "info",
        message: `PTZ Pan/Tilt Command: ${activeAssignedCamera.name}`,
        details: `Dispatched PTZ sequence. Coords - XOffset: ${x.toFixed(1)}%, YOffset: ${y.toFixed(1)}%, Optical Ratio: ${zoom.toFixed(2)}x.`
      });
    }
  };

  // Format Storage
  const formatHDD = async (hddId: string) => {
    if (!window.confirm("CRITICAL WARNING: Format this storage drive? This will permanently erase all CCTV video index logs!")) return;
    if (!selectedNvrId) return;
    
    playBeep(440, 500);
    showToast(`Initializing formatting disk drive...`);
    
    setTimeout(async () => {
      try {
        await updateDoc(doc(db, "nvrs", selectedNvrId), {
          storageUsedGB: 0
        });
        showToast("HDD formatted on live connected NVR. Recalculating storage pool blocks.");
        
        onAddLog({
          type: "diagnostic",
          severity: "warning",
          message: `SATA Storage Drive Formatted: ${hddId}`,
          details: `HDD pool zeroed out on administrator command for registrar ${selectedNvrId}. Sector table rebuilt successfully.`
        });
      } catch (err: any) {
        showToast(`Database write error during format: ${err.message}`);
      }
    }, 2000);
  };

  // Convert timeline seconds into string
  const formatTimelineTime = (sec: number) => {
    const hrs = Math.floor(sec / 3600);
    const mins = Math.floor((sec % 3600) / 60);
    const secs = sec % 60;
    return `${hrs.toString().padStart(2, "0")}:${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  };

  // Interactive Floorplan Map Helpers
  const handleDropOnMap = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (!mapContainerRef.current) return;

    const rect = mapContainerRef.current.getBoundingClientRect();
    const x = Math.min(Math.max(0, ((e.clientX - rect.left) / rect.width) * 100), 100);
    const y = Math.min(Math.max(0, ((e.clientY - rect.top) / rect.height) * 100), 100);

    const camId = e.dataTransfer.getData("text/plain");
    if (!camId) return;

    const camera = cameras.find(c => c.id === camId);
    if (!camera) return;

    // Add or update position
    setPlacedCameras(prev => {
      const exists = prev.some(pc => pc.id === camId);
      if (exists) {
        return prev.map(pc => pc.id === camId ? { ...pc, x, y } : pc);
      } else {
        return [...prev, { id: camId, x, y }];
      }
    });

    onAddLog({
      type: "diagnostic",
      severity: "info",
      message: `Camera Positioned: ${camera.name}`,
      details: `Positioned CCTV camera on floorplan coordinates: X=${x.toFixed(1)}%, Y=${y.toFixed(1)}%`
    });

    showToast(`Placed ${camera.name} on map at (${x.toFixed(0)}%, ${y.toFixed(0)}%)`);
  };

  const handleMapMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!activeDraggingCamId || !mapContainerRef.current) return;

    const rect = mapContainerRef.current.getBoundingClientRect();
    const x = Math.min(Math.max(0, ((e.clientX - rect.left) / rect.width) * 100), 100);
    const y = Math.min(Math.max(0, ((e.clientY - rect.top) / rect.height) * 100), 100);

    setPlacedCameras(prev =>
      prev.map(pc => pc.id === activeDraggingCamId ? { ...pc, x, y } : pc)
    );
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setMapImageSrc(reader.result);
        showToast("Uploaded custom CCTV floorplan map view!");
      }
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveUploadedImage = () => {
    if (window.confirm("Are you sure you want to remove the custom uploaded floorplan image? It will be saved in your archive section so you can use it again later.")) {
      if (mapImageSrc) {
        setArchivedImages(prev => {
          if (!prev.includes(mapImageSrc)) {
            return [...prev, mapImageSrc];
          }
          return prev;
        });
      }
      setMapImageSrc(null);
      localStorage.removeItem("nvr_floorplan_map");
      showToast("Removed custom uploaded floorplan image and saved to archive.");
      onAddLog({
        type: "diagnostic",
        severity: "info",
        message: "Archived custom floorplan map image",
        details: "Operator removed the custom uploaded floorplan map image and added it to the archives for reuse."
      });
    }
  };

  const handleRemovePlacedCamera = (camId: string) => {
    setPlacedCameras(prev => prev.filter(pc => pc.id !== camId));
    showToast("Removed camera marker from floorplan map.");
  };

  const resetMap = () => {
    if (window.confirm("Are you sure you want to reset the map and remove all cameras from the floorplan?")) {
      setMapImageSrc(null);
      setPlacedCameras([]);
      showToast("Reset map view and removed all camera markers from the floorplan.");
    }
  };

  const handleAutoDecodeAll = () => {
    const onlineCams = cameras.filter(c => c.status === "online");
    if (onlineCams.length === 0) {
      showToast("No online camera streams detected to auto-decode.");
      return;
    }
    
    const newAssignments: { [key: number]: string } = {};
    for (let i = 0; i < gridSize; i++) {
      const cam = onlineCams[i % onlineCams.length];
      if (cam) {
        newAssignments[i] = cam.id;
      }
    }
    setCellAssignments(newAssignments);
    showToast(`Automatically decoded ${Math.min(gridSize, onlineCams.length)} live stream feeds!`);
    onAddLog({
      type: "diagnostic",
      severity: "info",
      message: `Automatic multi-feed CCTV stream decoder active`,
      details: `Discovered and automatically decoded ${onlineCams.length} active camera node streams using dynamic RTSP/HTTP protocols. Handshaking completed.`
    });
  };

  // Filter Cameras
  const filteredCameras = cameras.filter(cam => {
    if (!searchQuery) return true;
    return cam.name.toLowerCase().includes(searchQuery.toLowerCase()) || 
           cam.ipAddress.includes(searchQuery);
  });

  return (
    <div id="ivms-client-root" className="flex-1 flex flex-col bg-[#050505] text-slate-200 overflow-hidden select-none">
      
      {/* Toast Alert Banner */}
      {toastMessage && (
        <div className="fixed top-4 right-4 bg-indigo-950 border border-indigo-500/30 text-indigo-200 px-4 py-3 rounded-xl shadow-2xl z-50 flex items-center space-x-2 font-mono text-xs animate-fade-in animate-pulse">
          <Activity className="h-4 w-4 text-indigo-400" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Top Client Control Bar */}
      <div className="bg-[#0c0c0c] border-b border-white/5 py-3 px-5 flex flex-wrap items-center justify-between gap-4 shrink-0">
        <div className="flex items-center space-x-3">
          <div className="bg-indigo-600/10 border border-indigo-500/20 p-2 rounded-xl">
            <Video className="h-5 w-5 text-indigo-400" />
          </div>
          <div>
            <h2 className="text-xs font-bold font-sans uppercase tracking-widest text-slate-100 flex items-center gap-1.5">
              NVR VIDEO HUB
              <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 font-mono font-bold">CLIENT CORE</span>
            </h2>
            <p className="text-[10px] text-slate-500 font-mono">Simulated Multi-screen CCTV decoder rack &amp; NVR controller</p>
          </div>
        </div>

        {/* View Mode Switching Tab */}
        <div className="flex items-center space-x-4 bg-black/60 border border-white/10 rounded-xl p-1">
          <button
            onClick={() => { setCurrentMode("live"); showToast("Decoding live CCTV streams..."); }}
            className={`px-3 py-1.5 rounded-lg text-[11px] font-mono font-bold flex items-center space-x-1.5 transition ${
              currentMode === "live" 
                ? "bg-indigo-600/20 text-indigo-300 border border-indigo-500/20" 
                : "text-slate-500 hover:text-slate-300 border border-transparent"
            }`}
          >
            <Radio className="h-3.5 w-3.5" />
            <span>LIVE PREVIEW</span>
          </button>
          <button
            onClick={() => { setCurrentMode("playback"); showToast("Loading playback recording index..."); }}
            className={`px-3 py-1.5 rounded-lg text-[11px] font-mono font-bold flex items-center space-x-1.5 transition ${
              currentMode === "playback" 
                ? "bg-indigo-600/20 text-indigo-300 border border-indigo-500/20" 
                : "text-slate-500 hover:text-slate-300 border border-transparent"
            }`}
          >
            <Clock className="h-3.5 w-3.5" />
            <span>PLAYBACK TIMELINE</span>
          </button>
          {!floorplanMapRemoved && (
            <button
              onClick={() => { setCurrentMode("map"); showToast("Loading interactive camera floorplan..."); }}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-mono font-bold flex items-center space-x-1.5 transition ${
                currentMode === "map" 
                  ? "bg-indigo-600/20 text-indigo-300 border border-indigo-500/20" 
                  : "text-slate-500 hover:text-slate-300 border border-transparent"
              }`}
            >
              <Map className="h-3.5 w-3.5" />
              <span>CAMERA FLOORPLAN MAP</span>
            </button>
          )}
        </div>

        {/* Action Controls */}
        <div className="flex items-center space-x-2">
          {/* Auto-Decode Cameras automatically */}
          <button
            onClick={handleAutoDecodeAll}
            className="bg-emerald-600/10 hover:bg-emerald-600/20 text-emerald-400 hover:text-emerald-300 border border-emerald-500/20 font-mono font-bold text-[10px] px-3 py-2 rounded-lg flex items-center space-x-1.5 transition cursor-pointer animate-fade-in"
            title="Automatically assign and decode all active online CCTV cameras into the grid"
          >
            <Radio className="h-3.5 w-3.5 text-emerald-400" />
            <span>AUTO-DECODE FEEDS</span>
          </button>
          
          <button
            onClick={() => { setCamNvrId(nvrs[0]?.id || ""); setShowAddCameraModal(true); }}
            className="bg-indigo-600/10 hover:bg-indigo-600/20 text-indigo-400 hover:text-indigo-300 border border-indigo-500/20 font-mono font-bold text-[10px] px-3 py-2 rounded-lg flex items-center space-x-1.5 transition cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>ADD CAMERA IP</span>
          </button>
          <button
            onClick={() => setShowAddNvrModal(true)}
            className="bg-white/5 hover:bg-white/10 text-slate-300 border border-white/5 font-mono font-bold text-[10px] px-3 py-2 rounded-lg flex items-center space-x-1.5 transition cursor-pointer"
          >
            <Server className="h-3.5 w-3.5" />
            <span>ENROLL NVR DEVICE</span>
          </button>
          <button
            onClick={() => { setSoundAlerts(!soundAlerts); showToast(soundAlerts ? "Beeper muted" : "Beeper alarm active"); }}
            className={`p-2 rounded-lg border transition ${
              soundAlerts 
                ? "bg-amber-500/10 text-amber-400 border-amber-500/20" 
                : "bg-white/5 text-slate-500 border-white/5 hover:bg-white/10 hover:text-slate-300"
            }`}
            title="Toggle Alarm Speaker Beep"
          >
            {soundAlerts ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Main Workspace Frame */}
      <div className="flex-1 flex overflow-hidden">
        
        {/* Left Side Navigation & PTZ Panel */}
        <div className="w-64 border-r border-white/5 bg-[#090909] flex flex-col justify-between shrink-0 overflow-y-auto">
          
          <div className="p-4 space-y-5">
            {/* Search Bar */}
            <div className="space-y-1.5">
              <label className="text-[10px] uppercase font-bold text-slate-500 font-mono block">Device Filter</label>
              <div className="relative">
                <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-500" />
                <input
                  type="text"
                  placeholder="Filter camera / IP..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full bg-black/60 border border-white/10 rounded-lg pl-9 pr-3 py-1.5 text-[11px] font-mono text-slate-200 focus:outline-none focus:border-indigo-500 transition"
                />
              </div>
            </div>

            {/* Bulk Action Controls */}
            {selectedCameraIds.length > 0 && (
              <div className="bg-indigo-950/20 border border-indigo-500/20 rounded-xl p-3 space-y-2.5 animate-fade-in font-mono">
                <div className="flex items-center justify-between">
                  <span className="text-[9px] uppercase font-bold text-indigo-400 tracking-wider">Bulk Controls ({selectedCameraIds.length})</span>
                  <button 
                    onClick={() => setSelectedCameraIds([])}
                    className="text-slate-500 hover:text-slate-300 text-[9px] underline cursor-pointer"
                  >
                    CLEAR
                  </button>
                </div>
                
                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    onClick={handleBulkRestart}
                    className="bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/20 rounded py-1.5 text-[9px] font-bold transition flex flex-col items-center justify-center gap-1 cursor-pointer"
                    title="Cold restart selected cameras"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    RESTART
                  </button>
                  <button
                    onClick={handleBulkRefresh}
                    className="bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-400 border border-indigo-500/20 rounded py-1.5 text-[9px] font-bold transition flex flex-col items-center justify-center gap-1 cursor-pointer"
                    title="Reconnect stream decoders"
                  >
                    <Radio className="h-3.5 w-3.5" />
                    REFRESH
                  </button>
                  <button
                    onClick={handleBulkExportSnapshots}
                    className="bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/20 rounded py-1.5 text-[9px] font-bold transition flex flex-col items-center justify-center gap-1 cursor-pointer"
                    title="Export snapshot frames"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    SNAPSHOT
                  </button>
                </div>
              </div>
            )}

            {/* Tree View of NVRs and Connected Cameras */}
            <div className="space-y-3">
              <span className="text-[10px] uppercase font-bold text-slate-500 font-mono block">CCTV Resource Tree</span>
              
              {isLoading ? (
                <div className="text-[10px] font-mono text-slate-500 p-2 animate-pulse flex items-center gap-1.5">
                  <RefreshCw className="h-3 w-3 animate-spin" />
                  <span>Loading NVR stream pool...</span>
                </div>
              ) : (
                <div className="space-y-2 max-h-[220px] overflow-y-auto pr-1">
                  {nvrs.map((nvr) => {
                    const isExpanded = expandedNvrs[nvr.id];
                    const nvrCams = filteredCameras.filter(c => c.nvrId === nvr.id);

                    return (
                      <div key={nvr.id} className="space-y-1">
                        {/* NVR Level */}
                        <div 
                          onClick={() => {
                            setSelectedNvrId(nvr.id);
                            setExpandedNvrs(prev => ({ ...prev, [nvr.id]: !prev[nvr.id] }));
                          }}
                          className={`flex items-center justify-between p-1.5 rounded cursor-pointer group transition-all ${
                            selectedNvrId === nvr.id
                              ? "bg-indigo-600/15 border border-indigo-500/25 text-white shadow-sm"
                              : "hover:bg-white/5 text-slate-300 border border-transparent"
                          }`}
                        >
                          <div className="flex items-center space-x-1.5 min-w-0 flex-1">
                            {isExpanded ? <ChevronDown className="h-3.5 w-3.5 text-slate-500 shrink-0" /> : <ChevronRight className="h-3.5 w-3.5 text-slate-500 shrink-0" />}
                            
                            {/* NVR Select All Checkbox */}
                            <input
                              type="checkbox"
                              checked={nvrCams.length > 0 && nvrCams.every(c => selectedCameraIds.includes(c.id))}
                              onChange={(e) => {
                                e.stopPropagation();
                                const allSelected = nvrCams.every(c => selectedCameraIds.includes(c.id));
                                if (allSelected) {
                                  setSelectedCameraIds(prev => prev.filter(id => !nvrCams.map(c => c.id).includes(id)));
                                } else {
                                  setSelectedCameraIds(prev => {
                                    const next = [...prev];
                                    nvrCams.forEach(c => {
                                      if (!next.includes(c.id)) next.push(c.id);
                                    });
                                    return next;
                                  });
                                }
                              }}
                              className="h-3 w-3 rounded border-white/10 bg-black text-indigo-600 focus:ring-0 cursor-pointer mr-0.5 shrink-0"
                            />

                            <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                              nvr.status === "online" ? "bg-emerald-500 animate-pulse" : nvr.status === "connecting" ? "bg-amber-500 animate-pulse" : "bg-red-500"
                            }`} title={`NVR Status: ${nvr.status}`} />
                            <Server className="h-3.5 w-3.5 text-indigo-400 shrink-0" />
                            <div className="flex flex-col min-w-0 flex-1">
                              <span className="text-xs font-mono font-bold truncate text-slate-300 group-hover:text-white transition leading-none">{nvr.name}</span>
                              <span className="text-[8px] text-slate-500 font-mono truncate leading-tight mt-0.5">{nvr.model || "Unknown Model"} • IP: {nvr.ipAddress}</span>
                            </div>
                          </div>
                          
                          {/* Hover action bar or channel count badge */}
                          <div className="flex items-center space-x-1.5 shrink-0">
                            <span className="text-[8px] font-mono bg-black border border-white/10 px-1 py-0.2 rounded text-slate-500 group-hover:hidden">
                              {nvrCams.length}/{nvr.channelCount || 16}CH
                            </span>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setImportNvrId(nvr.id);
                                setShowImportChannelsModal(true);
                              }}
                              className="hidden group-hover:inline-flex text-emerald-500 hover:text-emerald-400 p-0.5 transition"
                              title="Import Encoding Channels"
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </button>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                handleStartEditNvr(nvr);
                              }}
                              className="hidden group-hover:inline-flex text-slate-400 hover:text-indigo-400 p-0.5 transition"
                              title="Edit NVR"
                            >
                              <Edit2 className="h-3 w-3" />
                            </button>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDeleteNVR(nvr);
                              }}
                              className="hidden group-hover:inline-flex text-slate-400 hover:text-red-400 p-0.5 transition"
                              title="Delete NVR"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        </div>

                        {/* Camera Channels level */}
                        {isExpanded && (
                          <div className="pl-4 space-y-0.5 border-l border-white/5 ml-3">
                            {nvrCams.map((cam) => {
                              const isPlayingInGrid = Object.values(cellAssignments).includes(cam.id);
                              
                              return (
                                <div 
                                  key={cam.id}
                                  draggable={cam.status === "online"}
                                  onDragStart={(e) => {
                                    e.dataTransfer.setData("text/plain", cam.id);
                                    e.dataTransfer.effectAllowed = "move";
                                    showToast(`Dragging camera ${cam.name}... Drop on Floorplan Map to position.`);
                                  }}
                                  onClick={() => {
                                    if (cam.status === "offline") {
                                      showToast(`Camera ${cam.name} is reporting video loss.`);
                                      return;
                                    }
                                    setCellAssignments(prev => ({
                                      ...prev,
                                      [activeCellIndex]: cam.id
                                    }));
                                    showToast(`Assigned ${cam.name} to screen ${activeCellIndex + 1}`);
                                  }}
                                  className={`flex items-center justify-between p-1 rounded text-[11px] font-mono cursor-pointer transition group ${
                                    isPlayingInGrid 
                                      ? "bg-indigo-600/10 text-indigo-300" 
                                      : "hover:bg-white/5 text-slate-400 hover:text-slate-200"
                                  }`}
                                >
                                  <div className="flex items-center space-x-1.5 min-w-0 flex-1">
                                    {/* Camera Selection Checkbox */}
                                    <input
                                      type="checkbox"
                                      checked={selectedCameraIds.includes(cam.id)}
                                      onChange={(e) => {
                                        e.stopPropagation();
                                        setSelectedCameraIds(prev => 
                                          prev.includes(cam.id) 
                                            ? prev.filter(id => id !== cam.id) 
                                            : [...prev, cam.id]
                                        );
                                      }}
                                      className="h-3 w-3 rounded border-white/10 bg-black text-indigo-600 focus:ring-0 cursor-pointer mr-0.5 shrink-0"
                                    />
                                    {(() => {
                                      const isAssignedToActiveGrid = Object.entries(cellAssignments).some(
                                        ([cellIdxStr, camId]) => Number(cellIdxStr) < gridSize && camId === cam.id
                                      );
                                      const isBeingPreviewedInEditModal = editingCamera?.id === cam.id && testConnectStatus === "success";
                                      const isLiveOrVisible = cam.status === "online" && (isAssignedToActiveGrid || isBeingPreviewedInEditModal);
                                      
                                      return (
                                        <span 
                                          className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                            isLiveOrVisible 
                                              ? "bg-emerald-500 animate-pulse" 
                                              : cam.status === "online"
                                                ? "bg-slate-500"
                                                : "bg-red-500"
                                          }`} 
                                          title={
                                            isLiveOrVisible 
                                              ? "Live feed active / visible" 
                                              : cam.status === "online"
                                                ? "Online (Idle / Not in view)"
                                                : "Offline"
                                          }
                                        />
                                      );
                                    })()}
                                    <span className="text-slate-500 text-[10px] shrink-0 font-bold">[{cam.channel}]</span>
                                    <span className="truncate">{cam.name}</span>
                                  </div>
                                  
                                  {/* Camera hover actions */}
                                  <div className="opacity-0 group-hover:opacity-100 flex items-center space-x-1 shrink-0">
                                    <button
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleStartEditCamera(cam);
                                      }}
                                      className="text-slate-400 hover:text-indigo-400 p-0.5 transition"
                                      title="Edit Camera config"
                                    >
                                      <Edit2 className="h-3 w-3" />
                                    </button>
                                    <button
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleDeleteCamera(cam);
                                      }}
                                      className="text-slate-400 hover:text-red-400 p-0.5 transition"
                                      title="Decommission camera"
                                    >
                                      <Trash2 className="h-3 w-3" />
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                            {nvrCams.length === 0 && (
                              <p className="text-[9px] text-slate-600 font-mono pl-3">No camera feeds configured.</p>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Simulated PTZ Joystick Wheel */}
            <div className="border-t border-white/5 pt-4 space-y-3">
              <span className="text-[10px] uppercase font-bold text-slate-500 font-mono block">PTZ Dome Controller</span>
              
              <div className="flex flex-col items-center space-y-3">
                {/* PTZ Pad */}
                <div className="relative w-28 h-28 bg-black rounded-full border border-white/10 flex items-center justify-center">
                  
                  {/* Wheel sectors */}
                  <button 
                    onClick={() => handlePTZ("up")}
                    className="absolute top-1 text-slate-500 hover:text-indigo-400 transition"
                    title="Tilt Up"
                  >
                    <ChevronDown className="h-5 w-5 rotate-180" />
                  </button>
                  <button 
                    onClick={() => handlePTZ("down")}
                    className="absolute bottom-1 text-slate-500 hover:text-indigo-400 transition"
                    title="Tilt Down"
                  >
                    <ChevronDown className="h-5 w-5" />
                  </button>
                  <button 
                    onClick={() => handlePTZ("left")}
                    className="absolute left-1 text-slate-500 hover:text-indigo-400 transition"
                    title="Pan Left"
                  >
                    <ChevronRight className="h-5 w-5 rotate-180" />
                  </button>
                  <button 
                    onClick={() => handlePTZ("right")}
                    className="absolute right-1 text-slate-500 hover:text-indigo-400 transition"
                    title="Pan Right"
                  >
                    <ChevronRight className="h-5 w-5" />
                  </button>

                  {/* Center Circle */}
                  <div className="w-12 h-12 rounded-full bg-[#111] border border-white/5 flex items-center justify-center">
                    <Compass className="h-5 w-5 text-indigo-400/80 animate-pulse" />
                  </div>
                </div>

                {/* PTZ Zoom & Optics Buttons */}
                <div className="grid grid-cols-2 gap-2 w-full text-center">
                  <button 
                    onClick={() => handlePTZ("zoom_in")}
                    className="bg-black hover:bg-white/5 border border-white/10 rounded px-2 py-1 flex items-center justify-center space-x-1 font-mono text-[10px] text-slate-300"
                  >
                    <ZoomIn className="h-3 w-3 text-indigo-400" />
                    <span>ZOOM+</span>
                  </button>
                  <button 
                    onClick={() => handlePTZ("zoom_out")}
                    className="bg-black hover:bg-white/5 border border-white/10 rounded px-2 py-1 flex items-center justify-center space-x-1 font-mono text-[10px] text-slate-300"
                  >
                    <ZoomOut className="h-3 w-3 text-indigo-400" />
                    <span>ZOOM-</span>
                  </button>
                </div>

                {/* PTZ Speed Slider */}
                <div className="w-full space-y-1">
                  <div className="flex justify-between text-[9px] font-mono text-slate-500">
                    <span>DOME SPEED</span>
                    <span className="font-bold text-indigo-400">{ptzSpeed}x</span>
                  </div>
                  <input
                    type="range"
                    min="1"
                    max="10"
                    value={ptzSpeed}
                    onChange={(e) => setPtzSpeed(Number(e.target.value))}
                    className="w-full accent-indigo-500 bg-black rounded h-1 cursor-pointer"
                  />
                </div>
              </div>
            </div>

            {/* Floorplan Map Module Toggle */}
            <div className="border-t border-white/5 pt-4 space-y-2.5">
              <span className="text-[10px] uppercase font-bold text-slate-500 font-mono block">CCTV Floorplan Config</span>
              <div className="flex items-center justify-between bg-[#111]/40 border border-white/5 p-2 rounded-lg">
                <span className="text-[10px] font-mono text-slate-400">Map Topology HUD</span>
                <button
                  onClick={() => {
                    const next = !floorplanMapRemoved;
                    setFloorplanMapRemoved(next);
                    localStorage.setItem("nvr_floorplan_map_removed", String(next));
                    if (next && currentMode === "map") {
                      setCurrentMode("live");
                    }
                    showToast(next ? "CCTV Floorplan HUD Removed" : "CCTV Floorplan HUD Restored");
                    onAddLog({
                      type: "diagnostic",
                      severity: "info",
                      message: next ? "CCTV Floorplan topology removed" : "CCTV Floorplan topology restored",
                      details: next ? "Operator removed CCTV topology floorplan visualization module." : "Operator restored CCTV topology floorplan visualization module."
                    });
                  }}
                  className={`px-2 py-1 rounded text-[9px] font-mono font-bold transition cursor-pointer ${
                    !floorplanMapRemoved
                      ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 hover:bg-emerald-500/20"
                      : "bg-red-500/10 text-red-400 border border-red-500/20 hover:bg-red-500/20"
                  }`}
                >
                  {floorplanMapRemoved ? "REMOVED" : "ACTIVE"}
                </button>
              </div>
            </div>

          </div>

          {/* Connected HDD Storage Status & System Health Widget */}
          <div className="p-4 bg-black/60 border-t border-white/5 space-y-4 text-[11px] font-mono">
            <div>
              <span className="text-[10px] uppercase font-bold text-slate-500 block mb-2">NVR SYSTEM HEALTH</span>
              <div className="grid grid-cols-2 gap-2">
                {/* CPU Temperature */}
                <div className="bg-[#111]/80 border border-white/5 rounded p-2 flex flex-col justify-between">
                  <div className="flex items-center justify-between text-[9px] text-slate-400">
                    <span>CPU TEMP</span>
                    <Cpu className="h-3.5 w-3.5 text-indigo-400" />
                  </div>
                  <div className="flex items-baseline space-x-1 mt-1.5">
                    <span className={`text-sm font-bold ${cpuTemp > 55 ? "text-red-400" : cpuTemp > 48 ? "text-amber-400" : "text-emerald-400"}`}>
                      {cpuTemp}°C
                    </span>
                    <span className="text-[8px] text-slate-500">SYS</span>
                  </div>
                  <span className="text-[8px] text-slate-500 uppercase mt-1">
                    {cpuTemp > 55 ? "⚠️ WARNING" : cpuTemp > 48 ? "NORMAL" : "🟢 OPTIMAL"}
                  </span>
                </div>

                {/* Network throughput */}
                <div className="bg-[#111]/80 border border-white/5 rounded p-2 flex flex-col justify-between">
                  <div className="flex items-center justify-between text-[9px] text-slate-400">
                    <span>NET RATE</span>
                    <Activity className="h-3.5 w-3.5 text-emerald-400 animate-pulse" />
                  </div>
                  <div className="mt-1 space-y-0.5 text-[8px]">
                    <div className="flex justify-between">
                      <span className="text-slate-500">INBOUND</span>
                      <span className="text-emerald-400 font-bold">{networkIn}M</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">OUTBOUND</span>
                      <span className="text-indigo-400 font-bold">{networkOut}M</span>
                    </div>
                  </div>
                  <span className="text-[8px] text-slate-500 uppercase mt-1">
                    LIVE SOCKETS
                  </span>
                </div>
              </div>
            </div>

            <div className="space-y-2.5">
              {(() => {
                const activeNvrObj = nvrs.find(n => n.id === selectedNvrId) || nvrs[0];
                const totalCap = hdds.reduce((acc, curr) => acc + curr.capacityGB, 0);
                const totalUs = hdds.reduce((acc, curr) => acc + curr.usedGB, 0);
                const storagePerc = totalCap ? Math.round((totalUs / totalCap) * 100) : 0;
                return (
                  <>
                    <div className="flex flex-col gap-0.5 mb-1.5 bg-white/[0.02] p-2 rounded-xl border border-white/5">
                      <div className="flex justify-between items-center text-[8px] uppercase text-slate-500 font-bold">
                        <span>Selected Registrar</span>
                        <span className="text-emerald-400 font-bold">{activeNvrObj?.status || "ONLINE"}</span>
                      </div>
                      <div className="text-[10px] text-slate-200 font-semibold truncate mt-0.5">
                        {activeNvrObj ? activeNvrObj.name : "NVR Core Engine"}
                      </div>
                      {activeNvrObj && (
                        <div className="flex justify-between text-[7px] text-slate-500 font-mono mt-0.5">
                          <span>SN: {activeNvrObj.serialNumber}</span>
                          <span>LOC: {activeNvrObj.location}</span>
                        </div>
                      )}
                    </div>

                    <div className="flex justify-between items-center text-[10px] uppercase font-bold text-slate-500">
                      <span>NVR Storage Pool</span>
                      <span className="text-indigo-400 font-bold">{storagePerc}% USED</span>
                    </div>
                    
                    {/* Total storage progress bar */}
                    <div className="w-full bg-black h-1 rounded overflow-hidden">
                      <div className="bg-indigo-500 h-full transition-all duration-500" style={{ width: `${storagePerc}%` }} />
                    </div>
                    <p className="text-[8px] text-slate-500 leading-none">
                      Cap: {(totalCap / 1000).toFixed(1)}TB ({(totalCap - totalUs)}GB Free)
                    </p>
                  </>
                );
              })()}

              <div className="space-y-1.5 pt-1">
                {hdds.map(h => {
                  const perc = Math.round((h.usedGB / h.capacityGB) * 100);
                  return (
                    <div key={h.id} className="bg-[#111]/40 p-2 rounded-xl border border-white/5 flex flex-col gap-1.5 font-mono">
                      <div className="flex items-center justify-between min-w-0 text-[9px]">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <HardDrive className="h-3 w-3 text-indigo-500 shrink-0" />
                          <span className="text-[9px] text-slate-300 font-semibold truncate">{h.bay}</span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-[8px] text-slate-400">{h.usedGB}G/{h.capacityGB}G</span>
                          <span className="text-[8px] text-slate-600">•</span>
                          <span className="text-[8px] text-slate-400">{h.tempC}°C</span>
                          <span className="text-[8px] text-slate-600">•</span>
                          <button 
                            onClick={() => formatHDD(h.id)}
                            className="text-[8px] text-red-500/80 hover:text-red-400 hover:underline cursor-pointer font-bold uppercase"
                          >
                            FORMAT
                          </button>
                        </div>
                      </div>
                      
                      {/* Individual drive bay progress bar */}
                      <div className="flex items-center gap-1.5">
                        <div className="flex-1 bg-black h-1 rounded overflow-hidden">
                          <div 
                            className={`h-full transition-all duration-500 ${perc > 85 ? 'bg-red-500' : perc > 65 ? 'bg-amber-500' : 'bg-indigo-500/80'}`} 
                            style={{ width: `${perc}%` }} 
                          />
                        </div>
                        <span className="text-[8px] text-slate-500 w-5 text-right shrink-0">{perc}%</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

        </div>

        {/* Center Live CCTV Viewport & Timelines */}
        <div className="flex-1 flex flex-col bg-black overflow-hidden relative">
          
          {/* Main Grid Viewport */}
          {currentMode !== "map" && (
            <div className={`flex-1 p-3 grid gap-3 overflow-y-auto h-full ${
              gridSize === 1 
                ? "grid-cols-1" 
                : gridSize === 4 
                  ? "grid-cols-1 sm:grid-cols-2" 
                  : gridSize === 9 
                    ? "grid-cols-1 sm:grid-cols-2 md:grid-cols-3" 
                    : "grid-cols-2 sm:grid-cols-3 md:grid-cols-4"
            }`}>
              {Array.from({ length: gridSize }).map((_, idx) => {
                const camId = cellAssignments[idx];
                const assignedCam = camId ? cameras.find(c => c.id === camId) : null;
                const isActive = activeCellIndex === idx;

                // PTZ coordinates offset
                const ptz = assignedCam ? (ptzOffsets[assignedCam.id] || { x: 0, y: 0, zoom: 1 }) : { x: 0, y: 0, zoom: 1 };
                const pedestrianList = assignedCam ? (simulatedPedestrians[assignedCam.id] || []) : [];

                return (
                  <div
                    key={idx}
                    onClick={() => setActiveCellIndex(idx)}
                    className={`relative rounded-xl border overflow-hidden flex flex-col justify-between group transition-all duration-300 min-h-[160px] md:min-h-[auto] ${
                      isActive 
                        ? "border-indigo-500 bg-[#07070a] shadow-lg shadow-indigo-500/10" 
                        : "border-white/5 hover:border-white/20 bg-[#030303]"
                    }`}
                  >
                    {/* Shutter visual flash */}
                    {assignedCam && shutterFlashId === assignedCam.id && (
                      <div className="absolute inset-0 bg-white z-[60] animate-ping opacity-90 pointer-events-none" />
                    )}

                    {/* Top Feed Status Info Overlay */}
                    <div className="absolute top-2 left-2 right-2 z-10 flex justify-between items-center bg-black/60 backdrop-blur-md px-2 py-1.5 rounded-lg border border-white/5 text-[10px] font-mono">
                      <span className="font-bold flex items-center space-x-1.5 text-slate-300">
                        <span className={`w-1.5 h-1.5 rounded-full ${assignedCam?.status === "online" ? "bg-emerald-500" : "bg-red-500"}`} />
                        <span>CH{idx + 1}: {assignedCam ? assignedCam.name : "VACANT WINDOW"}</span>
                      </span>

                      {assignedCam?.status === "online" && (
                        <div className="flex items-center space-x-2 text-slate-400">
                          <span className="text-indigo-400 text-[9px] bg-indigo-500/10 border border-indigo-500/20 px-1.5 py-0.5 rounded font-bold uppercase">{assignedCam.streamProtocol?.toUpperCase() || "RTSP"}</span>
                          <span className="text-cyan-400 text-[9px] bg-cyan-500/10 px-1 py-0.2 rounded font-bold uppercase">{selectedStreamType} STREAM</span>
                          <span>{assignedCam.resolution.split(" ")[0]}</span>
                          <span>{assignedCam.fps} FPS</span>
                          <span>{assignedCam.bitrateKbps} Kbps</span>
                        </div>
                      )}
                    </div>

                    {/* Streaming Canvas Video Simulator */}
                    <div className="flex-1 w-full h-full relative flex items-center justify-center overflow-hidden">
                      {assignedCam ? (
                        refreshingCameraIds.includes(assignedCam.id) ? (
                          <div className="absolute inset-0 bg-black/95 flex flex-col items-center justify-center font-mono text-[10px] text-indigo-400 space-y-2.5 p-4 z-10">
                            <RefreshCw className="h-5 w-5 animate-spin text-indigo-500" />
                            <p className="font-bold tracking-widest text-[9px] uppercase text-indigo-300">Reconstructing Media Packets...</p>
                            <p className="text-[8px] text-slate-500 font-mono">Negotiating RTSP socket stream over TCP...</p>
                          </div>
                        ) : assignedCam.status === "online" ? (
                          <div 
                            className="w-full h-full relative overflow-hidden flex items-center justify-center transition-transform duration-100"
                            style={{
                              transform: `scale(${ptz.zoom}) translate(${ptz.x}px, ${ptz.y}px)`
                            }}
                          >
                            {/* LIVE HIGH-FIDELITY CAM FEED INGRESS VIA WEBRTC PIPELINE */}
                            <WebRTCCamera
                              streamUrl={getLiveStreamUrl(assignedCam.id)}
                              isOnline={assignedCam.status === "online"}
                              ptz={{ zoom: 1, x: 0, y: 0 }}
                              protocol={assignedCam.streamProtocol}
                            />
                            <div className="absolute inset-0 bg-gradient-to-b from-transparent via-black/20 to-black/70 pointer-events-none" />
                            
                            {/* Moving Scanning crosshair and grid numbers */}
                            <svg className="absolute inset-0 w-full h-full pointer-events-none stroke-white/10" strokeWidth="0.5">
                              <line x1="50%" y1="0" x2="50%" y2="100%" />
                              <line x1="0" y1="50%" x2="100%" y2="50%" />
                              <circle cx="50%" cy="50%" r="40" fill="none" />
                              <circle cx="50%" cy="50%" r="80" fill="none" strokeDasharray="5 5" />
                            </svg>

                            {/* Dynamic target tracking bounding boxes */}
                            {pedestrianList.map((t, tIdx) => (
                              <div
                                key={tIdx}
                                className="absolute border border-red-500/80 bg-red-500/5 px-1 py-0.5 font-mono text-[8px] text-red-400 transition-all duration-300 pointer-events-none"
                                style={{
                                  left: `${t.x}px`,
                                  top: `${t.y}px`,
                                  width: `${t.width}px`,
                                  height: `${t.height}px`
                                }}
                              >
                                <div className="absolute -top-4 left-0 bg-red-600 text-white font-bold px-1 rounded-sm whitespace-nowrap">
                                  {t.label}
                                </div>
                                <span className="absolute top-0 left-0 w-2 h-2 border-t-2 border-l-2 border-red-400" />
                                <span className="absolute bottom-0 right-0 w-2 h-2 border-b-2 border-r-2 border-red-400" />
                              </div>
                            ))}

                            {/* Simulated CCTV Static grain overlay */}
                            <div className="absolute inset-0 pointer-events-none opacity-[0.03] bg-repeat" style={{
                              backgroundImage: `url("data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='noiseFilter'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.8' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23noiseFilter)'/%3E%3C/svg%3E")`
                            }} />

                            {/* On-Screen Display (OSD) Configuration */}
                            <div className="absolute bottom-4 left-4 text-left font-mono text-emerald-400 font-bold drop-shadow text-xs tracking-wider uppercase select-text space-y-1">
                              {assignedCam.osdOverlay.showName && (
                                <p>{assignedCam.osdOverlay.customText || assignedCam.name}</p>
                              )}
                              {assignedCam.osdOverlay.showTime && (
                                <p className="text-[10px]">
                                  {currentMode === "live" 
                                    ? new Date().toLocaleString()
                                    : `PLAYBACK: ${formatTimelineTime(playbackTime)} (INDEX-LOG)`
                                  }
                                </p>
                              )}
                            </div>

                            {/* Flashing Recording Icon */}
                            {assignedCam.isRecording && (
                              <div className="absolute top-14 right-4 flex items-center space-x-1 text-red-500 font-mono text-[9px] font-bold bg-black/50 px-1.5 py-0.5 rounded">
                                <span className="w-1.5 h-1.5 bg-red-500 rounded-full animate-ping shrink-0" />
                                <span>● REC</span>
                              </div>
                            )}

                          </div>
                        ) : (
                          // Camera Offline - Show Classic retro TV color bars
                          <div className="w-full h-full flex flex-col items-center justify-center bg-zinc-900 font-mono">
                            {/* Simulated Color Bars */}
                            <div className="absolute inset-0 flex">
                              <div className="w-[14.2%] bg-[#efefff] h-full opacity-60" />
                              <div className="w-[14.2%] bg-[#ffff00] h-full opacity-60" />
                              <div className="w-[14.2%] bg-[#00ffff] h-full opacity-60" />
                              <div className="w-[14.2%] bg-[#00ff00] h-full opacity-60" />
                              <div className="w-[14.2%] bg-[#ff00ff] h-full opacity-60" />
                              <div className="w-[14.2%] bg-[#ff0000] h-full opacity-60" />
                              <div className="w-[14.2%] bg-[#0000ff] h-full opacity-60" />
                            </div>
                            <div className="absolute inset-0 bg-black/80" />
                            
                            <div className="relative z-10 flex flex-col items-center space-y-2 text-center px-4">
                              <AlertTriangle className="h-6 w-6 text-red-500 animate-bounce" />
                              <p className="text-xs font-bold text-slate-100 uppercase tracking-widest">CCTV NO VIDEO LOSS</p>
                              <p className="text-[9px] text-slate-500">Node IP: {assignedCam.ipAddress} [Channel {assignedCam.channel}]</p>
                            </div>
                          </div>
                        )
                      ) : (
                        // Unassigned screen placeholder
                        <div className="text-center p-4 text-slate-600 font-mono flex flex-col items-center justify-center space-y-2">
                          <Disc className="h-8 w-8 text-slate-800 animate-spin" style={{ animationDuration: '8s' }} />
                          <p className="text-[10px] uppercase font-bold tracking-widest">DRAG-DROP / CLICK CAMERA</p>
                          <p className="text-[9px] text-slate-700">Select active window first (Border Highlighted)</p>
                        </div>
                      )}
                    </div>

                    {/* Window Bottom Actions overlay */}
                    {assignedCam && (
                      <div className="absolute bottom-2 right-2 flex items-center space-x-1 opacity-0 group-hover:opacity-100 bg-black/90 backdrop-blur px-1.5 py-1 rounded-lg border border-white/10 transition-all duration-200 z-20">
                        {/* Snapshot Button */}
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleTakeSnapshot(assignedCam);
                          }}
                          className="p-1 rounded text-slate-400 hover:text-emerald-400 hover:bg-white/5 transition cursor-pointer"
                          title="Capture Snapshot Frame"
                        >
                          <CameraIcon className="h-3.5 w-3.5" />
                        </button>

                        {/* Full Screen Button */}
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedExpandedCamera(assignedCam);
                          }}
                          className="p-1 rounded text-slate-400 hover:text-indigo-400 hover:bg-white/5 transition cursor-pointer"
                          title="Full-Screen Matrix"
                        >
                          <Maximize2 className="h-3.5 w-3.5" />
                        </button>

                        {/* Record Toggle */}
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleRecording(assignedCam.id, assignedCam.isRecording);
                          }}
                          className={`p-1 rounded hover:bg-white/5 transition cursor-pointer ${assignedCam.isRecording ? "text-red-500 hover:text-red-400 animate-pulse" : "text-slate-400 hover:text-slate-200"}`}
                          title={assignedCam.isRecording ? "Stop Local Recording" : "Start Local Recording"}
                        >
                          <Radio className="h-3.5 w-3.5" />
                        </button>

                        {/* Close Channel */}
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setCellAssignments(prev => {
                              const clone = { ...prev };
                              delete clone[idx];
                              return clone;
                            });
                          }}
                          className="p-1 rounded text-slate-400 hover:text-red-500 hover:bg-white/5 transition cursor-pointer"
                          title="Close Channel Decode"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}

                    {/* Grid Window ID tag */}
                    <span className="absolute bottom-2 left-2 text-[10px] font-mono text-slate-500 bg-black/50 px-1 py-0.2 rounded">
                      SCREEN {idx + 1}
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          {/* Grid Layout Controller Footer */}
          {currentMode !== "map" && (
            <div className="bg-[#0c0c0c] border-t border-white/5 px-4 py-2 flex justify-between items-center shrink-0">
              <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono text-slate-500">
                <span className="uppercase font-bold text-slate-400 mr-1">Layout:</span>
                <button 
                  onClick={() => setGridSize(1)}
                  className={`px-2 py-0.5 rounded border text-[9px] font-bold cursor-pointer ${gridSize === 1 ? 'border-indigo-500 text-indigo-400 bg-indigo-500/10' : 'border-white/5 text-slate-400 hover:bg-white/5'}`}
                >
                  1x1 (1 CH)
                </button>
                <button 
                  onClick={() => setGridSize(4)}
                  className={`px-2 py-0.5 rounded border text-[9px] font-bold cursor-pointer ${gridSize === 4 ? 'border-indigo-500 text-indigo-400 bg-indigo-500/10' : 'border-white/5 text-slate-400 hover:bg-white/5'}`}
                >
                  2x2 (4 CH)
                </button>
                <button 
                  onClick={() => setGridSize(9)}
                  className={`px-2 py-0.5 rounded border text-[9px] font-bold cursor-pointer ${gridSize === 9 ? 'border-indigo-500 text-indigo-400 bg-indigo-500/10' : 'border-white/5 text-slate-400 hover:bg-white/5'}`}
                >
                  3x3 (9 CH)
                </button>
                <button 
                  onClick={() => setGridSize(16)}
                  className={`px-2 py-0.5 rounded border text-[9px] font-bold cursor-pointer ${gridSize === 16 ? 'border-indigo-500 text-indigo-400 bg-indigo-500/10' : 'border-white/5 text-slate-400 hover:bg-white/5'}`}
                >
                  4x4 (16 CH)
                </button>
              </div>

              <div className="flex items-center space-x-3 text-[10px] font-mono text-slate-500">
                <span>Streaming:</span>
                <div className="flex bg-black rounded border border-white/10 p-0.5">
                  <button
                    onClick={() => setSelectedStreamType("main")}
                    className={`px-2 py-0.5 text-[9px] rounded font-bold ${selectedStreamType === "main" ? "bg-indigo-600 text-white" : "text-slate-400"}`}
                  >
                    MAIN (1080P)
                  </button>
                  <button
                    onClick={() => setSelectedStreamType("sub")}
                    className={`px-2 py-0.5 text-[9px] rounded font-bold ${selectedStreamType === "sub" ? "bg-indigo-600 text-white" : "text-slate-400"}`}
                  >
                    SUB (CIF)
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Camera Map Workspace Section */}
          {currentMode === "map" && (
            <div className="flex-1 flex flex-col bg-[#050505] overflow-hidden p-4 space-y-4">
              {/* Map View Header / Control Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 bg-[#0a0a0c] border border-white/5 rounded-xl p-4 font-mono">
                <div className="space-y-1">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-100 flex items-center space-x-2">
                    <Map className="h-4 w-4 text-indigo-400" />
                    <span>CCTV Floorplan Topology Map</span>
                  </h3>
                  <p className="text-[10px] text-slate-500">
                    Drag online cameras from the CCTV Resource Tree and drop them onto the floorplan map. Drag nodes to relocate them.
                  </p>
                </div>
                <div className="flex items-center space-x-2">
                  <label className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-[10px] px-3 py-1.5 rounded-lg flex items-center space-x-1.5 transition cursor-pointer">
                    <Upload className="h-3.5 w-3.5 animate-pulse" />
                    <span>UPLOAD MAP IMAGE</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleImageUpload}
                      className="hidden"
                    />
                  </label>
                  {mapImageSrc && (
                    <button
                      onClick={handleRemoveUploadedImage}
                      className="bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/20 font-bold text-[10px] px-3 py-1.5 rounded-lg flex items-center space-x-1.5 transition cursor-pointer"
                      title="Delete your uploaded floorplan map image and restore standard dynamic blueprint layout"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>REMOVE UPLOADED IMAGE</span>
                    </button>
                  )}
                  <button
                    onClick={resetMap}
                    className="bg-white/5 hover:bg-white/10 text-slate-300 border border-white/5 font-bold text-[10px] px-3 py-1.5 rounded-lg flex items-center space-x-1.5 transition cursor-pointer"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>RESET MAP</span>
                  </button>
                  <button
                    onClick={() => {
                      setShowRemoveMapConfirm(true);
                    }}
                    className="bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/20 font-bold text-[10px] px-3 py-1.5 rounded-lg flex items-center space-x-1.5 transition cursor-pointer"
                    title="Remove/Disable floorplan topology map completely from active views"
                  >
                    <EyeOff className="h-3.5 w-3.5" />
                    <span>REMOVE MAP HUD</span>
                  </button>
                </div>
              </div>

              {/* Floorplan Map Canvas Dropzone */}
              <div
                ref={mapContainerRef}
                onDragOver={(e) => e.preventDefault()}
                onDrop={handleDropOnMap}
                onMouseMove={handleMapMouseMove}
                onMouseUp={() => setActiveDraggingCamId(null)}
                className="flex-1 relative border border-white/5 bg-black rounded-xl overflow-hidden shadow-inner flex items-center justify-center select-none"
                style={{ minHeight: "400px" }}
              >
                {/* Background Grid */}
                <div className="absolute inset-0 bg-[linear-gradient(to_right,#1f293708_1px,transparent_1px),linear-gradient(to_bottom,#1f293708_1px,transparent_1px)] bg-[size:24px_24px] pointer-events-none" />

                {mapImageSrc ? (
                  <img
                    src={mapImageSrc}
                    alt="CCTV Floorplan"
                    className="w-full h-full object-contain pointer-events-none opacity-80"
                  />
                ) : (
                  /* Default High-Tech SVG Office Floorplan Blueprint */
                  <svg className="w-full h-full max-w-4xl max-h-[500px] stroke-slate-800 pointer-events-none animate-fade-in" viewBox="0 0 800 500" fill="none" strokeWidth="1.5">
                    {/* Outer Walls */}
                    <rect x="20" y="20" width="760" height="460" rx="10" stroke="#1e293b" strokeWidth="3" />
                    
                    {/* Server Room (Top Left) */}
                    <rect x="20" y="20" width="220" height="180" rx="4" />
                    <text x="35" y="45" fill="#6366f1" fontSize="10" fontWeight="bold" fontFamily="monospace">SERVER ROOM B [RAID-5 POOL]</text>
                    {/* Server Racks inside Server Room */}
                    <rect x="40" y="70" width="30" height="90" rx="2" stroke="#312e81" fill="#312e81/10" />
                    <rect x="90" y="70" width="30" height="90" rx="2" stroke="#312e81" fill="#312e81/10" />
                    <rect x="140" y="70" width="30" height="90" rx="2" stroke="#312e81" fill="#312e81/10" />
                    
                    {/* Office Hall / Cubicles (Right Side) */}
                    <line x1="420" y1="20" x2="420" y2="480" />
                    <line x1="420" y1="120" x2="780" y2="120" />
                    <line x1="420" y1="240" x2="780" y2="240" />
                    <line x1="420" y1="360" x2="780" y2="360" />
                    <text x="435" y="45" fill="#475569" fontSize="10" fontWeight="bold" fontFamily="monospace">OFFICE OPERATIONS - ROW A</text>
                    <text x="435" y="145" fill="#475569" fontSize="10" fontWeight="bold" fontFamily="monospace">OFFICE OPERATIONS - ROW B</text>
                    <text x="435" y="265" fill="#475569" fontSize="10" fontWeight="bold" fontFamily="monospace">CONFERENCE HUB ALPHA</text>
                    <text x="435" y="385" fill="#475569" fontSize="10" fontWeight="bold" fontFamily="monospace">EXECUTIVE SUITES</text>

                    {/* Reception Lobby (Bottom Left) */}
                    <rect x="20" y="300" width="260" height="180" rx="4" />
                    <text x="35" y="325" fill="#475569" fontSize="10" fontWeight="bold" fontFamily="monospace">RECEPTION / SECURITY FRONT</text>
                    {/* Curved reception desk */}
                    <path d="M 120 400 A 40 40 0 0 1 200 400" stroke="#334155" strokeWidth="2" />

                    {/* Cafeteria / Breakroom (Center Left) */}
                    <rect x="20" y="200" width="220" height="100" rx="4" />
                    <text x="35" y="225" fill="#475569" fontSize="10" fontWeight="bold" fontFamily="monospace">STAFF BREAKROOM</text>

                    {/* Main Hallway */}
                    <text x="260" y="250" fill="#334155" fontSize="12" fontWeight="bold" fontFamily="monospace" letterSpacing="4">MAIN CORRIDOR</text>
                    
                    {/* Compass North Arrow */}
                    <g transform="translate(740, 70)" stroke="#334155" strokeWidth="1">
                      <circle cx="0" cy="0" r="18" />
                      <line x1="0" y1="-14" x2="0" y2="14" />
                      <line x1="-14" y1="0" x2="14" y2="0" />
                      <polygon points="0,-16 -4,-4 4,-4" fill="#6366f1" stroke="none" />
                      <text x="-3" y="25" fill="#475569" fontSize="8" fontFamily="monospace">N</text>
                    </g>
                  </svg>
                )}

                {/* Placed Camera Nodes */}
                {placedCameras.map((pc) => {
                  const camera = cameras.find(c => c.id === pc.id);
                  if (!camera) return null;

                  const isOnline = camera.status === "online";
                  const ptz = ptzOffsets[camera.id] || { x: 0, y: 0, zoom: 1 };
                  const pedestrianList = simulatedPedestrians[camera.id] || [];

                  return (
                    <div
                      key={pc.id}
                      style={{ left: `${pc.x}%`, top: `${pc.y}%` }}
                      className="absolute -translate-x-1/2 -translate-y-1/2 group/marker z-20"
                    >
                      {/* Interactive Drag Handle & Marker Ring */}
                      <div
                        onMouseDown={(e) => {
                          e.stopPropagation();
                          setActiveDraggingCamId(pc.id);
                        }}
                        className={`w-7 h-7 rounded-full flex items-center justify-center cursor-move transition relative border shadow-lg ${
                          camera.motionDetected 
                            ? "bg-red-500/20 border-red-500 animate-pulse" 
                            : isOnline 
                              ? "bg-indigo-950/40 border-indigo-500 hover:border-emerald-400" 
                              : "bg-zinc-900 border-zinc-700"
                        }`}
                      >
                        {/* Live Status indicator dot */}
                        <span className={`absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full border border-black ${
                          camera.motionDetected 
                            ? "bg-red-500 animate-ping" 
                            : isOnline 
                              ? "bg-emerald-500" 
                              : "bg-zinc-500"
                        }`} />

                        <Video className={`w-3.5 h-3.5 ${
                          camera.motionDetected 
                            ? "text-red-400" 
                            : isOnline 
                              ? "text-indigo-400" 
                              : "text-slate-500"
                        }`} />

                        {/* Drag indicator tooltip */}
                        <div className="absolute -bottom-8 left-1/2 -translate-x-1/2 bg-black/90 border border-white/10 rounded px-1.5 py-0.5 text-[8px] font-mono text-slate-400 opacity-0 group-hover/marker:opacity-100 whitespace-nowrap pointer-events-none transition duration-150 shadow-md">
                          DRAG TO REPOSITION
                        </div>
                      </div>

                      {/* Live Thumbnail Feed Popover */}
                      <div className="absolute top-8 left-1/2 -translate-x-1/2 bg-black/95 border border-white/10 rounded-xl p-1.5 w-[130px] shadow-2xl opacity-0 group-hover/marker:opacity-100 pointer-events-none group-hover/marker:pointer-events-auto transition duration-200 z-30 scale-95 group-hover/marker:scale-100 transform origin-top">
                        <div className="flex justify-between items-center text-[8px] font-mono font-bold text-slate-400 pb-1 border-b border-white/5 mb-1">
                          <span className="truncate max-w-[80px]">{camera.name}</span>
                          <span className={isOnline ? "text-emerald-500" : "text-red-500"}>
                            {isOnline ? "LIVE" : "LOSS"}
                          </span>
                        </div>

                        {/* Simulated CCTV Mini-stream Canvas */}
                        <div className="relative aspect-video bg-zinc-950 rounded-lg overflow-hidden border border-white/5 flex items-center justify-center">
                          {isOnline ? (
                            <div 
                              className="w-full h-full relative overflow-hidden flex items-center justify-center"
                              style={{ transform: `scale(${ptz.zoom}) translate(${ptz.x / 4}px, ${ptz.y / 4}px)` }}
                            >
                              <div className="absolute inset-0 bg-gradient-to-br from-indigo-950/10 via-black/40 to-slate-900/10" />
                              
                              {/* Scanning lines */}
                              <svg className="absolute inset-0 w-full h-full pointer-events-none stroke-white/5" strokeWidth="0.5">
                                <line x1="50%" y1="0" x2="50%" y2="100%" />
                                <line x1="0" y1="50%" x2="100%" y2="50%" />
                              </svg>

                              {/* Bounding box on thumbnail */}
                              {pedestrianList.map((t, tIdx) => (
                                <div
                                  key={tIdx}
                                  className="absolute border border-red-500/70 bg-red-500/5 transition-all duration-300"
                                  style={{
                                    left: `${t.x / 2.5}px`,
                                    top: `${t.y / 2.5}px`,
                                    width: `${t.width / 2.5}px`,
                                    height: `${t.height / 2.5}px`
                                  }}
                                />
                              ))}

                              {/* Static noise grain */}
                              <div className="absolute inset-0 pointer-events-none opacity-[0.04] bg-repeat" style={{
                                backgroundImage: `url("data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='noiseFilter'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.8' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23noiseFilter)'/%3E%3C/svg%3E")`
                              }} />
                            </div>
                          ) : (
                            <AlertTriangle className="h-4 w-4 text-red-500/60 animate-pulse" />
                          )}
                        </div>

                        {/* Floating click to expand action */}
                        {isOnline && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedExpandedCamera(camera);
                            }}
                            className="w-full mt-1.5 bg-indigo-600/20 hover:bg-indigo-600 text-indigo-300 hover:text-white font-mono font-bold text-[8px] py-1 rounded border border-indigo-500/20 transition flex items-center justify-center space-x-1 cursor-pointer"
                          >
                            <Maximize2 className="h-2.5 w-2.5" />
                            <span>DECODE FULL FEED</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleRemovePlacedCamera(pc.id);
                          }}
                          className="w-full mt-1 bg-rose-600/10 hover:bg-rose-600 hover:text-white text-rose-400 font-mono font-bold text-[8px] py-0.5 rounded border border-rose-500/10 transition cursor-pointer"
                        >
                          REMOVE MARKER
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Archived Floorplan Images Archive */}
              {archivedImages.length > 0 && (
                <div className="mt-4 bg-black/40 border border-white/5 rounded-xl p-4 font-mono space-y-3">
                  <div className="flex justify-between items-center border-b border-white/5 pb-2">
                    <h4 className="text-[10px] font-bold text-indigo-400 uppercase tracking-wider flex items-center space-x-1.5">
                      <Archive className="h-3.5 w-3.5 text-indigo-400 animate-pulse" />
                      <span>Archived Floorplans ({archivedImages.length})</span>
                    </h4>
                    <button 
                      onClick={() => {
                        if (window.confirm("Clear all archived floorplan images? This action is permanent.")) {
                          setArchivedImages([]);
                          showToast("Cleared archived images.");
                        }
                      }}
                      className="text-[9px] text-rose-400 hover:text-rose-300 transition uppercase font-bold cursor-pointer"
                    >
                      Clear Archive
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-4 pt-1">
                    {archivedImages.map((src, idx) => (
                      <div key={idx} className="relative group w-24 h-16 border border-white/10 rounded-lg overflow-hidden bg-black/80 hover:border-indigo-500/50 transition flex items-center justify-center">
                        <img src={src} className="w-full h-full object-contain opacity-50 group-hover:opacity-100 transition" alt={`Archived Floorplan ${idx + 1}`} />
                        <div className="absolute inset-0 bg-black/85 opacity-0 group-hover:opacity-100 transition flex items-center justify-center space-x-1.5">
                          <button
                            onClick={() => {
                              setMapImageSrc(src);
                              showToast("Restored custom floorplan image from archive!");
                            }}
                            className="bg-indigo-600 hover:bg-indigo-500 text-white px-2 py-0.5 rounded text-[8px] font-bold uppercase cursor-pointer"
                          >
                            Apply
                          </button>
                          <button
                            onClick={() => {
                              if (window.confirm("Delete this archived image permanently?")) {
                                setArchivedImages(prev => prev.filter((_, i) => i !== idx));
                                showToast("Archived image deleted.");
                              }
                            }}
                            className="bg-red-600/80 hover:bg-red-500 text-white p-1 rounded cursor-pointer"
                            title="Delete permanently"
                          >
                            <Trash2 className="h-2.5 w-2.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* PLAYBACK TIMELINE CONTROL OVERLAY (When playback mode active) */}
          {currentMode === "playback" && (
            <div className="bg-[#09090c] border-t border-indigo-950/40 p-4 space-y-4 shrink-0 font-mono text-xs">
              
              {/* Playback Controls bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/5 pb-2">
                <div className="flex items-center space-x-3">
                  <span className="text-[10px] uppercase font-bold text-slate-500">Playback Console:</span>
                  <div className="flex bg-black border border-white/15 rounded-lg p-0.5">
                    <button 
                      onClick={() => setPlaybackSpeed(prev => Math.max(1, prev - 1))}
                      className="p-1 hover:bg-white/5 text-slate-300 rounded"
                      title="Slower Playback"
                    >
                      <Rewind className="h-3.5 w-3.5" />
                    </button>
                    <button 
                      onClick={() => setIsPlaying(!isPlaying)}
                      className="p-1 hover:bg-white/5 text-slate-300 rounded"
                      title={isPlaying ? "Pause" : "Play"}
                    >
                      {isPlaying ? <Pause className="h-3.5 w-3.5 text-indigo-400" /> : <Play className="h-3.5 w-3.5 text-emerald-400" />}
                    </button>
                    <button 
                      onClick={() => setPlaybackSpeed(prev => Math.min(8, prev + 1))}
                      className="p-1 hover:bg-white/5 text-slate-300 rounded"
                      title="Faster Playback"
                    >
                      <FastForward className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <span className="text-[10px] text-indigo-400 bg-indigo-500/10 px-1.5 py-0.5 rounded font-bold">
                    DEC SPEED: {playbackSpeed}x
                  </span>
                </div>

                <div className="text-slate-200 font-bold bg-black border border-white/10 px-3 py-1.5 rounded-lg flex items-center space-x-1.5 text-xs">
                  <Clock className="h-3.5 w-3.5 text-indigo-400" />
                  <span>Timeline Hour:</span>
                  <span className="text-emerald-400 font-bold">{formatTimelineTime(playbackTime)}</span>
                </div>
              </div>

              {/* Linear 24-Hour Scrubber Scrubber */}
              <div className="space-y-1.5">
                <div className="flex justify-between text-[9px] text-slate-500">
                  <span>00:00 (Midnight)</span>
                  <span>06:00 (Morning)</span>
                  <span>12:00 (Noon)</span>
                  <span>18:00 (Evening)</span>
                  <span>24:00 (Midnight)</span>
                </div>

                {/* Timeline slide bar */}
                <div className="relative w-full bg-black h-6 rounded-lg border border-white/10 overflow-hidden flex items-center select-none">
                  
                  {/* Highlighted active recording blocks (simulated pre-records) */}
                  <div className="absolute left-[15%] right-[60%] bg-indigo-500/20 h-full border-x border-indigo-500/30" />
                  <div className="absolute left-[45%] right-[20%] bg-indigo-500/20 h-full border-x border-indigo-500/30" />

                  {/* Scrubber slider */}
                  <input
                    type="range"
                    min="0"
                    max="86400"
                    value={playbackTime}
                    onChange={(e) => setPlaybackTime(Number(e.target.value))}
                    className="w-full absolute inset-0 opacity-0 cursor-pointer z-20"
                  />

                  {/* Custom visual progress bar and scrubber line */}
                  <div className="absolute inset-0 bg-transparent flex items-center pointer-events-none">
                    <div 
                      className="h-full bg-indigo-500/40 w-0.5 relative z-10"
                      style={{ left: `${(playbackTime / 86400) * 100}%` }}
                    >
                      <div className="absolute -top-1.5 -left-1 w-2.5 h-2.5 bg-indigo-400 rounded-full border border-white" />
                    </div>
                  </div>
                </div>

                <p className="text-[9px] text-slate-500 leading-normal">
                  Blue zones represent indexed recording chunks stored on SATA HDD matrix array. Drag scrubber to skip to target frame.
                </p>
              </div>

            </div>
          )}

        </div>

        {/* Right Side: iVMS OSD config & Alarm Activity Feed */}
        <div className="w-72 border-l border-white/5 bg-[#090909] flex flex-col justify-between shrink-0 overflow-y-auto font-mono">
          
          <div className="p-4 space-y-5">
            {/* OSD (On-Screen Display) Customizer */}
            <div className="space-y-3 bg-black/40 border border-white/5 p-3 rounded-lg">
              <div className="flex items-center space-x-1.5 border-b border-white/5 pb-1.5">
                <Settings className="h-3.5 w-3.5 text-indigo-400" />
                <span className="text-[10px] uppercase font-bold text-slate-300">OSD overlay customization</span>
              </div>

              {activeAssignedCamera ? (
                <div className="space-y-3 text-[11px]">
                  <p className="text-[9px] text-slate-500 leading-relaxed">
                    Instantly burn metadata on the camera's raw video stream. Edits saved to flash memory.
                  </p>

                  <div className="space-y-2">
                    <label className="flex items-center space-x-2 cursor-pointer text-slate-300">
                      <input
                        type="checkbox"
                        checked={activeAssignedCamera.osdOverlay.showName}
                        onChange={(e) => updateOSD(e.target.checked, activeAssignedCamera.osdOverlay.showTime, activeAssignedCamera.osdOverlay.customText)}
                        className="rounded bg-black border-white/10 text-indigo-500 focus:ring-0 h-3.5 w-3.5 cursor-pointer"
                      />
                      <span>Show Camera Title/Name</span>
                    </label>

                    <label className="flex items-center space-x-2 cursor-pointer text-slate-300">
                      <input
                        type="checkbox"
                        checked={activeAssignedCamera.osdOverlay.showTime}
                        onChange={(e) => updateOSD(activeAssignedCamera.osdOverlay.showName, e.target.checked, activeAssignedCamera.osdOverlay.customText)}
                        className="rounded bg-black border-white/10 text-indigo-500 focus:ring-0 h-3.5 w-3.5 cursor-pointer"
                      />
                      <span>Show RTC Timestamp Overlay</span>
                    </label>
                  </div>

                  <div className="space-y-1">
                    <label className="text-[9px] uppercase font-bold text-slate-500 block">Overlay Text</label>
                    <input
                      type="text"
                      maxLength={16}
                      value={activeAssignedCamera.osdOverlay.customText}
                      onChange={(e) => updateOSD(activeAssignedCamera.osdOverlay.showName, activeAssignedCamera.osdOverlay.showTime, e.target.value)}
                      className="w-full bg-black border border-white/10 rounded px-2.5 py-1 text-[11px] text-slate-200 focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                </div>
              ) : (
                <p className="text-[9px] text-slate-600 leading-relaxed">
                  No active camera selected. Highlight a window feed cell to burn OSD metadata text.
                </p>
              )}
            </div>

            {/* Live Security Alarm Alert Feed */}
            <div className="space-y-3">
              <div className="flex items-center justify-between border-b border-white/5 pb-1.5">
                <div className="flex items-center space-x-1.5">
                  <AlertCircle className="h-3.5 w-3.5 text-red-500" />
                  <span className="text-[10px] uppercase font-bold text-slate-300">Motion &amp; Alarm Log</span>
                </div>
                <button
                  onClick={() => setAlarmFeeds([])}
                  className="text-[9px] text-slate-500 hover:text-slate-300 transition"
                >
                  CLEAR
                </button>
              </div>

              <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1">
                {alarmFeeds.map((alarm) => (
                  <div 
                    key={alarm.id} 
                    className="p-2 rounded bg-red-950/15 border border-red-500/10 text-[10px] space-y-1 hover:bg-red-950/25 transition"
                  >
                    <div className="flex justify-between font-bold text-red-400">
                      <span>{alarm.camName}</span>
                      <span>{alarm.time}</span>
                    </div>
                    <p className="text-slate-300 font-sans font-bold">{alarm.type}</p>
                    <p className="text-[9px] text-slate-500 leading-relaxed">{alarm.info}</p>
                  </div>
                ))}
                {alarmFeeds.length === 0 && (
                  <p className="text-[9px] text-slate-600 italic text-center py-6">
                    Awaiting camera analytic signals...
                  </p>
                )}
              </div>
            </div>

            {/* Video Analytics Profile */}
            <div className="space-y-2 bg-[#111] p-3 rounded-lg border border-white/5 text-[10px] leading-relaxed">
              <p className="font-bold text-slate-300 flex items-center gap-1">
                <Info className="h-3.5 w-3.5 text-indigo-400" /> 
                ANALYTICS DECODING SUMMARY
              </p>
              <div className="space-y-1 text-slate-500 text-[9px]">
                <p>Codec profile: <span className="text-slate-300 font-bold">H.265+ (HEVC High Profile)</span></p>
                <p>Decoding limit: <span className="text-slate-300">64-Ch @ 1080P simultaneous</span></p>
                <p>Protocol: <span className="text-slate-300">ONVIF Profile S/G/T compliant</span></p>
              </div>
            </div>

          </div>

          {/* Quick instructions footer */}
          <div className="p-4 border-t border-white/5 text-[9px] text-slate-600 bg-black/40 leading-normal font-sans">
            <span className="font-bold text-slate-500">NVR Video Hub Quick Instructions:</span> Enroll NVR controllers or add dynamic CCTV cameras first. Click on a grid cell, then select a camera from the tree sidebar to decode live stream. Live video analytics will stream target bounding boxes when motion is detected.
          </div>

        </div>

      </div>

      {/* MODAL: DISCOVER AND CONNECT CAMERAS VIA ACTIVE NIC (SADP UTILITY SUITE) */}
      {showImportChannelsModal && (
        <div className="fixed inset-0 bg-black/90 backdrop-blur-md z-[60] flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-[#0b0c10] border border-white/10 rounded-2xl max-w-6xl w-full p-6 space-y-5 font-mono text-xs shadow-2xl">
            <div className="flex justify-between items-center border-b border-white/5 pb-3">
              <div className="space-y-0.5">
                <h3 className="font-bold text-xs uppercase tracking-wider text-slate-100 flex items-center gap-2">
                  <Activity className="h-4 w-4 text-emerald-400 animate-pulse" /> NVR SADP Segment Camera Discovery &amp; Config Tool
                </h3>
                <p className="text-[10px] text-slate-400">Discover, activate, and configure IP CCTV hardware nodes via hardware NIC broadcast segments.</p>
              </div>
              <button 
                type="button" 
                onClick={() => {
                  setShowImportChannelsModal(false);
                  setIsNicScanning(false);
                  setDiscoveredCameras([]);
                  setSelectedDiscoveredCam(null);
                  setShowSimulateForm(false);
                }}
                className="text-slate-500 hover:text-slate-300 cursor-pointer p-1.5 hover:bg-white/5 rounded-lg transition"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {(() => {
              const targetNvr = nvrs.find(n => n.id === importNvrId);
              const activeSubnet = activeNicIp.substring(0, activeNicIp.lastIndexOf(".")) + ".0/24";
              return (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  
                  {/* LEFT AREA: Discovered List & Controls (8 cols) */}
                  <div className="lg:col-span-8 space-y-4">
                    {/* Segment & NVR Status Grid */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {/* Connected NVR Metadata */}
                      <div className="bg-[#111216] p-3 rounded-xl border border-white/5 space-y-1">
                        <div className="text-[9px] uppercase font-bold text-slate-500 tracking-wider flex items-center gap-1.5">
                          <Server className="h-3.5 w-3.5 text-indigo-400" /> Target NVR Server Bridge
                        </div>
                        <div className="grid grid-cols-2 gap-x-2 gap-y-1 text-[10px] text-slate-400">
                          <div>Host NVR: <strong className="text-slate-200">{targetNvr?.name || "Unknown NVR"}</strong></div>
                          <div>Host IP: <strong className="text-slate-200">{targetNvr?.ipAddress}</strong></div>
                          <div>NVR Model: <strong className="text-indigo-400">{targetNvr?.model || "DS-9664NXI-I8"}</strong></div>
                          <div>Subnet Target: <strong className="text-indigo-400">{activeSubnet}</strong></div>
                        </div>
                      </div>

                      {/* Active Connected NIC Segment Info */}
                      <div className="bg-[#111216] p-3 rounded-xl border border-white/5 space-y-1">
                        <div className="text-[9px] uppercase font-bold text-slate-500 tracking-wider flex items-center gap-1.5">
                          <Cpu className="h-3.5 w-3.5 text-indigo-400" /> Active Local Interface (NIC)
                        </div>
                        <div className="grid grid-cols-2 gap-x-2 gap-y-1 text-[10px] text-slate-400">
                          <div>NIC Interface: <strong className="text-emerald-400 uppercase">{selectedNic}</strong></div>
                          <div>NIC Address: <strong className="text-slate-200">{activeNicIp}</strong></div>
                          <div>Broadcast Route: <strong className="text-slate-200">L2 Broadcast Enabled</strong></div>
                          <div>Active Channels: <strong className="text-indigo-400">{cameras.filter(c => c.nvrId === importNvrId).length} Enrolled</strong></div>
                        </div>
                      </div>
                    </div>

                    {/* Connected NIC Selection (Forces Local NIC IP only) */}
                    <div className="space-y-2">
                      <label className="text-[10px] uppercase font-bold text-slate-500 flex items-center gap-1">
                        <Radio className="h-3.5 w-3.5 text-indigo-400" /> Select Connected Physical NIC
                      </label>
                      <div className="grid grid-cols-3 gap-2">
                        <button
                          type="button"
                          onClick={() => { setSelectedNic("workstation"); setDiscoveredCameras([]); setSelectedDiscoveredCam(null); }}
                          className={`p-2 rounded-xl border text-left flex flex-col transition cursor-pointer ${
                            selectedNic === "workstation" 
                              ? "bg-indigo-950/20 border-indigo-500 text-indigo-200" 
                              : "bg-black/40 border-white/5 text-slate-400 hover:border-white/10"
                          }`}
                        >
                          <span className="text-[9px] font-bold uppercase tracking-wider text-indigo-300">Workstation NIC</span>
                          <span className="text-[10px] font-mono font-bold mt-0.5 text-slate-100">{cleanDeviceIp}</span>
                          <span className="text-[8px] text-slate-500 mt-0.5">Operator Console LAN</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => { setSelectedNic("nic1"); setDiscoveredCameras([]); setSelectedDiscoveredCam(null); }}
                          className={`p-2 rounded-xl border text-left flex flex-col transition cursor-pointer ${
                            selectedNic === "nic1" 
                              ? "bg-indigo-950/20 border-indigo-500 text-indigo-200" 
                              : "bg-black/40 border-white/5 text-slate-400 hover:border-white/10"
                          }`}
                        >
                          <span className="text-[9px] font-bold uppercase tracking-wider text-indigo-300">NVR NIC 1 (LAN)</span>
                          <span className="text-[10px] font-mono font-bold mt-0.5 text-slate-100">192.168.1.110</span>
                          <span className="text-[8px] text-slate-500 mt-0.5">Main Intranet Bridge</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => { setSelectedNic("nic2"); setDiscoveredCameras([]); setSelectedDiscoveredCam(null); }}
                          className={`p-2 rounded-xl border text-left flex flex-col transition cursor-pointer ${
                            selectedNic === "nic2" 
                              ? "bg-indigo-950/20 border-indigo-500 text-indigo-200" 
                              : "bg-black/40 border-white/5 text-slate-400 hover:border-white/10"
                          }`}
                        >
                          <span className="text-[9px] font-bold uppercase tracking-wider text-indigo-300">NVR NIC 2 (PoE)</span>
                          <span className="text-[10px] font-mono font-bold mt-0.5 text-slate-100">192.168.10.1</span>
                          <span className="text-[8px] text-slate-500 mt-0.5">CCTV Isolated Bus</span>
                        </button>
                      </div>
                    </div>

                    {/* Scan Controls / Live Feedback */}
                    {!isNicScanning && discoveredCameras.length === 0 && (
                      <button
                        type="button"
                        onClick={runActiveNicScan}
                        className="w-full bg-indigo-600 hover:bg-indigo-500 text-white font-bold py-3 rounded-xl flex items-center justify-center space-x-2 transition cursor-pointer shadow-lg"
                      >
                        <Search className="h-4 w-4" />
                        <span>SADP ENGINE: BROADCAST SEARCH ON THIS NIC SEGMENT</span>
                      </button>
                    )}

                    {/* Scanning Feedback Status */}
                    {isNicScanning && (
                      <div className="bg-black/40 border border-white/5 p-4 rounded-xl space-y-3">
                        <div className="flex justify-between items-center">
                          <span className="text-indigo-400 animate-pulse font-bold uppercase tracking-wider text-[9px] flex items-center gap-1.5">
                            <RefreshCw className="h-3.5 w-3.5 animate-spin text-indigo-400" />
                            Broadcasting Search Probe packet on subnet segment {activeSubnet}...
                          </span>
                          <span className="text-indigo-300 font-bold">{nicScanProgress}%</span>
                        </div>
                        <div className="w-full bg-slate-800 rounded-full h-1 overflow-hidden">
                          <div 
                            className="bg-indigo-500 h-1 rounded-full transition-all duration-200" 
                            style={{ width: `${nicScanProgress}%` }}
                          />
                        </div>
                        <div className="bg-black p-3 rounded border border-white/5 max-h-[100px] overflow-y-auto text-[8px] text-slate-400 space-y-1 font-mono scrollbar-thin">
                          {nicScanLogs.map((log, idx) => (
                            <div key={idx} className="truncate">{log}</div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* SADP Discovered CCTV Nodes Grid list */}
                    {discoveredCameras.length > 0 && (
                      <div className="space-y-2">
                        <div className="flex justify-between items-center text-[10px] font-bold uppercase tracking-wider text-slate-400 border-b border-white/5 pb-1">
                          <span>SADP Online Broadcast Devices ({discoveredCameras.length})</span>
                          <span className="text-emerald-400 flex items-center gap-1"><Info className="h-3 w-3" /> Select device to configure / activate</span>
                        </div>

                        <div className="space-y-2 max-h-[280px] overflow-y-auto pr-1">
                          {discoveredCameras.map((cam, index) => {
                            const isSelected = selectedDiscoveredCam?.id === cam.id;
                            const isAlreadyConnected = cameras.some(c => c.nvrId === importNvrId && c.ipAddress === cam.ipAddress);
                            const camSubnetPrefix = cam.ipAddress.substring(0, cam.ipAddress.lastIndexOf("."));
                            const activeSubnetPrefix = activeNicIp.substring(0, activeNicIp.lastIndexOf("."));
                            const subnetMatches = camSubnetPrefix === activeSubnetPrefix;

                            return (
                              <div 
                                key={cam.id} 
                                onClick={() => handleSelectDiscoveredCam(cam)}
                                className={`p-2.5 rounded-xl border text-left transition flex items-center justify-between cursor-pointer ${
                                  isSelected 
                                    ? "bg-indigo-950/20 border-indigo-500" 
                                    : "bg-black/30 border-white/5 hover:border-white/10 hover:bg-black/45"
                                }`}
                              >
                                <div className="space-y-1 min-w-0 flex-1">
                                  <div className="flex items-center space-x-2">
                                    <span className="text-slate-500 font-bold text-[10px]">{index + 1}</span>
                                    <span className={`w-2 h-2 rounded-full ${cam.status === "inactive" ? "bg-amber-400 animate-pulse" : "bg-emerald-400 animate-pulse"}`} />
                                    <span className="font-bold text-slate-200 text-[11px] truncate">{cam.name}</span>
                                    <span className="text-[9px] bg-white/5 border border-white/10 px-1.5 py-0.2 rounded text-slate-400 font-mono">
                                      {cam.model}
                                    </span>
                                  </div>

                                  <div className="text-[9px] text-slate-500 font-mono flex flex-wrap items-center gap-x-3 gap-y-1">
                                    <span className="flex items-center gap-0.5">
                                      IP Address: 
                                      <strong className={subnetMatches ? "text-slate-300" : "text-amber-400 font-bold"}>
                                        {cam.ipAddress}
                                      </strong>
                                      {!subnetMatches && (
                                        <span className="text-[8px] text-amber-500 font-bold px-1 bg-amber-500/10 rounded ml-0.5 border border-amber-500/10">Subnet Mismatch</span>
                                      )}
                                    </span>
                                    <span>•</span>
                                    <span>MAC: <strong className="text-slate-400">{cam.macAddress}</strong></span>
                                    <span>•</span>
                                    <span>Firmware: <strong className="text-slate-400">{cam.softwareVersion}</strong></span>
                                    <span>•</span>
                                    <span>DHCP: <strong className={cam.dhcpEnabled ? "text-emerald-400" : "text-slate-500"}>{cam.dhcpEnabled ? "ON" : "OFF"}</strong></span>
                                  </div>
                                </div>

                                <div className="shrink-0 ml-3 flex items-center space-x-2">
                                  {cam.status === "inactive" ? (
                                    <span className="text-amber-400 font-bold text-[9px] bg-amber-950/20 border border-amber-900/30 px-2 py-1 rounded">
                                      INACTIVE
                                    </span>
                                  ) : isAlreadyConnected ? (
                                    <span className="text-emerald-400 font-bold text-[9px] flex items-center gap-1 bg-emerald-950/20 border border-emerald-900/30 px-2 py-1 rounded">
                                      <Check className="h-3 w-3" /> CONNECTED
                                    </span>
                                  ) : (
                                    <span className="text-indigo-400 font-bold text-[9px] bg-indigo-950/20 border border-indigo-900/30 px-2 py-1 rounded">
                                      ACTIVE (READY)
                                    </span>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        <div className="flex gap-2 pt-2">
                          <button
                            type="button"
                            onClick={() => {
                              setDiscoveredCameras([]);
                              setNicScanLogs([]);
                              setSelectedDiscoveredCam(null);
                            }}
                            className="flex-1 bg-white/5 hover:bg-white/10 text-slate-300 font-bold py-2 rounded-lg transition text-center cursor-pointer border border-white/5"
                          >
                            REFRESH BROADCAST SCAN
                          </button>
                          <button
                            type="button"
                            onClick={connectAllDiscoveredCameras}
                            className="flex-1 bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-2 rounded-lg transition text-center cursor-pointer flex items-center justify-center space-x-1"
                          >
                            <span>CONNECT ALL COMPATIBLE CAMERAS</span>
                          </button>
                        </div>
                      </div>
                    )}

                    {/* VIRTUAL POE CAMERA SWITCH SIMULATOR */}
                    <div className="bg-[#0f111a] border border-white/5 rounded-xl p-3 space-y-2.5">
                      <div className="flex justify-between items-center">
                        <div className="flex items-center space-x-1.5">
                          <Plus className="h-4 w-4 text-indigo-400" />
                          <span className="text-[10px] font-bold text-slate-300 uppercase tracking-wider">Simulate Physical Hardware Attachment (PoE Switch Plug)</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setShowSimulateForm(!showSimulateForm)}
                          className="bg-indigo-600/20 hover:bg-indigo-600 text-indigo-300 hover:text-white transition font-bold px-2 py-0.5 rounded text-[9px] cursor-pointer"
                        >
                          {showSimulateForm ? "HIDE SIMULATOR" : "OPEN SIMULATOR"}
                        </button>
                      </div>

                      {showSimulateForm && (
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 p-3 bg-black/40 rounded-lg border border-white/5 animate-fadeIn">
                          <div className="space-y-1">
                            <label className="text-[9px] font-bold text-slate-500 uppercase">Camera Model / Label</label>
                            <input
                              type="text"
                              value={simName}
                              onChange={(e) => setSimName(e.target.value)}
                              className="w-full bg-[#111] border border-white/10 rounded px-2 py-1 text-slate-200 focus:outline-none focus:border-indigo-500"
                              placeholder="e.g. Loading Dock Gate PTZ"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-[9px] font-bold text-slate-500 uppercase">Hardware Model Number</label>
                            <select
                              value={simModel}
                              onChange={(e) => setSimModel(e.target.value)}
                              className="w-full bg-[#111] border border-white/10 rounded px-2 py-1 text-slate-200 focus:outline-none focus:border-indigo-500"
                            >
                              <option value="DS-2CD2085G1-I">DS-2CD2085G1-I (Bullet 4K)</option>
                              <option value="DS-2CD2143G0-I">DS-2CD2143G0-I (Dome 4MP)</option>
                              <option value="DS-2CD2T43G0-I5">DS-2CD2T43G0-I5 (Bullet 4MP)</option>
                              <option value="DS-2DE3304W-DE">DS-2DE3304W-DE (Mini PTZ 3MP)</option>
                            </select>
                          </div>
                          <div className="flex items-end">
                            <button
                              type="button"
                              onClick={handleSimulatePoECamera}
                              className="w-full bg-indigo-600 hover:bg-indigo-500 text-white font-bold py-1 px-3 rounded transition text-[10px] cursor-pointer"
                            >
                              🔌 PLUG NODE INTO SWITCH
                            </button>
                          </div>
                          <div className="md:col-span-3 text-[9px] text-slate-500 leading-normal">
                            💡 Simulation replicates plugging an un-activated camera into the NVR segment switch. When scanning, the SADP tool will detect it with a default Hikvision IP (`192.168.1.64` or `192.168.10.64`) and show its status as **INACTIVE**, requiring activation.
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* RIGHT PANEL: SADP CONFIGURATION & PARAMETERS SIDEBAR (4 cols) */}
                  <div className="lg:col-span-4 bg-[#111216] border border-white/5 rounded-2xl p-4 space-y-4">
                    {!selectedDiscoveredCam ? (
                      <div className="h-full min-h-[300px] flex flex-col items-center justify-center text-center p-4 space-y-3">
                        <div className="p-3 bg-white/5 rounded-full border border-white/10">
                          <Settings className="h-6 w-6 text-indigo-400 animate-pulse" />
                        </div>
                        <div className="space-y-1">
                          <h4 className="font-bold text-[11px] text-slate-300 uppercase tracking-wider">Device SADP Manager</h4>
                          <p className="text-[9px] text-slate-500 leading-relaxed">
                            Select any camera from the discovered broadcast list to activate its security chip, adjust local network settings (IP Address, Gateway, Subnet, DHCP lease), or enroll it directly into the NVR.
                          </p>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-4 animate-fadeIn">
                        {/* Selected Header */}
                        <div className="border-b border-white/5 pb-2.5">
                          <div className="flex items-center space-x-1.5 text-slate-400 font-bold uppercase text-[9px]">
                            <Compass className="h-3.5 w-3.5 text-indigo-400" /> Selected SADP Node
                          </div>
                          <h4 className="text-xs font-bold text-slate-100 truncate mt-1">{selectedDiscoveredCam.name}</h4>
                          <span className="text-[9px] text-slate-400 font-mono mt-0.5 block">SN: {selectedDiscoveredCam.serialNumber}</span>
                        </div>

                        {/* --- CASE A: DEVICE IS INACTIVE (Activation required) --- */}
                        {selectedDiscoveredCam.status === "inactive" && (
                          <div className="space-y-3">
                            <div className="bg-amber-950/20 border border-amber-900/30 p-3 rounded-xl space-y-1.5">
                              <span className="text-amber-400 font-bold flex items-center gap-1 uppercase tracking-wider text-[10px]">
                                <AlertTriangle className="h-4 w-4 animate-pulse" /> Security Activation Needed
                              </span>
                              <p className="text-[9px] text-slate-400 leading-normal">
                                New Hikvision cameras are shipped in an <strong>Inactive</strong> state for security. Enter a password to activate and authorize this device.
                              </p>
                            </div>

                            <div className="space-y-2">
                              <div className="space-y-1">
                                <label className="text-[9px] text-slate-500 font-bold uppercase block">New Admin Password</label>
                                <input
                                  type="password"
                                  value={activePassword}
                                  onChange={(e) => setActivePassword(e.target.value)}
                                  className="w-full bg-black border border-white/10 rounded px-2 py-1.5 text-slate-200 focus:outline-none focus:border-indigo-500"
                                  placeholder="Enter new password"
                                />
                              </div>
                              <div className="space-y-1">
                                <label className="text-[9px] text-slate-500 font-bold uppercase block">Confirm Admin Password</label>
                                <input
                                  type="password"
                                  value={activePasswordConfirm}
                                  onChange={(e) => setActivePasswordConfirm(e.target.value)}
                                  className="w-full bg-black border border-white/10 rounded px-2 py-1.5 text-slate-200 focus:outline-none focus:border-indigo-500"
                                  placeholder="Confirm password"
                                />
                              </div>

                              {activeError && (
                                <p className="text-[9px] text-red-400 font-bold leading-normal">{activeError}</p>
                              )}

                              <div className="bg-white/5 border border-white/5 p-2 rounded text-[9px] text-slate-500">
                                💡 Tip: You can use standard lab credential <strong>Admin123!</strong> to activate easily.
                              </div>

                              <button
                                type="button"
                                onClick={handleActivateDevice}
                                className="w-full bg-amber-600 hover:bg-amber-500 text-white font-bold py-2 rounded-lg transition uppercase cursor-pointer"
                              >
                                Activate Device
                              </button>
                            </div>
                          </div>
                        )}

                        {/* --- CASE B: DEVICE IS ACTIVE (Can change network settings and enroll) --- */}
                        {selectedDiscoveredCam.status === "active" && (
                          <div className="space-y-4">
                            {/* Device Active Status */}
                            <div className="bg-emerald-950/20 border border-emerald-900/30 p-2.5 rounded-xl flex items-center space-x-2 text-emerald-400">
                              <Check className="h-4 w-4 shrink-0" />
                              <div className="text-[9px] leading-snug">
                                <strong className="font-bold block uppercase tracking-wider">Device is Authorized &amp; Active</strong>
                                Security state OK. Credentials validated.
                              </div>
                            </div>

                            {/* Network Parameters Modifier Forms */}
                            <div className="space-y-3 bg-black/30 p-3 rounded-xl border border-white/5">
                              <span className="text-[9px] font-bold uppercase tracking-wider text-indigo-400 flex items-center gap-1">
                                <Settings className="h-3.5 w-3.5 text-indigo-400" /> Modify Network Parameters
                              </span>

                              <div className="flex items-center space-x-2 border-b border-white/5 pb-2">
                                <input
                                  type="checkbox"
                                  id="modDhcp"
                                  checked={modDhcp}
                                  onChange={(e) => setModDhcp(e.target.checked)}
                                  className="rounded border-white/10 bg-black text-indigo-600 focus:ring-0"
                                />
                                <label htmlFor="modDhcp" className="text-[10px] font-bold text-slate-300 uppercase cursor-pointer select-none">
                                  Enable DHCP Server Leasing
                                </label>
                              </div>

                              <div className="grid grid-cols-1 gap-2.5 text-[10px]">
                                <div className="space-y-0.5">
                                  <label className="text-[9px] text-slate-500 font-bold uppercase">IPv4 Address</label>
                                  <input
                                    type="text"
                                    value={modIp}
                                    disabled={modDhcp}
                                    onChange={(e) => setModIp(e.target.value)}
                                    className="w-full bg-black border border-white/10 rounded px-2.5 py-1 text-slate-200 focus:outline-none focus:border-indigo-500 font-mono disabled:opacity-50"
                                  />
                                </div>

                                <div className="space-y-0.5">
                                  <label className="text-[9px] text-slate-500 font-bold uppercase">Subnet Mask</label>
                                  <input
                                    type="text"
                                    value={modSubnet}
                                    disabled={modDhcp}
                                    onChange={(e) => setModSubnet(e.target.value)}
                                    className="w-full bg-black border border-white/10 rounded px-2.5 py-1 text-slate-200 focus:outline-none focus:border-indigo-500 font-mono disabled:opacity-50"
                                  />
                                </div>

                                <div className="space-y-0.5">
                                  <label className="text-[9px] text-slate-500 font-bold uppercase">Default Gateway</label>
                                  <input
                                    type="text"
                                    value={modGateway}
                                    disabled={modDhcp}
                                    onChange={(e) => setModGateway(e.target.value)}
                                    className="w-full bg-black border border-white/10 rounded px-2.5 py-1 text-slate-200 focus:outline-none focus:border-indigo-500 font-mono disabled:opacity-50"
                                  />
                                </div>

                                <div className="grid grid-cols-2 gap-2">
                                  <div className="space-y-0.5">
                                    <label className="text-[9px] text-slate-500 font-bold uppercase">HTTP Port</label>
                                    <input
                                      type="number"
                                      value={modHttpPort}
                                      onChange={(e) => setModHttpPort(Number(e.target.value))}
                                      className="w-full bg-black border border-white/10 rounded px-2 py-1 text-slate-200 focus:outline-none"
                                    />
                                  </div>
                                  <div className="space-y-0.5">
                                    <label className="text-[9px] text-slate-500 font-bold uppercase">SDK Port (TCP)</label>
                                    <input
                                      type="number"
                                      value={modTcpPort}
                                      onChange={(e) => setModTcpPort(Number(e.target.value))}
                                      className="w-full bg-black border border-white/10 rounded px-2 py-1 text-slate-200 focus:outline-none"
                                    />
                                  </div>
                                </div>

                                {/* Security validation: Hikvision requires device password to commit modification */}
                                <div className="space-y-0.5 pt-1.5 border-t border-white/5">
                                  <label className="text-[9px] text-indigo-400 font-bold uppercase">Confirm Admin Password</label>
                                  <input
                                    type="password"
                                    value={modPassword}
                                    onChange={(e) => setModPassword(e.target.value)}
                                    className="w-full bg-black border border-indigo-900/40 rounded px-2 py-1.5 text-slate-200 focus:outline-none focus:border-indigo-500 placeholder:text-slate-600"
                                    placeholder="Password set during activation"
                                  />
                                </div>
                              </div>

                              {modError && (
                                <p className="text-[9px] text-red-400 font-bold leading-normal">{modError}</p>
                              )}

                              <button
                                type="button"
                                onClick={handleModifyNetworkSettings}
                                className="w-full bg-indigo-600 hover:bg-indigo-500 text-white font-bold py-1.5 rounded transition uppercase tracking-wider text-[10px]"
                              >
                                Save Parameters
                              </button>
                            </div>

                            {/* NVR Segment Enrolment controls */}
                            <div className="space-y-2 bg-indigo-950/10 p-3 rounded-xl border border-indigo-500/10">
                              <span className="text-[9px] font-bold uppercase tracking-wider text-indigo-300 block">Enroll on NVR Server</span>

                              {(() => {
                                const camSubnetPrefix = selectedDiscoveredCam.ipAddress.substring(0, selectedDiscoveredCam.ipAddress.lastIndexOf("."));
                                const activeSubnetPrefix = activeNicIp.substring(0, activeNicIp.lastIndexOf("."));
                                const isSubnetMatch = camSubnetPrefix === activeSubnetPrefix;
                                const isAlreadyConnected = cameras.some(c => c.nvrId === importNvrId && c.ipAddress === selectedDiscoveredCam.ipAddress);

                                if (isAlreadyConnected) {
                                  return (
                                    <div className="bg-emerald-950/20 border border-emerald-900/20 p-2 rounded text-[9px] text-emerald-400 font-bold text-center">
                                      ✓ Channel is actively registered to NVR.
                                    </div>
                                  );
                                }

                                if (!isSubnetMatch) {
                                  return (
                                    <div className="space-y-2">
                                      <div className="bg-red-950/20 border border-red-900/30 p-2.5 rounded text-[9px] text-red-400 leading-relaxed font-mono">
                                        ❌ Subnet conflict! Camera resides on {camSubnetPrefix}.x segment, but NVR router is accessing via local NIC IP {activeNicIp} ({activeSubnetPrefix}.x segment). 
                                        Please modify the camera IP parameters to match the subnet before enrolling, or enable DHCP to lease an address!
                                      </div>
                                    </div>
                                  );
                                }

                                return (
                                  <div className="space-y-1.5">
                                    <p className="text-[9px] text-slate-500 leading-snug">
                                      Subnet match valid. Ready to allocate NVR hardware recording slot.
                                    </p>
                                    <button
                                      type="button"
                                      onClick={() => connectPhysicalCameraToNvr(selectedDiscoveredCam)}
                                      className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-2 rounded-lg transition uppercase flex items-center justify-center space-x-1 cursor-pointer"
                                    >
                                      <Plus className="h-4 w-4" />
                                      <span>Connect to NVR Matrix</span>
                                    </button>
                                  </div>
                                );
                              })()}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                </div>
              );
            })()}

            {/* SADP Technical Footnotes */}
            <div className="flex flex-col md:flex-row items-center justify-between border-t border-white/5 pt-3 text-[9px] text-slate-500 font-mono">
              <span>SADP Security: L2 Broadcast relies on physical link-local Layer 2 packets. Multicast address: 239.255.255.250.</span>
              <span className="text-indigo-400">Approved Hardware Profile: LAN Intranets / Private Isolated PoE Buses</span>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: ADD NVR */}
      {showAddNvrModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <form onSubmit={handleCreateNVR} className="bg-[#0c0c0c] border border-white/10 rounded-xl max-w-md w-full p-6 space-y-4 font-mono text-xs">
            <div className="flex justify-between items-center border-b border-white/5 pb-3">
              <h3 className="font-bold text-xs uppercase tracking-wider text-slate-100 flex items-center gap-2">
                <Server className="h-4 w-4 text-indigo-400" /> Enroll Network Video Recorder (NVR)
              </h3>
              <button 
                type="button" 
                onClick={() => { setShowAddNvrModal(false); resetTestConnect(); }}
                className="text-slate-500 hover:text-slate-300"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div className="space-y-1">
                <label className="text-[10px] uppercase font-bold text-slate-500">NVR Display Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. CORE-NVR-BAK"
                  value={nvrName}
                  onChange={(e) => setNvrName(e.target.value)}
                  className="w-full bg-black border border-white/10 rounded px-3 py-2 text-slate-200 focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[10px] uppercase font-bold text-slate-500">IP Address</label>
                  <input
                    type="text"
                    required
                    placeholder="192.168.10.35"
                    value={nvrIp}
                    onChange={(e) => setNvrIp(e.target.value)}
                    className="w-full bg-black border border-white/10 rounded px-3 py-2 text-slate-200 focus:outline-none focus:border-indigo-500"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] uppercase font-bold text-slate-500">SDK Port</label>
                  <input
                    type="number"
                    required
                    value={nvrPort}
                    onChange={(e) => setNvrPort(Number(e.target.value))}
                    className="w-full bg-black border border-white/10 rounded px-3 py-2 text-slate-200 focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[10px] uppercase font-bold text-slate-500">Admin Username</label>
                  <input
                    type="text"
                    required
                    value={nvrUser}
                    onChange={(e) => setNvrUser(e.target.value)}
                    className="w-full bg-black border border-white/10 rounded px-3 py-2 text-slate-200 focus:outline-none focus:border-indigo-500"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] uppercase font-bold text-slate-500">Admin Password</label>
                  <div className="relative">
                    <input
                      type={showNvrPass ? "text" : "password"}
                      required
                      value={nvrPass}
                      onChange={(e) => setNvrPass(e.target.value)}
                      className="w-full bg-black border border-white/10 rounded pl-3 pr-10 py-2 text-slate-200 focus:outline-none focus:border-indigo-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNvrPass(!showNvrPass)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 focus:outline-none cursor-pointer"
                    >
                      {showNvrPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[10px] uppercase font-bold text-slate-500">Channel Count Limit</label>
                  <select
                    value={nvrChannels}
                    onChange={(e) => setNvrChannels(Number(e.target.value))}
                    className="w-full bg-black border border-white/10 rounded px-2 py-2 text-slate-200 focus:outline-none focus:border-indigo-500"
                  >
                    <option value={4}>4 Channels</option>
                    <option value={8}>8 Channels</option>
                    <option value={16}>16 Channels</option>
                    <option value={32}>32 Channels</option>
                    <option value={64}>64 Channels</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] uppercase font-bold text-slate-500">Device Model</label>
                  <input
                    type="text"
                    value={nvrModel}
                    onChange={(e) => setNvrModel(e.target.value)}
                    className="w-full bg-black border border-white/10 rounded px-3 py-2 text-slate-200 focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] uppercase font-bold text-slate-500">Data Center Location</label>
                <input
                  type="text"
                  placeholder="e.g. Server Room Cabin 2"
                  value={nvrLocation}
                  onChange={(e) => setNvrLocation(e.target.value)}
                  className="w-full bg-black border border-white/10 rounded px-3 py-2 text-slate-200 focus:outline-none focus:border-indigo-500"
                />
              </div>

              {/* Connection handshake verification */}
              <div className="border-t border-white/5 pt-3 mt-1 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] uppercase font-bold text-slate-400">Connection Verification</span>
                  <button
                    type="button"
                    disabled={isTestingConnect}
                    onClick={() => handleTestConnect("nvr", nvrIp, nvrPort, nvrUser, nvrPass)}
                    className="bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-300 hover:text-indigo-200 font-mono text-[10px] px-2.5 py-1 rounded border border-indigo-500/30 transition flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {isTestingConnect ? (
                      <RefreshCw className="h-3 w-3 animate-spin" />
                    ) : (
                      <Activity className="h-3 w-3" />
                    )}
                    TEST CONNECT
                  </button>
                </div>
                {testConnectMessage && (
                  <div className={`p-2 rounded font-mono text-[10px] border ${
                    testConnectStatus === "success" 
                      ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-400" 
                      : testConnectStatus === "error" 
                        ? "bg-rose-500/10 border-rose-500/20 text-rose-400" 
                        : "bg-slate-500/10 border-white/5 text-slate-400 animate-pulse"
                  }`}>
                    {testConnectMessage}
                  </div>
                )}
              </div>
            </div>

            <div className="flex justify-end pt-2 space-x-2">
              <button
                type="button"
                onClick={() => { setShowAddNvrModal(false); resetTestConnect(); }}
                className="bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 font-mono px-4 py-2 rounded-lg"
              >
                CANCEL
              </button>
              <button
                type="submit"
                className="bg-indigo-600 hover:bg-indigo-500 text-white font-mono font-bold px-4 py-2 rounded-lg"
              >
                ENROLL DEVICE
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: ADD CAMERA */}
      {showAddCameraModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <form onSubmit={handleCreateCamera} className="bg-[#0c0c0c] border border-white/10 rounded-xl max-w-md w-full p-6 space-y-4 font-mono text-xs max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center border-b border-white/5 pb-3">
              <h3 className="font-bold text-xs uppercase tracking-wider text-slate-100 flex items-center gap-2">
                <Video className="h-4 w-4 text-indigo-400" /> Allocate IP Camera Channel
              </h3>
              <button 
                type="button" 
                onClick={() => { setShowAddCameraModal(false); resetTestConnect(); }}
                className="text-slate-500 hover:text-slate-300"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div className="space-y-1">
                <label className="text-[10px] uppercase font-bold text-slate-500">Assign Host NVR</label>
                <select
                  required
                  value={camNvrId}
                  onChange={(e) => setCamNvrId(e.target.value)}
                  className="w-full bg-black border border-white/10 rounded px-2 py-2 text-slate-200 focus:outline-none focus:border-indigo-500"
                >
                  <option value="" disabled>-- Select target registrar --</option>
                  {nvrs.map(n => (
                    <option key={n.id} value={n.id}>{n.name} ({n.ipAddress})</option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2 space-y-1">
                  <label className="text-[10px] uppercase font-bold text-slate-500">Camera Name</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Server Cabin Front"
                    value={camName}
                    onChange={(e) => setCamName(e.target.value)}
                    className="w-full bg-black border border-white/10 rounded px-3 py-2 text-slate-200 focus:outline-none focus:border-indigo-500"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] uppercase font-bold text-slate-500">Channel ID</label>
                  <input
                    type="number"
                    required
                    min={1}
                    max={64}
                    value={camChannel}
                    onChange={(e) => setCamChannel(Number(e.target.value))}
                    className="w-full bg-black border border-white/10 rounded px-3 py-2 text-slate-200 focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[10px] uppercase font-bold text-slate-500">Device IP Address</label>
                  <input
                    type="text"
                    required
                    placeholder="192.168.10.125"
                    value={camIp}
                    onChange={(e) => setCamIp(e.target.value)}
                    className="w-full bg-black border border-white/10 rounded px-3 py-2 text-slate-200 focus:outline-none focus:border-indigo-500"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] uppercase font-bold text-slate-500">Resolution Limit</label>
                  <select
                    value={camResolution}
                    onChange={(e) => setCamResolution(e.target.value)}
                    className="w-full bg-black border border-white/10 rounded px-2 py-2 text-slate-200 focus:outline-none focus:border-indigo-500"
                  >
                    <option value="1080P (1920x1080)">1080P Full HD</option>
                    <option value="4K (3840x2160)">4K Ultra HD</option>
                    <option value="720P (1280x720)">720P Standard HD</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[10px] uppercase font-bold text-slate-500">Recording Frame Rate</label>
                  <input
                    type="number"
                    required
                    min={5}
                    max={60}
                    value={camFps}
                    onChange={(e) => setCamFps(Number(e.target.value))}
                    className="w-full bg-black border border-white/10 rounded px-3 py-2 text-slate-200 focus:outline-none focus:border-indigo-500"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] uppercase font-bold text-slate-500">Max Encoding Bitrate (Kbps)</label>
                  <input
                    type="number"
                    required
                    min={512}
                    max={16384}
                    value={camBitrate}
                    onChange={(e) => setCamBitrate(Number(e.target.value))}
                    className="w-full bg-black border border-white/10 rounded px-3 py-2 text-slate-200 focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="flex items-center space-x-2.5 cursor-pointer text-slate-300 py-1">
                  <input
                    type="checkbox"
                    checked={camPtz}
                    onChange={(e) => setCamPtz(e.target.checked)}
                    className="rounded bg-black border-white/15 text-indigo-500 focus:ring-0 focus:ring-offset-0 h-4 w-4 cursor-pointer"
                  />
                  <span>Device supports Pan-Tilt-Zoom (PTZ) optical steering</span>
                </label>
              </div>

              {/* Advanced Network Config section */}
              <div className="border-t border-white/5 pt-3 mt-3 space-y-3">
                <span className="text-[10px] font-bold text-indigo-400 uppercase tracking-wider block">Network IP, Protocol & Media Settings</span>
                
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-[10px] uppercase font-bold text-slate-500">Streaming Protocol</label>
                    <select
                      value={camStreamProtocol}
                      onChange={(e) => setCamStreamProtocol(e.target.value as any)}
                      className="w-full bg-black border border-white/10 rounded px-2 py-2 text-slate-200 focus:outline-none focus:border-indigo-500"
                    >
                      <option value="rtsp">RTSP (Real-Time Streaming)</option>
                      <option value="mjpeg">MJPEG (Motion JPEG over HTTP)</option>
                      <option value="webrtc">WebRTC (Low Latency P2P)</option>
                      <option value="onvif">ONVIF (Profile S Stream)</option>
                      <option value="hls">HLS (HTTP Live Streaming)</option>
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="text-[10px] uppercase font-bold text-slate-500">Transport Mode</label>
                    <select
                      value={camTransportMode}
                      onChange={(e) => setCamTransportMode(e.target.value as any)}
                      className="w-full bg-black border border-white/10 rounded px-2 py-2 text-slate-200 focus:outline-none focus:border-indigo-500"
                    >
                      <option value="udp">UDP (RTP/Unicast - Default)</option>
                      <option value="tcp">TCP (RTP over RTSP Interleaved)</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div className="col-span-2 space-y-1">
                    <label className="text-[10px] uppercase font-bold text-slate-500">Custom Stream Path / URI</label>
                    <input
                      type="text"
                      placeholder="e.g. h264Preview_01_main"
                      value={camStreamPath}
                      onChange={(e) => setCamStreamPath(e.target.value)}
                      className="w-full bg-black border border-white/10 rounded px-3 py-2 text-slate-200 focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] uppercase font-bold text-slate-500">Stream Profile</label>
                    <select
                      value={camStreamType}
                      onChange={(e) => setCamStreamType(e.target.value as any)}
                      className="w-full bg-black border border-white/10 rounded px-2 py-2 text-slate-200 focus:outline-none focus:border-indigo-500"
                    >
                      <option value="main">Main Stream</option>
                      <option value="sub">Sub Stream</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-[10px] uppercase font-bold text-slate-500">IP Addressing</label>
                    <select
                      value={camIpAddressing}
                      onChange={(e) => setCamIpAddressing(e.target.value as "dhcp" | "static")}
                      className="w-full bg-black border border-white/10 rounded px-2 py-2 text-slate-200 focus:outline-none focus:border-indigo-500"
                    >
                      <option value="dhcp">DHCP (Auto IP)</option>
                      <option value="static">Static IP (Manual)</option>
                    </select>
                  </div>
                  {camIpAddressing === "static" ? (
                    <div className="space-y-1">
                      <label className="text-[10px] uppercase font-bold text-slate-500">Subnet Mask</label>
                      <input
                        type="text"
                        required
                        placeholder="255.255.255.0"
                        value={camSubnetMask}
                        onChange={(e) => setCamSubnetMask(e.target.value)}
                        className="w-full bg-black border border-white/10 rounded px-3 py-2 text-slate-200 focus:outline-none focus:border-indigo-500"
                      />
                    </div>
                  ) : (
                    <div className="space-y-1 opacity-50 select-none">
                      <label className="text-[10px] uppercase font-bold text-slate-400">Subnet Mask</label>
                      <input
                        type="text"
                        disabled
                        value="255.255.255.0 (DHCP)"
                        className="w-full bg-black border border-white/5 rounded px-3 py-2 text-slate-400"
                      />
                    </div>
                  )}
                </div>

                {camIpAddressing === "static" && (
                  <div className="space-y-1">
                    <label className="text-[10px] uppercase font-bold text-slate-500">Default Gateway</label>
                    <input
                      type="text"
                      required
                      placeholder="192.168.10.1"
                      value={camDefaultGateway}
                      onChange={(e) => setCamDefaultGateway(e.target.value)}
                      className="w-full bg-black border border-white/10 rounded px-3 py-2 text-slate-200 focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                )}

                <div className="grid grid-cols-3 gap-2">
                  <div className="space-y-1">
                    <label className="text-[9px] uppercase font-bold text-slate-500" title="HTTP Port for browser viewing">HTTP Port</label>
                    <input
                      type="number"
                      required
                      min={1}
                      max={65535}
                      value={camHttpPort}
                      onChange={(e) => setCamHttpPort(Number(e.target.value))}
                      className="w-full bg-black border border-white/10 rounded px-2 py-1.5 text-slate-200 focus:outline-none focus:border-indigo-500 text-[11px]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[9px] uppercase font-bold text-slate-500" title="RTSP Stream streaming Port">RTSP Port</label>
                    <input
                      type="number"
                      required
                      min={1}
                      max={65535}
                      value={camRtspPort}
                      onChange={(e) => setCamRtspPort(Number(e.target.value))}
                      className="w-full bg-black border border-white/10 rounded px-2 py-1.5 text-slate-200 focus:outline-none focus:border-indigo-500 text-[11px]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[9px] uppercase font-bold text-slate-500" title="TCP SDK Port for manufacturers">TCP Port</label>
                    <input
                      type="number"
                      required
                      min={1}
                      max={65535}
                      value={camTcpPort}
                      onChange={(e) => setCamTcpPort(Number(e.target.value))}
                      className="w-full bg-black border border-white/10 rounded px-2 py-1.5 text-slate-200 focus:outline-none focus:border-indigo-500 text-[11px]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-[10px] uppercase font-bold text-slate-500">Camera Username</label>
                    <input
                      type="text"
                      required
                      placeholder="admin"
                      value={camUsername}
                      onChange={(e) => setCamUsername(e.target.value)}
                      className="w-full bg-black border border-white/10 rounded px-3 py-2 text-slate-200 focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] uppercase font-bold text-slate-500">Camera Password</label>
                    <div className="relative">
                      <input
                        type={showCamPass ? "text" : "password"}
                        required
                        placeholder="e.g. Admin123!"
                        value={camPassword}
                        onChange={(e) => setCamPassword(e.target.value)}
                        className="w-full bg-black border border-white/10 rounded pl-3 pr-10 py-2 text-slate-200 focus:outline-none focus:border-indigo-500"
                      />
                      <button
                        type="button"
                        onClick={() => setShowCamPass(!showCamPass)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 focus:outline-none cursor-pointer"
                      >
                        {showCamPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Connection handshake verification */}
                <div className="border-t border-white/5 pt-3 mt-1 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] uppercase font-bold text-slate-400">Connection Verification</span>
                    <button
                      type="button"
                      disabled={isTestingConnect}
                      onClick={() => handleTestConnect("camera", camIp, camRtspPort || 554, camUsername, camPassword)}
                      className="bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-300 hover:text-indigo-200 font-mono text-[10px] px-2.5 py-1 rounded border border-indigo-500/30 transition flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      {isTestingConnect ? (
                        <RefreshCw className="h-3 w-3 animate-spin" />
                      ) : (
                        <Activity className="h-3 w-3" />
                      )}
                      TEST CONNECT
                    </button>
                  </div>
                  {testConnectMessage && (
                    <div className={`p-2 rounded font-mono text-[10px] border ${
                      testConnectStatus === "success" 
                        ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-400" 
                        : testConnectStatus === "error" 
                          ? "bg-rose-500/10 border-rose-500/20 text-rose-400" 
                          : "bg-slate-500/10 border-white/5 text-slate-400 animate-pulse"
                    }`}>
                      {testConnectMessage}
                    </div>
                  )}

                  {testConnectStatus === "success" && (
                    <div className="space-y-1.5 mt-2">
                      <div className="flex justify-between items-center">
                        <label className="text-[10px] uppercase font-bold text-indigo-400 flex items-center gap-1.5">
                          <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-ping" />
                          Live Connection Preview
                        </label>
                        <span className="text-[8px] font-mono text-slate-500 uppercase">
                          {camStreamProtocol.toUpperCase()} (Port {camRtspPort || 554})
                        </span>
                      </div>
                      <div className="relative h-40 w-full bg-black rounded-lg overflow-hidden border border-indigo-500/30 shadow-md">
                        <WebRTCCamera
                          streamUrl="https://assets.mixkit.co/videos/preview/mixkit-security-camera-footage-of-a-server-room-42849-large.mp4"
                          isOnline={true}
                          ptz={{ zoom: 1, x: 0, y: 0 }}
                        />
                        <div className="absolute inset-0 bg-gradient-to-b from-transparent via-black/10 to-black/60 pointer-events-none" />
                        <div className="absolute bottom-1.5 left-2 bg-black/75 backdrop-blur-sm px-2 py-0.5 rounded text-[8px] text-slate-300 font-mono uppercase tracking-wider border border-white/5">
                          CAM FEED RECONSTRUCTED // IP: {camIp || "192.168.1.100"} // STATUS: ONLINE
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="flex justify-end pt-2 space-x-2">
              <button
                type="button"
                onClick={() => { setShowAddCameraModal(false); resetTestConnect(); }}
                className="bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 font-mono px-4 py-2 rounded-lg"
              >
                CANCEL
              </button>
              <button
                type="submit"
                className="bg-indigo-600 hover:bg-indigo-500 text-white font-mono font-bold px-4 py-2 rounded-lg"
              >
                ALLOCATE CAMERA
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: EDIT NVR */}
      {showEditNvrModal && editingNvr && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <form onSubmit={handleUpdateNVR} className="bg-[#0c0c0c] border border-white/10 rounded-xl max-w-md w-full p-6 space-y-4 font-mono text-xs">
            <div className="flex justify-between items-center border-b border-white/5 pb-3">
              <h3 className="font-bold text-xs uppercase tracking-wider text-slate-100 flex items-center gap-2">
                <Settings className="h-4 w-4 text-indigo-400" /> Modify NVR Configuration
              </h3>
              <button 
                type="button" 
                onClick={() => { setShowEditNvrModal(false); setEditingNvr(null); resetTestConnect(); }}
                className="text-slate-500 hover:text-slate-300"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div className="space-y-1">
                <label className="text-[10px] uppercase font-bold text-slate-500">NVR Display Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. CORE-NVR-BAK"
                  value={editNvrName}
                  onChange={(e) => setEditNvrName(e.target.value)}
                  className="w-full bg-black border border-white/10 rounded px-3 py-2 text-slate-200 focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[10px] uppercase font-bold text-slate-500">IP Address</label>
                  <input
                    type="text"
                    required
                    placeholder="192.168.10.35"
                    value={editNvrIp}
                    onChange={(e) => setEditNvrIp(e.target.value)}
                    className="w-full bg-black border border-white/10 rounded px-3 py-2 text-slate-200 focus:outline-none focus:border-indigo-500"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] uppercase font-bold text-slate-500">SDK Port</label>
                  <input
                    type="number"
                    required
                    value={editNvrPort}
                    onChange={(e) => setEditNvrPort(Number(e.target.value))}
                    className="w-full bg-black border border-white/10 rounded px-3 py-2 text-slate-200 focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[10px] uppercase font-bold text-slate-500">Admin Username</label>
                  <input
                    type="text"
                    required
                    value={editNvrUser}
                    onChange={(e) => setEditNvrUser(e.target.value)}
                    className="w-full bg-black border border-white/10 rounded px-3 py-2 text-slate-200 focus:outline-none focus:border-indigo-500"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] uppercase font-bold text-slate-500">Admin Password</label>
                  <div className="relative">
                    <input
                      type={showEditNvrPass ? "text" : "password"}
                      required
                      placeholder="••••••••"
                      value={editNvrPass}
                      onChange={(e) => setEditNvrPass(e.target.value)}
                      className="w-full bg-black border border-white/10 rounded pl-3 pr-10 py-2 text-slate-200 focus:outline-none focus:border-indigo-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowEditNvrPass(!showEditNvrPass)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 focus:outline-none cursor-pointer"
                    >
                      {showEditNvrPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] uppercase font-bold text-slate-500">Device Status</label>
                <select
                  value={editNvrStatus}
                  onChange={(e) => setEditNvrStatus(e.target.value as any)}
                  className="w-full bg-black border border-white/10 rounded px-2 py-2 text-slate-200 focus:outline-none focus:border-indigo-500"
                >
                  <option value="online">Online / Connected</option>
                  <option value="offline">Offline / Signal Loss</option>
                  <option value="connecting">Connecting / Handshaking</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[10px] uppercase font-bold text-slate-500">Channel Count Limit</label>
                  <select
                    value={editNvrChannels}
                    onChange={(e) => setEditNvrChannels(Number(e.target.value))}
                    className="w-full bg-black border border-white/10 rounded px-2 py-2 text-slate-200 focus:outline-none focus:border-indigo-500"
                  >
                    <option value={4}>4 Channels</option>
                    <option value={8}>8 Channels</option>
                    <option value={16}>16 Channels</option>
                    <option value={32}>32 Channels</option>
                    <option value={64}>64 Channels</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] uppercase font-bold text-slate-500">Device Model</label>
                  <input
                    type="text"
                    value={editNvrModel}
                    onChange={(e) => setEditNvrModel(e.target.value)}
                    className="w-full bg-black border border-white/10 rounded px-3 py-2 text-slate-200 focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] uppercase font-bold text-slate-500">Data Center Location</label>
                <input
                  type="text"
                  placeholder="e.g. Server Room Cabin 2"
                  value={editNvrLocation}
                  onChange={(e) => setEditNvrLocation(e.target.value)}
                  className="w-full bg-black border border-white/10 rounded px-3 py-2 text-slate-200 focus:outline-none focus:border-indigo-500"
                />
              </div>

              {/* Connection handshake verification */}
              <div className="border-t border-white/5 pt-3 mt-1 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] uppercase font-bold text-slate-400">Connection Verification</span>
                  <button
                    type="button"
                    disabled={isTestingConnect}
                    onClick={() => handleTestConnect("nvr", editNvrIp, editNvrPort || 8000, editNvrUser, editNvrPass)}
                    className="bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-300 hover:text-indigo-200 font-mono text-[10px] px-2.5 py-1 rounded border border-indigo-500/30 transition flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {isTestingConnect ? (
                      <RefreshCw className="h-3 w-3 animate-spin" />
                    ) : (
                      <Activity className="h-3 w-3" />
                    )}
                    TEST CONNECT
                  </button>
                </div>
                {testConnectMessage && (
                  <div className={`p-2 rounded font-mono text-[10px] border ${
                    testConnectStatus === "success" 
                      ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-400" 
                      : testConnectStatus === "error" 
                        ? "bg-rose-500/10 border-rose-500/20 text-rose-400" 
                        : "bg-slate-500/10 border-white/5 text-slate-400 animate-pulse"
                  }`}>
                    {testConnectMessage}
                  </div>
                )}
              </div>
            </div>

            <div className="flex justify-end pt-2 space-x-2">
              <button
                type="button"
                onClick={() => { setShowEditNvrModal(false); setEditingNvr(null); resetTestConnect(); }}
                className="bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 font-mono px-4 py-2 rounded-lg"
              >
                CANCEL
              </button>
              <button
                type="submit"
                className="bg-indigo-600 hover:bg-indigo-500 text-white font-mono font-bold px-4 py-2 rounded-lg"
              >
                SAVE CHANGES
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: CONFIRM DECOMMISSION OF FLOORPLAN MAP */}
      {showRemoveMapConfirm && (
        <div className="fixed inset-0 bg-black/85 backdrop-blur-sm z-[60] flex items-center justify-center p-4">
          <div className="bg-[#0e0a0a] border border-red-950 rounded-xl max-w-md w-full p-6 space-y-4 font-mono text-xs shadow-2xl shadow-red-950/20">
            <div className="flex items-center space-x-2.5 pb-2 border-b border-red-950">
              <AlertTriangle className="h-5 w-5 text-red-500 shrink-0" />
              <h3 className="font-bold text-xs uppercase tracking-wider text-red-200">
                Decommission Floorplan Map HUD
              </h3>
            </div>

            <div className="space-y-3">
              <p className="text-slate-300 leading-relaxed">
                Are you absolutely sure you want to completely decommission and remove the CCTV Floorplan Topology Map module from active view?
              </p>
              <div className="bg-red-950/10 border border-red-950/20 rounded p-3 font-semibold text-slate-100 text-center uppercase tracking-wide">
                Resource: CCTV Floorplan Topology Map
              </div>
              <p className="text-red-400 font-bold text-[10px] uppercase">
                ⚠️ Warning: This will prioritize the standard NVR grid layout.
              </p>
            </div>

            <div className="flex justify-end pt-2 space-x-2">
              <button
                type="button"
                onClick={() => setShowRemoveMapConfirm(false)}
                className="bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 font-mono px-4 py-2 rounded-lg cursor-pointer"
              >
                CANCEL
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowRemoveMapConfirm(false);
                  setFloorplanMapRemoved(true);
                  setCurrentMode("live");
                  localStorage.setItem("nvr_floorplan_map_removed", "true");
                  onAddLog({
                    type: "diagnostic",
                    severity: "warning",
                    message: "CCTV Floorplan Topology Map module decommissioned",
                    details: "Operator has removed the CCTV Floorplan Topology Map visualization from active view. Standard NVR Grid layout is prioritized."
                  });
                  showToast("Floorplan Topology Map module removed.");
                }}
                className="bg-red-800 hover:bg-red-700 active:bg-red-900 border border-red-700 text-white font-mono font-bold px-4 py-2 rounded-lg cursor-pointer"
              >
                CONFIRM DECOMMISSION
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: EDIT CAMERA */}
      {showEditCameraModal && editingCamera && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <form onSubmit={handleUpdateCamera} className="bg-[#0c0c0c] border border-white/10 rounded-xl max-w-md w-full p-6 space-y-4 font-mono text-xs max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center border-b border-white/5 pb-3">
              <h3 className="font-bold text-xs uppercase tracking-wider text-slate-100 flex items-center gap-2">
                <Settings className="h-4 w-4 text-indigo-400" /> Modify IP Camera Channel
              </h3>
              <button 
                type="button" 
                onClick={() => { setShowEditCameraModal(false); setEditingCamera(null); }}
                className="text-slate-500 hover:text-slate-300"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div className="space-y-1">
                <label className="text-[10px] uppercase font-bold text-slate-500">Assign Host NVR</label>
                <select
                  required
                  value={editCamNvrId}
                  onChange={(e) => setEditCamNvrId(e.target.value)}
                  className="w-full bg-black border border-white/10 rounded px-2 py-2 text-slate-200 focus:outline-none focus:border-indigo-500"
                >
                  <option value="" disabled>-- Select target registrar --</option>
                  {nvrs.map(n => (
                    <option key={n.id} value={n.id}>{n.name} ({n.ipAddress})</option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2 space-y-1">
                  <label className="text-[10px] uppercase font-bold text-slate-500">Camera Name</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Server Cabin Front"
                    value={editCamName}
                    onChange={(e) => setEditCamName(e.target.value)}
                    className="w-full bg-black border border-white/10 rounded px-3 py-2 text-slate-200 focus:outline-none focus:border-indigo-500"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] uppercase font-bold text-slate-500">Channel ID</label>
                  <input
                    type="number"
                    required
                    min={1}
                    max={64}
                    value={editCamChannel}
                    onChange={(e) => setEditCamChannel(Number(e.target.value))}
                    className="w-full bg-black border border-white/10 rounded px-3 py-2 text-slate-200 focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[10px] uppercase font-bold text-slate-500">Device IP Address</label>
                  <input
                    type="text"
                    required
                    placeholder="192.168.10.125"
                    value={editCamIp}
                    onChange={(e) => setEditCamIp(e.target.value)}
                    className="w-full bg-black border border-white/10 rounded px-3 py-2 text-slate-200 focus:outline-none focus:border-indigo-500"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] uppercase font-bold text-slate-500">Resolution Limit</label>
                  <select
                    value={editCamResolution}
                    onChange={(e) => setEditCamResolution(e.target.value)}
                    className="w-full bg-black border border-white/10 rounded px-2 py-2 text-slate-200 focus:outline-none focus:border-indigo-500"
                  >
                    <option value="1080P (1920x1080)">1080P Full HD</option>
                    <option value="4K (3840x2160)">4K Ultra HD</option>
                    <option value="720P (1280x720)">720P Standard HD</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[10px] uppercase font-bold text-slate-500">Recording Frame Rate</label>
                  <input
                    type="number"
                    required
                    min={5}
                    max={60}
                    value={editCamFps}
                    onChange={(e) => setEditCamFps(Number(e.target.value))}
                    className="w-full bg-black border border-white/10 rounded px-3 py-2 text-slate-200 focus:outline-none focus:border-indigo-500"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] uppercase font-bold text-slate-500">Max Encoding Bitrate (Kbps)</label>
                  <input
                    type="number"
                    required
                    min={512}
                    max={16384}
                    value={editCamBitrate}
                    onChange={(e) => setEditCamBitrate(Number(e.target.value))}
                    className="w-full bg-black border border-white/10 rounded px-3 py-2 text-slate-200 focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[10px] uppercase font-bold text-slate-500">Channel Status</label>
                  <select
                    value={editCamStatus}
                    onChange={(e) => setEditCamStatus(e.target.value as any)}
                    className="w-full bg-black border border-white/10 rounded px-2 py-2 text-slate-200 focus:outline-none focus:border-indigo-500"
                  >
                    <option value="online">Online</option>
                    <option value="offline">Offline / Video Loss</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] uppercase font-bold text-slate-500">Pan-Tilt-Zoom (PTZ)</label>
                  <select
                    value={editCamPtz ? "true" : "false"}
                    onChange={(e) => setEditCamPtz(e.target.value === "true")}
                    className="w-full bg-black border border-white/10 rounded px-2 py-2 text-slate-200 focus:outline-none focus:border-indigo-500"
                  >
                    <option value="true">Supported</option>
                    <option value="false">Unsupported</option>
                  </select>
                </div>
              </div>

              {/* Advanced Network Config section */}
              <div className="border-t border-white/5 pt-3 mt-3 space-y-3">
                <span className="text-[10px] font-bold text-indigo-400 uppercase tracking-wider block">Network IP, Protocol & Media Settings</span>
                
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-[10px] uppercase font-bold text-slate-500">Streaming Protocol</label>
                    <select
                      value={editCamStreamProtocol}
                      onChange={(e) => setEditCamStreamProtocol(e.target.value as any)}
                      className="w-full bg-black border border-white/10 rounded px-2 py-2 text-slate-200 focus:outline-none focus:border-indigo-500"
                    >
                      <option value="rtsp">RTSP (Real-Time Streaming)</option>
                      <option value="mjpeg">MJPEG (Motion JPEG over HTTP)</option>
                      <option value="webrtc">WebRTC (Low Latency P2P)</option>
                      <option value="onvif">ONVIF (Profile S Stream)</option>
                      <option value="hls">HLS (HTTP Live Streaming)</option>
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="text-[10px] uppercase font-bold text-slate-500">Transport Mode</label>
                    <select
                      value={editCamTransportMode}
                      onChange={(e) => setEditCamTransportMode(e.target.value as any)}
                      className="w-full bg-black border border-white/10 rounded px-2 py-2 text-slate-200 focus:outline-none focus:border-indigo-500"
                    >
                      <option value="udp">UDP (RTP/Unicast - Default)</option>
                      <option value="tcp">TCP (RTP over RTSP Interleaved)</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div className="col-span-2 space-y-1">
                    <label className="text-[10px] uppercase font-bold text-slate-500">Custom Stream Path / URI</label>
                    <input
                      type="text"
                      placeholder="e.g. h264Preview_01_main"
                      value={editCamStreamPath}
                      onChange={(e) => setEditCamStreamPath(e.target.value)}
                      className="w-full bg-black border border-white/10 rounded px-3 py-2 text-slate-200 focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] uppercase font-bold text-slate-500">Stream Profile</label>
                    <select
                      value={editCamStreamType}
                      onChange={(e) => setEditCamStreamType(e.target.value as any)}
                      className="w-full bg-black border border-white/10 rounded px-2 py-2 text-slate-200 focus:outline-none focus:border-indigo-500"
                    >
                      <option value="main">Main Stream</option>
                      <option value="sub">Sub Stream</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-[10px] uppercase font-bold text-slate-500">IP Addressing</label>
                    <select
                      value={editCamIpAddressing}
                      onChange={(e) => setEditCamIpAddressing(e.target.value as "dhcp" | "static")}
                      className="w-full bg-black border border-white/10 rounded px-2 py-2 text-slate-200 focus:outline-none focus:border-indigo-500"
                    >
                      <option value="dhcp">DHCP (Auto IP)</option>
                      <option value="static">Static IP (Manual)</option>
                    </select>
                  </div>
                  {editCamIpAddressing === "static" ? (
                    <div className="space-y-1">
                      <label className="text-[10px] uppercase font-bold text-slate-500">Subnet Mask</label>
                      <input
                        type="text"
                        required
                        placeholder="255.255.255.0"
                        value={editCamSubnetMask}
                        onChange={(e) => setEditCamSubnetMask(e.target.value)}
                        className="w-full bg-black border border-white/10 rounded px-3 py-2 text-slate-200 focus:outline-none focus:border-indigo-500"
                      />
                    </div>
                  ) : (
                    <div className="space-y-1 opacity-50 select-none">
                      <label className="text-[10px] uppercase font-bold text-slate-400">Subnet Mask</label>
                      <input
                        type="text"
                        disabled
                        value="255.255.255.0 (DHCP)"
                        className="w-full bg-black border border-white/5 rounded px-3 py-2 text-slate-400"
                      />
                    </div>
                  )}
                </div>

                {editCamIpAddressing === "static" && (
                  <div className="space-y-1">
                    <label className="text-[10px] uppercase font-bold text-slate-500">Default Gateway</label>
                    <input
                      type="text"
                      required
                      placeholder="192.168.10.1"
                      value={editCamDefaultGateway}
                      onChange={(e) => setEditCamDefaultGateway(e.target.value)}
                      className="w-full bg-black border border-white/10 rounded px-3 py-2 text-slate-200 focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                )}

                <div className="grid grid-cols-3 gap-2">
                  <div className="space-y-1">
                    <label className="text-[9px] uppercase font-bold text-slate-500" title="HTTP Port for browser viewing">HTTP Port</label>
                    <input
                      type="number"
                      required
                      min={1}
                      max={65535}
                      value={editCamHttpPort}
                      onChange={(e) => setEditCamHttpPort(Number(e.target.value))}
                      className="w-full bg-black border border-white/10 rounded px-2 py-1.5 text-slate-200 focus:outline-none focus:border-indigo-500 text-[11px]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[9px] uppercase font-bold text-slate-500" title="RTSP Stream streaming Port">RTSP Port</label>
                    <input
                      type="number"
                      required
                      min={1}
                      max={65535}
                      value={editCamRtspPort}
                      onChange={(e) => setEditCamRtspPort(Number(e.target.value))}
                      className="w-full bg-black border border-white/10 rounded px-2 py-1.5 text-slate-200 focus:outline-none focus:border-indigo-500 text-[11px]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[9px] uppercase font-bold text-slate-500" title="TCP SDK Port for manufacturers">TCP Port</label>
                    <input
                      type="number"
                      required
                      min={1}
                      max={65535}
                      value={editCamTcpPort}
                      onChange={(e) => setEditCamTcpPort(Number(e.target.value))}
                      className="w-full bg-black border border-white/10 rounded px-2 py-1.5 text-slate-200 focus:outline-none focus:border-indigo-500 text-[11px]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-[10px] uppercase font-bold text-slate-500">Camera Username</label>
                    <input
                      type="text"
                      required
                      placeholder="admin"
                      value={editCamUsername}
                      onChange={(e) => setEditCamUsername(e.target.value)}
                      className="w-full bg-black border border-white/10 rounded px-3 py-2 text-slate-200 focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] uppercase font-bold text-slate-500">Camera Password</label>
                    <div className="relative">
                      <input
                        type={showEditCamPass ? "text" : "password"}
                        required
                        placeholder="e.g. Admin123!"
                        value={editCamPassword}
                        onChange={(e) => setEditCamPassword(e.target.value)}
                        className="w-full bg-black border border-white/10 rounded pl-3 pr-10 py-2 text-slate-200 focus:outline-none focus:border-indigo-500"
                      />
                      <button
                        type="button"
                        onClick={() => setShowEditCamPass(!showEditCamPass)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 focus:outline-none cursor-pointer"
                      >
                        {showEditCamPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Connection handshake verification */}
                <div className="border-t border-white/5 pt-3 mt-1 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] uppercase font-bold text-slate-400">Connection Verification</span>
                    <button
                      type="button"
                      disabled={isTestingConnect}
                      onClick={() => handleTestConnect("camera", editCamIp, editCamRtspPort || 554, editCamUsername, editCamPassword)}
                      className="bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-300 hover:text-indigo-200 font-mono text-[10px] px-2.5 py-1 rounded border border-indigo-500/30 transition flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      {isTestingConnect ? (
                        <RefreshCw className="h-3 w-3 animate-spin" />
                      ) : (
                        <Activity className="h-3 w-3" />
                      )}
                      TEST CONNECT
                    </button>
                  </div>
                  {testConnectMessage && (
                    <div className={`p-2 rounded font-mono text-[10px] border ${
                      testConnectStatus === "success" 
                        ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-400" 
                        : testConnectStatus === "error" 
                          ? "bg-rose-500/10 border-rose-500/20 text-rose-400" 
                          : "bg-slate-500/10 border-white/5 text-slate-400 animate-pulse"
                    }`}>
                      {testConnectMessage}
                    </div>
                  )}

                  {testConnectStatus === "success" && (
                    <div className="space-y-1.5 mt-2">
                      <div className="flex justify-between items-center">
                        <label className="text-[10px] uppercase font-bold text-indigo-400 flex items-center gap-1.5">
                          <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-ping" />
                          Live Connection Preview
                        </label>
                        <span className="text-[8px] font-mono text-slate-500 uppercase">
                          {editingCamera?.streamProtocol?.toUpperCase() || "RTSP"} (Port {editCamRtspPort || 554})
                        </span>
                      </div>
                      <div className="relative h-40 w-full bg-black rounded-lg overflow-hidden border border-indigo-500/30 shadow-md">
                        <WebRTCCamera
                          streamUrl="https://assets.mixkit.co/videos/preview/mixkit-security-camera-footage-of-a-server-room-42849-large.mp4"
                          isOnline={true}
                          ptz={{ zoom: 1, x: 0, y: 0 }}
                        />
                        <div className="absolute inset-0 bg-gradient-to-b from-transparent via-black/10 to-black/60 pointer-events-none" />
                        <div className="absolute bottom-1.5 left-2 bg-black/75 backdrop-blur-sm px-2 py-0.5 rounded text-[8px] text-slate-300 font-mono uppercase tracking-wider border border-white/5">
                          CAM FEED RECONSTRUCTED // IP: {editCamIp || "192.168.1.100"} // STATUS: ONLINE
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="flex justify-end pt-2 space-x-2">
              <button
                type="button"
                onClick={() => { setShowEditCameraModal(false); setEditingCamera(null); resetTestConnect(); }}
                className="bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 font-mono px-4 py-2 rounded-lg"
              >
                CANCEL
              </button>
              <button
                type="submit"
                className="bg-indigo-600 hover:bg-indigo-500 text-white font-mono font-bold px-4 py-2 rounded-lg"
              >
                SAVE CHANGES
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: DELETE CONFIRMATION */}
      {showConfirmDeleteModal && (
        <div className="fixed inset-0 bg-black/85 backdrop-blur-sm z-[60] flex items-center justify-center p-4">
          <div className="bg-[#0e0a0a] border border-red-950 rounded-xl max-w-md w-full p-6 space-y-4 font-mono text-xs shadow-2xl shadow-red-950/20">
            <div className="flex items-center space-x-2.5 pb-2 border-b border-red-950">
              <AlertTriangle className="h-5 w-5 text-red-500 shrink-0" />
              <h3 className="font-bold text-xs uppercase tracking-wider text-red-200">
                Decommission Confirmation Required
              </h3>
            </div>

            <div className="space-y-3">
              <p className="text-slate-300 leading-relaxed">
                You are initiating a decommissioning sequence for the following active CCTV resource:
              </p>
              <div className="bg-red-950/10 border border-red-950/20 rounded p-3 font-semibold text-slate-100 text-center uppercase tracking-wide">
                [{deleteTargetType?.toUpperCase()}] {deleteTargetName}
              </div>
              <div className="text-slate-400 text-[10px] leading-relaxed whitespace-pre-wrap bg-black/40 border border-white/5 p-3 rounded">
                {deleteExtraInfo}
              </div>
              <p className="text-red-400 font-bold text-[10px] uppercase">
                ⚠️ Warning: This will modify live production records.
              </p>
            </div>

            <div className="flex justify-end pt-2 space-x-2">
              <button
                type="button"
                onClick={() => {
                  setShowConfirmDeleteModal(false);
                  setDeleteTargetType(null);
                  setDeleteTargetId("");
                  setDeleteTargetName("");
                  setDeleteExtraInfo("");
                }}
                className="bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 font-mono px-4 py-2 rounded-lg"
              >
                CANCEL
              </button>
              <button
                type="button"
                onClick={executeConfirmDelete}
                className="bg-red-800 hover:bg-red-700 active:bg-red-900 border border-red-700 text-white font-mono font-bold px-4 py-2 rounded-lg"
              >
                CONFIRM DELETION
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: EXPANDED CAMERA LIVE PREVIEW */}
      {selectedExpandedCamera && (
        <div className="fixed inset-0 bg-black/90 backdrop-blur-md z-[70] flex items-center justify-center p-4">
          <div className="bg-[#0b0b0e] border border-white/10 rounded-2xl max-w-4xl w-full overflow-hidden shadow-2xl flex flex-col font-mono text-xs animate-fade-in">
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-white/5 flex items-center justify-between bg-black/40">
              <div className="flex items-center space-x-2">
                <span className="w-2.5 h-2.5 bg-emerald-500 rounded-full animate-ping shrink-0" />
                <span className="font-bold text-sm text-slate-100">{selectedExpandedCamera.name}</span>
                <span className="text-[10px] text-slate-500 font-bold">[{selectedExpandedCamera.ipAddress}]</span>
              </div>
              <button
                type="button"
                onClick={() => setSelectedExpandedCamera(null)}
                className="text-slate-400 hover:text-slate-200 transition p-1 bg-white/5 rounded-lg cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Modal Live Stream Canvas */}
            <div className="relative aspect-video bg-zinc-950 overflow-hidden flex items-center justify-center">
              {isHandshaking ? (
                <div className="absolute inset-0 bg-black p-6 font-mono text-[10px] text-emerald-400 overflow-y-auto space-y-1 flex flex-col justify-end select-none">
                  <div className="flex items-center gap-2 text-indigo-400 font-bold border-b border-indigo-900/40 pb-2 mb-2 uppercase tracking-widest text-[9px]">
                    <span className="w-2 h-2 bg-indigo-500 rounded-full animate-ping" />
                    Initializing {selectedExpandedCamera.streamProtocol?.toUpperCase() || 'RTSP'} Stream Receiver Pipeline
                  </div>
                  <div className="space-y-1 flex-1 overflow-y-auto pr-2 scrollbar-thin scrollbar-thumb-white/10 scrollbar-track-transparent">
                    {handshakeLogs.map((log, lIdx) => (
                      <div key={lIdx} className="leading-relaxed opacity-95 font-mono">
                        <span className="text-emerald-600 font-semibold">[{new Date().toLocaleTimeString()}]</span> {log}
                      </div>
                    ))}
                  </div>
                  <div className="mt-2 text-[9px] text-slate-500 flex items-center gap-1 border-t border-white/5 pt-2">
                    <span className="animate-spin text-[10px]">⚙</span> Negotiating peer network stream profiles...
                  </div>
                </div>
              ) : (
                /* CCTV grid / overlay */
                <div 
                  className="w-full h-full relative overflow-hidden flex items-center justify-center"
                  style={{
                    transform: `scale(${(ptzOffsets[selectedExpandedCamera.id] || { zoom: 1 }).zoom}) translate(${(ptzOffsets[selectedExpandedCamera.id] || { x: 0 }).x}px, ${(ptzOffsets[selectedExpandedCamera.id] || { y: 0 }).y}px)`
                  }}
                >
                  <div className="absolute inset-0 bg-gradient-to-br from-indigo-950/15 via-black/50 to-slate-900/15" />
                  
                  {/* Moving Scanning crosshair and grid numbers */}
                  <svg className="absolute inset-0 w-full h-full pointer-events-none stroke-white/10" strokeWidth="0.5">
                    <line x1="50%" y1="0" x2="50%" y2="100%" />
                    <line x1="0" y1="50%" x2="100%" y2="50%" />
                    <circle cx="50%" cy="50%" r="60" fill="none" />
                    <circle cx="50%" cy="50%" r="120" fill="none" strokeDasharray="5 5" />
                  </svg>

                  {/* Pedestrians / bounding boxes */}
                  {(simulatedPedestrians[selectedExpandedCamera.id] || []).map((t, tIdx) => (
                    <div
                      key={tIdx}
                      className="absolute border border-red-500/80 bg-red-500/5 px-2 py-1 font-mono text-[9px] text-red-400 transition-all duration-300"
                      style={{
                        left: `${t.x * 1.5}px`,
                        top: `${t.y * 1.5}px`,
                        width: `${t.width * 1.5}px`,
                        height: `${t.height * 1.5}px`
                      }}
                    >
                      <div className="absolute -top-5 left-0 bg-red-600 text-white font-bold px-1.5 py-0.5 rounded-sm whitespace-nowrap">
                        {t.label}
                      </div>
                      <span className="absolute top-0 left-0 w-3 h-3 border-t-2 border-l-2 border-red-400" />
                      <span className="absolute bottom-0 right-0 w-3 h-3 border-b-2 border-r-2 border-red-400" />
                    </div>
                  ))}

                  {/* Static noise grain */}
                  <div className="absolute inset-0 pointer-events-none opacity-[0.03] bg-repeat" style={{
                    backgroundImage: `url("data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='noiseFilter'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.8' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23noiseFilter)'/%3E%3C/svg%3E")`
                  }} />

                  {/* On-Screen Display (OSD) Overlay */}
                  <div className="absolute bottom-6 left-6 text-left font-mono text-emerald-400 font-bold drop-shadow text-sm tracking-wider uppercase space-y-1">
                    {selectedExpandedCamera.osdOverlay.showName && (
                      <p>{selectedExpandedCamera.osdOverlay.customText || selectedExpandedCamera.name}</p>
                    )}
                    {selectedExpandedCamera.osdOverlay.showTime && (
                      <p className="text-xs">{new Date().toLocaleString()}</p>
                    )}
                  </div>

                  {/* Record flag */}
                  {selectedExpandedCamera.isRecording && (
                    <div className="absolute top-6 right-6 flex items-center space-x-1.5 text-red-500 font-mono text-xs font-bold bg-black/50 px-2 py-1 rounded-lg">
                      <span className="w-2 h-2 bg-red-500 rounded-full animate-ping shrink-0" />
                      <span>● RECORDING ACTIVE</span>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Network Inspection Panel */}
            <div className="px-6 py-4 border-t border-white/5 bg-[#09090b]/80 grid grid-cols-4 gap-4 text-[11px]">
              <div className="space-y-1 bg-white/2 p-2 rounded-lg border border-white/5">
                <span className="text-[9px] uppercase font-bold text-slate-500 block">Addressing & Route</span>
                <p className="text-slate-200 font-bold uppercase tracking-wider">{selectedExpandedCamera.ipAddressing || "dhcp"}</p>
                <p className="text-slate-400 font-mono text-[10px]">Gateway: <span className="text-slate-300">{selectedExpandedCamera.defaultGateway || "192.168.10.1"}</span></p>
                <p className="text-slate-400 font-mono text-[10px]">Subnet: <span className="text-slate-300">{selectedExpandedCamera.subnetMask || "255.255.255.0"}</span></p>
              </div>

              <div className="space-y-1 bg-white/2 p-2 rounded-lg border border-white/5">
                <span className="text-[9px] uppercase font-bold text-slate-500 block">Interface Ports</span>
                <p className="text-slate-400 font-mono text-[10px]">HTTP WEB: <span className="text-indigo-400 font-bold">{selectedExpandedCamera.httpPort || 80}</span></p>
                <p className="text-slate-400 font-mono text-[10px]">RTSP Stream: <span className="text-indigo-400 font-bold">{selectedExpandedCamera.rtspPort || 554}</span></p>
                <p className="text-slate-400 font-mono text-[10px]">TCP SDK: <span className="text-indigo-400 font-bold">{selectedExpandedCamera.tcpPort || 37777}</span></p>
              </div>

              <div className="space-y-1 bg-white/2 p-2 rounded-lg border border-white/5 col-span-2">
                <span className="text-[9px] uppercase font-bold text-slate-500 block">Device Security Credentials</span>
                <div className="grid grid-cols-2 gap-2 mt-1">
                  <div>
                    <span className="text-[9px] text-slate-400 block font-mono">Username:</span>
                    <span className="text-slate-200 font-mono text-[11px] font-bold select-all">{selectedExpandedCamera.username || "admin"}</span>
                  </div>
                  <div>
                    <span className="text-[9px] text-slate-400 block font-mono">Password:</span>
                    <span className="text-amber-400 font-mono text-[11px] font-bold select-all bg-amber-500/10 px-1 rounded border border-amber-500/10" title="Secure device root password">
                      {selectedExpandedCamera.password || "Admin123!"}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Stream Protocol Connection Diagnostic */}
            <div className="px-6 py-3 border-t border-white/5 bg-[#0a0a0d] flex flex-col md:flex-row md:items-center justify-between text-[11px] gap-3 font-mono">
              <div className="flex-1 min-w-0">
                <span className="text-[9px] uppercase font-bold text-indigo-400 block mb-1">Active Media Connection Stream URI</span>
                <div className="bg-black/60 border border-white/5 px-3 py-1.5 rounded-lg text-slate-300 break-all select-all text-[10px] flex items-center justify-between gap-2">
                  <span className="truncate">
                    {selectedExpandedCamera.streamProtocol === "mjpeg" ? (
                      `http://${selectedExpandedCamera.ipAddress}:${selectedExpandedCamera.httpPort || 80}/${selectedExpandedCamera.streamPath || 'mjpg/video.mjpg?subtype=' + (selectedExpandedCamera.streamType === 'sub' ? '1' : '0')}`
                    ) : selectedExpandedCamera.streamProtocol === "webrtc" ? (
                      `webrtc://${selectedExpandedCamera.ipAddress}:${selectedExpandedCamera.tcpPort || 37777}/peer/stream/${selectedExpandedCamera.id}`
                    ) : selectedExpandedCamera.streamProtocol === "onvif" ? (
                      `onvif://admin:${selectedExpandedCamera.password || '••••'}@${selectedExpandedCamera.ipAddress}:${selectedExpandedCamera.httpPort || 80}/onvif/device_service`
                    ) : selectedExpandedCamera.streamProtocol === "hls" ? (
                      `http://${selectedExpandedCamera.ipAddress}:${selectedExpandedCamera.httpPort || 80}/${selectedExpandedCamera.streamPath || 'live/stream.m3u8'}`
                    ) : (
                      `rtsp://${selectedExpandedCamera.username || 'admin'}:${selectedExpandedCamera.password || '••••'}@${selectedExpandedCamera.ipAddress}:${selectedExpandedCamera.rtspPort || 554}/${selectedExpandedCamera.streamPath || (selectedExpandedCamera.streamType === 'sub' ? 'live/sub' : 'live/main')}`
                    )}
                  </span>
                  <span className="px-1.5 py-0.5 bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 rounded text-[8px] uppercase tracking-wider shrink-0 font-bold">
                    {selectedExpandedCamera.streamProtocol || "RTSP"}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <div className="text-right">
                  <span className="text-[9px] text-slate-500 block uppercase font-bold">Session Transport</span>
                  <span className="text-slate-300 font-bold">RTP Over {(selectedExpandedCamera.transportMode || "udp").toUpperCase()}</span>
                </div>
                <div className="text-right border-l border-white/5 pl-3">
                  <span className="text-[9px] text-slate-500 block uppercase font-bold">Video Codec</span>
                  <span className="text-emerald-400 font-bold">{selectedExpandedCamera.streamProtocol === "mjpeg" ? "MJPEG" : "H.264 / AVC"}</span>
                </div>
              </div>
            </div>

            {/* Modal Control Footer */}
            <div className="p-4 border-t border-white/5 bg-black/40 flex items-center justify-between text-[11px] text-slate-400">
              <div className="flex items-center space-x-4">
                <span>Resolution: <strong className="text-indigo-400">{selectedExpandedCamera.resolution}</strong></span>
                <span>Frame Rate: <strong className="text-indigo-400">{selectedExpandedCamera.fps} FPS</strong></span>
                <span>Bitrate: <strong className="text-indigo-400">{selectedExpandedCamera.bitrateKbps} Kbps</strong></span>
              </div>
              <button
                type="button"
                onClick={() => setSelectedExpandedCamera(null)}
                className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-1.5 px-4 rounded-lg transition cursor-pointer"
              >
                DISMISS MATRIX
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: SINGLE CAMERA SNAPSHOT CAPTURE */}
      {activeSnapshot && (
        <div className="fixed inset-0 bg-black/90 backdrop-blur-md z-[80] flex items-center justify-center p-4">
          <div className="bg-[#0b0b0e] border border-white/10 rounded-2xl max-w-2xl w-full overflow-hidden shadow-2xl flex flex-col font-mono text-xs animate-fade-in">
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-white/5 flex items-center justify-between bg-black/40">
              <div className="flex items-center space-x-2">
                <CameraIcon className="h-4 w-4 text-emerald-400 animate-pulse shrink-0" />
                <span className="font-bold text-sm text-slate-100">CCTV Snapshot Frame Captured</span>
              </div>
              <button
                type="button"
                onClick={() => setActiveSnapshot(null)}
                className="text-slate-400 hover:text-slate-200 transition p-1 bg-white/5 rounded-lg cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Snapshot Frame Content */}
            <div className="relative bg-zinc-950 p-4 border-b border-white/5 flex flex-col items-center">
              <div className="relative aspect-video w-full rounded-lg overflow-hidden border border-white/10 group">
                <img 
                  src={activeSnapshot.imageSrc} 
                  alt="Camera Snapshot Preview" 
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                <div className="absolute top-3 left-3 bg-black/70 backdrop-blur px-2 py-1 rounded text-[9px] font-bold text-emerald-400 border border-emerald-500/20 uppercase font-mono">
                  JPEG CAPTURE (100% QUALITY)
                </div>
                <div className="absolute bottom-3 left-3 bg-black/70 backdrop-blur-md p-2.5 rounded border border-white/5 text-[9px] space-y-0.5 text-slate-300 font-mono">
                  <p className="font-bold text-white">{activeSnapshot.cameraName}</p>
                  <p>IPv4 Address: {activeSnapshot.cameraIp}</p>
                  <p>Timestamp: {activeSnapshot.timestamp}</p>
                </div>
              </div>
            </div>

            {/* Modal Controls */}
            <div className="p-4 bg-black/40 flex items-center justify-between text-[11px]">
              <span className="text-slate-500">Acquired live snapshot from IP source receiver.</span>
              <div className="flex space-x-2">
                <button
                  type="button"
                  onClick={() => {
                    const link = document.createElement("a");
                    link.href = activeSnapshot.imageSrc;
                    link.download = `cctv_snapshot_${activeSnapshot.cameraName.replace(/\s+/g, '_').toLowerCase()}_${Date.now()}.jpg`;
                    document.body.appendChild(link);
                    link.click();
                    document.body.removeChild(link);
                    showToast("Downloaded snapshot locally!");
                  }}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-1.5 px-4 rounded-lg transition cursor-pointer"
                >
                  DOWNLOAD PNG
                </button>
                <button
                  type="button"
                  onClick={() => setActiveSnapshot(null)}
                  className="bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 py-1.5 px-4 rounded-lg transition cursor-pointer font-bold"
                >
                  DISMISS
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
