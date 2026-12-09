import { createServerFn } from "@tanstack/react-start";
import { getOfferLetterBucket, collection, type CampusApplication, type CampusStatus, type OffCampusApplication, type OffCampusStatus, type PlacementCompany, type PlacementTier, type StudentRecord, type UserDocument } from "@/lib/mongo.server";
import { requireMongoAuth } from "@/lib/auth.functions";
import { campusEligibility, tierRank } from "@/lib/placement-rules";

function requirePlacementAdmin(role: string) {
  if (role !== "placement_admin") throw new Error("Only placement administrators can manage this workspace item.");
}

export const getPlacementWorkspace = createServerFn({ method: "GET" })
  .middleware([requireMongoAuth])
  .handler(async ({ context }) => {
    const [companiesWithIds, campusApplicationsWithIds, offCampusApplicationsWithIds] = await Promise.all([
      collection<PlacementCompany>(context.db, "placement_companies").find(context.user.role === "student" ? { is_active: true } : {}).sort({ drive_date: 1 }).toArray(),
      collection<CampusApplication>(context.db, "campus_applications").find(context.user.role === "student" ? { student_id: context.userId } : {}).sort({ applied_at: -1 }).toArray(),
      collection<OffCampusApplication>(context.db, "off_campus_applications").find(context.user.role === "student" ? { student_id: context.userId } : {}).sort({ updated_at: -1 }).toArray(),
    ]);
    const companies = companiesWithIds.map(({ _id, ...row }) => row);
    const campusApplications = campusApplicationsWithIds.map(({ _id, ...row }) => row);
    const offCampusApplications = offCampusApplicationsWithIds.map(({ _id, ...row }) => row);
    const studentRows = context.user.role === "student" ? [context.user.student].filter((row): row is StudentRecord => Boolean(row)) :
      await collection<UserDocument>(context.db, "users").find({ student: { $exists: true } }, { projection: { student: 1 } }).toArray().then((rows) => rows.map((row) => row.student).filter((row): row is StudentRecord => Boolean(row)));
    return {
      userId: context.userId,
      student: context.user.student ?? null,
      roles: context.user.role === "student" ? [] : [context.user.role],
      isPlacementAdmin: context.user.role === "placement_admin",
      isManagement: context.user.role === "management",
      companies,
      campusApplications,
      offCampusApplications,
      students: studentRows,
    };
  });

export const applyToDrive = createServerFn({ method: "POST" })
  .middleware([requireMongoAuth])
  .inputValidator((data: { companyId: string }) => ({ companyId: data.companyId }))
  .handler(async ({ data, context }) => {
    const student = context.user.student;
    if (!student) throw new Error("Complete your student registration before applying.");
    const companies = collection<PlacementCompany>(context.db, "placement_companies");
    const applications = collection<CampusApplication>(context.db, "campus_applications");
    const company = await companies.findOne({ id: data.companyId });
    if (!company?.is_active) throw new Error("This drive is no longer open.");
    const studentApps = await applications.find({ student_id: context.userId }).toArray();
    if (studentApps.some((row) => row.company_id === company.id)) throw new Error("You have already applied to this drive.");
    const accepted = studentApps.filter((row) => row.status === "accepted");
    const acceptedCompanies = accepted.length ? await companies.find({ id: { $in: accepted.map((row) => row.company_id) } }).toArray() : [];
    const eligibility = campusEligibility({
      cgpa: student.cgpa,
      cutoff: company.eligibility_cgpa,
      targetTier: company.tier,
      acceptedTiers: acceptedCompanies.map((row) => row.tier),
    });
    if (!eligibility.ok) throw new Error(eligibility.reason ?? "You are not eligible for this drive.");
    const now = new Date().toISOString();
    try {
      await applications.insertOne({ id: crypto.randomUUID(), company_id: company.id, student_id: context.userId, status: "applied", offer_file_path: null, applied_at: now, updated_at: now });
    } catch (error) {
      if (error && typeof error === "object" && "code" in error && error.code === 11000) throw new Error("You have already applied to this drive.");
      throw error;
    }
    return { ok: true };
  });

export const saveOffCampusApplication = createServerFn({ method: "POST" })
  .middleware([requireMongoAuth])
  .inputValidator((data: { companyName: string; jobRole: string; appliedAt: string; notes: string }) => {
    if (!data.companyName.trim() || !data.jobRole.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(data.appliedAt)) throw new Error("Complete the company, role, and application date.");
    return { companyName: data.companyName.trim(), jobRole: data.jobRole.trim(), appliedAt: data.appliedAt, notes: data.notes.trim() };
  })
  .handler(async ({ data, context }) => {
    if (!context.user.student) throw new Error("Complete your student registration before adding an application.");
    await collection<OffCampusApplication>(context.db, "off_campus_applications").insertOne({ id: crypto.randomUUID(), company_name: data.companyName, job_role: data.jobRole, applied_at: data.appliedAt, notes: data.notes, status: "saved", student_id: context.userId, created_at: new Date().toISOString(), updated_at: new Date().toISOString() });
    return { ok: true };
  });

