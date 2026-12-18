// Usage: npm run make-admin -- you@example.com          (promote)
//        npm run make-admin -- you@example.com --revoke  (demote)
import "dotenv/config";
import mongoose from "mongoose";
import User from "../models/User.js";

const email = String(process.argv[2] || "").trim().toLowerCase();
const revoke = process.argv.includes("--revoke");
if (!email) {
  console.error("Usage: npm run make-admin -- you@example.com [--revoke]");
  process.exit(1);
}
await mongoose.connect(process.env.MONGO_URL);
const user = await User.findOneAndUpdate({ email }, { role: revoke ? "user" : "admin" }, { new: true });
console.log(
  user
    ? `${user.email} is now ${revoke ? "a regular user" : "an admin"}.`
    : `No user found with email ${email}. Sign up on the site first, then run this again.`,
);
await mongoose.disconnect();
