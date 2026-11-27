import { spawn, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const backend = join(root, "backend");
const frontend = join(root, "frontend");
const isWindows = process.platform === "win32";
const python = isWindows
  ? join(backend, "venv", "Scripts", "python.exe")
  : join(backend, "venv", "bin", "python");
const npm = process.env.npm_execpath;

if (!npm) {
  console.error("Run the dev launcher with npm run dev.");
  process.exit(1);
}

if (!existsSync(python)) {
  console.error("Backend virtual environment missing. Create it with python -m venv backend/venv.");
  process.exit(1);
}

const children = [];
let stopping = false;

function stop(exitCode) {
  if (stopping) return;
  stopping = true;
  process.exitCode = exitCode;

  // Stop the process trees, including Next.js and Uvicorn's reload workers.
  for (const child of children) {
    if (!child.pid) continue;

    if (isWindows) {
      if (child.exitCode !== null || child.signalCode !== null) continue;

      const result = spawnSync("taskkill.exe", ["/PID", String(child.pid), "/T", "/F"], {
        stdio: "ignore",
        windowsHide: true,
      });
      if (result.status !== 0) child.kill();
    } else {
      try {
        process.kill(-child.pid, "SIGTERM");
      } catch (error) {
        if (error.code !== "ESRCH") throw error;
      }
    }
  }
}

function start(name, command, args, cwd) {
  const child = spawn(command, args, { cwd, detached: !isWindows, stdio: "inherit" });
  children.push(child);

  child.on("error", (error) => {
    console.error(`${name} could not start: ${error.message}`);
    stop(1);
  });
  child.on("exit", (code, signal) => {
    if (stopping) return;
    console.error(`${name} exited (${signal ?? code}). Stopping dev servers.`);
    stop(code ?? 1);
  });
}

process.on("SIGINT", () => stop(130));
process.on("SIGTERM", () => stop(143));

start("Backend", python, ["main.py"], backend);
start("Frontend", process.execPath, [npm, "run", "dev"], frontend);
