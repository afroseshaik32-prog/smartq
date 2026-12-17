import { useEffect, useState } from "react";

const API = "http://localhost:5000/api/orgadmin";
const emptyService = { name: "", avgMinutes: "", branchId: "", departmentId: "" };
const emptyStaff = { name: "", phone: "", password: "", serviceId: "" };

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
  const headers = { "Content-Type": "application/json", Authorization: `Bearer ${localStorage.getItem("token")}` };

  async function request(path, method = "GET", body) {
    const res = await fetch(`${API}/${path}`, { method, headers, ...(body ? { body: JSON.stringify(body) } : {}) });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || "Request failed");
    return data;
  }
  async function load() {
    try {
      const b = await request("branches");
      const [d, s, m] = await Promise.all([request("departments"), request("services"), request("staff")]);
      setBranches(b); setDepartments(d); setServices(s); setStaff(m);
      if (!serviceForm.branchId && b[0]) setServiceForm((form) => ({ ...form, branchId: b[0]._id }));
      if (!departmentForm.branchId && b[0]) setDepartmentForm((form) => ({ ...form, branchId: b[0]._id }));
    } catch (err) { setMessage(err.message); }
  }
  useEffect(() => { load(); }, []);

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
    setServiceForm({ name: s.name, avgMinutes: s.avgMinutes, branchId: s.branch?._id || s.branch, departmentId: s.department?._id || s.department });
  }
  function editStaff(s) {
    setEditing({ type: "staff", id: s._id });
    setStaffForm({ name: s.name, phone: s.phone, password: "", serviceId: s.service?._id || "" });
  }

  const branchDepartments = departments.filter((d) => (d.branch?._id || d.branch) === serviceForm.branchId);
  return <div className="org-admin-manager">
    <h2>Organization setup</h2>
    <section><h3>Branches</h3><form onSubmit={(e) => { e.preventDefault(); save(editing?.type === "branch" ? `branches/${editing.id}` : "branches", editing?.type === "branch" ? "PUT" : "POST", branchForm, () => { setBranchForm({ name: "", address: "" }); setEditing(null); }); }}>
      <input placeholder="Branch name" value={branchForm.name} onChange={(e) => setBranchForm({ ...branchForm, name: e.target.value })} required/><input placeholder="Address (optional)" value={branchForm.address} onChange={(e) => setBranchForm({ ...branchForm, address: e.target.value })}/><button>{editing?.type === "branch" ? "Save branch" : "Add branch"}</button>
    </form><ul>{branches.map((b) => <li key={b._id}>{b.name} {b.address && `· ${b.address}`} <button onClick={() => { setEditing({ type: "branch", id: b._id }); setBranchForm({ name: b.name, address: b.address || "" }); }}>Edit</button><button onClick={() => remove(`branches/${b._id}`)}>Delete</button></li>)}</ul></section>

    <section><h3>Departments</h3><form onSubmit={(e) => { e.preventDefault(); save(editing?.type === "department" ? `departments/${editing.id}` : "departments", editing?.type === "department" ? "PUT" : "POST", departmentForm, () => { setDepartmentForm({ name: "", branchId: branches[0]?._id || "" }); setEditing(null); }); }}>
      <input placeholder="Department name" value={departmentForm.name} onChange={(e) => setDepartmentForm({ ...departmentForm, name: e.target.value })} required/><select value={departmentForm.branchId} onChange={(e) => setDepartmentForm({ ...departmentForm, branchId: e.target.value })} required><option value="">Choose branch</option>{branches.map((b) => <option key={b._id} value={b._id}>{b.name}</option>)}</select><button>{editing?.type === "department" ? "Save department" : "Add department"}</button>
    </form><ul>{departments.map((d) => <li key={d._id}>{d.name} · {d.branch?.name}<button onClick={() => { setEditing({ type: "department", id: d._id }); setDepartmentForm({ name: d.name, branchId: d.branch?._id || "" }); }}>Edit</button><button onClick={() => remove(`departments/${d._id}`)}>Delete</button></li>)}</ul></section>

    <section><h3>Services</h3><form onSubmit={(e) => { e.preventDefault(); save(editing?.type === "service" ? `services/${editing.id}` : "services", editing?.type === "service" ? "PUT" : "POST", serviceForm, () => { setServiceForm({ ...emptyService, branchId: branches[0]?._id || "" }); setEditing(null); }); }}>
      <input placeholder="Service name" value={serviceForm.name} onChange={(e) => setServiceForm({ ...serviceForm, name: e.target.value })} required/><input type="number" min="1" placeholder="Minutes per person" value={serviceForm.avgMinutes} onChange={(e) => setServiceForm({ ...serviceForm, avgMinutes: e.target.value })}/><select value={serviceForm.branchId} onChange={(e) => setServiceForm({ ...serviceForm, branchId: e.target.value, departmentId: "" })} required><option value="">Choose branch</option>{branches.map((b) => <option key={b._id} value={b._id}>{b.name}</option>)}</select><select value={serviceForm.departmentId} onChange={(e) => setServiceForm({ ...serviceForm, departmentId: e.target.value })} required><option value="">Choose department</option>{branchDepartments.map((d) => <option key={d._id} value={d._id}>{d.name}</option>)}</select><button>{editing?.type === "service" ? "Save service" : "Add service"}</button><button type="button" onClick={() => { setServiceForm({ ...emptyService, branchId: branches[0]?._id || "" }); setEditing(null); }}>Clear</button>
    </form><ul>{services.map((s) => <li key={s._id}>{s.name} ({s.avgMinutes} min) · {s.branch?.name} / {s.department?.name}<button onClick={() => editService(s)}>Edit</button><button onClick={() => remove(`services/${s._id}`)}>Delete</button></li>)}</ul></section>

    <section><h3>Staff</h3><form onSubmit={(e) => { e.preventDefault(); save(editing?.type === "staff" ? `staff/${editing.id}` : "staff", editing?.type === "staff" ? "PUT" : "POST", staffForm, () => { setStaffForm(emptyStaff); setEditing(null); }); }}>
      <input placeholder="Staff name" value={staffForm.name} onChange={(e) => setStaffForm({ ...staffForm, name: e.target.value })} required/><input placeholder="Staff phone" value={staffForm.phone} onChange={(e) => setStaffForm({ ...staffForm, phone: e.target.value })} required/><input type="password" placeholder={editing?.type === "staff" ? "New password (optional)" : "Password"} value={staffForm.password} onChange={(e) => setStaffForm({ ...staffForm, password: e.target.value })} required={editing?.type !== "staff"}/><select value={staffForm.serviceId} onChange={(e) => setStaffForm({ ...staffForm, serviceId: e.target.value })} required><option value="">Choose service</option>{services.map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}</select><button>{editing?.type === "staff" ? "Save staff" : "Add staff"}</button><button type="button" onClick={() => { setStaffForm(emptyStaff); setEditing(null); }}>Clear</button>
    </form><ul>{staff.map((m) => <li key={m._id}>{m.name} ({m.phone}) · {m.service?.name}<button onClick={() => editStaff(m)}>Edit</button><button onClick={() => remove(`staff/${m._id}`)}>Delete</button></li>)}</ul></section>
    {message && <p role="status">{message}</p>}
  </div>;
}
