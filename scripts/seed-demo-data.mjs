import bcrypt from "bcryptjs";
import { MongoClient } from "mongodb";

const uri = process.env.MONGODB_URI;
if (!uri) {
  console.error("Set MONGODB_URI in the server environment or .env.local.");
  process.exit(1);
}

const dbName = process.env.MONGODB_DB_NAME || "college_placement";
const now = new Date().toISOString();
const companies = [
  { id: "demo-company-northstar", company_name: "Northstar Digital", tier: "mass", job_role: "Graduate Software Engineer", job_description: "Build and support web services with a collaborative engineering team.", eligibility_cgpa: 6.5, drive_date: "2027-01-15", is_active: true, created_by: "demo-seed" },
  { id: "demo-company-cedarcloud", company_name: "CedarCloud Systems", tier: "core", job_role: "Cloud Platform Associate", job_description: "Help develop cloud infrastructure, automation, and deployment tools.", eligibility_cgpa: 7.2, drive_date: "2027-01-22", is_active: true, created_by: "demo-seed" },
  { id: "demo-company-bluepeak", company_name: "BluePeak Analytics", tier: "core", job_role: "Junior Data Analyst", job_description: "Turn product and operations data into useful reporting and analysis.", eligibility_cgpa: 7.5, drive_date: "2027-02-05", is_active: true, created_by: "demo-seed" },
  { id: "demo-company-orbitworks", company_name: "OrbitWorks", tier: "dream", job_role: "Product Engineering Intern", job_description: "Prototype product features and work across frontend and backend systems.", eligibility_cgpa: 8, drive_date: "2027-02-12", is_active: true, created_by: "demo-seed" },
  { id: "demo-company-pinemobility", company_name: "Pinecone Mobility", tier: "mass", job_role: "Technology Graduate Trainee", job_description: "Rotate through software delivery, testing, and application support teams.", eligibility_cgpa: 6, drive_date: "2027-02-19", is_active: true, created_by: "demo-seed" },
].map((company) => ({ ...company, created_at: now, updated_at: now }));

const studentRows = [
  { id: "demo-student-001", usn: "DEMO27CS001", full_name: "Aarav Mehta", email: "aarav.mehta@example.test", course: "B.E.", branch: "CSE", section: "A", cgpa: 8.4, placement_status: "placed" },
  { id: "demo-student-002", usn: "DEMO27IS002", full_name: "Diya Nair", email: "diya.nair@example.test", course: "B.E.", branch: "ISE", section: "B", cgpa: 8.8, placement_status: "placed" },
  { id: "demo-student-003", usn: "DEMO27EC003", full_name: "Kabir Rao", email: "kabir.rao@example.test", course: "B.E.", branch: "ECE", section: "A", cgpa: 7.9, placement_status: "unplaced" },
  { id: "demo-student-004", usn: "DEMO27CS004", full_name: "Mira Shah", email: "mira.shah@example.test", course: "B.E.", branch: "CSE", section: "C", cgpa: 7.6, placement_status: "unplaced" },
  { id: "demo-student-005", usn: "DEMO27ME005", full_name: "Rohan Iyer", email: "rohan.iyer@example.test", course: "B.E.", branch: "ME", section: "B", cgpa: 6.9, placement_status: "unplaced" },
  { id: "demo-student-006", usn: "DEMO27AI006", full_name: "Sara Khan", email: "sara.khan@example.test", course: "B.E.", branch: "AI&DS", section: "A", cgpa: 9.2, placement_status: "placed" },
  { id: "demo-student-007", usn: "DEMO27IT007", full_name: "Ananya Desai", email: "ananya.desai@example.test", course: "B.E.", branch: "ISE", section: "A", cgpa: 8.1, placement_status: "unplaced" },
  { id: "demo-student-008", usn: "DEMO27CS008", full_name: "Vihaan Menon", email: "vihaan.menon@example.test", course: "B.E.", branch: "CSE", section: "B", cgpa: 7.3, placement_status: "unplaced" },
  { id: "demo-student-009", usn: "DEMO27DS009", full_name: "Tara Bose", email: "tara.bose@example.test", course: "B.E.", branch: "AI&DS", section: "C", cgpa: 8.7, placement_status: "unplaced" },
  { id: "demo-student-010", usn: "DEMO27EC010", full_name: "Dev Malhotra", email: "dev.malhotra@example.test", course: "B.E.", branch: "ECE", section: "A", cgpa: 7.1, placement_status: "unplaced" },
  { id: "demo-student-011", usn: "DEMO27EE011", full_name: "Isha Kulkarni", email: "isha.kulkarni@example.test", course: "B.E.", branch: "EEE", section: "B", cgpa: 6.8, placement_status: "unplaced" },
  { id: "demo-student-012", usn: "DEMO27CS012", full_name: "Neil Fernandes", email: "neil.fernandes@example.test", course: "B.E.", branch: "CSE", section: "C", cgpa: 9, placement_status: "placed" },
  { id: "demo-student-013", usn: "DEMO27CV013", full_name: "Pooja Shetty", email: "pooja.shetty@example.test", course: "B.E.", branch: "CV", section: "A", cgpa: 7.8, placement_status: "unplaced" },
  { id: "demo-student-014", usn: "DEMO27IS014", full_name: "Zoya Mirza", email: "zoya.mirza@example.test", course: "B.E.", branch: "ISE", section: "B", cgpa: 8.3, placement_status: "unplaced" },
];

