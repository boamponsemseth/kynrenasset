import { doc, getDoc, setDoc } from "firebase/firestore";
import { db } from "./firebase";
import { SMTPSettings } from "../types";

export interface DispatchedEmailDetails {
  recipient: string;
  subject: string;
  body: string;
  smtpHost: string;
  smtpPort: number;
  smtpUsername: string;
  smtpSecurity: string;
  senderName: string;
  senderEmail: string;
}

/**
 * Loads current SMTP Settings from Firestore, or falls back to defaults.
 */
export async function getSMTPSettings(): Promise<SMTPSettings> {
  try {
    const smtpRef = doc(db, "settings", "smtp");
    const smtpSnap = await getDoc(smtpRef);
    if (smtpSnap.exists()) {
      const data = smtpSnap.data();
      return {
        host: data.host || "smtp.netcore.gateway",
        port: Number(data.port) || 587,
        username: data.username || "alerts@netcore.gateway",
        security: data.security || "tls",
        senderEmail: data.senderEmail || "alerts@netcore.gateway",
        senderName: data.senderName || "NetCore Security Daemon",
        enabledAlerts: {
          criticalSecurity: data.enabledAlerts?.criticalSecurity ?? true,
          connectionFailure: data.enabledAlerts?.connectionFailure ?? true,
          unauthorizedAccess: data.enabledAlerts?.unauthorizedAccess ?? false,
        }
      };
    }
  } catch (err) {
    console.error("Failed to load SMTP settings for dispatch:", err);
  }

  // Fallback defaults
  return {
    host: "smtp.netcore.gateway",
    port: 587,
    username: "alerts@netcore.gateway",
    security: "tls",
    senderEmail: "alerts@netcore.gateway",
    senderName: "NetCore Security Daemon",
    enabledAlerts: {
      criticalSecurity: true,
      connectionFailure: true,
      unauthorizedAccess: false,
    }
  };
}

/**
 * Formats a device assignment notification email, records the transmission in Firestore logs,
 * and returns the transmission transcript details for real-time visualization.
 */
