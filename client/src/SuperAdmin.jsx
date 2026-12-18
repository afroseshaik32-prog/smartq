import { useEffect, useState } from "react";
import { SERVER_ORIGIN } from "./config";

const API = `${SERVER_ORIGIN}/api/admin/organizations`;
const empty = { name: "", type: "hospital", address: "", adminName: "", adminPhone: "", adminPassword: "" };
const platformIcons = {
  building: "M3 21h18 M5 21V7l7-4 7 4v14 M9 9h.01 M15 9h.01 M9 13h.01 M15 13h.01 M10 21v-4h4v4",
  people: "M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2 M10 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M20 21v-2a4 4 0 0 0-3-3.87 M16 3.13a4 4 0 0 1 0 7.75",
  service: "M4 4h7v7H4z M13 4h7v7h-7z M4 13h7v7H4z M13 13h7v7h-7z",
  ticket: "M4 5h16v4a3 3 0 0 0 0 6v4H4v-4a3 3 0 0 0 0-6z M12 8v2 M12 14v2",
};

function PlatformIcon({ name }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={platformIcons[name]}/></svg>;
}

export default function SuperAdmin() {
  const [form, setForm] = useState(empty);
  const [orgs, setOrgs] = useState([]);
  const [message, setMessage] = useState("");
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);

  const headers = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${localStorage.getItem("token")}`,
  };
  const change = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  async function load() {
    setLoading(true);
    try {
      const [res, summaryRes] = await Promise.all([fetch(API, { headers }), fetch(`${SERVER_ORIGIN}/api/admin/summary`, { headers })]);
      if (res.ok) setOrgs(await res.json());
      if (summaryRes.ok) setSummary(await summaryRes.json());
    } catch { setMessage("Could not load platform data. Check the server connection and retry."); }
    finally { setLoading(false); }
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

  const organizationStatuses = {
    approved: orgs.filter((org) => (org.status || "approved") === "approved").length,
    pending: orgs.filter((org) => org.status === "pending").length,
    rejected: orgs.filter((org) => org.status === "rejected").length,
    suspended: orgs.filter((org) => org.status === "suspended").length,
  };

  return (
    <div className="super-admin-dashboard">
      {loading && <div className="data-loading platform-loading" role="status"><span className="loading-indicator"/>Loading platform data…</div>}
      {summary && <><section id="platform-overview" className="platform-summary"><div><span className="admin-kicker">PLATFORM OVERVIEW</span><h3>Activity summary</h3><p>Organization and customer activity across SmartQ.</p></div><div className="platform-stat-grid">{[{ label: "Organizations", value: summary.organizations, icon: "building" }, { label: "Customers & staff", value: summary.users, icon: "people" }, { label: "Services", value: summary.services, icon: "service" }, { label: "Tokens", value: summary.tokens, icon: "ticket" }].map((stat) => <article className="platform-stat" key={stat.label}><span className="platform-stat-icon"><PlatformIcon name={stat.icon}/></span><span>{stat.label}</span><strong>{stat.value}</strong></article>)}</div></section><section className="organization-status-summary">{["approved", "pending", "rejected", "suspended"].map((status) => <article key={status}><span className={`status-badge status-${status}`}>{status}</span><strong>{organizationStatuses[status]}</strong></article>)}</section></>}
      <form id="platform-register" className="super-admin-create" onSubmit={submit}>
        <div className="form-heading"><span className="admin-kicker">PLATFORM SETUP</span><h3>Add organization</h3><p>Create an organization and its initial administrator.</p></div>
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

      <section id="platform-organizations" className="organization-management"><div className="staff-section-heading"><div><span className="admin-kicker">DIRECTORY</span><h3>Organizations</h3><p>Review registrations and manage platform access.</p></div><span className="queue-count">{loading ? "—" : orgs.length} total</span></div>
      <div className="management-table-wrap"><table className="management-table"><thead><tr><th>Organization</th><th>Type</th><th>Address</th><th>Status</th><th>Actions</th></tr></thead><tbody>
        {orgs.map((o) => { const status = o.status || "approved"; return (
          <tr key={o._id}><td><strong>{o.name}</strong></td><td>{o.type}</td><td>{o.address}</td><td><span className={`status-badge status-${status}`}>{status}</span></td><td className="table-actions">{status !== "approved" && <button className="action-approve" onClick={() => setStatus(o._id, "approved")}>Approve</button>}{status === "pending" && <button className="action-reject" onClick={() => setStatus(o._id, "rejected")}>Reject</button>}{status === "approved" && <button className="action-suspend" onClick={() => setStatus(o._id, "suspended")}>Suspend</button>}</td></tr>
        ); })}
      </tbody></table></div>{!loading && orgs.length === 0 && <div className="staff-empty">No organizations have registered yet.</div>}</section>
    </div>
  );
}
