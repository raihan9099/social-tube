"use strict";
 const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
 
const DIR = path.join(__dirname, "data", "avatars");
const MAX_BYTES = 400 * 1024;          // decoded picture size limit (the page sends ~20-40 KB)
const MAX_BODY = 1024 * 1024;          // request body limit when we read it ourselves
const EXT = { jpeg: "jpg", png: "png", webp: "webp", gif: "gif" };
const MIME = { jpg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif" };
 
fs.mkdirSync(DIR, { recursive: true });
 
// the file name never contains the username itself, so nothing can escape the folder
const keyOf = (username) => crypto.createHash("sha1").update(String(username || "").trim().toLowerCase()).digest("hex");
 
function findFile(username) {
	const k = keyOf(username);
	for (const ext of Object.values(EXT)) {
		const f = path.join(DIR, `${k}.${ext}`);
		if (fs.existsSync(f)) return { file: f, ext };
	}
	return null;
}
 
function send(res, status, obj) {
	res.statusCode = status;
	res.setHeader("Content-Type", "application/json; charset=utf-8");
	res.end(JSON.stringify(obj));
}
 
function readJson(req) {
	return new Promise((resolve, reject) => {
		// body already parsed by Express (express.json) or similar
		if (req.body && typeof req.body === "object" && !Buffer.isBuffer(req.body)) return resolve(req.body);
		let size = 0;
		const chunks = [];
		req.on("data", (c) => {
			size += c.length;
			if (size > MAX_BODY) {
				const e = new Error("Image too large");
				e.status = 413;
				reject(e);
				req.destroy();
				return;
			}
			chunks.push(c);
		});
		req.on("end", () => {
			try { resolve(JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}")); }
			catch (_) { const e = new Error("Bad request"); e.status = 400; reject(e); }
		});
		req.on("error", reject);
	});
}
 
// real file signature check, so only genuine pictures are stored
function looksLikeImage(buf, ext) {
	if (ext === "jpg") return buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
	if (ext === "png") return buf.length > 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
	if (ext === "gif") return buf.length > 6 && buf.slice(0, 4).toString("ascii") === "GIF8";
	if (ext === "webp") return buf.length > 12 && buf.slice(0, 4).toString("ascii") === "RIFF" && buf.slice(8, 12).toString("ascii") === "WEBP";
	return false;
}
 
function removeAvatar(username) {
	const k = keyOf(username);
	let removed = false;
	for (const ext of Object.values(EXT)) {
		try { fs.unlinkSync(path.join(DIR, `${k}.${ext}`)); removed = true; } catch (_) { /* not there */ }
	}
	return removed;
}
 
// save / remove the logged-in user's picture
async function setAvatar(req, res, username) {
	if (!username) return send(res, 401, { error: "Login required" });
	try {
		const body = await readJson(req);
 
		if (body.remove) {
			removeAvatar(username);
			return send(res, 200, { ok: true, removed: true });
		}
 
		const m = /^data:image\/(jpeg|png|webp|gif);base64,([A-Za-z0-9+/=\s]+)$/.exec(String(body.image || ""));
		if (!m) return send(res, 400, { error: "Send a JPEG, PNG, WEBP or GIF picture" });
 
		const ext = EXT[m[1]];
		const buf = Buffer.from(m[2].replace(/\s/g, ""), "base64");
		if (!buf.length || buf.length > MAX_BYTES) return send(res, 413, { error: "Picture too large (max 400 KB)" });
		if (!looksLikeImage(buf, ext)) return send(res, 400, { error: "That file is not a valid picture" });
 
		removeAvatar(username); // drop an older picture that may have a different type
		const dest = path.join(DIR, `${keyOf(username)}.${ext}`);
		const tmp = dest + "." + process.pid + ".tmp";
		fs.writeFileSync(tmp, buf);
		fs.renameSync(tmp, dest);
 
		return send(res, 200, { ok: true, v: Date.now() });
	} catch (e) {
		return send(res, e.status || 500, { error: e.message || "Could not save the picture" });
	}
}
 
// send anyone's picture (404 if they have none)
function getAvatar(req, res, username) {
	const hit = username ? findFile(username) : null;
	if (!hit) return send(res, 404, { error: "No avatar" });
 
	let st;
	try { st = fs.statSync(hit.file); } catch (_) { return send(res, 404, { error: "No avatar" }); }
 
	const etag = `W/"${st.size}-${Math.floor(st.mtimeMs)}"`;
	res.setHeader("ETag", etag);
	res.setHeader("Cache-Control", "public, max-age=60"); // changes show up within a minute
	res.setHeader("X-Content-Type-Options", "nosniff");
	if (req.headers && req.headers["if-none-match"] === etag) {
		res.statusCode = 304;
		return res.end();
	}
	res.statusCode = 200;
	res.setHeader("Content-Type", MIME[hit.ext]);
	res.setHeader("Content-Length", st.size);
	fs.createReadStream(hit.file).pipe(res);
}
 
/**
 * For a plain http server: handles both routes and returns true if the request was for them.
 * getUser(req) -> logged-in username or null (sync or async).
 * Pictures are only shown to logged-in users.
 */
async function handle(req, res, getUser) {
	let pathname;
	try { pathname = new URL(req.url, "http://x").pathname; } catch (_) { return false; }
 
	const isGet = req.method === "GET" && pathname.startsWith("/api/avatar/");
	const isSet = req.method === "POST" && pathname === "/api/profile/avatar";
	if (!isGet && !isSet) return false;
 
	let me = null;
	try { me = typeof getUser === "function" ? await getUser(req) : null; } catch (_) { me = null; }
	if (!me) { send(res, 401, { error: "Login required" }); return true; }
 
	if (isSet) { await setAvatar(req, res, me); return true; }
 
	let name = "";
	try { name = decodeURIComponent(pathname.slice("/api/avatar/".length)); } catch (_) { name = ""; }
	getAvatar(req, res, name);
	return true;
}
 
module.exports = { handle, getAvatar, setAvatar, removeAvatar };