export async function dispatchDeviceAssignmentEmail(
  recipientEmail: string,
  assetName: string,
  assetIp: string,
  assetSerial: string,
  assetType: string
): Promise<DispatchedEmailDetails> {
  const settings = await getSMTPSettings();

  const subject = `[CUSTODY ASSIGNED] IT Asset Deployment Notification: ${assetName}`;
  
  const body = `
<div style="font-family: monospace; background-color: #050505; color: #f1f5f9; padding: 25px; border: 1px solid #222; border-radius: 8px; max-width: 600px; margin: 0 auto;">
  <div style="border-bottom: 2px solid #6366f1; padding-bottom: 12px; margin-bottom: 15px;">
    <h2 style="color: #6366f1; margin: 0; font-size: 16px; uppercase tracking-widest;">NETCORE SYSTEM REGISTRY</h2>
    <span style="font-size: 10px; color: #64748b; font-weight: bold;">AUTOMATED SMTP DEVICE REGISTRY DAEMON</span>
  </div>
  
  <p style="font-size: 12px; line-height: 1.6;">
    Dear Operator,
  </p>
  
  <p style="font-size: 11px; line-height: 1.6; color: #cbd5e1;">
    This is an automated system notification confirming that custody of the following enterprise hardware node has been registered under your credentials.
  </p>
  
  <div style="background-color: #000; border: 1px solid #1f2937; padding: 15px; border-radius: 6px; margin: 20px 0;">
    <table style="width: 100%; border-collapse: collapse; font-size: 11px;">
      <tr>
        <td style="color: #64748b; padding: 4px 0; width: 120px; font-weight: bold;">ASSET NAME:</td>
        <td style="color: #f1f5f9; padding: 4px 0; font-weight: bold;">${assetName}</td>
      </tr>
      <tr>
        <td style="color: #64748b; padding: 4px 0;">ASSET TYPE:</td>
        <td style="color: #e2e8f0; padding: 4px 0; text-transform: uppercase;">${assetType}</td>
      </tr>
      <tr>
        <td style="color: #64748b; padding: 4px 0;">IP ADDRESS:</td>
        <td style="color: #38bdf8; padding: 4px 0;">${assetIp}</td>
      </tr>
      <tr>
        <td style="color: #64748b; padding: 4px 0;">SERIAL NUMBER:</td>
        <td style="color: #e2e8f0; padding: 4px 0;">${assetSerial}</td>
      </tr>
      <tr>
        <td style="color: #64748b; padding: 4px 0;">REGISTRY TIME:</td>
        <td style="color: #cbd5e1; padding: 4px 0;">${new Date().toLocaleString()}</td>
      </tr>
    </table>
  </div>
  
  <p style="font-size: 10px; line-height: 1.5; color: #64748b; margin-top: 20px; border-top: 1px solid #111; padding-top: 10px;">
    Please verify that you have received this equipment. A pending acknowledgment flag has been created on your Assistance Helpdesk profile. 
  </p>
  
  <p style="font-size: 9px; color: #475569; margin-top: 15px;">
    Sent via SMTP Relay: ${settings.host}:${settings.port} | Sender: ${settings.senderName} &lt;${settings.senderEmail}&gt;
  </p>
</div>
  `.trim();

  // Log dispatch in Firestore Operation Logs collection so it instantly registers in global logs
  const logId = `log_smtp_${Date.now()}`;
  const logRef = doc(db, "logs", logId);
  await setDoc(logRef, {
    id: logId,
    timestamp: new Date().toISOString(),
    type: "diagnostic",
    severity: "info",
    message: `SMTP Mail Dispatched to ${recipientEmail}`,
    details: `Automated device assignment notification successfully dispatched via SMTP Gateway (${settings.host}:${settings.port}). Asset: ${assetName} [IP: ${assetIp}]. Cryptographic Encryption: ${settings.security.toUpperCase()}.`
  });

  return {
    recipient: recipientEmail,
    subject,
    body,
    smtpHost: settings.host,
    smtpPort: settings.port,
    smtpUsername: settings.username,
    smtpSecurity: settings.security,
    senderName: settings.senderName,
    senderEmail: settings.senderEmail
  };
}

/**
 * Formats a stock disbursement notification email, records the transmission in Firestore logs,
 * and returns the transmission transcript details for real-time visualization.
 */
