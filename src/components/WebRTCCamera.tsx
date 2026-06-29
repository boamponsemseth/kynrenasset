import React, { useEffect, useRef, useState } from "react";
import { RefreshCw, Wifi, Activity } from "lucide-react";
import Hls from "hls.js";

interface WebRTCCameraProps {
  streamUrl: string;
  isOnline: boolean;
  ptz: { zoom: number; x: number; y: number };
  protocol?: "rtsp" | "mjpeg" | "webrtc" | "onvif" | "hls";
}

export default function WebRTCCamera({ streamUrl, isOnline, ptz, protocol }: WebRTCCameraProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const hlsVideoRef = useRef<HTMLVideoElement>(null);
  
  const [rtspStatus, setRtspStatus] = useState<"connecting" | "connected" | "failed">("connecting");
  const [rtspStats, setRtspStats] = useState({ rtt: 0, bitrate: 0, fps: 30, transport: "RTP over UDP (RTSP)" });

  const isHlsUrl = streamUrl.toLowerCase().includes(".m3u8");
  const isMjpegUrl = streamUrl.toLowerCase().includes("mjpg") || streamUrl.toLowerCase().includes("mjpeg") || protocol === "mjpeg";
  const isHls = protocol === "hls" || isHlsUrl;
  
  // Real HLS is active if it's HLS protocol/URL AND has a real .m3u8 manifest file.
  const isReallyHls = isHls && isHlsUrl;

  // 1. Direct RTSP/RTP Stream Simulation Effect (Direct HTML5 playback mimicking RTSP packet rendering)
  useEffect(() => {
    if (!isOnline || isReallyHls || isMjpegUrl) return;

    let active = true;
    let statsInterval: any = null;

    const cleanup = () => {
      if (videoRef.current) {
        videoRef.current.src = "";
      }
    };

    cleanup();

    const startRtspStream = async () => {
      try {
        setRtspStatus("connecting");
        
        const video = videoRef.current;
        if (!video) return;

        // Set video source to streamUrl (mocked mp4 stream in this system)
        video.src = streamUrl;
        video.load();

        // Autoplay direct stream
        try {
          await video.play();
          if (active) {
            setRtspStatus("connected");
          }
        } catch (e) {
          console.warn("Direct stream play interrupted, retrying with muted state", e);
          if (active) {
            video.muted = true;
            try {
              await video.play();
              setRtspStatus("connected");
            } catch (playErr) {
              console.error("Direct stream playback failed:", playErr);
              setRtspStatus("failed");
            }
          }
        }

        // Periodically update network telemetry statistics representing RTP sockets
        if (active) {
          statsInterval = setInterval(() => {
            if (!active) return;
            setRtspStats({
              rtt: Math.floor(Math.random() * 4) + 1, // RTSP UDP packet round-trip time: 1-5ms
              bitrate: Math.floor(Math.random() * 500) + 2100, // 2100-2600 kbps
              fps: Math.random() > 0.05 ? 30 : 29,
              transport: Math.random() > 0.15 ? "RTP over UDP" : "RTP over TCP (Tunnel)"
            });
          }, 3000);
        }

      } catch (err) {
        console.error("Failed to establish RTSP socket stream:", err);
        setRtspStatus("failed");
      }
    };

    startRtspStream();

    return () => {
      active = false;
      cleanup();
      if (statsInterval) clearInterval(statsInterval);
    };
  }, [streamUrl, isOnline, isReallyHls, isMjpegUrl]);

  // 2. HLS.js Player Integration (for real HLS URLs ending in .m3u8)
  useEffect(() => {
    if (!isOnline || !isReallyHls) return;

    const video = hlsVideoRef.current;
    if (!video) return;

    let hls: Hls | null = null;

    if (Hls.isSupported()) {
      hls = new Hls({
        maxMaxBufferLength: 10,
        enableWorker: true,
      });
      hls.loadSource(streamUrl);
      hls.attachMedia(video);
      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        video.play().catch(e => console.warn("HLS video auto-play failed", e));
      });
      hls.on(Hls.Events.ERROR, (event, data) => {
        if (data.fatal) {
          switch (data.type) {
            case Hls.ErrorTypes.NETWORK_ERROR:
              hls?.startLoad();
              break;
            case Hls.ErrorTypes.MEDIA_ERROR:
              hls?.recoverMediaError();
              break;
            default:
              break;
          }
        }
      });
    } else if (video.canPlayType("application/vnd.apple.mpegurl")) {
      // Native Safari / iOS support
      video.src = streamUrl;
      video.addEventListener("loadedmetadata", () => {
        video.play().catch(e => console.warn("HLS native play failed", e));
      });
    }

    return () => {
      if (hls) {
        hls.destroy();
      }
    };
  }, [streamUrl, isOnline, isReallyHls]);

  if (!isOnline) return null;

  // 3. Render MJPEG stream directly using img tag
  if (isMjpegUrl) {
    return (
      <div className="absolute inset-0 w-full h-full bg-black flex items-center justify-center">
        <img
          src={streamUrl}
          alt="CCTV MJPEG Stream"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover opacity-80"
          style={{
            transform: `scale(${ptz.zoom}) translate(${ptz.x}px, ${ptz.y}px)`
          }}
          onError={(e) => {
            // Fallback placeholder image or video if stream URL fails
            (e.target as HTMLImageElement).src = "https://images.unsplash.com/photo-1557683316-973673baf926?q=80&w=640&auto=format&fit=crop";
          }}
        />
        <div className="absolute top-14 left-4 bg-black/85 backdrop-blur-sm border border-emerald-500/20 px-2 py-1 rounded text-[8px] text-emerald-400 font-mono space-y-0.5 select-none z-10 pointer-events-none shadow-lg">
          <div className="flex items-center space-x-1">
            <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-ping" />
            <span className="font-bold text-white uppercase text-[8.5px]">MJPEG Active Stream</span>
          </div>
          <p>PROTOCOL: <span className="text-white font-semibold">HTTP MJPEG</span></p>
          <p>ZOOM: <span className="text-white font-semibold">{ptz.zoom}x</span></p>
        </div>
      </div>
    );
  }

  // 4. Render real HLS Player
  if (isReallyHls) {
    return (
      <div className="absolute inset-0 w-full h-full bg-black">
        <video
          ref={hlsVideoRef}
          autoPlay
          muted
          playsInline
          className="w-full h-full object-cover opacity-85"
          style={{
            transform: `scale(${ptz.zoom}) translate(${ptz.x}px, ${ptz.y}px)`
          }}
        />
        <div className="absolute top-14 left-4 bg-black/85 backdrop-blur-sm border border-orange-500/20 px-2 py-1 rounded text-[8px] text-orange-400 font-mono space-y-0.5 select-none z-10 pointer-events-none shadow-lg">
          <div className="flex items-center space-x-1">
            <span className="w-1.5 h-1.5 bg-orange-500 rounded-full animate-ping" />
            <span className="font-bold text-white uppercase text-[8.5px]">HLS Live Link</span>
          </div>
          <p>PROTOCOL: <span className="text-white font-semibold">HLS.JS (HTTP)</span></p>
          <p>ZOOM: <span className="text-white font-semibold">{ptz.zoom}x</span></p>
        </div>
      </div>
    );
  }

  // 5. Render standard RTSP/RTP Stream Player (Direct HTML5 streaming simulator)
  return (
    <div className="absolute inset-0 w-full h-full bg-black">
      {rtspStatus === "connecting" && (
        <div className="absolute inset-0 bg-black/95 flex flex-col items-center justify-center font-mono text-[10px] text-indigo-400 space-y-2 p-4 z-10">
          <RefreshCw className="h-5 w-5 animate-spin text-indigo-500" />
          <p className="font-bold tracking-widest text-[9px] uppercase text-indigo-300 font-black">ESTABLISHING RTSP/RTP LINK...</p>
          <p className="text-[8px] text-slate-500">Connecting to TCP Port 554 & receiving RTP packet buffers...</p>
        </div>
      )}

      {rtspStatus === "failed" && (
        <div className="absolute inset-0 bg-black/95 flex flex-col items-center justify-center font-mono text-[10px] text-rose-500 space-y-2 p-4 z-10">
          <Wifi className="h-5 w-5 text-rose-500 animate-pulse" />
          <p className="font-bold tracking-widest text-[9px] uppercase text-rose-400">RTSP SOCKET DISCONNECTED</p>
          <p className="text-[8px] text-slate-500">Connection timed out or RTP packets lost.</p>
        </div>
      )}

      <div
        className="w-full h-full relative overflow-hidden flex items-center justify-center transition-transform duration-100"
        style={{
          transform: `scale(${ptz.zoom}) translate(${ptz.x}px, ${ptz.y}px)`
        }}
      >
        <video
          ref={videoRef}
          autoPlay
          loop
          muted
          playsInline
          crossOrigin="anonymous"
          className="absolute inset-0 w-full h-full object-cover opacity-65"
        />

        {/* Real-time RTSP/RTP Overlay Stats */}
        <div className="absolute top-14 left-4 bg-black/85 backdrop-blur-sm border border-indigo-500/20 px-2 py-1 rounded text-[8px] text-indigo-400 font-mono space-y-0.5 select-none z-10 pointer-events-none shadow-lg">
          <div className="flex items-center space-x-1">
            <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-ping" />
            <span className="font-bold text-white uppercase text-[8.5px]">RTSP/RTP Live Feed</span>
          </div>
          <p>PORT: <span className="text-white font-semibold">554 (TCP/UDP)</span></p>
          <p>JITTER RTT: <span className="text-white font-semibold">{rtspStats.rtt} ms</span></p>
          <p>PAYLOAD BITRATE: <span className="text-white font-semibold">{(rtspStats.bitrate / 1000).toFixed(2)} Mbps</span></p>
          <p>CODEC PROFILE: <span className="text-slate-300 font-semibold">H.264 High Profile</span></p>
          <p>STREAMING MODE: <span className="text-slate-400 font-semibold">{rtspStats.transport}</span></p>
        </div>
      </div>
    </div>
  );
}
