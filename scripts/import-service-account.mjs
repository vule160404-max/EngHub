import fs from "node:fs";
import path from "node:path";

const argPath = process.argv[2];
let jsonPath = argPath ? path.resolve(argPath) : "";

if (!jsonPath) {
  const candidates = fs
    .readdirSync(process.cwd())
    .filter((f) => f.endsWith(".json") && f.includes("firebase-adminsdk"));
  if (candidates.length === 1) {
    jsonPath = path.resolve(candidates[0]);
  }
}

if (!jsonPath || !fs.existsSync(jsonPath)) {
  console.error("Usage: node scripts/import-service-account.mjs <path-to-firebase-adminsdk.json>");
  process.exit(1);
}

const data = JSON.parse(fs.readFileSync(jsonPath, "utf8"));
if (!data.project_id || !data.client_email || !data.private_key) {
  console.error("Invalid Firebase Service Account JSON file.");
  process.exit(1);
}

const envPath = path.resolve(".env.local");
let envText = fs.existsSync(envPath) ? fs.readFileSync(envPath, "utf8") : "";

const updates = {
  FIREBASE_PROJECT_ID: data.project_id,
  FIREBASE_CLIENT_EMAIL: data.client_email,
  FIREBASE_PRIVATE_KEY: `"${String(data.private_key).replace(/\r?\n/g, "\\n")}"`,
};

for (const [k, v] of Object.entries(updates)) {
  const re = new RegExp(`^${k}=.*$`, "m");
  envText = re.test(envText) ? envText.replace(re, `${k}=${v}`) : `${envText}\n${k}=${v}`;
}

fs.writeFileSync(envPath, envText, "utf8");
console.log("Imported Firebase Admin credentials into .env.local for project:", data.project_id);
