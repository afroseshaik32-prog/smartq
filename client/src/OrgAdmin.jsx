import { useEffect, useState } from "react";
import QrCode from "./QrCode";
import { SERVER_ORIGIN } from "./config";

const API = `${SERVER_ORIGIN}/api/orgadmin`;
const emptyService = { name: "", avgMinutes: "", branchId: "", departmentId: "", bookingMode: "live-queue", availableDays: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"], openingTime: "09:00", closingTime: "17:00", slotMinutes: 30 };
const emptyStaff = { name: "", phone: "", password: "", serviceId: "" };
const reportIcons = {
  ticket: "M4 5h16v4a3 3 0 0 0 0 6v4H4v-4a3 3 0 0 0 0-6z M12 8v2 M12 14v2",
  calendar: "M7 2v4 M17 2v4 M3 9h18 M5 4h14a2 2 0 0 1 2 2v14H3V6a2 2 0 0 1 2-2z",
  check: "M5 12l4 4L19 6",
  cancel: "M6 6l12 12 M18 6 6 18",
  skip: "M5 5v14l11-7z M19 5v14",
  alert: "M12 9v4 M12 17h.01 M10.3 3.9 1.8 18.1A2 2 0 0 0 3.5 21h17a2 2 0 0 0 1.7-2.9L13.7 3.9a2 2 0 0 0-3.4 0z",
  clock: "M12 8v4l3 2 M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z",
};

function ReportIcon({ name }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={reportIcons[name]}/></svg>;
}

export default function OrgAdmin() {
  const [branches, setBranches] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [services, setServices] = useState([]);
  const [staff, setStaff] = useState([]);
  const [branchForm, setBranchForm] = useState({ name: "", address: "" });
  const [departmentForm, setDepartmentForm] = useState({ name: "", branchId: "" });
  const [serviceForm, setServiceForm] = useState(emptyService);
  const [staffForm, setStaffForm] = useState(emptyStaff);
  const [editing, setEditing] = useState(null);
  const [message, setMessage] = useState("");
  const [reportEnd, setReportEnd] = useState(new Date().toLocaleDateString("en-CA"));
  const [reportStart, setReportStart] = useState(() => { const date = new Date(); date.setDate(date.getDate() - 29); return date.toLocaleDateString("en-CA"); });
  const [report, setReport] = useState(null);
  const [managementLoading, setManagementLoading] = useState(true);
  const [reportLoading, setReportLoading] = useState(true);
  const headers = { "Content-Type": "application/json", Authorization: `Bearer ${localStorage.getItem("token")}` };

  async function request(path, method = "GET", body) {
    const res = await fetch(`${API}/${path}`, { method, headers, ...(body ? { body: JSON.stringify(body) } : {}) });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || "Request failed");
    return data;
  }
  async function load() {
    setManagementLoading(true);
    try {
      const b = await request("branches");
      const [d, s, m] = await Promise.all([request("departments"), request("services"), request("staff")]);
      setBranches(b); setDepartments(d); setServices(s); setStaff(m);
      if (!serviceForm.branchId && b[0]) setServiceForm((form) => ({ ...form, branchId: b[0]._id }));
      if (!departmentForm.branchId && b[0]) setDepartmentForm((form) => ({ ...form, branchId: b[0]._id }));
    } catch (err) { setMessage(err.message); }
    finally { setManagementLoading(false); }
  }
  async function loadReport(e) {
    e?.preventDefault();
    setReportLoading(true);
    try { const result = await request(`reports?startDate=${reportStart}&endDate=${reportEnd}`); setReport(result); setMessage(""); }
    catch (err) { setReport(null); setMessage(err.message); }
    finally { setReportLoading(false); }
  }
  useEffect(() => { load(); }, []);
  useEffect(() => { loadReport(); }, []);

  async function save(path, method, body, reset) {
    try { const data = await request(path, method, body); setMessage(data.message || "Saved"); reset(); await load(); }
    catch (err) { setMessage(err.message); }
  }
  async function remove(path) {
    if (!window.confirm("Delete this item?")) return;
    try { const data = await request(path, "DELETE"); setMessage(data.message); await load(); }
    catch (err) { setMessage(err.message); }
  }
  function editService(s) {
    setEditing({ type: "service", id: s._id });
    setServiceForm({ ...emptyService, ...s, branchId: s.branch?._id || s.branch, departmentId: s.department?._id || s.department });
  }
  function editStaff(s) {
    setEditing({ type: "staff", id: s._id });
    setStaffForm({ name: s.name, phone: s.phone, password: "", serviceId: s.service?._id || "" });
  }

  const branchDepartments = departments.filter((d) => (d.branch?._id || d.branch) === serviceForm.branchId);
  const reportTable = (title, rows) => <section className="report-breakdown"><h3>{title}</h3>{rows.length ? <div className="report-table-wrap"><table><thead><tr><th>Name</th><th>Tokens</th><th>Appointments</th><th>Completed</th><th>Cancelled</th><th>Skipped</th><th>No-shows</th><th>Avg. service (min)</th></tr></thead><tbody>{rows.map((row) => <tr key={row.key}><td>{row.name}</td><td>{row.tokens}</td><td>{row.appointments}</td><td><span className="report-value value-success">{row.completed}</span></td><td><span className="report-value value-danger">{row.cancelled}</span></td><td><span className="report-value value-warning">{row.skipped}</span></td><td><span className="report-value value-rose">{row.noShows}</span></td><td>{row.averageServiceMinutes ?? "—"}</td></tr>)}</tbody></table></div> : <p>No records in this date range.</p>}</section>;
  return <div className="org-admin-manager">
    <h2 id="org-overview">Organization setup</h2>
    <section id="org-reports" className="org-reports"><div className="report-heading"><div><span className="admin-kicker">PERFORMANCE</span><h3>Reports &amp; analytics</h3><p>Review real queue and appointment activity for your organization.</p></div></div><form className="report-filter" onSubmit={loadReport}><label>From <input type="date" value={reportStart} onChange={(e) => setReportStart(e.target.value)}/></label><span className="date-separator">to</span><label>To <input type="date" value={reportEnd} onChange={(e) => setReportEnd(e.target.value)}/></label><button type="submit">Apply date range</button></form>{reportLoading ? <div className="data-loading" role="status"><span className="loading-indicator"/>Loading report data…</div> : report && <><p className="report-period">Showing {report.startDate} through {report.endDate}</p><div className="report-stat-grid">{[{ label: "Tokens", value: report.totals.tokens, icon: "ticket", tone: "indigo" }, { label: "Appointments", value: report.totals.appointments, icon: "calendar", tone: "blue" }, { label: "Completed", value: report.totals.completed, icon: "check", tone: "green" }, { label: "Cancelled", value: report.totals.cancelled, icon: "cancel", tone: "red" }, { label: "Skipped", value: report.totals.skipped, icon: "skip", tone: "amber" }, { label: "No-shows", value: report.totals.noShows, icon: "alert", tone: "rose" }, { label: "Avg. service", value: report.totals.averageServiceMinutes == null ? "—" : `${report.totals.averageServiceMinutes}m`, icon: "clock", tone: "indigo" }].map((stat) => <article className={`report-stat tone-${stat.tone}`} key={stat.label}><span className="stat-symbol"><ReportIcon name={stat.icon}/></span><div><span>{stat.label}</span><strong>{stat.value}</strong></div></article>)}</div><section className="report-chart-card"><div><h3>Service activity</h3><p>Token and appointment volume by service in this date range.</p></div>{report.byService.length ? <div className="service-chart">{report.byService.map((row) => { const count = row.tokens + row.appointments; const max = Math.max(...report.byService.map((item) => item.tokens + item.appointments), 1); return <div className="service-chart-row" key={row.key}><div className="chart-label"><span>{row.name}</span><b>{count}</b></div><div className="chart-track"><i style={{ width: `${(count / max) * 100}%` }}/></div></div>; })}</div> : <p>No service activity in this date range.</p>}</section><div className="report-breakdowns">{reportTable("Per service", report.byService)}{reportTable("Per staff member", report.byStaff)}</div><p className="report-footnote">Average service time uses completed visits with recorded start and completion timestamps.</p></>}</section>
    <section id="org-branches"><h3>Branches</h3><form onSubmit={(e) => { e.preventDefault(); save(editing?.type === "branch" ? `branches/${editing.id}` : "branches", editing?.type === "branch" ? "PUT" : "POST", branchForm, () => { setBranchForm({ name: "", address: "" }); setEditing(null); }); }}>
      <input placeholder="Branch name" value={branchForm.name} onChange={(e) => setBranchForm({ ...branchForm, name: e.target.value })} required/><input placeholder="Address (optional)" value={branchForm.address} onChange={(e) => setBranchForm({ ...branchForm, address: e.target.value })}/><button>{editing?.type === "branch" ? "Save branch" : "Add branch"}</button>
    </form><div className="management-table-wrap"><table className="management-table"><thead><tr><th>Branch</th><th>Address</th><th>Actions</th></tr></thead><tbody>{branches.map((b) => <tr key={b._id}><td><strong>{b.name}</strong></td><td>{b.address || "—"}</td><td className="table-actions"><button className="action-secondary" onClick={() => { setEditing({ type: "branch", id: b._id }); setBranchForm({ name: b.name, address: b.address || "" }); }}>Edit</button><button className="action-delete" onClick={() => remove(`branches/${b._id}`)}>Delete</button></td></tr>)}</tbody></table>{managementLoading ? <div className="data-loading"><span className="loading-indicator"/>Loading branches…</div> : branches.length === 0 && <div className="staff-empty">No branches added yet.</div>}</div></section>

    <section id="org-departments"><h3>Departments</h3><form onSubmit={(e) => { e.preventDefault(); save(editing?.type === "department" ? `departments/${editing.id}` : "departments", editing?.type === "department" ? "PUT" : "POST", departmentForm, () => { setDepartmentForm({ name: "", branchId: branches[0]?._id || "" }); setEditing(null); }); }}>
      <input placeholder="Department name" value={departmentForm.name} onChange={(e) => setDepartmentForm({ ...departmentForm, name: e.target.value })} required/><select value={departmentForm.branchId} onChange={(e) => setDepartmentForm({ ...departmentForm, branchId: e.target.value })} required><option value="">Choose branch</option>{branches.map((b) => <option key={b._id} value={b._id}>{b.name}</option>)}</select><button>{editing?.type === "department" ? "Save department" : "Add department"}</button>
    </form><div className="management-table-wrap"><table className="management-table"><thead><tr><th>Department</th><th>Branch</th><th>Actions</th></tr></thead><tbody>{departments.map((d) => <tr key={d._id}><td><strong>{d.name}</strong></td><td>{d.branch?.name || "—"}</td><td className="table-actions"><button className="action-secondary" onClick={() => { setEditing({ type: "department", id: d._id }); setDepartmentForm({ name: d.name, branchId: d.branch?._id || "" }); }}>Edit</button><button className="action-delete" onClick={() => remove(`departments/${d._id}`)}>Delete</button></td></tr>)}</tbody></table>{managementLoading ? <div className="data-loading"><span className="loading-indicator"/>Loading departments…</div> : departments.length === 0 && <div className="staff-empty">No departments added yet.</div>}</div></section>

    <section id="org-services"><h3>Services</h3><form onSubmit={(e) => { e.preventDefault(); save(editing?.type === "service" ? `services/${editing.id}` : "services", editing?.type === "service" ? "PUT" : "POST", serviceForm, () => { setServiceForm({ ...emptyService, branchId: branches[0]?._id || "" }); setEditing(null); }); }}>
      <input placeholder="Service name" value={serviceForm.name} onChange={(e) => setServiceForm({ ...serviceForm, name: e.target.value })} required/><input type="number" min="1" placeholder="Minutes per person" value={serviceForm.avgMinutes} onChange={(e) => setServiceForm({ ...serviceForm, avgMinutes: e.target.value })}/><select value={serviceForm.bookingMode} onChange={(e) => setServiceForm({ ...serviceForm, bookingMode: e.target.value })}><option value="live-queue">Live Queue</option><option value="time-slot">Time-Slot Appointment</option></select><select value={serviceForm.branchId} onChange={(e) => setServiceForm({ ...serviceForm, branchId: e.target.value, departmentId: "" })} required><option value="">Choose branch</option>{branches.map((b) => <option key={b._id} value={b._id}>{b.name}</option>)}</select><select value={serviceForm.departmentId} onChange={(e) => setServiceForm({ ...serviceForm, departmentId: e.target.value })} required><option value="">Choose department</option>{branchDepartments.map((d) => <option key={d._id} value={d._id}>{d.name}</option>)}</select>{serviceForm.bookingMode === "time-slot" && <><label>Available days { ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"].map((day) => <span key={day}><input type="checkbox" checked={serviceForm.availableDays.includes(day)} onChange={(e) => setServiceForm({ ...serviceForm, availableDays: e.target.checked ? [...serviceForm.availableDays, day] : serviceForm.availableDays.filter((d) => d !== day) })}/>{day}</span>)}</label><label>Opens <input type="time" value={serviceForm.openingTime} onChange={(e) => setServiceForm({ ...serviceForm, openingTime: e.target.value })}/></label><label>Closes <input type="time" value={serviceForm.closingTime} onChange={(e) => setServiceForm({ ...serviceForm, closingTime: e.target.value })}/></label><label>Slot length (minutes) <input type="number" min="5" value={serviceForm.slotMinutes} onChange={(e) => setServiceForm({ ...serviceForm, slotMinutes: e.target.value })}/></label></>}<button>{editing?.type === "service" ? "Save service" : "Add service"}</button><button type="button" onClick={() => { setServiceForm({ ...emptyService, branchId: branches[0]?._id || "" }); setEditing(null); }}>Clear</button>
    </form><div className="management-table-wrap"><table className="management-table"><thead><tr><th>Service</th><th>Location</th><th>Booking mode</th><th>Actions</th></tr></thead><tbody>{services.map((s) => <tr key={s._id}><td><strong>{s.name}</strong><small>{s.avgMinutes} min average service</small></td><td>{s.branch?.name} / {s.department?.name}</td><td><span className={`queue-badge ${s.bookingMode === "time-slot" ? "badge-booked" : "badge-waiting"}`}>{s.bookingMode === "time-slot" ? "Time-slot" : "Live queue"}</span></td><td className="table-actions"><button className="action-secondary" onClick={() => editService(s)}>Edit</button><button className="action-delete" onClick={() => remove(`services/${s._id}`)}>Delete</button><details><summary>Venue QR</summary><QrCode value={`${window.location.origin}/?service=${s._id}`} label={`Venue booking QR for ${s.name}`}/></details></td></tr>)}</tbody></table>{managementLoading ? <div className="data-loading"><span className="loading-indicator"/>Loading services…</div> : services.length === 0 && <div className="staff-empty">No services added yet.</div>}</div></section>

    <section id="org-staff"><h3>Staff</h3><form onSubmit={(e) => { e.preventDefault(); save(editing?.type === "staff" ? `staff/${editing.id}` : "staff", editing?.type === "staff" ? "PUT" : "POST", staffForm, () => { setStaffForm(emptyStaff); setEditing(null); }); }}>
      <input placeholder="Staff name" value={staffForm.name} onChange={(e) => setStaffForm({ ...staffForm, name: e.target.value })} required/><input placeholder="Staff phone" value={staffForm.phone} onChange={(e) => setStaffForm({ ...staffForm, phone: e.target.value })} required/><input type="password" placeholder={editing?.type === "staff" ? "New password (optional)" : "Password"} value={staffForm.password} onChange={(e) => setStaffForm({ ...staffForm, password: e.target.value })} required={editing?.type !== "staff"}/><select value={staffForm.serviceId} onChange={(e) => setStaffForm({ ...staffForm, serviceId: e.target.value })} required><option value="">Choose service</option>{services.map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}</select><button>{editing?.type === "staff" ? "Save staff" : "Add staff"}</button><button type="button" onClick={() => { setStaffForm(emptyStaff); setEditing(null); }}>Clear</button>
    </form><div className="management-table-wrap"><table className="management-table"><thead><tr><th>Staff member</th><th>Assigned service</th><th>Actions</th></tr></thead><tbody>{staff.map((m) => <tr key={m._id}><td><strong>{m.name}</strong><small>{m.phone}</small></td><td>{m.service?.name || "Unassigned"}</td><td className="table-actions"><button className="action-secondary" onClick={() => editStaff(m)}>Edit</button><button className="action-delete" onClick={() => remove(`staff/${m._id}`)}>Delete</button></td></tr>)}</tbody></table>{managementLoading ? <div className="data-loading"><span className="loading-indicator"/>Loading staff…</div> : staff.length === 0 && <div className="staff-empty">No staff added yet.</div>}</div></section>
    {message && <p role="status">{message}</p>}
  </div>;
}
