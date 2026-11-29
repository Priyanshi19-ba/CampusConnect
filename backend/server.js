const express = require("express");
const sqlite3 = require("sqlite3").verbose();
const cors = require("cors");
const crypto = require("crypto");
const path = require("path");

const app = express();
const PORT = 5000;

app.use(cors({ origin: "http://localhost:5173" }));
app.use(express.json());

const hashPassword = (password) =>
  crypto.createHash("sha256").update(password).digest("hex");

const dbPath = path.join(__dirname, "campusconnect.db");
const db = new sqlite3.Database(dbPath, (err) => {
  if (err) {
    console.error("Database connection error:", err.message);
  } else {
    console.log("Connected to SQLite database (campusconnect.db)");
  }
});

db.serialize(() => {
  db.run(`
    CREATE TABLE IF NOT EXISTS users (
      user_id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT DEFAULT 'student' CHECK(role IN ('student', 'admin'))
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS items (
      item_id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      item_name TEXT NOT NULL,
      item_type TEXT NOT NULL CHECK(item_type IN ('lost', 'found')),
      description TEXT,
      secret_question TEXT NOT NULL,
      secret_answer TEXT NOT NULL,
      location TEXT NOT NULL,
      date TEXT NOT NULL,
      status TEXT DEFAULT 'open' CHECK(status IN ('open', 'claimed', 'recovered')),
      FOREIGN KEY (user_id) REFERENCES users(user_id)
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS claims (
      claim_id INTEGER PRIMARY KEY AUTOINCREMENT,
      item_id INTEGER NOT NULL,
      claimant_id INTEGER NOT NULL,
      claimant_answer TEXT NOT NULL,
      contact_info TEXT NOT NULL,
      claim_status TEXT DEFAULT 'pending' CHECK(claim_status IN ('pending', 'approved', 'rejected')),
      FOREIGN KEY (item_id) REFERENCES items(item_id),
      FOREIGN KEY (claimant_id) REFERENCES users(user_id)
    )
  `);

  db.run(
    `INSERT OR IGNORE INTO users (user_id, name, email, password_hash, role)
     VALUES (1, 'Campus Admin', 'admin@campus.edu', ?, 'admin')`,
    [hashPassword("admin123")]
  );

  db.run(
    `INSERT OR IGNORE INTO users (user_id, name, email, password_hash, role)
     VALUES (2, 'Priyanshi Bansal', 'student@campus.edu', ?, 'student')`,
    [hashPassword("123456")]
  );
});

app.get("/", (req, res) => {
  res.json({
    message: "CampusConnect Backend API is running",
    endpoints: ["/api/register", "/api/login", "/api/items", "/api/claims"],
  });
});

app.post("/api/register", (req, res) => {
  const { name, email, password, role = "student" } = req.body;
  if (!name || !email || !password) {
    return res.status(400).json({ error: "Name, email, and password are required." });
  }

  const safeRole = role === "admin" ? "admin" : "student";
  db.run(
    "INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)",
    [name.trim(), email.trim().toLowerCase(), hashPassword(password), safeRole],
    function (err) {
      if (err) {
        return res.status(400).json({ error: "Email is already registered." });
      }
      res.status(201).json({
        user_id: this.lastID,
        name: name.trim(),
        email: email.trim().toLowerCase(),
        role: safeRole,
      });
    }
  );
});

app.post("/api/login", (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    return res.status(400).json({ error: "Email and password are required." });
  }

  db.get(
    "SELECT user_id, name, email, role FROM users WHERE email = ? AND password_hash = ?",
    [email.trim().toLowerCase(), hashPassword(password)],
    (err, user) => {
      if (err) return res.status(500).json({ error: err.message });
      if (!user) return res.status(401).json({ error: "Invalid email or password." });
      res.json(user);
    }
  );
});