export const updateStudentProfile = createServerFn({ method: "POST" })
  .middleware([requireMongoAuth])
  .inputValidator((data: { fullName: string }) => {
    const fullName = data.fullName.trim();
    if (fullName.length < 2 || fullName.length > 120) throw new Error("Enter a name between 2 and 120 characters.");
    return { fullName };
  })
  .handler(async ({ data, context }) => {
    if (!context.user.student) throw new Error("This account does not have a student profile.");
    await collection<UserDocument>(context.db, "users").updateOne({ _id: context.userId }, { $set: { "student.full_name": data.fullName, "student.updated_at": new Date().toISOString(), updated_at: new Date().toISOString() } });
    return { ok: true };
  });

export const updateOffCampusApplication = createServerFn({ method: "POST" })
  .middleware([requireMongoAuth])
  .inputValidator((data: { id: string; status: OffCampusStatus; notes: string }) => {
    if (!["saved", "applied", "interview", "offer", "rejected"].includes(data.status)) throw new Error("Choose a valid application status.");
    return { id: data.id, status: data.status, notes: data.notes.trim() };
  })
  .handler(async ({ data, context }) => {
    const result = await collection<OffCampusApplication>(context.db, "off_campus_applications").updateOne({ id: data.id, student_id: context.userId }, { $set: { status: data.status, notes: data.notes, updated_at: new Date().toISOString() } });
    if (!result.matchedCount) throw new Error("This application could not be found.");
    return { ok: true };
  });

export const createPlacementDrive = createServerFn({ method: "POST" })
  .middleware([requireMongoAuth])
  .inputValidator((data: { companyName: string; tier: PlacementTier; jobRole: string; jobDescription: string; eligibilityCgpa: number; driveDate: string }) => {
    if (!data.companyName.trim() || !data.jobRole.trim() || !data.jobDescription.trim()) throw new Error("Complete all drive details.");
    if (!Object.hasOwn(tierRank, data.tier)) throw new Error("Choose a valid drive tier.");
    if (!Number.isFinite(data.eligibilityCgpa) || data.eligibilityCgpa < 0 || data.eligibilityCgpa > 10) throw new Error("Enter a CGPA from 0 to 10.");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data.driveDate)) throw new Error("Choose a valid drive date.");
    return data;
  })
  .handler(async ({ data, context }) => {
    requirePlacementAdmin(context.user.role);
    const now = new Date().toISOString();
    await collection<PlacementCompany>(context.db, "placement_companies").insertOne({ id: crypto.randomUUID(), company_name: data.companyName.trim(), tier: data.tier, job_role: data.jobRole.trim(), job_description: data.jobDescription.trim(), eligibility_cgpa: data.eligibilityCgpa, drive_date: data.driveDate, is_active: true, created_by: context.userId, created_at: now, updated_at: now });
    return { ok: true };
  });

export const updatePlacementDrive = createServerFn({ method: "POST" })
  .middleware([requireMongoAuth])
  .inputValidator((data: { id: string; companyName: string; tier: PlacementTier; jobRole: string; jobDescription: string; eligibilityCgpa: number; driveDate: string }) => {
    if (!data.id || !data.companyName.trim() || !data.jobRole.trim() || !data.jobDescription.trim()) throw new Error("Complete all drive details.");
    if (!Object.hasOwn(tierRank, data.tier)) throw new Error("Choose a valid drive tier.");
    if (!Number.isFinite(data.eligibilityCgpa) || data.eligibilityCgpa < 0 || data.eligibilityCgpa > 10) throw new Error("Enter a CGPA from 0 to 10.");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data.driveDate)) throw new Error("Choose a valid drive date.");
    return { ...data, companyName: data.companyName.trim(), jobRole: data.jobRole.trim(), jobDescription: data.jobDescription.trim() };
  })
  .handler(async ({ data, context }) => {
    requirePlacementAdmin(context.user.role);
    const result = await collection<PlacementCompany>(context.db, "placement_companies").updateOne({ id: data.id }, { $set: { company_name: data.companyName, tier: data.tier, job_role: data.jobRole, job_description: data.jobDescription, eligibility_cgpa: data.eligibilityCgpa, drive_date: data.driveDate, updated_at: new Date().toISOString() } });
    if (!result.matchedCount) throw new Error("This drive could not be found.");
    return { ok: true };
  });

export const deletePlacementDrive = createServerFn({ method: "POST" })
  .middleware([requireMongoAuth])
  .inputValidator((data: { id: string }) => ({ id: data.id }))
  .handler(async ({ data, context }) => {
    requirePlacementAdmin(context.user.role);
    if (await collection<CampusApplication>(context.db, "campus_applications").findOne({ company_id: data.id })) throw new Error("This drive cannot be removed while applications are attached.");
    await collection<PlacementCompany>(context.db, "placement_companies").deleteOne({ id: data.id });
    return { ok: true };
  });

