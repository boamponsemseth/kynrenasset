/**
 * Resolves the true local private IP address of the current host using WebRTC candidate parsing.
 * If the browser blocks IP candidate gathering or is restricted, it falls back to '192.168.1.100'.
 */
export async function getLocalIPAddress(): Promise<string> {
  // Check if we are running in browser and on localhost
  if (typeof window !== "undefined") {
    if (
      window.location.hostname === "localhost" || 
      window.location.hostname === "127.0.0.1" || 
      window.location.hostname === "[::1]"
    ) {
      return "127.0.0.1";
    }
  }

  // First, attempt to retrieve the host's actual local private/public IP address from the server backend
  try {
    const response = await fetch("/api/local-ip");
    if (response.ok) {
      const data = await response.json();
      if (data.ip) {
        return data.ip;
      }
    }
  } catch (err) {
    // Ignore and proceed to client-side fallback
  }

  return new Promise((resolve) => {
    if (typeof window === "undefined" || !window.RTCPeerConnection) {
      resolve("192.168.1.100");
      return;
    }

    try {
      const pc = new RTCPeerConnection({ iceServers: [] });
      pc.createDataChannel("");
      pc.createOffer()
        .then((offer) => pc.setLocalDescription(offer))
        .catch(() => {});

      let resolved = false;
      const timeout = setTimeout(() => {
        if (!resolved) {
          resolved = true;
          resolve("192.168.1.100");
          try { pc.close(); } catch (_) {}
        }
      }, 600);

      pc.onicecandidate = (ice) => {
        if (resolved) return;
        if (ice && ice.candidate && ice.candidate.candidate) {
          const candidate = ice.candidate.candidate;
          const ipRegex = /([0-9]{1,3}(\.[0-9]{1,3}){3})/;
          const match = candidate.match(ipRegex);
          if (match) {
            const ip = match[1];
            // Verify if it is a local loopback or private subnet address
            const isPrivate = 
              ip.startsWith("192.168.") || 
              ip.startsWith("10.") || 
              ip.startsWith("172.16.") || 
              ip.startsWith("172.17.") || 
              ip.startsWith("172.18.") || 
              ip.startsWith("172.19.") || 
              ip.startsWith("172.20.") || 
              ip.startsWith("172.21.") || 
              ip.startsWith("172.22.") || 
              ip.startsWith("172.23.") || 
              ip.startsWith("172.24.") || 
              ip.startsWith("172.25.") || 
              ip.startsWith("172.26.") || 
              ip.startsWith("172.27.") || 
              ip.startsWith("172.28.") || 
              ip.startsWith("172.29.") || 
              ip.startsWith("172.30.") || 
              ip.startsWith("172.31.") || 
              ip === "127.0.0.1";
            
            if (isPrivate) {
              clearTimeout(timeout);
              resolved = true;
              resolve(ip);
              try { pc.close(); } catch (_) {}
            }
          }
        }
      };
    } catch (e) {
      resolve("192.168.1.100");
    }
  });
}