// Public feed: secret_answer is intentionally excluded
app.get("/api/items", (req, res) => {
  const q = (req.query.q || "").trim();
  const type = (req.query.type || "all").trim();

  const conditions = [];
  const params = [];

  if (q) {
    conditions.push("(items.item_name LIKE ? OR items.location LIKE ? OR items.description LIKE ?)");
    params.push(`%${q}%`, `%${q}%`, `%${q}%`);
  }
  if (type === "lost" || type === "found") {
    conditions.push("items.item_type = ?");
    params.push(type);
  }

  const whereClause = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
  const sql = `
    SELECT
      items.item_id,
      items.user_id,
      items.item_name,
      items.item_type,
      items.description,
      items.secret_question,
      items.location,
      items.date,
      items.status,
      users.name AS reporter_name
    FROM items
    LEFT JOIN users ON items.user_id = users.user_id
    ${whereClause}
    ORDER BY items.item_id DESC
  `;

  db.all(sql, params, (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

// Create report with hidden ownership verification question & answer
app.post("/api/items", (req, res) => {
  const {
    user_id,
    item_name,
    item_type,
    description = "",
    secret_question,
    secret_answer,
    location,
    date,
  } = req.body;

  if (!user_id || !item_name || !item_type || !location || !date || !secret_question || !secret_answer) {
    return res
      .status(400)
      .json({ error: "All required fields including the verification question and answer must be filled." });
  }

  db.run(
    `INSERT INTO items (user_id, item_name, item_type, description, secret_question, secret_answer, location, date, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'open')`,
    [
      user_id,
      item_name.trim(),
      item_type,
      description.trim(),
      secret_question.trim(),
      secret_answer.trim(),
      location.trim(),
      date,
    ],
    function (err) {
      if (err) return res.status(500).json({ error: err.message });
      res.status(201).json({ message: "Report created successfully.", item_id: this.lastID });
    }
  );
});

// Submit a claim answering the verification question
app.post("/api/claims", (req, res) => {
  const { item_id, claimant_id, claimant_answer, contact_info } = req.body;
  if (!item_id || !claimant_id || !claimant_answer || !contact_info) {
    return res.status(400).json({ error: "Verification answer and contact information are required." });
  }

  db.run(
    "INSERT INTO claims (item_id, claimant_id, claimant_answer, contact_info, claim_status) VALUES (?, ?, ?, ?, 'pending')",
    [item_id, claimant_id, claimant_answer.trim(), contact_info.trim()],
    function (err) {
      if (err) return res.status(500).json({ error: err.message });
      db.run("UPDATE items SET status = 'claimed' WHERE item_id = ?", [item_id]);
      res.status(201).json({ message: "Claim submitted successfully.", claim_id: this.lastID });
    }
  );
});

// Fetch claims with verification question and secret answer for review
app.get("/api/claims", (req, res) => {
  const sql = `
    SELECT
      claims.*,
      items.item_name,
      items.item_type,
      items.location,
      items.user_id AS reporter_id,
      items.secret_question,
      items.secret_answer,
      users.name AS claimant_name,
      users.email AS claimant_email
    FROM claims
    JOIN items ON claims.item_id = items.item_id
    JOIN users ON claims.claimant_id = users.user_id
    ORDER BY claims.claim_id DESC
  `;
  db.all(sql, [], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

// Approve or reject a claim
app.put("/api/claims/:id", (req, res) => {
  const claimId = req.params.id;
  const { claim_status } = req.body;

  if (!["approved", "rejected"].includes(claim_status)) {
    return res.status(400).json({ error: "Invalid claim status." });
  }

  db.get("SELECT item_id FROM claims WHERE claim_id = ?", [claimId], (err, claim) => {
    if (err || !claim) return res.status(404).json({ error: "Claim not found." });

    db.run("UPDATE claims SET claim_status = ? WHERE claim_id = ?", [claim_status, claimId], (updateErr) => {
      if (updateErr) return res.status(500).json({ error: updateErr.message });

      const nextItemStatus = claim_status === "approved" ? "recovered" : "open";
      db.run("UPDATE items SET status = ? WHERE item_id = ?", [nextItemStatus, claim.item_id]);
      res.json({ message: `Claim ${claim_status}.`, item_status: nextItemStatus });
    });
  });
});

app.listen(PORT, () => {
  console.log(`Backend server running on http://localhost:${PORT}`);
});