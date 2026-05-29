// Name: Kaia Bahar
// Course: CS361 (Software Eng I)
// Assignment: Assignment 9: Big Pool Implementation, Integration (Milestone #3) [Portfolio]
// Description: FitTrack app shared helper functions used by the backend services, including utilities for reading
//              JSON request bodies, sending JSON responses, servinf static frontend files, and also returning 
//              404 errors.


import { readFile } from "node:fs/promises";

export async function readJson(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const body = Buffer.concat(chunks).toString("utf8");
  if (!body) return {};
  return JSON.parse(body);
}

export function sendJson(res, status, payload) {
  res.writeHead(status, {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET,POST,PUT,DELETE,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type"
  });
  res.end(JSON.stringify(payload));
}

export function notFound(res) {
  sendJson(res, 404, { error: "Route not found" });
}

export async function sendStaticFile(res, filePath, contentType) {
  try {
    const content = await readFile(filePath);
    res.writeHead(200, { "Content-Type": contentType });
    res.end(content);
  } catch {
    res.writeHead(404, { "Content-Type": "text/plain" });
    res.end("Not found");
  }
}
