import { createAppServer } from "./server.mjs";
const args = process.argv.slice(2),
  arg = (name, fallback) => {
    const i = args.indexOf(name);
    return i < 0 ? fallback : args[i + 1];
  };
const port = Number(arg("--port", 4173)),
  host = arg("--host", "127.0.0.1");
if (!Number.isInteger(port) || port < 1 || port > 65535)
  throw new Error("Port must be an integer from 1 to 65535.");
const server = createAppServer();
server.on("error", (error) => {
  console.error(`Could not start local server: ${error.message}`);
  process.exitCode = 1;
});
server.listen(port, host, () =>
  console.log(
    `Leonida Field Journal: http://${host}:${port}\nNo install step or network service required. Press Ctrl+C to stop.`,
  ),
);
for (const signal of ["SIGTERM", "SIGINT"])
  process.on(signal, () => server.close(() => process.exit()));
