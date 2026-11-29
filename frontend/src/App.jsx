import { useEffect, useState } from "react";
import axios from "axios";
import "./App.css";

const API_BASE = "http://localhost:5000/api";

export default function App() {
  const [user, setUser] = useState(() => {
    const saved = localStorage.getItem("cc_user");
    return saved ? JSON.parse(saved) : null;
  });

  const [authMode, setAuthMode] = useState("login");
  const [authForm, setAuthForm] = useState({ name: "", email: "", password: "" });
  const [showPass, setShowPass] = useState(false);

  const [activeTab, setActiveTab] = useState("portal");
  const [items, setItems] = useState([]);
  const [claims, setClaims] = useState([]);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [banner, setBanner] = useState({ text: "", isError: false });

  // Claim verification modal state
  const [claimModalItem, setClaimModalItem] = useState(null);
  const [claimForm, setClaimForm] = useState({ claimant_answer: "", contact_info: "" });

  const [reportForm, setReportForm] = useState({
    item_name: "",
    item_type: "lost",
    location: "",
    date: new Date().toISOString().split("T")[0],
    description: "",
    secret_question: "",
    secret_answer: "",
  });

  const showMessage = (text, isError = false) => {
    setBanner({ text, isError });
  };

  const fetchItems = async (q = search, type = typeFilter) => {
    try {
      const res = await axios.get(`${API_BASE}/items`, { params: { q, type } });
      setItems(res.data);
    } catch (err) {
      const detail = err.response?.data?.error || err.message || "Connection failed";
      showMessage(`Unable to reach backend server (port 5000): ${detail}`, true);
    }
  };

  const fetchClaims = async () => {
    try {
      const res = await axios.get(`${API_BASE}/claims`);
      setClaims(res.data);
    } catch {
      // Ignore if claims are not yet available
    }
  };

  useEffect(() => {
    if (user) {
      fetchItems();
      fetchClaims();
    }
  }, [user]);

  const handleAuthSubmit = async (e) => {
    e.preventDefault();
    setBanner({ text: "", isError: false });
    try {
      const endpoint = authMode === "login" ? "/login" : "/register";
      const res = await axios.post(`${API_BASE}${endpoint}`, authForm);
      setUser(res.data);
      localStorage.setItem("cc_user", JSON.stringify(res.data));
      setAuthForm({ name: "", email: "", password: "" });
      setShowPass(false);
    } catch (err) {
      showMessage(err.response?.data?.error || "Authentication failed.", true);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem("cc_user");
    setUser(null);
    setActiveTab("portal");
  };

  const handleCreateReport = async (e) => {
    e.preventDefault();
    try {
      await axios.post(`${API_BASE}/items`, {
        ...reportForm,
        user_id: user.user_id,
      });
      showMessage("Item report and hidden verification question saved.");
      setReportForm({
        ...reportForm,
        item_name: "",
        location: "",
        description: "",
        secret_question: "",
        secret_answer: "",
      });
      fetchItems();
    } catch (err) {
      showMessage(err.response?.data?.error || "Could not submit report.", true);
    }
  };

  const openClaimModal = (item) => {
    setClaimModalItem(item);
    setClaimForm({ claimant_answer: "", contact_info: "" });
  };

  const handleClaimSubmit = async (e) => {
    e.preventDefault();
    if (!claimModalItem) return;
    try {
      await axios.post(`${API_BASE}/claims`, {
        item_id: claimModalItem.item_id,
        claimant_id: user.user_id,
        claimant_answer: claimForm.claimant_answer,
        contact_info: claimForm.contact_info,
      });
      showMessage(`Verification claim submitted for "${claimModalItem.item_name}".`);
      setClaimModalItem(null);
      fetchItems();
      fetchClaims();
    } catch (err) {
      showMessage(err.response?.data?.error || "Could not submit claim.", true);
    }
  };

  const handleClaimDecision = async (claimId, decision) => {
    try {
      await axios.put(`${API_BASE}/claims/${claimId}`, { claim_status: decision });
      showMessage(`Claim #${claimId} marked as ${decision.toUpperCase()}.`);
      fetchItems();
      fetchClaims();
    } catch {
      showMessage("Could not update claim status.", true);
    }
  };

  // LOGIN / REGISTER SCREEN
  if (!user) {
    return (
      <div>
        <header className="navbar">
          <div className="brand">
            <h1>CampusConnect</h1>
            <span>Connecting Lost Belongings with Their Owners</span>
          </div>
        </header>

        <div className="auth-wrapper">
          {banner.text && (
            <div className={`alert ${banner.isError ? "error" : ""}`}>
              <span>{banner.text}</span>
            </div>
          )}

          <div className="card">
            <div className="tabs">
              <button
                type="button"
                className={`tab-btn ${authMode === "login" ? "active" : ""}`}
                onClick={() => {
                  setAuthMode("login");
                  setBanner({ text: "", isError: false });
                }}
              >
                Login
              </button>
              <button
                type="button"
                className={`tab-btn ${authMode === "register" ? "active" : ""}`}
                onClick={() => {
                  setAuthMode("register");
                  setBanner({ text: "", isError: false });
                }}
              >
                Register
              </button>
            </div>

            <h3>{authMode === "login" ? "Portal Login" : "Create Student Account"}</h3>

            <form onSubmit={handleAuthSubmit}>
              {authMode === "register" && (
                <div className="form-group">
                  <label>Full Name</label>
                  <input
                    type="text"
                    placeholder="e.g. Priyanshi Bansal"
                    value={authForm.name}
                    onChange={(e) => setAuthForm({ ...authForm, name: e.target.value })}
                    required
                  />
                </div>
              )}

              <div className="form-group">
                <label>College Email</label>
                <input
                  type="email"
                  placeholder="student@campus.edu"
                  value={authForm.email}
                  onChange={(e) => setAuthForm({ ...authForm, email: e.target.value })}
                  required
                />
              </div>

              <div className="form-group">
                <label>Password</label>
                <input
                  type={showPass ? "text" : "password"}
                  placeholder="Enter password"
                  value={authForm.password}
                  onChange={(e) => setAuthForm({ ...authForm, password: e.target.value })}
                  required
                />
                <button
                  type="button"
                  className="toggle-pass-btn"
                  onClick={() => setShowPass((prev) => !prev)}
                >
                  {showPass ? "Hide Password" : "Show Password"}
                </button>
              </div>

              <button type="submit" className="btn btn-primary">
                {authMode === "login" ? "Login to CampusConnect" : "Create Account"}
              </button>
            </form>

            <div className="demo-box">
              <strong>Quick Demo Login (1-Click Fill):</strong>
              <div>
                <button
                  type="button"
                  className="demo-btn"
                  onClick={() => {
                    setAuthMode("login");
                    setBanner({ text: "", isError: false });
                    setAuthForm({ name: "", email: "student@campus.edu", password: "123456" });
                  }}
                >
                  Student Login
                </button>
                <button
                  type="button"
                  className="demo-btn"
                  onClick={() => {
                    setAuthMode("login");
                    setBanner({ text: "", isError: false });
                    setAuthForm({ name: "", email: "admin@campus.edu", password: "admin123" });
                  }}
                >
                  Admin Login
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // MAIN DASHBOARD
  const totalLost = items.filter((i) => i.item_type === "lost").length;
  const totalFound = items.filter((i) => i.item_type === "found").length;
  const totalRecovered = items.filter((i) => i.status === "recovered").length;

  return (
    <div>
      <header className="navbar">
        <div className="brand">
          <h1>CampusConnect</h1>
          <span>Connecting Lost Belongings with Their Owners</span>
        </div>

        <div className="nav-user">
          <span>Hi, {user.name}</span>
          <span className="role-pill">{user.role}</span>
          <button onClick={handleLogout} className="btn btn-outline">
            Logout
          </button>
        </div>
      </header>

      <main className="container">
        {banner.text && (
          <div className={`alert ${banner.isError ? "error" : ""}`}>
            <span>{banner.text}</span>
            <button
              onClick={() => setBanner({ text: "", isError: false })}
              style={{ background: "none", border: "none", cursor: "pointer", fontWeight: "bold" }}
            >
              ✕
            </button>
          </div>
        )}

        {/* Stats Summary */}
        <div className="stats-grid">
          <div className="stat-card">
            <p>Total Reports</p>
            <h2>{items.length}</h2>
          </div>
          <div className="stat-card">
            <p>Lost Items</p>
            <h2>{totalLost}</h2>
          </div>
          <div className="stat-card">
            <p>Found Items</p>
            <h2>{totalFound}</h2>
          </div>
          <div className="stat-card">
            <p>Recovered</p>
            <h2>{totalRecovered}</h2>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="tabs">
          <button
            className={`tab-btn ${activeTab === "portal" ? "active" : ""}`}
            onClick={() => setActiveTab("portal")}
          >
            Lost & Found Feed
          </button>
          <button
            className={`tab-btn ${activeTab === "claims" ? "active" : ""}`}
            onClick={() => setActiveTab("claims")}
          >
            {user.role === "admin"
              ? `Admin Claim Approvals (${claims.length})`
              : `Claim Verification & Status (${claims.length})`}
          </button>
        </div>

        {activeTab === "portal" ? (
          <div className="layout-grid">
            {/* Left Form */}
            <div className="card">
              <h3>Report Lost / Found</h3>
              <form onSubmit={handleCreateReport}>
                <div className="form-group">
                  <label>Item Name</label>
                  <input
                    type="text"
                    placeholder="e.g. Brown Leather Wallet"
                    value={reportForm.item_name}
                    onChange={(e) => setReportForm({ ...reportForm, item_name: e.target.value })}
                    required
                  />
                </div>

                <div className="form-group">
                  <label>Report Type</label>
                  <select
                    value={reportForm.item_type}
                    onChange={(e) => setReportForm({ ...reportForm, item_type: e.target.value })}
                  >
                    <option value="lost">Lost Item</option>
                    <option value="found">Found Item</option>
                  </select>
                </div>

                <div className="form-group">
                  <label>Campus Location</label>
                  <input
                    type="text"
                    placeholder="e.g. Library Bench, UIT Block"
                    value={reportForm.location}
                    onChange={(e) => setReportForm({ ...reportForm, location: e.target.value })}
                    required
                  />
                </div>

                <div className="form-group">
                  <label>Date</label>
                  <input
                    type="date"
                    value={reportForm.date}
                    onChange={(e) => setReportForm({ ...reportForm, date: e.target.value })}
                    required
                  />
                </div>

                <div className="form-group">
                  <label>Public Description (Visible to all)</label>
                  <textarea
                    rows="2"
                    placeholder="General details only (e.g. Black backpack). Avoid putting secret clues here."
                    value={reportForm.description}
                    onChange={(e) => setReportForm({ ...reportForm, description: e.target.value })}
                  />
                </div>

                <div className="secret-box">
                  <label style={{ fontWeight: 700, fontSize: "0.85rem", color: "#0f3d7a" }}>
                    Ownership Verification Question
                  </label>
                  <small>
                    Add a private verification question and answer to confirm ownership. The secret answer is hidden from the public feed.
                  </small>
                  <div className="form-group">
                    <input
                      type="text"
                      placeholder="Question: e.g. What is inside the front pocket?"
                      value={reportForm.secret_question}
                      onChange={(e) => setReportForm({ ...reportForm, secret_question: e.target.value })}
                      required
                    />
                  </div>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <input
                      type="text"
                      placeholder="Secret Answer: e.g. Red scientific calculator"
                      value={reportForm.secret_answer}
                      onChange={(e) => setReportForm({ ...reportForm, secret_answer: e.target.value })}
                      required
                    />
                  </div>
                </div>

                <button type="submit" className="btn btn-primary">
                  Submit Report
                </button>
              </form>
            </div>

            {/* Right Search + Feed */}
            <div className="card">
              <h3>Campus Reports</h3>
              <div className="filter-bar">
                <input
                  type="text"
                  placeholder="Search by item name, location, or keyword..."
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    fetchItems(e.target.value, typeFilter);
                  }}
                />
                <select
                  value={typeFilter}
                  onChange={(e) => {
                    setTypeFilter(e.target.value);
                    fetchItems(search, e.target.value);
                  }}
                >
                  <option value="all">All Types</option>
                  <option value="lost">Lost Only</option>
                  <option value="found">Found Only</option>
                </select>
              </div>

              {items.length === 0 ? (
                <p style={{ color: "#64748b" }}>No matching reports found.</p>
              ) : (
                <div className="items-list">
                  {items.map((item) => (
                    <div key={item.item_id} className="item-card">
                      <div>
                        <div className="badges">
                          <span className={`badge badge-${item.item_type}`}>{item.item_type}</span>
                          <span className={`badge badge-${item.status}`}>{item.status}</span>
                        </div>
                        <strong>{item.item_name}</strong>
                        <p className="item-meta">
                          Location: <strong>{item.location}</strong> • Date: {item.date} • Reported by:{" "}
                          {item.reporter_name || "Student"}
                        </p>
                        {item.description && <p className="item-meta">{item.description}</p>}
                      </div>

                      {item.status === "open" && item.user_id !== user.user_id && (
                        <button onClick={() => openClaimModal(item)} className="btn btn-claim">
                          Verify & Claim
                        </button>
                      )}
                      {item.status === "open" && item.user_id === user.user_id && (
                        <span className="item-meta" style={{ fontStyle: "italic" }}>
                          (Your Report)
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : (
          /* Claims Tab */
          <div className="card">
            <h3>{user.role === "admin" ? "Admin Ownership Verification" : "Claim Verification & Status"}</h3>
            {claims.length === 0 ? (
              <p style={{ color: "#64748b" }}>No claims have been submitted yet.</p>
            ) : (
              <div className="items-list">
                {claims.map((c) => {
                  const canVerify = user.role === "admin" || c.reporter_id === user.user_id;
                  return (
                    <div key={c.claim_id} className="item-card">
                      <div style={{ flex: 1 }}>
                        <div className="badges">
                          <span className={`badge badge-${c.item_type}`}>{c.item_type}</span>
                          <span
                            className={`badge ${
                              c.claim_status === "approved"
                                ? "badge-recovered"
                                : c.claim_status === "rejected"
                                ? "badge-lost"
                                : "badge-claimed"
                            }`}
                          >
                            {c.claim_status}
                          </span>
                        </div>
                        <strong>
                          Claim #{c.claim_id}: {c.item_name}
                        </strong>
                        <p className="item-meta">
                          Claimant: <strong>{c.claimant_name}</strong> ({c.claimant_email}) • Contact:{" "}
                          <strong>{c.contact_info}</strong>
                        </p>

                        <div className="verify-compare">
                          <div>
                            <strong>Verification Question:</strong> {c.secret_question}
                          </div>
                          <div style={{ marginTop: 4 }}>
                            <strong>Claimant's Answer:</strong> {c.claimant_answer}
                          </div>
                          {canVerify && (
                            <div style={{ marginTop: 4, color: "#059669" }}>
                              <strong>Actual Secret Answer (Private):</strong> {c.secret_answer}
                            </div>
                          )}
                        </div>
                      </div>

                      {canVerify && c.claim_status === "pending" && (
                        <div>
                          <button
                            onClick={() => handleClaimDecision(c.claim_id, "approved")}
                            className="btn btn-approve"
                          >
                            Approve Match
                          </button>
                          <button
                            onClick={() => handleClaimDecision(c.claim_id, "rejected")}
                            className="btn btn-reject"
                          >
                            Reject
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Ownership Verification Modal */}
        {claimModalItem && (
          <div className="modal-backdrop">
            <div className="modal-card">
              <h3>Verify Ownership</h3>
              <p className="item-meta" style={{ marginBottom: "0.9rem" }}>
                Item: <strong>{claimModalItem.item_name}</strong> ({claimModalItem.location})
              </p>

              <form onSubmit={handleClaimSubmit}>
                <div className="form-group">
                  <label>Security Question by Reporter:</label>
                  <div
                    style={{
                      padding: "0.6rem",
                      background: "#f1f5f9",
                      borderRadius: 6,
                      fontWeight: 600,
                      fontSize: "0.9rem",
                    }}
                  >
                    {claimModalItem.secret_question}
                  </div>
                </div>

                <div className="form-group">
                  <label>Your Answer</label>
                  <input
                    type="text"
                    placeholder="Enter exact detail to prove ownership"
                    value={claimForm.claimant_answer}
                    onChange={(e) => setClaimForm({ ...claimForm, claimant_answer: e.target.value })}
                    required
                  />
                </div>

                <div className="form-group">
                  <label>Your Phone / Roll No (for handover)</label>
                  <input
                    type="text"
                    placeholder="e.g. Roll No 36 / 9876543210"
                    value={claimForm.contact_info}
                    onChange={(e) => setClaimForm({ ...claimForm, contact_info: e.target.value })}
                    required
                  />
                </div>

                <div className="modal-actions">
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => setClaimModalItem(null)}
                  >
                    Cancel
                  </button>
                  <button type="submit" className="btn btn-primary" style={{ width: "auto" }}>
                    Submit Claim
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}