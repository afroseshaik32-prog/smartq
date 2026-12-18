import { useEffect, useRef, useState } from "react";
import { io } from "socket.io-client";
import { Html5Qrcode } from "html5-qrcode";
import { SERVER_ORIGIN } from "./config";

const API = `${SERVER_ORIGIN}/api/staff`;
export default function Staff() {
  const [queue, setQueue] = useState(null);
  const [queueLoading, setQueueLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [appointments, setAppointments] = useState([]);
  const [scanning, setScanning] = useState(false);
  const [scanMessage, setScanMessage] = useState("");
  const scannerRef = useRef(null);
  const [bookingCode, setBookingCode] = useState("");
  const headers = { Authorization: `Bearer ${localStorage.getItem("token")}` };

  async function load() {
    try {
      const res = await fetch(`${API}/queue`, { headers });
      if (!res.ok) throw new Error("Could not load your queue. Check your staff service assignment.");
      setQueue(await res.json());
      const appointmentRes = await fetch(`${API}/appointments`, { headers });
      if (appointmentRes.ok) setAppointments(await appointmentRes.json());
    } catch (err) { setMessage(err.message || "Could not load the queue."); }
    finally { setQueueLoading(false); }
  }
  useEffect(() => {
    load();
    const socket = io(SERVER_ORIGIN, { auth: { token: localStorage.getItem("token") } });
    const disconnectForLogout = () => socket.disconnect();
    window.addEventListener("smartq:logout", disconnectForLogout);
    socket.on("queue-updated", load);
    return () => { window.removeEventListener("smartq:logout", disconnectForLogout); socket.disconnect(); };
  }, []);

  useEffect(() => {
    if (!scanning) return undefined;
    let active = true;
    async function startScanner() {
      try {
        scannerRef.current = new Html5Qrcode("staff-qr-reader");
        await scannerRef.current.start({ facingMode: "environment" }, { fps: 10, qrbox: { width: 230, height: 230 } }, async (decodedText) => {
          if (!active) return;
          setScanning(false);
          await checkInCode(decodedText);
        }, () => {});
      } catch (err) { setScanMessage(`Could not open camera: ${err.message}`); setScanning(false); }
    }
    startScanner();
    return () => { active = false; if (scannerRef.current?.isScanning) scannerRef.current.stop().catch(() => {}); };
  }, [scanning]);

  async function checkInCode(rawCode) {
    const code = rawCode.trim().replace(/^SMARTQ\s+/i, "");
    const res = await fetch(`${API}/check-in`, { method: "POST", headers: { ...headers, "Content-Type": "application/json" }, body: JSON.stringify({ code }) });
    const data = await res.json(); setScanMessage(data.message); if (res.ok) load();
  }

  async function uploadQr(file) {
    if (!file) return;
    try {
      const reader = new Html5Qrcode("staff-qr-upload-reader");
      const decoded = await reader.scanFile(file, true);
      await checkInCode(decoded);
    } catch { setScanMessage("Could not read a SmartQ QR code from that image."); }
  }

  async function act(action, id) {
    const res = await fetch(`${API}/${action}${id ? `/${id}` : ""}`, { method: "POST", headers });
    const data = await res.json();
    setMessage(data.message);
    load();
  }
  async function manageAppointment(id, action) {
    const res = await fetch(`${API}/appointments/${id}/${action}`, { method: "PATCH", headers });
    const data = await res.json(); setMessage(data.message); load();
  }
  if (!queue && queueLoading) return <div className="dashboard-loading" role="status"><span className="loading-indicator"/><div><strong>Loading your queue</strong><p>Getting the latest service status…</p></div></div>;
  if (!queue) return <div className="dashboard-empty" role="alert"><strong>Queue unavailable</strong><p>{message || "We could not load this service queue."}</p><button className="action-secondary" onClick={load}>Try again</button></div>;
  const current = queue.current;
  const nextCustomer = queue.waiting[0];

  return <div className="staff-dashboard">
    <header id="staff-overview" className="staff-page-heading"><div><span className="admin-kicker">LIVE SERVICE DESK</span><h2>{queue.service}</h2><p>Manage the queue and check customers in.</p></div><span className="live-status"><i/> Live queue</span></header>
    <section className="staff-now-serving">
      <div className="now-serving-copy"><span className="admin-kicker">NOW SERVING</span><strong>{current ? `#${current.number}` : "—"}</strong><p>{current ? current.customer.name : "No customer is being served"}</p><span className={`service-state ${current ? current.serviceStarted ? "state-active" : "state-called" : "state-idle"}`}>{current ? current.serviceStarted ? "Service in progress" : "Called · ready to start" : "Queue is idle"}</span></div>
      <div className="staff-actions">
        <button className="action-call" onClick={() => act("next")} disabled={Boolean(current)}>Call Next</button>
        {current && !current.serviceStarted && <button className="action-start" onClick={() => act("start")}>Start Service</button>}
        {current?.serviceStarted && <button className="action-complete" onClick={() => act("complete")}>Complete</button>}
        {current && <button className="action-noshow" onClick={() => act("skip")}>Skip / No-show</button>}
      </div>
      {message && <p className="staff-feedback" role="status">{message}</p>}
    </section>
    <section className="staff-next-card"><span className="admin-kicker">NEXT CUSTOMER</span>{nextCustomer ? <><strong>#{nextCustomer.number}</strong><p>{nextCustomer.customer.name}</p><small>Waiting in line</small></> : <p>No one is waiting right now.</p>}</section>
    <section className="staff-status-card"><span className="admin-kicker">QUEUE STATUS</span><div className="staff-status-metrics"><div><strong>{queue.waiting.length}</strong><span>Waiting</span></div><div><strong>{queue.skipped.length}</strong><span>Skipped</span></div><div><strong>{appointments.length}</strong><span>Appointments</span></div></div></section>
    <section id="staff-checkin" className="staff-checkin">
      <div className="staff-section-heading"><div><span className="admin-kicker">QUICK CHECK-IN</span><h3>Scan booking QR</h3><p>Use the camera, upload a QR image, or enter the code below it.</p></div><button className="action-secondary" onClick={() => { setScanMessage(""); setScanning((value) => !value); }}>{scanning ? "Stop scanner" : "Open camera scanner"}</button></div>
      {scanning && <div id="staff-qr-reader" style={{ width: "min(100%, 420px)", marginTop: 12 }} />}
      <div className="checkin-tools"><label className="upload-qr">Upload QR image<input type="file" accept="image/*" onChange={(e) => uploadQr(e.target.files?.[0])}/></label><form onSubmit={(e) => { e.preventDefault(); checkInCode(bookingCode); }}><label>Booking code<input value={bookingCode} onChange={(e) => setBookingCode(e.target.value)} placeholder="Paste the code shown under the QR"/></label><button className="action-call" type="submit" disabled={!bookingCode.trim()}>Check in</button></form></div>
      <div id="staff-qr-upload-reader" hidden />
      {scanMessage && <p className="staff-feedback" role="status">{scanMessage}</p>}
    </section>
    <section id="staff-queue" className="queue-table-panel"><div className="staff-section-heading"><div><span className="admin-kicker">QUEUE</span><h3>Waiting customers</h3></div><span className="queue-count">{queue.waiting.length}</span></div>{queue.waiting.length ? <div className="staff-table-wrap"><table className="staff-table"><thead><tr><th>Token</th><th>Customer</th><th>Status</th></tr></thead><tbody>{queue.waiting.map((t) => <tr key={t._id}><td><strong>#{t.number}</strong></td><td>{t.customer.name}</td><td><span className="queue-badge badge-waiting">Waiting</span></td></tr>)}</tbody></table></div> : <div className="staff-empty">No customers are waiting in this queue.</div>}</section>
    <section id="staff-skipped" className="staff-skipped"><div className="staff-section-heading"><div><span className="admin-kicker">FOLLOW-UP</span><h3>Skipped tokens</h3></div><span className="queue-count">{queue.skipped.length}</span></div>{queue.skipped.length ? <div className="staff-table-wrap"><table className="staff-table"><thead><tr><th>Token</th><th>Customer</th><th>Action</th></tr></thead><tbody>{queue.skipped.map((t) => <tr key={t._id}><td><strong>#{t.number}</strong></td><td>{t.customer.name}</td><td><button className="action-recall" onClick={() => act("recall", t._id)}>Recall</button></td></tr>)}</tbody></table></div> : <div className="staff-empty">No skipped tokens.</div>}</section>
    <section id="staff-appointments" className="staff-appointments"><div className="staff-section-heading"><div><span className="admin-kicker">SCHEDULE</span><h3>Upcoming appointments</h3></div><span className="queue-count">{appointments.length}</span></div>{appointments.length ? <div className="staff-table-wrap"><table className="staff-table"><thead><tr><th>Date &amp; time</th><th>Customer</th><th>Status</th><th>Actions</th></tr></thead><tbody>{appointments.map((a) => <tr key={a._id}><td>{a.date} · {a.time}</td><td>{a.customer?.name}<small>{a.customer?.phone}</small></td><td><span className={`queue-badge badge-${a.status}`}>{a.status}</span></td><td className="table-actions">{a.status === "booked" ? <><button className="action-start" onClick={() => manageAppointment(a._id, "start")}>Start</button><button className="action-noshow" onClick={() => manageAppointment(a._id, "no-show")}>No-show</button></> : <button className="action-complete" onClick={() => manageAppointment(a._id, "complete")}>Complete</button>}<button className="action-cancel" onClick={() => manageAppointment(a._id, "cancel")}>Cancel</button></td></tr>)}</tbody></table></div> : <div className="staff-empty">No upcoming appointments.</div>}</section>
  </div>;
}
