import { useEffect, useRef, useState } from "react";
import { io } from "socket.io-client";
import QrCode from "./QrCode";
import { SERVER_ORIGIN } from "./config";
import "./Customer.css";
const API = `${SERVER_ORIGIN}/api/customer`;
// Use the database booking ID as the QR payload and as the printed check-in code.
const bookingCode = (_type, id) => String(id).trim();

export default function Customer() {
  const [orgs, setOrgs] = useState([]);
  const [services, setServices] = useState([]);
  const [branches, setBranches] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [orgId, setOrgId] = useState("");
  const [branchId, setBranchId] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [appointments, setAppointments] = useState([]);
  const [appointmentsLoading, setAppointmentsLoading] = useState(true);
  const [appointmentDate, setAppointmentDate] = useState(new Date().toLocaleDateString("en-CA"));
  const [availableSlots, setAvailableSlots] = useState([]);
  const [selectedTime, setSelectedTime] = useState("");
  const [reschedulingId, setReschedulingId] = useState("");
  const [serviceId, setServiceId] = useState("");
  const [tokens, setTokens] = useState([]);
  const [message, setMessage] = useState("");
  const [profileEmail, setProfileEmail] = useState("");
  const [emailMessage, setEmailMessage] = useState("");
  const [tokensLoading, setTokensLoading] = useState(true);
  const [nearTurnMessage, setNearTurnMessage] = useState("");
  const socketRef = useRef(null);

  const headers = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${localStorage.getItem("token")}`,
  };

  async function get(path) {
    try {
      const res = await fetch(API + path, { headers });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        console.error(`[SmartQ] GET ${API + path} failed (${res.status}):`, body.message || res.statusText);
        return [];
      }
      return await res.json();
    } catch (err) {
      console.error(`[SmartQ] GET ${API + path} failed:`, err);
      return [];
    }
  }

  async function loadTokens() {
    setTokens(await get("/tokens"));
    setTokensLoading(false);
  }
  async function loadAppointments() {
    try {
      const res = await fetch(`${API}/appointments`, { headers });
      if (res.ok) setAppointments(await res.json());
    } catch { setAppointments([]); }
    finally { setAppointmentsLoading(false); }
  }

  useEffect(() => {
    get("/organizations").then(setOrgs);
    fetch(`${API}/profile/email`, { headers }).then((res) => res.ok ? res.json() : { email: "" }).then((data) => setProfileEmail(data.email || ""));
    loadTokens();
    loadAppointments();
    const socket = io(SERVER_ORIGIN, { auth: { token: localStorage.getItem("token") } });
    socketRef.current = socket;
    const disconnectForLogout = () => socket.disconnect();
    window.addEventListener("smartq:logout", disconnectForLogout);
    socket.on("connect", () => socket.emit("subscribe-services", tokens.map((token) => token.serviceId).filter(Boolean)));
    socket.on("queue-updated", loadTokens);
    return () => { window.removeEventListener("smartq:logout", disconnectForLogout); socket.disconnect(); socketRef.current = null; };
  }, []);

  useEffect(() => {
    const quickServiceId = new URLSearchParams(window.location.search).get("service");
    if (!quickServiceId) return;
    (async () => {
      const contextRes = await fetch(`${API}/services/${quickServiceId}/context`, { headers });
      if (!contextRes.ok) return;
      const context = await contextRes.json();
      const [orgList, branchList, departmentList, serviceList] = await Promise.all([
        get("/organizations"), get(`/organizations/${context.organizationId}/branches`), get(`/branches/${context.branchId}/departments`), get(`/departments/${context.departmentId}/services`),
      ]);
      setOrgs(orgList); setBranches(branchList); setDepartments(departmentList); setServices(serviceList);
      setOrgId(String(context.organizationId)); setBranchId(String(context.branchId)); setDepartmentId(String(context.departmentId)); setServiceId(String(quickServiceId));
    })();
  }, []);

  useEffect(() => {
    const chosen = services.find((s) => s._id === serviceId);
    if (!chosen || chosen.bookingMode !== "time-slot") { setAvailableSlots([]); return; }
    fetch(`${API}/services/${serviceId}/availability?date=${appointmentDate}`, { headers })
      .then((res) => res.json()).then((data) => setAvailableSlots(data.slots || [])).catch(() => setAvailableSlots([]));
  }, [serviceId, appointmentDate]);

  useEffect(() => {
    if (tokens.length) {
      const socket = socketRef.current;
      if (socket) socket.emit("subscribe-services", tokens.map((token) => token.serviceId).filter(Boolean));
    }
  }, [tokens]);

  useEffect(() => {
    const near = tokens.find((token) => token.status === "waiting" && token.ahead <= 2);
    setNearTurnMessage(near ? `Token #${near.number}: you are almost up. Please get ready.` : "");
  }, [tokens]);

  async function chooseOrg(e) {
    const id = e.target.value;
    setOrgId(id); setBranchId(""); setDepartmentId(""); setBranches([]); setDepartments([]); setServices([]); setServiceId("");
    setServiceId("");
    setMessage("");
    setBranches(id ? await get(`/organizations/${id}/branches`) : []);
  }

  async function chooseBranch(e) {
    const id = e.target.value; setBranchId(id); setDepartmentId(""); setDepartments([]); setServices([]); setServiceId("");
    setDepartments(id ? await get(`/branches/${id}/departments`) : []);
  }

  async function chooseDepartment(e) {
    const id = e.target.value; setDepartmentId(id); setServices([]); setServiceId("");
    setServices(id ? await get(`/departments/${id}/services`) : []);
  }

  async function book() {
    const chosen = services.find((s) => s._id === serviceId);
    if (chosen?.bookingMode === "time-slot") {
      if (!selectedTime) return setMessage("Choose an available date and time");
      const path = reschedulingId ? `/appointments/${reschedulingId}/reschedule` : "/appointments";
      const res = await fetch(`${API}${path}`, { method: reschedulingId ? "PUT" : "POST", headers, body: JSON.stringify({ serviceId, date: appointmentDate, time: selectedTime }) });
      const data = await res.json(); setMessage(data.message);
      if (res.ok) { setReschedulingId(""); setSelectedTime(""); loadAppointments(); }
      return;
    }
    const res = await fetch(`${API}/tokens`, {
      method: "POST",
      headers,
      body: JSON.stringify({ serviceId: serviceId || undefined }),
    });
    const data = await res.json();
    setMessage(data.message);
    loadTokens();
  }

  async function cancel(id) {
    const res = await fetch(`${API}/tokens/${id}/cancel`, { method: "POST", headers });
    const data = await res.json();
    setMessage(data.message);
    loadTokens();
  }

  async function saveEmail(e) {
    e.preventDefault();
    const res = await fetch(`${API}/profile/email`, { method: "PUT", headers, body: JSON.stringify({ email: profileEmail }) });
    const data = await res.json();
    setEmailMessage(data.message || "Could not save email address");
  }

  async function sendTestEmail() {
    setEmailMessage("Sending test email…");
    const res = await fetch(`${API}/profile/email/test`, { method: "POST", headers });
    const data = await res.json().catch(() => ({}));
    setEmailMessage(data.message || "Could not send test email");
  }

  async function appointmentAction(id, action) {
    const res = await fetch(`${API}/appointments/${id}/${action}`, { method: "POST", headers });
    const data = await res.json(); setMessage(data.message); if (res.ok) loadAppointments();
  }

  function statusText(t) {
    if (t.status === "waiting") return `Waiting. ${t.ahead} ahead, about ${t.waitMinutes} min`;
    if (t.status === "serving") return t.statusMessage;
    if (t.status === "done") return t.statusMessage || "Service completed";
    if (t.status === "skipped") return t.statusMessage;
    return "Cancelled";
  }

  const waitingCount = tokens.filter((t) => t.status === "waiting").length;
  const servingCount = tokens.filter((t) => t.status === "serving").length;
  const completedCount = tokens.filter((t) => t.status === "done").length;

  return (
    <div className="customer-dashboard">
      <section id="customer-overview" className="customer-summary" aria-label="Token summary">
        <div className="summary-intro">
          <span className="customer-eyebrow">YOUR VISITS</span>
          <h2>Your queue, at a glance</h2>
          <p>Keep track of your tokens and plan your next visit.</p>
        </div>
        <div className="summary-grid">
          <article className="summary-card summary-total"><span className="summary-icon">#</span><div><span>Total tokens</span><strong>{tokensLoading ? "—" : tokens.length}</strong></div></article>
          <article className="summary-card summary-waiting"><span className="summary-icon">◷</span><div><span>Waiting</span><strong>{tokensLoading ? "—" : waitingCount}</strong></div></article>
          <article className="summary-card summary-serving"><span className="summary-icon">✦</span><div><span>Serving now</span><strong>{tokensLoading ? "—" : servingCount}</strong></div></article>
          <article className="summary-card summary-completed"><span className="summary-icon">✓</span><div><span>Completed</span><strong>{tokensLoading ? "—" : completedCount}</strong></div></article>
        </div>
      </section>

      <section id="customer-email" className="booking-section email-section"><form onSubmit={saveEmail}><div className="section-heading"><h3>Email notifications</h3><p>Add an email to receive booking confirmations, appointment reminders, and turn alerts.</p></div><div className="booking-controls"><label className="customer-field"><span>Email address (optional)</span><input type="email" value={profileEmail} onChange={(e) => setProfileEmail(e.target.value)} placeholder="you@example.com"/></label><button className="book-token-btn" type="submit">Save email</button><button className="book-token-btn" type="button" onClick={sendTestEmail} disabled={!profileEmail}>Send test email</button></div>{emailMessage && <p className="booking-message" role="status">{emailMessage}</p>}</form></section>

      <section id="customer-booking" className="booking-section booking-builder">
        <div className="section-heading">
          <span className="section-kicker">GET STARTED</span>
          <h3>Book a token</h3>
          <p>Choose an organization and service to join the queue.</p>
        </div>
        <div className="booking-controls">
          <label className="customer-field"><span>Organization</span><select onChange={chooseOrg} value={orgId}><option value="">Select organization</option>{orgs.map((o) => <option key={o._id} value={o._id}>{o.name}</option>)}</select></label>
          <label className="customer-field"><span>Branch</span><select value={branchId} onChange={chooseBranch} disabled={!orgId}><option value="">Select branch</option>{branches.map((b) => <option key={b._id} value={b._id}>{b.name}</option>)}</select></label>
          <label className="customer-field"><span>Department</span><select value={departmentId} onChange={chooseDepartment} disabled={!branchId}><option value="">Select department</option>{departments.map((d) => <option key={d._id} value={d._id}>{d.name}</option>)}</select></label>
          <label className="customer-field"><span>Service</span><select value={serviceId} onChange={(e) => { setServiceId(e.target.value); setSelectedTime(""); }} disabled={!departmentId}><option value="">Select service</option>{services.map((s) => <option key={s._id} value={s._id}>{s.name} · {s.bookingMode === "time-slot" ? "Appointment" : "Live Queue"}</option>)}</select></label>
          {services.find((s) => s._id === serviceId)?.bookingMode === "time-slot" && <><label className="customer-field"><span>Appointment date</span><input type="date" min={new Date().toLocaleDateString("en-CA")} value={appointmentDate} onChange={(e) => { setAppointmentDate(e.target.value); setSelectedTime(""); }}/></label><label className="customer-field"><span>Available time</span><select value={selectedTime} onChange={(e) => setSelectedTime(e.target.value)}><option value="">Choose a time</option>{availableSlots.map((slot) => <option key={slot} value={slot}>{slot}</option>)}</select></label></>}
          <button className="book-token-btn" onClick={book} disabled={!serviceId}>{reschedulingId ? "Reschedule" : services.find((s) => s._id === serviceId)?.bookingMode === "time-slot" ? "Book appointment" : "Book token"} <span aria-hidden="true">→</span></button>
        </div>
        {message && <p className="booking-message" role="status">{message}</p>}
      </section>

      <section id="customer-appointments" className="tokens-section"><div className="tokens-heading"><div><span className="section-kicker">SCHEDULED VISITS</span><h3>My appointments</h3></div></div>{appointmentsLoading ? <div className="data-loading" role="status"><span className="loading-indicator"/>Loading appointments…</div> : appointments.length ? <div className="token-list">{appointments.map((a) => { const code = bookingCode("APPOINTMENT", a.id); return <article className="token-card appointment-card" key={a.id}><div className="token-details"><h4>{a.service}</h4><p>{a.organization} · {a.date} at {a.time}</p><span className={`appointment-status status-${a.status}`}>{a.status}</span><div className="booking-qr"><QrCode value={code} label={`Check-in QR for appointment ${a.service}`}/><span>Booking code <code>{code}</code></span></div></div><div className="token-actions">{a.status === "booked" && <><button onClick={async () => { setOrgId(a.organizationId); setBranchId(String(a.branchId)); setDepartmentId(String(a.departmentId)); setServiceId(String(a.serviceId)); setReschedulingId(a.id); setAppointmentDate(a.date); setSelectedTime(""); const b = await get(`/organizations/${a.organizationId}/branches`); setBranches(b); const d = await get(`/branches/${a.branchId}/departments`); setDepartments(d); const s = await get(`/departments/${a.departmentId}/services`); setServices(s); setMessage("Choose a new date and available time above."); window.scrollTo({ top: 0, behavior: "smooth" }); }}>Reschedule</button><button className="cancel-token-btn" onClick={() => appointmentAction(a.id, "cancel")}>Cancel</button></>}</div></article>; })}</div> : <div className="dashboard-empty"><strong>No appointments yet</strong><p>Book an appointment and the details will appear here.</p></div>}</section>

      <section id="customer-tokens" className="tokens-section">
        <div className="tokens-heading">
          <div><span className="section-kicker">LIVE UPDATES</span><h3>My tokens</h3><p>Track your appointments and queue status.</p></div>
          <span className="token-count">{tokensLoading ? "Loading" : `${tokens.length} ${tokens.length === 1 ? "token" : "tokens"}`}</span>
        </div>

        {tokensLoading ? <div className="tokens-loading"><span className="loading-indicator"/><div><strong>Loading your tokens</strong><p>Getting your latest queue updates…</p></div></div> : tokens.length === 0 ? (
          <div className="empty-tokens"><span className="empty-icon">✦</span><h4>No appointments yet</h4><p>Your booked tokens will appear here. Start by choosing a service above.</p></div>
        ) : (
          <>{nearTurnMessage && <p className="booking-message" role="status">{nearTurnMessage}</p>}<div className="token-list">
            {tokens.map((t) => { const code = bookingCode("TOKEN", t.id); return <article className="token-card" key={t.id}>
              <div className="token-number"><span>YOUR TOKEN</span><strong>#{t.number}</strong></div>
              <div className="booking-qr"><QrCode value={code} label={`Check-in QR for token ${t.number}`} size={110}/><span>Booking code <code>{code}</code></span></div>
              <div className="token-details"><h4>{t.service}</h4><p className="token-organization"><span aria-hidden="true">⌖</span> {t.organization}</p><p className="token-description">{statusText(t)}</p></div>
              <div className="token-actions"><span className={`token-status status-${t.status}`}>{t.status === "serving" ? (t.serviceStarted ? "In service" : "Called") : t.status === "done" ? "Completed" : t.status === "skipped" ? "No-show" : t.status}</span>{t.status === "waiting" && <button className="cancel-token-btn" onClick={() => cancel(t.id)}>Cancel token</button>}</div>
              <div className="now-serving-panel"><span>NOW SERVING</span><strong>{t.nowServing ?? "—"}</strong><small>Live queue number</small></div>
            </article>; })}
          </div></>
        )}
      </section>
    </div>
  );
}
