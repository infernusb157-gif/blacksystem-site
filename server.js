import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import fs from "fs";
import cors from "cors";
import cookieParser from "cookie-parser";
import dayjs from "dayjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;

// ===== CONFIG =====
const ADMIN_USER = "admin";
const ADMIN_PASS = "Tokyosilv4"; // login do painel
const DATA_FILE = path.join(__dirname, "access.json");

// ===== MIDDLEWARES =====
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
app.use(express.static(path.join(__dirname, "public")));

// ===== HELPERS =====
function readData() {
  try {
    if (!fs.existsSync(DATA_FILE)) fs.writeFileSync(DATA_FILE, "[]");
    const raw = fs.readFileSync(DATA_FILE, "utf-8").trim() || "[]";
    return JSON.parse(raw);
  } catch { return []; }
}
function writeData(arr) { fs.writeFileSync(DATA_FILE, JSON.stringify(arr, null, 2)); }
function prune24h(arr) {
  const cutoff = Date.now() - 24 * 60 * 60 * 1000;
  return arr.filter(e => e.ts >= cutoff);
}
function getClientIp(req) {
  const xf = (req.headers["x-forwarded-for"] || "").toString();
  if (xf) return xf.split(",")[0].trim();
  return req.socket.remoteAddress || req.ip;
}

// Log silencioso de acessos à home
app.use((req, res, next) => {
  if (req.path === "/" || req.path === "/index.html") {
    const ip = getClientIp(req);
    const ua = req.headers["user-agent"] || "";
    const ref = req.headers["referer"] || "";
    const now = Date.now();
    let data = readData();
    data.push({ ip, ua, ref, ts: now, when: dayjs(now).format("YYYY-MM-DD HH:mm:ss") });
    data = prune24h(data);
    writeData(data);
  }
  next();
});

// ===== API =====
app.get("/api/health", (req, res) => res.json({ ok: true }));

app.post("/api/login", (req, res) => {
  const { user, pass } = req.body || {};
  if (user === ADMIN_USER && pass === ADMIN_PASS) {
    res.cookie("adm", "1", { httpOnly: true, sameSite: "lax", maxAge: 24*60*60*1000 });
    return res.json({ ok: true });
  }
  return res.status(401).json({ ok: false, error: "Credenciais inválidas" });
});

app.post("/api/logout", (req, res) => {
  res.clearCookie("adm");
  res.json({ ok: true });
});

function auth(req, res, next) {
  if (req.cookies.adm === "1") return next();
  return res.status(401).json({ ok: false, error: "Não autorizado" });
}

app.get("/api/access", auth, (req, res) => {
  let data = readData();
  data = prune24h(data);
  writeData(data);
  res.json({ ok: true, total: data.length, items: data.sort((a,b)=>b.ts-a.ts) });
});

// fallback
app.get("*", (req, res, next) => {
  if (req.path.startsWith("/api")) return next();
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.listen(PORT, () => {
  console.log("Black System site rodando em http://localhost:" + PORT);
});