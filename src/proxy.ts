// Node's built-in fetch ignores HTTPS_PROXY unless NODE_USE_ENV_PROXY is set when Node starts (Node 22.21+ and 24+).
// Behind a proxy (a school or work network, or a Claude cloud session whose network adds your connected keys), the
// studio starts itself again with it set, so its calls go through the proxy like every other program's.
import { spawnSync } from "node:child_process";

type Execve = (file: string, args: string[], env: NodeJS.ProcessEnv) => never;

/** Call first thing in a command's entry file. Without a proxy, or once restarted, it does nothing. */
export function useProxyFromEnv(): void {
  const proxy = process.env.HTTPS_PROXY || process.env.https_proxy;
  if (!proxy || process.env.NODE_USE_ENV_PROXY) return;
  const env = { ...process.env, NODE_USE_ENV_PROXY: "1" };
  // Node warns that its proxy support is experimental: true, and not worth showing every run.
  const args = [...process.execArgv, "--disable-warning=UNDICI-EHPA", ...process.argv.slice(1)];
  const execve = (process as unknown as { execve?: Execve }).execve;
  // Replace this process where Node can (keeps the same input and output, which the Claude Desktop connector needs).
  if (typeof execve === "function" && process.platform !== "win32") execve(process.execPath, [process.execPath, ...args], env);
  const run = spawnSync(process.execPath, args, { stdio: "inherit", env });
  process.exit(run.status ?? 1);
}
