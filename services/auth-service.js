// Name: Kaia Bahar
// Course: CS361 (Software Eng I)
// Assignment: Assignment 9: Big Pool Implementation, Integration (Milestone #3) [Portfolio]
// Description: FitTrack app authentication microservice, which handles creating new user accounts, user sign-in, 
//              validating active sessions, and user sign-out. This microservice also stores user sccounts and 
//              session tokens in memory.              



import { createServer } from "node:http";
import { pbkdf2Sync, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { notFound, readJson, sendJson } from "./http-utils.js";

const PORT = Number(process.env.AUTH_PORT || 4101);
const HOST = process.env.HOST || "127.0.0.1";
const MAX_FAILED_ATTEMPTS = 4;
const LOCK_DURATION_MS = 20 * 60 * 1000;
const HASH_ITERATIONS = 100000;
const HASH_KEY_LENGTH = 64;
const HASH_DIGEST = "sha512";
const accounts = new Map();
const sessions = new Map();

function publicUser(user) {
  return { id: user.id, name: user.name, email: user.email };
}

function hashPassword(password, salt = randomBytes(16).toString("hex")) {
  const hash = pbkdf2Sync(password, salt, HASH_ITERATIONS, HASH_KEY_LENGTH, HASH_DIGEST).toString("hex");
  return { salt, hash };
}

function passwordMatches(password, user) {
  const attemptedHash = hashPassword(password, user.passwordSalt).hash;
  return timingSafeEqual(Buffer.from(attemptedHash, "hex"), Buffer.from(user.passwordHash, "hex"));
}

const server = createServer(async (req, res) => {
  if (req.method === "OPTIONS") return sendJson(res, 204, {});

  try {
    if (req.method === "POST" && req.url === "/accounts") {
      const { name = "", email = "", password = "", confirmPassword = "" } = await readJson(req);
      const normalizedEmail = email.trim().toLowerCase();

      if (!normalizedEmail || !password) {
        return sendJson(res, 400, { error: "E-mail and password are required." });
      }

      if (password !== confirmPassword) {
        return sendJson(res, 400, { error: "Passwords do not match - please try again." });
      }

      if (accounts.has(normalizedEmail)) {
        return sendJson(res, 409, { error: "An account exists with this E-mail." });
      }

      const passwordRecord = hashPassword(password);
      const user = {
        id: randomUUID(),
        name: name.trim() || "Fit Track User",
        email: normalizedEmail,
        passwordHash: passwordRecord.hash,
        passwordSalt: passwordRecord.salt,
        failedAttempts: 0,
        lockedUntil: 0
      };
      accounts.set(normalizedEmail, user);
      return sendJson(res, 201, {
        user: publicUser(user),
        message: "Your email will only be used to send receipts and your information will be secured."
      });
    }

    if (req.method === "POST" && req.url === "/sessions") {
      const { email = "", password = "" } = await readJson(req);
      const user = accounts.get(email.trim().toLowerCase());
      if (!user) {
        return sendJson(res, 401, { error: "Incorrect E-mail or password. Please try again." });
      }

      if (user.lockedUntil > Date.now()) {
        return sendJson(res, 423, {
          error: "Your account has been temporarily locked for 20 minutes - please try again after 20 minutes."
        });
      }

      if (!passwordMatches(password, user)) {
        user.failedAttempts += 1;
        if (user.failedAttempts >= MAX_FAILED_ATTEMPTS) {
          user.lockedUntil = Date.now() + LOCK_DURATION_MS;
          return sendJson(res, 423, {
            error: "Your account has been temporarily locked for 20 minutes - please try again after 20 minutes."
          });
        }
        return sendJson(res, 401, { error: "Incorrect E-mail or password. Please try again." });
      }

      user.failedAttempts = 0;
      user.lockedUntil = 0;
      const token = randomUUID();
      sessions.set(token, publicUser(user));
      return sendJson(res, 200, { user: publicUser(user), token });
    }

    const sessionMatch = req.url?.match(/^\/sessions\/([^/]+)$/);
    if (req.method === "GET" && sessionMatch) {
      const user = sessions.get(sessionMatch[1]);
      if (!user) return sendJson(res, 401, { error: "Session is not valid." });
      return sendJson(res, 200, { user });
    }

    if (req.method === "DELETE" && sessionMatch) {
      sessions.delete(sessionMatch[1]);
      return sendJson(res, 200, { message: "Signed out." });
    }

    return notFound(res);
  } catch (error) {
    return sendJson(res, 500, { error: error.message });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`Auth service listening on http://${HOST}:${PORT}`);
});
