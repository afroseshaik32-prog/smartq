import { useEffect, useRef, useState } from "react";
import { io } from "socket.io-client";
import "./Customer.css";
const API = "http://localhost:5000/api/customer";

export default function Customer() {
  const [orgs, setOrgs] = useState([]);
  const [services, setServices] = useState([]);
  const [serviceId, setServiceId] = useState("");
  const [tokens, setTokens] = useState([]);
  const [message, setMessage] = useState("");
  const [tokensLoading, setTokensLoading] = useState(true);
  const [nearTurnMessage, setNearTurnMessage] = useState("");
  const socketRef = useRef(null);

  const headers = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${localStorage.getItem("token")}`,
  };

  async function get(path) {
    const res = await fetch(API + path, { headers });
    return res.ok ? res.json() : [];
  }

  async function loadTokens() {
    setTokens(await get("/tokens"));
    setTokensLoading(false);
  }

  useEffect(() => {
    get("/organizations").then(setOrgs);
    loadTokens();
    const socket = io("http://localhost:5000", { auth: { token: localStorage.getItem("token") } });
    socketRef.current = socket;
    socket.on("connect", () => socket.emit("subscribe-services", tokens.map((token) => token.serviceId).filter(Boolean)));
    socket.on("queue-updated", loadTokens);
    return () => { socket.disconnect(); socketRef.current = null; };
  }, []);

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
    setServiceId("");
    setMessage("");
    setServices(e.target.value ? await get(`/organizations/${e.target.value}/services`) : []);
  }

  async function book() {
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
      <section className="customer-summary" aria-label="Token summary">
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

      <section className="booking-section">
        <div className="section-heading">
          <span className="section-kicker">GET STARTED</span>
          <h3>Book a token</h3>
          <p>Choose an organization and service to join the queue.</p>
        </div>
        <div className="booking-controls">
          <label className="customer-field"><span>Organization</span><select onChange={chooseOrg} defaultValue=""><option value="">Select organization</option>{orgs.map((o) => <option key={o._id} value={o._id}>{o.name}</option>)}</select></label>
          <label className="customer-field"><span>Service</span><select value={serviceId} onChange={(e) => setServiceId(e.target.value)}><option value="">Select service</option>{services.map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}</select></label>
          <button className="book-token-btn" onClick={book} disabled={!serviceId}>Book token <span aria-hidden="true">→</span></button>
        </div>
        {message && <p className="booking-message" role="status">{message}</p>}
      </section>

      <section className="tokens-section">
        <div className="tokens-heading">
          <div><span className="section-kicker">LIVE UPDATES</span><h3>My tokens</h3><p>Track your appointments and queue status.</p></div>
          <span className="token-count">{tokensLoading ? "Loading" : `${tokens.length} ${tokens.length === 1 ? "token" : "tokens"}`}</span>
        </div>

        {tokensLoading ? <div className="tokens-loading"><span className="loading-indicator"/><div><strong>Loading your tokens</strong><p>Getting your latest queue updates…</p></div></div> : tokens.length === 0 ? (
          <div className="empty-tokens"><span className="empty-icon">✦</span><h4>No appointments yet</h4><p>Your booked tokens will appear here. Start by choosing a service above.</p></div>
        ) : (
          <>{nearTurnMessage && <p className="booking-message" role="status">{nearTurnMessage}</p>}<div className="token-list">
            {tokens.map((t) => <article className="token-card" key={t.id}>
              <div className="token-number"><span>YOUR TOKEN</span><strong>#{t.number}</strong></div>
              <div className="token-details"><h4>{t.service}</h4><p className="token-organization"><span aria-hidden="true">⌖</span> {t.organization}</p><p className="token-description">Now Serving: {t.nowServing ?? "—"}</p><p className="token-description">{statusText(t)}</p></div>
              <div className="token-actions"><span className={`token-status status-${t.status}`}>{t.status === "serving" ? (t.serviceStarted ? "In service" : "Called") : t.status === "done" ? "Completed" : t.status === "skipped" ? "No-show" : t.status}</span>{t.status === "waiting" && <button className="cancel-token-btn" onClick={() => cancel(t.id)}>Cancel token</button>}</div>
            </article>)}
          </div></>
        )}
      </section>
    </div>
  );
}