const applications = [
  { id: "demo-app-001", student_id: "demo-student-001", company_id: "demo-company-cedarcloud", status: "accepted" },
  { id: "demo-app-002", student_id: "demo-student-002", company_id: "demo-company-orbitworks", status: "accepted" },
  { id: "demo-app-003", student_id: "demo-student-003", company_id: "demo-company-cedarcloud", status: "shortlisted" },
  { id: "demo-app-004", student_id: "demo-student-003", company_id: "demo-company-pinemobility", status: "applied" },
  { id: "demo-app-005", student_id: "demo-student-004", company_id: "demo-company-bluepeak", status: "offer_received" },
  { id: "demo-app-006", student_id: "demo-student-005", company_id: "demo-company-northstar", status: "applied" },
  { id: "demo-app-007", student_id: "demo-student-006", company_id: "demo-company-bluepeak", status: "accepted" },
  { id: "demo-app-008", student_id: "demo-student-007", company_id: "demo-company-northstar", status: "applied" },
  { id: "demo-app-009", student_id: "demo-student-007", company_id: "demo-company-cedarcloud", status: "shortlisted" },
  { id: "demo-app-010", student_id: "demo-student-008", company_id: "demo-company-cedarcloud", status: "applied" },
  { id: "demo-app-011", student_id: "demo-student-009", company_id: "demo-company-orbitworks", status: "offer_received" },
  { id: "demo-app-012", student_id: "demo-student-010", company_id: "demo-company-northstar", status: "applied" },
  { id: "demo-app-013", student_id: "demo-student-010", company_id: "demo-company-pinemobility", status: "rejected" },
  { id: "demo-app-014", student_id: "demo-student-011", company_id: "demo-company-pinemobility", status: "shortlisted" },
  { id: "demo-app-015", student_id: "demo-student-012", company_id: "demo-company-cedarcloud", status: "accepted" },
  { id: "demo-app-016", student_id: "demo-student-012", company_id: "demo-company-bluepeak", status: "applied" },
  { id: "demo-app-017", student_id: "demo-student-013", company_id: "demo-company-pinemobility", status: "applied" },
  { id: "demo-app-018", student_id: "demo-student-014", company_id: "demo-company-cedarcloud", status: "selected" },
  { id: "demo-app-019", student_id: "demo-student-014", company_id: "demo-company-orbitworks", status: "applied" },
].map((application, index) => ({ ...application, offer_file_path: null, applied_at: new Date(Date.UTC(2026, 10, 15 + index, 10)).toISOString(), updated_at: now }));

