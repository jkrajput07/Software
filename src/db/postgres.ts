import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import path from "node:path";

function connect() {
  const child = spawn(process.env.VAULT_PYTHON || "python", [
    "-I", path.join(process.cwd(), "src", "db", "worker.py")
  ], { windowsHide: true, stdio: ["pipe", "pipe", "ignore"] });
  const pending: { resolve: (value: any) => void; reject: (err: Error) => void }[] = [];
  let timer: NodeJS.Timeout;
  function stop() {
    clearTimeout(timer);
    if (worker === send) worker = undefined;
    child.kill();
    for (const task of pending.splice(0)) task.reject(new Error("Database unavailable"));
  }
  child.once("error", stop);
  child.once("close", stop);
  child.stdin.on("error", stop);
  createInterface({ input: child.stdout }).on("line", line => {
    let message;
    try { message = JSON.parse(line); } catch { stop(); return; }
    const task = pending.shift();
    if (!task) return;
    if (message.error) {
      console.error(JSON.stringify({ event: "database_error", code: message.error }));
      task.reject(new Error("Database operation failed"));
    } else task.resolve(message.result);
    clearTimeout(timer);
    timer = setTimeout(stop, pending.length ? 45000 : process.env.NODE_ENV === "production" ? 60000 : 1500);
  });
  function send(op: string, args: object): Promise<any> {
    if (pending.length >= 256) return Promise.reject(new Error("Database busy"));
    const line = JSON.stringify({ op, ...args });
    return new Promise((resolve, reject) => {
      if (!pending.length) {
        clearTimeout(timer);
        timer = setTimeout(stop, 45000);
      }
      pending.push({ resolve, reject });
      child.stdin.write(line + "\n");
    });
  }
  return send;
}
let worker: ReturnType<typeof connect> | undefined;
export function request(op: string, args: object = {}) {
  worker ??= connect();
  return worker(op, args);
}
