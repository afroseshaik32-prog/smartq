import { useEffect, useState } from "react";

const API = "http://localhost:5000/api/customer";

export default function Customer() {
  const [orgs, setOrgs] = useState([]);
  const [services, setServices] = useState([]);
  const [serviceId, setServiceId] = useState("");
  const [tokens, setTokens] = useState([]);
  const [message, setMessage] = useState("");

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
  }

  useEffect(() => {
    get("/organizations").then(setOrgs);
    loadTokens();
    // refresh my tokens every 5 seconds, so the position updates by itself
    const timer = setInterval(loadTokens, 5000);
    return () => clearInterval(timer);
  }, []);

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
    if (t.status === "waiting")
      return `Waiting. ${t.ahead} ahead, about ${t.waitMinutes} min`;
    if (t.status === "serving") return "It is your turn now!";
    if (t.status === "done") return "Completed";
        if (t.status === "skipped") return "Skipped (you were not present)";
    return "Cancelled";
  }

  return (
    <div>
      <h3>Book a Token</h3>
      <select onChange={chooseOrg}>
        <option value="">Select organization</option>
        {orgs.map((o) => <option key={o._id} value={o._id}>{o.name}</option>)}
      </select>
      <select value={serviceId} onChange={(e) => setServiceId(e.target.value)}>
        <option value="">Select service</option>
        {services.map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}
      </select>
      <button onClick={book} disabled={!serviceId}>Book Token</button>
      <p>{message}</p>

      <h3>My Tokens Today</h3>
      {tokens.length === 0 && <p>No tokens yet</p>}
      <ul>
        {tokens.map((t) => (
          <li key={t.id}>
            <b>Token {t.number}</b>: {t.service} at {t.organization}. {statusText(t)}{" "}
            {t.status === "waiting" && (
              <button onClick={() => cancel(t.id)}>Cancel</button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}