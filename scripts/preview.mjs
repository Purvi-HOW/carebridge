// Runs the app with built-in sample data in memory: no Firebase, no login, no keys.
import { spawn } from "node:child_process";
const env = { ...process.env, NEXT_PUBLIC_PREVIEW: "true", NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000", WHATSAPP_MODE: "simulate", META_MODE: "simulate" };
console.log("\n  CareBridge preview → http://localhost:3000  (sample data, nothing is saved)\n");
const child = spawn("npx", ["next", "dev", "-p", "3000"], { stdio: "inherit", env, shell: process.platform === "win32" });
child.on("exit", (code) => process.exit(code ?? 0));