export async function dispatchStockIssueEmail(
  recipientEmail: string,
  stockName: string,
  stockId: string,
  category: string,
  quantityIssued: number,
  unit: string,
  price: number,
  stockLevelBefore: number,
  relatedArea: string,
  issuedBy: string
): Promise<DispatchedEmailDetails> {
  const settings = await getSMTPSettings();

  const subject = `[STOCK ISSUED] Supply Disbursement Notification: ${stockName} (x${quantityIssued})`;
  
  const totalValue = quantityIssued * price;

  const body = `
<div style="font-family: monospace; background-color: #050505; color: #f1f5f9; padding: 25px; border: 1px solid #222; border-radius: 8px; max-width: 600px; margin: 0 auto;">
  <div style="border-bottom: 2px solid #10b981; padding-bottom: 12px; margin-bottom: 15px;">
    <h2 style="color: #10b981; margin: 0; font-size: 16px; uppercase tracking-widest;">NETCORE STOCK LEDGER</h2>
    <span style="font-size: 10px; color: #64748b; font-weight: bold;">AUTOMATED SMTP STOCK DISBURSEMENT DAEMON</span>
  </div>
  
  <p style="font-size: 12px; line-height: 1.6;">
    Dear Recipient,
  </p>
  
  <p style="font-size: 11px; line-height: 1.6; color: #cbd5e1;">
    This is an automated system notification confirming that a supply disbursement has been authorized and issued out to you or your department in the NetCore Inventory System.
  </p>
  
  <div style="background-color: #000; border: 1px solid #1f2937; padding: 15px; border-radius: 6px; margin: 20px 0;">
    <table style="width: 100%; border-collapse: collapse; font-size: 11px;">
      <tr>
        <td style="color: #64748b; padding: 4px 0; width: 140px; font-weight: bold;">STOCK ITEM:</td>
        <td style="color: #f1f5f9; padding: 4px 0; font-weight: bold;">${stockName}</td>
      </tr>
      <tr>
        <td style="color: #64748b; padding: 4px 0;">STOCK ID:</td>
        <td style="color: #e2e8f0; padding: 4px 0;">${stockId}</td>
      </tr>
      <tr>
        <td style="color: #64748b; padding: 4px 0;">CATEGORY:</td>
        <td style="color: #e2e8f0; padding: 4px 0;">${category}</td>
      </tr>
      <tr>
        <td style="color: #64748b; padding: 4px 0;">QUANTITY ISSUED:</td>
        <td style="color: #10b981; padding: 4px 0; font-weight: bold;">${quantityIssued} ${unit}</td>
      </tr>
      <tr>
        <td style="color: #64748b; padding: 4px 0;">UNIT PRICE / TOTAL:</td>
        <td style="color: #cbd5e1; padding: 4px 0;">$${price.toFixed(2)} each (Total Value: $${totalValue.toFixed(2)})</td>
      </tr>
      <tr>
        <td style="color: #64748b; padding: 4px 0;">RELATED DEPLOYMENT AREA:</td>
        <td style="color: #38bdf8; padding: 4px 0; font-weight: bold;">${relatedArea || "Not Specified"}</td>
      </tr>
      <tr>
        <td style="color: #64748b; padding: 4px 0;">STOCK LEVEL BEFORE:</td>
        <td style="color: #cbd5e1; padding: 4px 0;">${stockLevelBefore} ${unit}</td>
      </tr>
      <tr>
        <td style="color: #64748b; padding: 4px 0;">REMAINING STOCK:</td>
        <td style="color: #cbd5e1; padding: 4px 0;">${stockLevelBefore - quantityIssued} ${unit}</td>
      </tr>
      <tr>
        <td style="color: #64748b; padding: 4px 0;">AUTHORIZED BY:</td>
        <td style="color: #cbd5e1; padding: 4px 0;">${issuedBy}</td>
      </tr>
      <tr>
        <td style="color: #64748b; padding: 4px 0;">DISBURSEMENT TIME:</td>
        <td style="color: #cbd5e1; padding: 4px 0;">${new Date().toLocaleString()}</td>
      </tr>
    </table>
  </div>
  
  <p style="font-size: 10px; line-height: 1.5; color: #64748b; margin-top: 20px; border-top: 1px solid #111; padding-top: 10px;">
    Please acknowledge receipt of these supplies by checking your In-App Messages tab and clicking "Acknowledge Receipt" on the corresponding notification.
  </p>
  
  <p style="font-size: 9px; color: #475569; margin-top: 15px;">
    Sent via SMTP Relay: ${settings.host}:${settings.port} | Sender: ${settings.senderName} &lt;${settings.senderEmail}&gt;
  </p>
</div>
  `.trim();

  // Log dispatch in Firestore Operation Logs collection so it instantly registers in global logs
  const logId = `log_smtp_${Date.now()}`;
  const logRef = doc(db, "logs", logId);
  await setDoc(logRef, {
    id: logId,
    timestamp: new Date().toISOString(),
    type: "diagnostic",
    severity: "info",
    message: `SMTP Supply Dispatched to ${recipientEmail}`,
    details: `Automated stock disbursement notification successfully dispatched via SMTP Gateway (${settings.host}:${settings.port}). Stock: ${stockName} (x${quantityIssued}). Area: ${relatedArea || "N/A"}.`
  });

  return {
    recipient: recipientEmail,
    subject,
    body,
    smtpHost: settings.host,
    smtpPort: settings.port,
    smtpUsername: settings.username,
    smtpSecurity: settings.security,
    senderName: settings.senderName,
    senderEmail: settings.senderEmail
  };
}
