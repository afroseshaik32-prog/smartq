import { useEffect, useState } from "react";

const API = "http://localhost:5000/api/admin/organizations";
const empty = { name: "", type: "hospital", address: "", adminName: "", adminPhone: "", adminPassword: "" };

export default function SuperAdmin() {
  const [form, setForm] = useState(empty);
  const [orgs, setOrgs] = useState([]);
  const [message, setMessage] = useState("");
  const [summary, setSummary] = useState(null);

  const headers = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${localStorage.getItem("token")}`,
  };
  const change = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  async function load() {
    const res = await fetch(API, { headers });
    if (res.ok) setOrgs(await res.json());
    const summaryRes = await fetch("http://localhost:5000/api/admin/summary", { headers });
    if (summaryRes.ok) setSummary(await summaryRes.json());
  }
  useEffect(() => { load(); }, []);

  async function submit(e) {
    e.preventDefault();
    const res = await fetch(API, { method: "POST", headers, body: JSON.stringify(form) });
    const data = await res.json();
    setMessage(data.message);
    if (res.ok) {
      setForm(empty);
      load();
    }
  }

  async function setStatus(id, status) {
    const res = await fetch(`${API}/${id}/status`, { method: "PATCH", headers, body: JSON.stringify({ status }) });
    const data = await res.json();
    setMessage(data.message);
    load();
  }

  return (
    <div>
      {summary && <section className="platform-summary"><h3>Platform activity</h3><p>Organizations: {summary.organizations} (pending {summary.organizationStatuses.pending || 0}) · Users: {summary.users} · Services: {summary.services} · Tokens: {summary.tokens}</p></section>}
      <form onSubmit={submit}>
        <h3>Add Organization</h3>
        <input name="name" placeholder="Organization name" value={form.name} onChange={change} />
        <select name="type" value={form.type} onChange={change}>
          <option value="hospital">Hospital</option>
          <option value="clinic">Clinic</option>
          <option value="dental">Dental clinic</option>
          <option value="laboratory">Laboratory</option>
          <option value="bank">Bank</option>
          <option value="government">Government office</option>
          <option value="salon">Salon</option>
          <option value="corporate">Corporate office</option>
          <option value="automobile">Automobile service</option>
          <option value="other">Other</option>
        </select>
        <input name="address" placeholder="Address" value={form.address} onChange={change} />
        <input name="adminName" placeholder="Admin name" value={form.adminName} onChange={change} />
        <input name="adminPhone" placeholder="Admin phone" value={form.adminPhone} onChange={change} />
        <input name="adminPassword" type="password" placeholder="Admin password" value={form.adminPassword} onChange={change} />
        <button type="submit">Create</button>
        <p>{message}</p>
      </form>

      <h3>Organizations</h3>
      <ul>
        {orgs.map((o) => (
          <li key={o._id}>{o.name} ({o.type}) · {o.status || "approved"}, {o.address}{o.status !== "approved" && <button onClick={() => setStatus(o._id, "approved")}>Approve</button>}{o.status === "pending" && <button onClick={() => setStatus(o._id, "rejected")}>Reject</button>}{o.status === "approved" && <button onClick={() => setStatus(o._id, "suspended")}>Suspend</button>}{(o.status === "suspended" || o.status === "rejected") && <button onClick={() => setStatus(o._id, "approved")}>Approve</button>}</li>
        ))}
      </ul>
    </div>
  );
}
