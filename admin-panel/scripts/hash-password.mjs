import crypto from "crypto";
const password = process.argv[2];
if (!password) { console.error('Usage: npm run hash-password -- "YourStrongPassword"'); process.exit(1); }
const salt = crypto.randomBytes(16).toString("hex");
console.log(salt + ":" + crypto.scryptSync(password, salt, 64).toString("hex"));
console.log("Put the line above in Vercel env ADMIN_PASSWORD_HASH (admin panel project only).");
