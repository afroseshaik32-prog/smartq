import "./App.css";
import { useEffect, useState } from "react";
import SuperAdmin from "./SuperAdmin";
import OrgAdmin from "./OrgAdmin";
import Customer from "./Customer";
import Staff from "./Staff";

const API = "http://localhost:5000/api/auth";
const categories = [
  { icon: "✚", title: "Hospitals", type: "hospital", desc: "Hospitals and medical centres.", tone: "blue" },
  { icon: "♡", title: "Clinics", type: "clinic", desc: "Local doctors and specialist clinics.", tone: "violet" },
  { icon: "✧", title: "Dental care", type: "dental", desc: "Dental clinics and oral care.", tone: "cyan" },
  { icon: "⌬", title: "Laboratories", type: "laboratory", desc: "Diagnostic tests and scans.", tone: "peach" },
  { icon: "▤", title: "Banks", type: "bank", desc: "Banking and financial services.", tone: "mint" },
  { icon: "▦", title: "Government", type: "government", desc: "Public offices and citizen services.", tone: "blue" },
  { icon: "✂", title: "Salons", type: "salon", desc: "Beauty, grooming and wellness.", tone: "violet" },
  { icon: "⌂", title: "Corporate offices", type: "corporate", desc: "Business and customer support desks.", tone: "cyan" },
  { icon: "⚙", title: "Automobile", type: "automobile", desc: "Vehicle service and maintenance.", tone: "peach" },
  { icon: "＋", title: "Other services", type: "other", desc: "More places to get things done.", tone: "mint" },
];
const PUBLIC_API = "http://localhost:5000/api/public";