export const updateDriveStatus = createServerFn({ method: "POST" })
  .middleware([requireMongoAuth])
  .inputValidator((data: { id: string; isActive: boolean }) => ({ id: data.id, isActive: Boolean(data.isActive) }))
  .handler(async ({ data, context }) => {
    requirePlacementAdmin(context.user.role);
    await collection<PlacementCompany>(context.db, "placement_companies").updateOne({ id: data.id }, { $set: { is_active: data.isActive, updated_at: new Date().toISOString() } });
    return { ok: true };
  });

export const updateCampusOutcome = createServerFn({ method: "POST" })
  .middleware([requireMongoAuth])
  .inputValidator((data: { id: string; status: CampusStatus }) => {
    if (!["applied", "shortlisted", "selected", "offer_received", "accepted", "rejected"].includes(data.status)) throw new Error("Choose a valid application outcome.");
    return { id: data.id, status: data.status };
  })
  .handler(async ({ data, context }) => {
    requirePlacementAdmin(context.user.role);
    const applications = collection<CampusApplication>(context.db, "campus_applications");
    const application = await applications.findOne({ id: data.id });
    if (!application) throw new Error("This application could not be found.");
    if (data.status === "accepted") {
      const existing = await applications.find({ student_id: application.student_id, status: "accepted", id: { $ne: application.id } }).toArray();
      if (existing.length >= 2) throw new Error("The maximum of two accepted campus offers has been reached.");
      const companies = await collection<PlacementCompany>(context.db, "placement_companies").find({ id: { $in: [...existing.map((row) => row.company_id), application.company_id] } }).toArray();
      const tiers = companies.map((company) => tierRank[company.tier]);
      if (tiers.length > 1 && tierRank[companies.find((company) => company.id === application.company_id)?.tier ?? "mass"] < Math.max(...tiers.filter((rank) => rank !== tierRank[companies.find((company) => company.id === application.company_id)?.tier ?? "mass"]))) {
        throw new Error("You can only accept a drive at the same or a higher tier than your accepted offer.");
      }
    }
    await applications.updateOne({ id: data.id }, { $set: { status: data.status, updated_at: new Date().toISOString() } });
    const accepted = await applications.countDocuments({ student_id: application.student_id, status: "accepted" });
    await collection<UserDocument>(context.db, "users").updateOne({ _id: application.student_id }, { $set: { "student.placement_status": accepted ? "placed" : "unplaced", "student.updated_at": new Date().toISOString() } });
    return { ok: true };
  });

export const uploadOfferLetter = createServerFn({ method: "POST" })
  .middleware([requireMongoAuth])
  .inputValidator((data: { applicationId: string; fileName: string; contentBase64: string }) => ({ applicationId: data.applicationId, fileName: data.fileName.replace(/[^a-zA-Z0-9._-]/g, "_"), contentBase64: data.contentBase64 }))
  .handler(async ({ data, context }) => {
    requirePlacementAdmin(context.user.role);
    if (!data.contentBase64 || data.contentBase64.length > 14_000_000) throw new Error("Offer letters must be a PDF under 10 MB.");
    const application = await collection<CampusApplication>(context.db, "campus_applications").findOne({ id: data.applicationId });
    if (!application) throw new Error("This application could not be found.");
    const bytes = Uint8Array.from(atob(data.contentBase64), (character) => character.charCodeAt(0));
    if (bytes.byteLength > 10 * 1024 * 1024 || bytes[0] !== 0x25 || bytes[1] !== 0x50 || bytes[2] !== 0x44 || bytes[3] !== 0x46) throw new Error("Choose a valid PDF under 10 MB.");
    const filePath = `${application.student_id}/${application.id}/${Date.now()}-${data.fileName}`;
    const bucket = getOfferLetterBucket(context.db);
    await new Promise<void>((resolve, reject) => {
      const stream = bucket.openUploadStream(filePath, { metadata: { student_id: application.student_id, application_id: application.id, content_type: "application/pdf" } });
      stream.on("error", reject);
      stream.on("finish", () => resolve());
      stream.end(bytes);
    });
    await collection<CampusApplication>(context.db, "campus_applications").updateOne({ id: application.id }, { $set: { offer_file_path: filePath, updated_at: new Date().toISOString() } });
    return { ok: true };
  });

export const getOfferLetter = createServerFn({ method: "POST" })
  .middleware([requireMongoAuth])
  .inputValidator((data: { applicationId: string }) => ({ applicationId: data.applicationId }))
  .handler(async ({ data, context }) => {
    const application = await collection<CampusApplication>(context.db, "campus_applications").findOne({ id: data.applicationId });
    if (!application?.offer_file_path) throw new Error("This offer letter is not available.");
    if (context.user.role !== "placement_admin" && application.student_id !== context.userId) throw new Error("You cannot view this offer letter.");
    const bucket = getOfferLetterBucket(context.db);
    const stream = bucket.openDownloadStreamByName(application.offer_file_path);
    const chunks: Uint8Array[] = [];
    for await (const chunk of stream) chunks.push(chunk as Uint8Array);
    const bytes = new Uint8Array(chunks.reduce((total, chunk) => total + chunk.byteLength, 0));
    let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
    let binary = "";
    for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return { fileName: application.offer_file_path.split("/").at(-1) ?? "offer-letter.pdf", contentBase64: btoa(binary) };
  });
