import { useEffect, useState } from "react";

const API = "http://localhost:5000/api/orgadmin/services";

export default function OrgAdmin() {
  const [form, setForm] = useState({ name: "", avgMinutes: "" });
  const [services, setServices] = useState([]);
  const [message, setMessage] = useState("");

  const headers = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${localStorage.getItem("token")}`,
  };
  const change = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  async function load() {
    const res = await fetch(API, { headers });
    if (res.ok) setServices(await res.json());
  }
  useEffect(() => { load(); }, []);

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
    </div>
  );
}