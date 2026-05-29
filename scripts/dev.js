import { spawn } from "node:child_process";

const processes = [
  ["auth", "services/auth-service.js"],
  ["workouts", "services/workout-service.js"],
  ["gateway", "api-gateway.js"]
].map(([name, script]) => {
  const child = spawn(process.execPath, [script], { stdio: ["ignore", "pipe", "pipe"] });
  child.stdout.on("data", (data) => process.stdout.write(`[${name}] ${data}`));
  child.stderr.on("data", (data) => process.stderr.write(`[${name}] ${data}`));
  return child;
});

function shutdown() {
  for (const child of processes) child.kill();
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
