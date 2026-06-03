// Name: Kaia Bahar
// Course: CS361 (Software Eng I)
// Assignment: Assignment 9: Big Pool Implementation, Integration (Milestone #3) [Portfolio]


import { createServer } from "node:http";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { sendJson, sendStaticFile } from "./services/http-utils.js";

const PORT = Number(process.env.PORT || 4100);
const HOST = process.env.HOST || "127.0.0.1";
const AUTH_URL = process.env.AUTH_URL || "http://127.0.0.1:4101";
const WORKOUT_URL = process.env.WORKOUT_URL || "http://127.0.0.1:4102";
const HEART_RATE_URL = process.env.HEART_RATE_URL || "http://127.0.0.1:8010";
const TARGET_MUSCLE_URL = process.env.TARGET_MUSCLE_URL || "http://127.0.0.1:8020";
const BIOMETRIC_TRENDS_URL = process.env.BIOMETRIC_TRENDS_URL || "http://127.0.0.1:8030";
const FILE_STORE_URL = process.env.FILE_STORE_URL || "http://127.0.0.1:8003";
const root = fileURLToPath(new URL(".", import.meta.url));
const publicDir = join(root, "public");

const contentTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".jpg": "image/jpeg",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".svg": "image/svg+xml"
};

async function proxy(req, res, targetBase, prefix) {
  const body = req.method === "GET" || req.method === "HEAD" ? undefined : await new Promise((resolve) => {
    const chunks = [];
    req.on("data", (chunk) => chunks.push(chunk));
    req.on("end", () => resolve(Buffer.concat(chunks)));
  });

  const target = `${targetBase}${req.url.replace(prefix, "") || "/"}`;
  const headers = {};
  if (req.headers["content-type"]) headers["Content-Type"] = req.headers["content-type"];
  if (req.headers.accept) headers.Accept = req.headers.accept;

  let response;
  try {
    response = await fetch(target, {
      method: req.method,
      headers,
      body
    });
  } catch (error) {
    sendJson(res, 503, {
      error: "Microservice unavailable.",
      message: `Could not reach ${targetBase}. Make sure that microservice is running before using this page.`
    });
    return;
  }

  const responseHeaders = {
    "Content-Type": response.headers.get("content-type") || "application/octet-stream"
  };
  for (const header of ["content-disposition", "x-file-id", "x-original-filename", "x-checksum-sha256"]) {
    const value = response.headers.get(header);
    if (value) responseHeaders[header] = value;
  }

  const responseBody = Buffer.from(await response.arrayBuffer());
  res.writeHead(response.status, responseHeaders);
  res.end(responseBody);
}

function getBearerToken(req) {
  const header = req.headers.authorization || "";
  return header.startsWith("Bearer ") ? header.slice(7) : "";
}

async function requireSession(req, res) {
  const token = getBearerToken(req);
  if (!token) {
    sendJson(res, 401, { error: "Please sign in before using private workout features." });
    return false;
  }

  const response = await fetch(`${AUTH_URL}/sessions/${token}`);
  if (!response.ok) {
    sendJson(res, 401, { error: "Your private session expired. Please sign in again." });
    return false;
  }

  return true;
}

const server = createServer(async (req, res) => {
  try {
    if (req.url?.startsWith("/api/auth")) return proxy(req, res, AUTH_URL, "/api/auth");
    if (req.url?.startsWith("/api/workouts")) {
      const allowed = await requireSession(req, res);
      if (!allowed) return;
      return proxy(req, res, WORKOUT_URL, "/api");
    }
    if (req.url?.startsWith("/api/heart-rate")) {
      const allowed = await requireSession(req, res);
      if (!allowed) return;
      return proxy(req, res, HEART_RATE_URL, "/api");
    }
    if (req.url?.startsWith("/api/target-muscle")) {
      const allowed = await requireSession(req, res);
      if (!allowed) return;
      return proxy(req, res, TARGET_MUSCLE_URL, "/api");
    }
    if (req.url?.startsWith("/api/biometric-trends")) {
      const allowed = await requireSession(req, res);
      if (!allowed) return;
      return proxy(req, res, BIOMETRIC_TRENDS_URL, "/api");
    }
    if (req.url?.startsWith("/api/file-store")) {
      const allowed = await requireSession(req, res);
      if (!allowed) return;
      return proxy(req, res, FILE_STORE_URL, "/api/file-store");
    }

    const pathname = new URL(req.url || "/", `http://${req.headers.host || "127.0.0.1"}`).pathname;
    const requested = pathname === "/" ? "/index.html" : decodeURIComponent(pathname);
    const safePath = normalize(requested).replace(/^(\.\.[/\\])+/, "");
    const filePath = join(publicDir, safePath);
    const contentType = contentTypes[extname(filePath)] || "application/octet-stream";
    return sendStaticFile(res, filePath, contentType);
  } catch (error) {
    return sendJson(res, 502, { error: `Gateway error: ${error.message}` });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`API gateway and web app listening on http://${HOST}:${PORT}`);
});
