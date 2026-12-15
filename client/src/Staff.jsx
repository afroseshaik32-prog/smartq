import { useEffect, useState } from "react";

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
    // refresh the queue every 5 seconds
    const timer = setInterval(load, 5000);
    return () => clearInterval(timer);
  }, []);

  async function callNext() {
    const res = await fetch(`${API}/next`, { method: "POST", headers });
    const data = await res.json();
    setMessage(data.message);
    load();
  }
    async function skip() {
    const res = await fetch(`${API}/skip`, { method: "POST", headers });
    const data = await res.json();
    setMessage(data.message);
    load();
  }

  if (!queue) return <p>Loading...</p>;

  return (
    <div>
      <h3>{queue.service} Queue</h3>
      <p>
        Now serving:{" "}
        {queue.current ? `Token ${queue.current.number} (${queue.current.customer.name})` : "Nobody"}
      </p>
      <button onClick={callNext}>Call Next</button>
      {queue.current && <button onClick={skip}>Skip (not present)</button>}
      <button onClick={load}>Refresh</button>
      <p>{message}</p>

      <h3>Waiting ({queue.waiting.length})</h3>
      <ul>
        {queue.waiting.map((t) => (
          <li key={t._id}>Token {t.number}: {t.customer.name}</li>
        ))}
      </ul>
    </div>
  );
}