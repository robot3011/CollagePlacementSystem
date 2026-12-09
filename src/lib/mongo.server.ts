import { MongoClient, type Collection, type Db, GridFSBucket } from "mongodb";

export type PlacementRole = "placement_admin" | "management" | "student";
export type PlacementTier = "mass" | "core" | "dream";
export type CampusStatus = "applied" | "shortlisted" | "selected" | "offer_received" | "accepted" | "rejected";
export type OffCampusStatus = "saved" | "applied" | "interview" | "offer" | "rejected";

export type StudentRecord = {
  id: string;
  usn: string;
  full_name: string;
  email: string;
  course: string;
  branch: string;
  section: string;
  cgpa: number;
  placement_status: "unplaced" | "placed";
  created_at: string;
  updated_at: string;
};

export type UserDocument = {
  _id: string;
  email: string;
  password_hash: string;
  role: PlacementRole;
  student?: StudentRecord;
  email_verified: boolean;
  email_verification_hash?: string;
  email_verification_expires?: Date;
  password_reset_hash?: string;
  password_reset_expires?: Date;
  created_at: string;
  updated_at: string;
};

export type PlacementCompany = {
  id: string;
  company_name: string;
  tier: PlacementTier;
  job_role: string;
  job_description: string;
  eligibility_cgpa: number;
  drive_date: string;
  is_active: boolean;
  created_by: string;
  created_at: string;
  updated_at: string;
};

export type CampusApplication = {
  id: string;
  student_id: string;
  company_id: string;
  status: CampusStatus;
  offer_file_path: string | null;
  applied_at: string;
  updated_at: string;
};

export type OffCampusApplication = {
  id: string;
  student_id: string;
  company_name: string;
  job_role: string;
  status: OffCampusStatus;
  applied_at: string;
  notes: string;
  created_at: string;
  updated_at: string;
};

let clientPromise: Promise<MongoClient> | undefined;
let indexesPromise: Promise<void> | undefined;

function getMongoUri() {
  const uri = process.env["MONGODB_URI"];
  if (!uri) throw new Error("MongoDB is not configured. Set MONGODB_URI in the server environment.");
  return uri;
}

export async function getDatabase(): Promise<Db> {
  if (!clientPromise) {
    clientPromise = new MongoClient(getMongoUri(), { serverSelectionTimeoutMS: 10_000 }).connect();
  }
  const client = await clientPromise;
  const db = client.db(process.env["MONGODB_DB_NAME"] || "college_placement");
  if (!indexesPromise) {
    indexesPromise = ensureIndexes(db).catch((error) => {
      indexesPromise = undefined;
      throw error;
    });
  }
  await indexesPromise;
  return db;
}

async function ensureIndexes(db: Db) {
  await Promise.all([
    db.collection<UserDocument>("users").createIndex({ email: 1 }, { unique: true }),
    db.collection<UserDocument>("users").createIndex({ "student.usn": 1 }, { unique: true, sparse: true }),
    db.collection("sessions").createIndex({ token_hash: 1 }, { unique: true }),
    db.collection("sessions").createIndex({ expires_at: 1 }, { expireAfterSeconds: 0 }),
    db.collection("campus_applications").createIndex({ student_id: 1, company_id: 1 }, { unique: true }),
    db.collection("campus_applications").createIndex({ student_id: 1, status: 1 }),
    db.collection("off_campus_applications").createIndex({ student_id: 1, updated_at: -1 }),
    db.collection("placement_companies").createIndex({ tier: 1, drive_date: 1 }),
  ]);
}

export function collection<T extends object>(db: Db, name: string): Collection<T> {
  return db.collection<T>(name);
}

export function newId() {
  return crypto.randomUUID();
}

export async function hashToken(token: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function newToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function getOfferLetterBucket(db: Db) {
  return new GridFSBucket(db, { bucketName: "placement_offer_letters" });
}

