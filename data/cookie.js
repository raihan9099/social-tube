"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");

const SECRET_FILE = "/etc/secrets/cookies.txt";
const TMP_COOKIE_FILE = path.join(os.tmpdir(), "yt-cookies.txt");

const secrets = [];
const status = {
  source: "none",
  available: false,
  path: "",
  count: 0,
  error: "",
};

function addSecret(val) {
  const s = String(val || "").trim();
  if (s.length >= 6 && !secrets.includes(s)) secrets.push(s);
}

function normalizeCookies(raw) {
  let text = String(raw || "").replace(/^\uFEFF/, "").trim();
  if (!text) return "";
  // Support escaped newlines and tabs when pasted into a single-line env var
  if (!text.includes("\n") && text.includes("\\n")) {
    text = text.replace(/\\r\\n/g, "\n").replace(/\\n/g, "\n");
  }
  if (!text.includes("\t") && text.includes("\\t")) {
    text = text.replace(/\\t/g, "\t");
  }
  // Support optional base64-encoded cookies.txt
  if (!text.includes("\t") && !/Netscape HTTP Cookie File/i.test(text) && /^[A-Za-z0-9+/=\r\n]+$/.test(text) && text.length > 40) {
    try {
      const decoded = Buffer.from(text.replace(/\s+/g, ""), "base64").toString("utf8").trim();
      if (decoded.includes("\t") || /Netscape HTTP Cookie File/i.test(decoded)) {
        text = decoded;
      }
    } catch (e) {}
  }
  text = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  if (!/^#\s*Netscape HTTP Cookie File/i.test(text)) {
    text = "# Netscape HTTP Cookie File\n" + text;
  }
  return text + "\n";
}

function extractSecretsAndCount(text) {
  let count = 0;
  for (const line of text.split("\n")) {
    const t = line.trim();
    if (!t || (t.startsWith("#") && !t.startsWith("#HttpOnly_"))) continue;
    const cols = t.split("\t");
    if (cols.length >= 7) {
      count++;
      addSecret(cols[6]);
    }
  }
  return count;
}

let lastHash = "";

function refresh() {
  let raw = "";
  let source = "none";

  const envVal = String(process.env.YT_COOKIES || "").trim();
  if (envVal) {
    raw = envVal;
    source = "env:YT_COOKIES";
  } else {
    try {
      if (fs.existsSync(SECRET_FILE)) {
        const content = fs.readFileSync(SECRET_FILE, "utf8").trim();
        if (content) {
          raw = content;
          source = SECRET_FILE;
        }
      }
    } catch (e) {
      status.source = "none";
      status.available = false;
      status.path = "";
      status.count = 0;
      status.error = e && e.message ? e.message : "Failed reading secret cookies file";
      return false;
    }
  }

  if (!raw) {
    status.source = "none";
    status.available = false;
    status.path = "";
    status.count = 0;
    status.error = "";
    return false;
  }

  try {
    const normalized = normalizeCookies(raw);
    const count = extractSecretsAndCount(normalized);
    if (count === 0) {
      status.source = source;
      status.available = false;
      status.path = "";
      status.count = 0;
      status.error = "No valid Netscape cookie entries found";
      return false;
    }
    const hash = crypto.createHash("sha256").update(normalized).digest("hex");
    if (hash !== lastHash || !fs.existsSync(TMP_COOKIE_FILE)) {
      const tmp = TMP_COOKIE_FILE + ".tmp." + process.pid;
      fs.writeFileSync(tmp, normalized, { encoding: "utf8", mode: 0o600 });
      fs.renameSync(tmp, TMP_COOKIE_FILE);
      try { fs.chmodSync(TMP_COOKIE_FILE, 0o600); } catch (e) {}
      lastHash = hash;
    }
    status.source = source;
    status.available = true;
    status.path = TMP_COOKIE_FILE;
    status.count = count;
    status.error = "";
    return true;
  } catch (e) {
    status.source = source;
    status.available = false;
    status.path = "";
    status.count = 0;
    status.error = e && e.message ? e.message : "Failed preparing writable cookie file";
    return false;
  }
}

refresh();

function available(settings) {
  if (settings && settings.useCookies === false) return false;
  if (status.available && status.path && fs.existsSync(status.path)) return true;
  return refresh();
}

function args(settings) {
  if (!available(settings)) return [];
  return ["--cookies", status.path];
}

module.exports = {
  secrets,
  status,
  available,
  args,
};