const offCampus = [
  { id: "demo-offcampus-001", student_id: "demo-student-003", company_name: "Maple Stack", job_role: "Backend Developer Intern", status: "interview", applied_at: "2026-11-21", notes: "Technical interview scheduled.", created_at: now, updated_at: now },
  { id: "demo-offcampus-002", student_id: "demo-student-004", company_name: "Harbor Labs", job_role: "QA Engineering Intern", status: "applied", applied_at: "2026-11-26", notes: "Application submitted through the careers page.", created_at: now, updated_at: now },
  { id: "demo-offcampus-003", student_id: "demo-student-006", company_name: "Willow Robotics", job_role: "Software Engineering Intern", status: "offer", applied_at: "2026-11-30", notes: "Offer received; reviewing details.", created_at: now, updated_at: now },
  { id: "demo-offcampus-004", student_id: "demo-student-007", company_name: "Riverstone Software", job_role: "Frontend Developer Intern", status: "saved", applied_at: "2026-11-24", notes: "Saved for the next application cycle.", created_at: now, updated_at: now },
  { id: "demo-offcampus-005", student_id: "demo-student-008", company_name: "Summit Payments", job_role: "Application Support Associate", status: "applied", applied_at: "2026-11-25", notes: "Application submitted; awaiting response.", created_at: now, updated_at: now },
  { id: "demo-offcampus-006", student_id: "demo-student-010", company_name: "Juniper Networks Lab", job_role: "Network Engineering Trainee", status: "rejected", applied_at: "2026-11-27", notes: "Closed after the first review round.", created_at: now, updated_at: now },
  { id: "demo-offcampus-007", student_id: "demo-student-012", company_name: "Copperfield Tech", job_role: "Full Stack Developer", status: "interview", applied_at: "2026-11-28", notes: "First technical discussion completed.", created_at: now, updated_at: now },
  { id: "demo-offcampus-008", student_id: "demo-student-014", company_name: "Evergreen Data", job_role: "Data Operations Intern", status: "applied", applied_at: "2026-12-01", notes: "Application submitted through the company portal.", created_at: now, updated_at: now },
];

const client = new MongoClient(uri, { serverSelectionTimeoutMS: 10_000 });
try {
  await client.connect();
  const db = client.db(dbName);
  const users = db.collection("users");
  await Promise.all([
    users.createIndex({ email: 1 }, { unique: true }),
    users.createIndex({ "student.usn": 1 }, { unique: true, sparse: true }),
    db.collection("campus_applications").createIndex({ student_id: 1, company_id: 1 }, { unique: true }),
  ]);

  for (const student of studentRows) {
    const studentRecord = { ...student, created_at: now, updated_at: now };
    await users.updateOne(
      { _id: student.id },
      {
        $setOnInsert: {
          _id: student.id,
          password_hash: await bcrypt.hash(crypto.randomUUID(), 10),
          role: "student",
          email_verified: true,
          created_at: now,
        },
        $set: { email: student.email, student: studentRecord, updated_at: now },
      },
      { upsert: true },
    );
  }

  for (const company of companies) {
    await db.collection("placement_companies").updateOne({ id: company.id }, { $set: company }, { upsert: true });
  }
  for (const application of applications) {
    await db.collection("campus_applications").updateOne({ id: application.id }, { $set: application }, { upsert: true });
  }
  for (const application of offCampus) {
    await db.collection("off_campus_applications").updateOne({ id: application.id }, { $set: application }, { upsert: true });
  }

  console.log(`Demo data ready in ${dbName}: ${studentRows.length} fictional students, ${companies.length} drives, ${applications.length} campus applications, ${offCampus.length} off-campus records.`);
} catch (error) {
  console.error("Could not seed demo data:", error instanceof Error ? error.name : "unknown error");
  process.exitCode = 1;
} finally {
  await client.close();
}
