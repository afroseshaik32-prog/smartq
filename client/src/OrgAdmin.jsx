import { useEffect, useState } from "react";

const API = "http://localhost:5000/api/orgadmin/services";
const STAFF_API = "http://localhost:5000/api/orgadmin/staff";
const emptyStaff = { name: "", phone: "", password: "", serviceId: "" };

export default function OrgAdmin() {
  const [form, setForm] = useState({ name: "", avgMinutes: "" });
  const [services, setServices] = useState([]);
  const [message, setMessage] = useState("");
  const [staffForm, setStaffForm] = useState(emptyStaff);
  const [staff, setStaff] = useState([]);
  const [staffMessage, setStaffMessage] = useState("");

  const headers = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${localStorage.getItem("token")}`,
  };
  const change = (e) => setForm({ ...form, [e.target.name]: e.target.value });
  const changeStaff = (e) => setStaffForm({ ...staffForm, [e.target.name]: e.target.value });

  async function load() {
    const res = await fetch(API, { headers });
    if (res.ok) setServices(await res.json());
  }

  async function loadStaff() {
    const res = await fetch(STAFF_API, { headers });
    if (res.ok) setStaff(await res.json());
  }

  useEffect(() => { load(); loadStaff(); }, []);

  async function submit(e) {
    e.preventDefault();
    const res = await fetch(API, { method: "POST", headers, body: JSON.stringify(form) });
    const data = await res.json();
    setMessage(data.message);
    if (res.ok) {
      setForm({ name: "", avgMinutes: "" });
      load();
    }
  }

    async function addStaff(e) {
    e.preventDefault();
    setStaffMessage("Sending...");
    try {
      const res = await fetch(STAFF_API, { method: "POST", headers, body: JSON.stringify(staffForm) });
      const text = await res.text();
      setStaffMessage(res.status + ": " + text.slice(0, 200));
      if (res.ok) {
        setStaffForm(emptyStaff);
        loadStaff();
      }
    } catch (err) {
      setStaffMessage("Error: " + err.message);
    }
  }

  return (
    <div>
      <form onSubmit={submit}>
        <h3>Add Service</h3>
        <input name="name" placeholder="Service name" value={form.name} onChange={change} />
        <input name="avgMinutes" type="number" min="1" placeholder="Minutes per person" value={form.avgMinutes} onChange={change} />
        <button type="submit">Add</button>
        <p>{message}</p>
      </form>

      <h3>Services</h3>
      <ul>
        {services.map((s) => (
          <li key={s._id}>{s.name} ({s.avgMinutes} min)</li>
        ))}
      </ul>

      <form onSubmit={addStaff}>
        <h3>Add Staff</h3>
        <input name="name" placeholder="Staff name" value={staffForm.name} onChange={changeStaff} />
        <input name="phone" placeholder="Staff phone" value={staffForm.phone} onChange={changeStaff} />
        <input name="password" type="password" placeholder="Staff password" value={staffForm.password} onChange={changeStaff} />
        <select name="serviceId" value={staffForm.serviceId} onChange={changeStaff}>
          <option value="">Choose service</option>
          {services.map((s) => (
            <option key={s._id} value={s._id}>{s.name}</option>
          ))}
        </select>
        <button type="submit">Add Staff</button>
        <p>{staffMessage}</p>
      </form>

      <h3>Staff</h3>
      <ul>
        {staff.map((m) => (
          <li key={m._id}>{m.name} ({m.phone}), {m.service?.name}</li>
        ))}
      </ul>
    </div>
  );
}