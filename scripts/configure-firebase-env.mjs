import fs from "node:fs";

const [envPath, serviceAccountPath] = process.argv.slice(2);

if (!envPath || !serviceAccountPath) {
  console.error("Usage: node configure-firebase-env.mjs <env-path> <service-account-json>");
  process.exit(1);
}

const serviceAccount = JSON.stringify(JSON.parse(fs.readFileSync(serviceAccountPath, "utf8")));
let env = fs.existsSync(envPath) ? fs.readFileSync(envPath, "utf8") : "";
const line = `FIREBASE_SERVICE_ACCOUNT=${serviceAccount}`;

if (/^FIREBASE_SERVICE_ACCOUNT=/m.test(env)) {
  env = env.replace(/^FIREBASE_SERVICE_ACCOUNT=.*$/m, line);
} else {
  env += `${env.endsWith("\n") ? "" : "\n"}${line}\n`;
}

if (fs.existsSync(envPath)) {
  fs.copyFileSync(envPath, `${envPath}.bak-firebase-${Date.now()}`);
}
fs.writeFileSync(envPath, env);
fs.unlinkSync(serviceAccountPath);

console.log("FIREBASE_SERVICE_ACCOUNT configured");
