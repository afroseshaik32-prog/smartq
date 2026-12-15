import { useEffect, useState } from "react";

const API = "http://localhost:5000/api/customer";

export default function Customer() {
  const [orgs, setOrgs] = useState([]);
  const [services, setServices] = useState([]);
  const [serviceId, setServiceId] = useState("");
  const [message, setMessage] = useState("");

  const headers = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${localStorage.getItem("token")}`,
  };

  async function get(path) {
    const res = await fetch(API + path, { headers });
    return res.ok ? res.json() : [];
  }
  useEffect(() => { get("/organizations").then(setOrgs); }, []);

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
    </div>
  );
}