import { useEffect, useState } from "react";
import { io } from "socket.io-client";

const API = "http://localhost:5000/api/staff";
export default function Staff() {
  const [queue, setQueue] = useState(null);
  const [message, setMessage] = useState("");
  const headers = { Authorization: `Bearer ${localStorage.getItem("token")}` };

  async function load() {
    const res = await fetch(`${API}/queue`, { headers });
    if (res.ok) setQueue(await res.json());
  }
  useEffect(() => {
    load();
    const socket = io("http://localhost:5000", { auth: { token: localStorage.getItem("token") } });
    socket.on("queue-updated", load);
    return () => socket.disconnect();
  }, []);

  async function act(action, id) {
    const res = await fetch(`${API}/${action}${id ? `/${id}` : ""}`, { method: "POST", headers });
    const data = await res.json();
    setMessage(data.message);
    load();
  }
  if (!queue) return <p>Loading queue…</p>;
  const current = queue.current;

  return <div className="staff-dashboard">
    <h3>{queue.service} Queue</h3>
    <section className="staff-current">
      <h4>Current customer</h4>
      <p>{current ? `Token ${current.number} · ${current.customer.name}` : "Nobody is being served"}</p>
      {current && <p>Status: {current.serviceStarted ? "Service in progress" : "Called · waiting to start"}</p>}
      <div className="staff-actions">
        <button onClick={() => act("next")} disabled={Boolean(current)}>Call Next</button>
        {current && !current.serviceStarted && <button onClick={() => act("start")}>Start service</button>}
        {current?.serviceStarted && <button onClick={() => act("complete")}>Complete service</button>}
        {current && <button onClick={() => act("skip")}>Mark no-show / Skip</button>}
      </div>
      {message && <p role="status">{message}</p>}
    </section>
    <h4>Waiting ({queue.waiting.length})</h4>
    <ul>{queue.waiting.map((t) => <li key={t._id}>Token {t.number}: {t.customer.name}</li>)}</ul>
    <section className="staff-skipped">
      <h4>Skipped tokens ({queue.skipped.length})</h4>
      {queue.skipped.length ? <ul>{queue.skipped.map((t) => <li key={t._id}>Token {t.number}: {t.customer.name} <button onClick={() => act("recall", t._id)}>Recall</button></li>)}</ul> : <p>No skipped tokens.</p>}
    </section>
  </div>;
}
