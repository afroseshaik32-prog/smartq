import { useState } from "react";
import SuperAdmin from "./SuperAdmin";
import OrgAdmin from "./OrgAdmin";
import Customer from "./Customer";
import Staff from "./Staff";
const API = "http://localhost:5000/api/auth";

export default function App() {
  const [isLogin, setIsLogin] = useState(true);
  const [form, setForm] = useState({ name: "", phone: "", password: "" });
  const [message, setMessage] = useState("");
  const [user, setUser] = useState(() => {
    try { return JSON.parse(localStorage.getItem("user")); } catch { return null; }
  });

  const change = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    const res = await fetch(`${API}/${isLogin ? "login" : "register"}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    const data = await res.json();
    if (res.ok && isLogin) {
      localStorage.setItem("token", data.token);
      localStorage.setItem("user", JSON.stringify(data));
      setUser(data);
    }
    setMessage(data.message || "");
  }

  if (user)
    return (
      <div>
        <h2>Welcome, {user.name}</h2>
        <p>Role: {user.role}</p>
        {user.role === "superadmin" && <SuperAdmin />}
        {user.role === "orgadmin" && <OrgAdmin />}
        {user.role === "customer" && <Customer />}
        {user.role === "staff" && <Staff />}
        <button onClick={() => { localStorage.removeItem("token"); localStorage.removeItem("user"); setUser(null); }}>
          Logout
        </button>
      </div>
    );

  return (
    <form onSubmit={submit}>
      <h1>SmartQ</h1>
      <h2>{isLogin ? "Login" : "Register"}</h2>
      {!isLogin && <input name="name" placeholder="Name" onChange={change} />}
      <input name="phone" placeholder="Phone" onChange={change} />
      <input name="password" type="password" placeholder="Password" onChange={change} />
      <button type="submit">{isLogin ? "Login" : "Register"}</button>
      <p>{message}</p>
      <button type="button" onClick={() => { setIsLogin(!isLogin); setMessage(""); }}>
        {isLogin ? "New user? Register" : "Have an account? Login"}
      </button>
    </form>
  );
}