export default function App() {
  const [isLogin, setIsLogin] = useState(true);
  const [organizationSignup, setOrganizationSignup] = useState(false);
  const [orgForm, setOrgForm] = useState({ name: "", type: "hospital", address: "", adminName: "", adminPhone: "", adminPassword: "" });
  const [form, setForm] = useState({ name: "", phone: "", password: "" });
  const [message, setMessage] = useState("");
  const [user, setUser] = useState(() => {
    try { return JSON.parse(localStorage.getItem("user")); } catch { return null; }
  });
  const [authOpen, setAuthOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [organizations, setOrganizations] = useState([]);
  const [selectedIndustry, setSelectedIndustry] = useState("all");
  const [expandedOrg, setExpandedOrg] = useState("");
  const [orgServices, setOrgServices] = useState({});
  const [directoryLoading, setDirectoryLoading] = useState(true);
  const [directoryError, setDirectoryError] = useState("");

  useEffect(() => {
    fetch(`${PUBLIC_API}/organizations`)
      .then(async (res) => { if (!res.ok) throw new Error("Could not load organizations"); return res.json(); })
      .then(setOrganizations)
      .catch(() => setDirectoryError("The organization directory is temporarily unavailable. Start the SmartQ server to see live listings."))
      .finally(() => setDirectoryLoading(false));
  }, []);

  async function toggleOrganization(org) {
    if (expandedOrg === org._id) { setExpandedOrg(""); return; }
    setExpandedOrg(org._id);
    if (!orgServices[org._id]) {
      try {
        const res = await fetch(`${PUBLIC_API}/organizations/${org._id}/services`);
        if (!res.ok) throw new Error("Unable to load services");
        const data = await res.json();
        setOrgServices((current) => ({ ...current, [org._id]: data }));
      } catch {
        setOrgServices((current) => ({ ...current, [org._id]: [] }));
      }
    }
  }

  const visibleOrganizations = organizations.filter((org) => selectedIndustry === "all" || org.type === selectedIndustry || (selectedIndustry === "government" && org.type === "office"));

  useEffect(() => { document.body.classList.toggle("app-authenticated", !!user); return () => document.body.classList.remove("app-authenticated"); }, [user]);
  const change = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  async function submit(e) {
    e.preventDefault(); setBusy(true); setMessage("");
    try {
      const res = await fetch(`${API}/${organizationSignup ? "organization-register" : isLogin ? "login" : "register"}`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(organizationSignup ? orgForm : form),
      });
      const data = await res.json();
      if (!res.ok) { setMessage(data.message || "Unable to continue. Please try again."); return; }
      if (isLogin) {
        localStorage.setItem("token", data.token); localStorage.setItem("user", JSON.stringify(data));
        setUser(data); setAuthOpen(false); setMessage("");
      } else if (organizationSignup) {
        setMessage(data.message || "Registration submitted for approval."); setOrganizationSignup(false); setIsLogin(true);
      } else {
        setMessage(data.message || "Account created. You can now log in."); setIsLogin(true);
      }
    } catch { setMessage("Could not connect to SmartQ. Please check that the server is running."); }
    finally { setBusy(false); }
  }

  function logout() {
    localStorage.removeItem("token"); localStorage.removeItem("user"); setUser(null); setAuthOpen(false);
  }

  if (user) return <div className="workspace-shell">
    <header className="workspace-top"><a className="brand" href="#top"><span className="brand-mark">S</span>smart<span>Q</span></a><div className="workspace-user"><span className="online-dot"/> {user.name} <span className="role-pill">{user.role}</span><button className="logout-btn" onClick={logout}>Log out ↗</button></div></header>
    <main className="workspace-main"><div className="workspace-heading"><div><span className="eyebrow">YOUR SMARTQ WORKSPACE</span><h1>Welcome back, {user.name?.split(" ")[0]}.</h1><p>Everything you need to manage your visit, in one place.</p></div><span className="today-pill">✦ Your time matters</span></div>
      <section className="workspace-panel">{user.role === "superadmin" && <SuperAdmin />}{user.role === "orgadmin" && <OrgAdmin />}{user.role === "customer" && <Customer />}{user.role === "staff" && <Staff />}</section>
    </main>
  </div>;

  return <div className="site-shell" id="top">
    <nav className="navbar"><a className="brand" href="#top"><span className="brand-mark">S</span>smart<span>Q</span></a><div className="nav-links"><a className="active" href="#top">Home</a><a href="#services">Explore services</a><a href="#how">How it works</a><a href="#why">Why SmartQ</a></div><div className="nav-actions"><button className="login-link" onClick={() => { setOrganizationSignup(true); setAuthOpen(true); setMessage(""); }}>Register your organization</button><button className="login-link" onClick={() => { setOrganizationSignup(false); setIsLogin(true); setAuthOpen(true); }}>Staff / Admin Login</button><button className="nav-cta" onClick={() => { setOrganizationSignup(false); setIsLogin(false); setAuthOpen(true); }}>Book a Token <span>↗</span></button></div></nav>

    <main>
      <section className="hero-section"><div className="hero-glow glow-one"/><div className="hero-glow glow-two"/><div className="hero-copy"><div className="announcement"><span className="announcement-spark">✦</span> A smarter way to wait <span className="announcement-arrow">↗</span></div><h1>Skip the wait.<br/><span>Make time</span> for life.</h1><p className="hero-description">Your day is too important to spend in a queue. Book appointments, get your digital token, and follow your turn — all in one simple place.</p><div className="hero-actions"><button className="primary-btn" onClick={() => { document.getElementById("services")?.scrollIntoView({ behavior: "smooth" }); }}>Book a Token <span>↗</span></button><a className="text-btn" href="#services">Explore services <span>→</span></a></div><div className="hero-proof"><div className="avatar-stack"><i>✦</i><i>Q</i><i>+</i></div><div><strong>Your time, better managed.</strong><small>One simple place for your appointments</small></div></div></div>
        <div className="hero-visual"><div className="visual-orbit orbit-a"/><div className="visual-orbit orbit-b"/><div className="dashboard-card"><div className="mini-top"><div className="mini-brand"><span className="mini-logo">S</span><b>SmartQ</b></div><span className="mini-live"><i/> LIVE QUEUE</span></div><div className="mini-greeting">YOUR VISIT, SIMPLIFIED</div><h3>Good things happen<br/>when you’re on time.</h3><div className="mini-token"><div><small>YOUR DIGITAL TOKEN</small><strong>#024</strong><span className="token-status"><i/> You’re in the queue</span></div><div className="token-qr">▦</div></div><div className="queue-progress"><div className="queue-label"><span>Queue progress</span><b>04 <small>people ahead</small></b></div><div className="progress-track"><i/></div><div className="queue-foot"><span>Estimated wait</span><b>~ 12 min</b></div></div><div className="mini-bottom"><span>✦ Less waiting. More living.</span><span>smartq.app</span></div></div><div className="float-chip chip-top"><span className="chip-icon">✓</span><div><b>Booking confirmed</b><small>Your visit is on track</small></div></div><div className="float-chip chip-bottom"><span className="pulse-icon">◉</span><div><b>Live queue updates</b><small>Know when it’s your turn</small></div></div><div className="visual-spark spark-one">✳</div><div className="visual-spark spark-two">✦</div></div>
      </section>

      <section className="trust-strip"><span>ONE SMARTER WAY TO ACCESS</span><div><b>Healthcare</b><i/> <b>Everyday services</b><i/> <b>Appointments</b><i/> <b>Digital queues</b></div></section>

      <section className="services-section section-wrap" id="services"><div className="section-heading"><div><span className="eyebrow">EXPLORE SMARTQ</span><h2>One place. <span>Many services.</span></h2></div><p>From healthcare visits to everyday errands, make your next visit a little easier.</p></div><div className="service-grid">{categories.map((c, i) => <button className={`service-card ${selectedIndustry === c.type ? "selected" : ""}`} key={c.type} onClick={() => { setSelectedIndustry(selectedIndustry === c.type ? "all" : c.type); setExpandedOrg(""); }}><span className={`service-icon ${c.tone}`}>{c.icon}</span><span className="service-number">{String(i + 1).padStart(2, "0")}</span><h3>{c.title}</h3><p>{c.desc}</p><span className="card-arrow">↗</span></button>)}</div>
        <div className="directory-heading"><div><span className="eyebrow">LIVE DIRECTORY</span><h3>{selectedIndustry === "all" ? "Explore organisations" : `Explore ${categories.find((c) => c.type === selectedIndustry)?.title || "organisations"}`}</h3><p>Browse real organisations and the services they currently offer.</p></div><button className="clear-filter" onClick={() => setSelectedIndustry("all")}>View all industries ↗</button></div>
        {directoryLoading ? <div className="directory-state">Loading organisations…</div> : directoryError ? <div className="directory-state">{directoryError}</div> : visibleOrganizations.length === 0 ? <div className="directory-state">{organizations.length === 0 ? "No organizations are available yet. Please check back soon." : "No organisations in this category yet."}</div> : <div className="organization-grid">{visibleOrganizations.map((org) => <article className="organization-card" key={org._id}><div className="org-card-top"><span className="org-avatar">{categories.find((c) => c.type === org.type)?.icon || "✦"}</span><span className="org-type">{categories.find((c) => c.type === org.type)?.title || (org.type === "office" ? "Government / Office" : "Other services")}</span></div><h4>{org.name}</h4><p className="org-address">⌖ {org.address}</p><button className="org-view-btn" onClick={() => toggleOrganization(org)}>{expandedOrg === org._id ? "Hide services" : "View available services"} <span>↗</span></button>{expandedOrg === org._id && <div className="org-service-list">{orgServices[org._id] ? (orgServices[org._id].length ? orgServices[org._id].map((service) => <div className="org-service-row" key={service._id}><span>{service.name}</span><small>~ {service.avgMinutes || 10} min</small></div>) : <p>No services added yet.</p>) : <p>Loading services…</p>}<button className="org-book-btn" onClick={() => { setIsLogin(true); setAuthOpen(true); }}>Log in to book a token ↗</button></div>}</article>)}</div>}
        <div className="service-note"><span>✦</span> You can explore organisations and their services without signing in. Log in when you are ready to book.</div></section>

      <section className="how-section" id="how"><div className="section-wrap"><div className="center-heading"><span className="eyebrow">SIMPLE BY DESIGN</span><h2>Three steps to a <span>better visit.</span></h2><p>No complicated process. Just a smoother way to get things done.</p></div><div className="steps-grid"><article className="step-card"><span className="step-no">01</span><div className="step-illustration choose-art"><span>⌕</span><i/><i/><i/></div><h3>Choose your service</h3><p>Explore organisations and select the service you need.</p></article><article className="step-card"><span className="step-no">02</span><div className="step-illustration book-art"><span>▣</span><i>✓</i></div><h3>Book your token</h3><p>Get your place in the queue with a digital token.</p></article><article className="step-card"><span className="step-no">03</span><div className="step-illustration track-art"><span>◷</span><i/><i/><i/></div><h3>Track your turn</h3><p>Follow your queue position and estimated waiting time.</p></article></div></div></section>

      <section className="why-section section-wrap" id="why"><div className="why-panel"><div className="why-copy"><span className="eyebrow">THE SMARTQ DIFFERENCE</span><h2>More living.<br/><span>Less waiting.</span></h2><p>We bring appointments and queue updates together, so you can spend less time wondering and more time doing what matters.</p><button className="light-btn" onClick={() => { setIsLogin(false); setAuthOpen(true); }}>Start with SmartQ <span>↗</span></button></div><div className="benefit-list"><div><span>◷</span><section><b>Know your queue position</b><small>Stay informed as your turn gets closer.</small></section><em>01</em></div><div><span>▣</span><section><b>Digital token booking</b><small>Reserve your place without the paper token.</small></section><em>02</em></div><div><span>↗</span><section><b>One simple experience</b><small>Keep your visit details in one place.</small></section><em>03</em></div></div></div></section>
    </main>
    <footer className="footer"><a className="brand" href="#top"><span className="brand-mark">S</span>smart<span>Q</span></a><span>Make every visit a little smarter.</span><span>© 2026 SmartQ</span></footer>

    {authOpen && <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) setAuthOpen(false); }}><section className="auth-modal"><button className="modal-close" onClick={() => setAuthOpen(false)} aria-label="Close">×</button><div className="modal-brand"><span className="brand-mark">S</span></div><span className="eyebrow">WELCOME TO SMARTQ</span><h2>{organizationSignup ? "Register your organization." : isLogin ? "Good to see you again." : "Let’s get you started."}</h2><p>{organizationSignup ? "Submit your organization and administrator details for approval." : isLogin ? "Log in to manage your appointments and tokens." : "Create an account to book and track your visits."}</p><form onSubmit={submit}>{organizationSignup ? <><label>Organization name<input value={orgForm.name} onChange={(e) => setOrgForm({ ...orgForm, name: e.target.value })} required/></label><label>Organization type<select value={orgForm.type} onChange={(e) => setOrgForm({ ...orgForm, type: e.target.value })}>{categories.map((c) => <option key={c.type} value={c.type}>{c.title}</option>)}</select></label><label>Address<input value={orgForm.address} onChange={(e) => setOrgForm({ ...orgForm, address: e.target.value })} required/></label><label>Admin name<input value={orgForm.adminName} onChange={(e) => setOrgForm({ ...orgForm, adminName: e.target.value })} required/></label><label>Admin phone<input value={orgForm.adminPhone} onChange={(e) => setOrgForm({ ...orgForm, adminPhone: e.target.value })} required/></label><label>Admin password<input type="password" value={orgForm.adminPassword} onChange={(e) => setOrgForm({ ...orgForm, adminPassword: e.target.value })} required/></label></> : <>{!isLogin && <label>Your name<input name="name" placeholder="Enter your full name" value={form.name} onChange={change} required/></label>}<label>Phone number<input name="phone" placeholder="Enter your phone number" value={form.phone} onChange={change} required/></label><label>Password<input name="password" type="password" placeholder="Enter your password" value={form.password} onChange={change} required/></label></>}<button className="primary-btn modal-submit" type="submit" disabled={busy}>{busy ? "Please wait…" : organizationSignup ? "Submit for approval" : isLogin ? "Log in to SmartQ ↗" : "Create account ↗"}</button><p className="form-message">{message}</p></form><div className="auth-switch">{organizationSignup ? "Looking for customer access?" : isLogin ? "New to SmartQ?" : "Already have an account?"} <button onClick={() => { setOrganizationSignup(false); setIsLogin(!isLogin); setMessage(""); }}>{organizationSignup ? "Customer account" : isLogin ? "Create account" : "Log in"}</button></div><div className="auth-switch"><button onClick={() => { setOrganizationSignup(!organizationSignup); setIsLogin(false); setMessage(""); }}>Register an organization</button></div><small className="secure-note">⌑ Your account details stay secure.</small></section></div>}
  </div>;
}
