import bcrypt from "bcryptjs";
import { MongoClient } from "mongodb";
import { randomUUID } from "node:crypto";

const uri = process.env.MONGODB_URI;
const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
const password = process.env.ADMIN_PASSWORD;

if (!uri || !email || !password || password.length < 8) {
  console.error("Set MONGODB_URI, ADMIN_EMAIL, and an ADMIN_PASSWORD with at least 8 characters.");
  process.exit(1);
}

const client = new MongoClient(uri, { serverSelectionTimeoutMS: 10_000 });
try {
  await client.connect();
  const db = client.db(process.env.MONGODB_DB_NAME || "college_placement");
  const users = db.collection("users");
  const existing = await users.findOne({ email }, { projection: { _id: 1 } });
  const userId = existing?._id ?? randomUUID();
  const now = new Date().toISOString();
  await users.updateOne(
    { email },
    {
      $set: { role: "placement_admin", email_verified: true, password_hash: await bcrypt.hash(password, 10), updated_at: now },
      $setOnInsert: { _id: userId, created_at: now },
      $unset: { email_verification_hash: "", email_verification_expires: "", password_reset_hash: "", password_reset_expires: "" },
    },
    { upsert: true },
  );
  await db.collection("sessions").deleteMany({ user_id: userId });
  console.log("Placement administrator account is ready.");
} catch (error) {
  console.error("Could not prepare the administrator account:", error instanceof Error ? error.name : "unknown error");
  process.exitCode = 1;
} finally {
  await client.close();
}
