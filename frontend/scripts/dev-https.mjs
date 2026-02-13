import fs from "node:fs";
import https from "node:https";
import { parse } from "node:url";
import next from "next";

const hostname = process.env.DEV_HOST || "0.0.0.0";
const port = Number(process.env.PORT || 3000);

const keyPath = process.env.SSL_KEY_PATH || new URL("../../.devcert/dev.key", import.meta.url).pathname;
const certPath = process.env.SSL_CERT_PATH || new URL("../../.devcert/dev.crt", import.meta.url).pathname;

if (!fs.existsSync(keyPath) || !fs.existsSync(certPath)) {
  // eslint-disable-next-line no-console
  console.error(
    `Missing dev cert.\nExpected:\n  ${keyPath}\n  ${certPath}\n\nRun: bash scripts/gen-devcert.sh`
  );
  process.exit(1);
}

const dev = true;
const app = next({ dev, hostname, port });
const handle = app.getRequestHandler();

await app.prepare();

https
  .createServer(
    {
      key: fs.readFileSync(keyPath, "utf8"),
      cert: fs.readFileSync(certPath, "utf8"),
    },
    (req, res) => {
      const parsedUrl = parse(req.url, true);
      handle(req, res, parsedUrl);
    }
  )
  .listen(port, hostname, () => {
    // eslint-disable-next-line no-console
    console.log(`HTTPS dev server listening on https://${hostname}:${port}`);
  });

