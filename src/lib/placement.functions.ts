import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";

type CampusStatus = Database["public"]["Enums"]["campus_application_status"];
type OffCampusStatus = Database["public"]["Enums"]["off_campus_status"];
type PlacementTier = Database["public"]["Enums"]["placement_tier"];

export const getPlacementWorkspace = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const [studentResult, rolesResult, companiesResult, campusResult, offCampusResult, studentsResult] = await Promise.all([
      supabase.from("student_records").select("*").eq("id", userId).maybeSingle(),
      supabase.from("user_roles").select("role").eq("user_id", userId),
      supabase.from("placement_companies").select("*").order("drive_date"),
      supabase.from("campus_applications").select("*, placement_companies(*)").order("applied_at", { ascending: false }),
      supabase.from("off_campus_applications").select("*").order("updated_at", { ascending: false }),
      supabase.from("student_records").select("*").order("branch").order("full_name"),
    ]);
    const error = [studentResult, rolesResult, companiesResult, campusResult, offCampusResult, studentsResult].find((result) => result.error)?.error;
    if (error) throw new Error("Unable to load the placement workspace.");
    const roles = (rolesResult.data ?? []).map((item) => item.role);
    return {
      userId,
      student: studentResult.data,
      roles,
      isPlacementAdmin: roles.includes("placement_admin" as const),
      isManagement: roles.includes("management" as const),
      companies: companiesResult.data ?? [],
      campusApplications: campusResult.data ?? [],
      offCampusApplications: offCampusResult.data ?? [],
      students: studentsResult.data ?? [],
    };
  });

export const applyToDrive = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { companyId: string }) => data)
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("campus_applications").insert({
      company_id: data.companyId,
      student_id: context.userId,
      status: "applied",
    });
    if (error) throw new Error(error.message.includes("maximum") || error.message.includes("tier") || error.message.includes("CGPA") ? error.message : "Unable to apply. Check your eligibility and try again.");
    return { ok: true };
  });

export const saveOffCampusApplication = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { companyName: string; jobRole: string; appliedAt: string; notes: string }) => data)
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("off_campus_applications").insert({
      company_name: data.companyName,
      job_role: data.jobRole,
      applied_at: data.appliedAt,
      notes: data.notes,
      student_id: context.userId,
    });
    if (error) throw new Error("Unable to save this application.");
    return { ok: true };
  });

export const updateStudentProfile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { fullName: string }) => {
    const fullName = data.fullName.trim();
    if (fullName.length < 2 || fullName.length > 120) throw new Error("Enter a name between 2 and 120 characters.");
    return { fullName };
  })
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("student_records").update({ full_name: data.fullName }).eq("id", context.userId);
    if (error) throw new Error("Unable to update your profile.");
    return { ok: true };
  });

export const updateOffCampusApplication = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { id: string; status: OffCampusStatus; notes: string }) => data)
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("off_campus_applications").update({ status: data.status, notes: data.notes }).eq("id", data.id);
    if (error) throw new Error("Unable to update this application.");
    return { ok: true };
  });

export const createPlacementDrive = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { companyName: string; tier: PlacementTier; jobRole: string; jobDescription: string; eligibilityCgpa: number; driveDate: string }) => data)
  .handler(async ({ data, context }) => {
    const { data: role } = await context.supabase.from("user_roles").select("role").eq("user_id", context.userId).eq("role", "placement_admin").maybeSingle();
    if (!role) throw new Error("Only placement administrators can manage drives.");
    const { error } = await context.supabase.from("placement_companies").insert({
      company_name: data.companyName,
      tier: data.tier,
      job_role: data.jobRole,
      job_description: data.jobDescription,
      eligibility_cgpa: data.eligibilityCgpa,
      drive_date: data.driveDate,
      created_by: context.userId,
    });
    if (error) throw new Error("Unable to create this drive.");
    return { ok: true };
  });

export const updatePlacementDrive = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { id: string; companyName: string; tier: PlacementTier; jobRole: string; jobDescription: string; eligibilityCgpa: number; driveDate: string }) => {
    if (!data.id || !data.companyName.trim() || !data.jobRole.trim() || !data.jobDescription.trim()) throw new Error("Complete all drive details.");
    if (!["mass", "core", "dream"].includes(data.tier)) throw new Error("Choose a valid drive tier.");
    if (!Number.isFinite(data.eligibilityCgpa) || data.eligibilityCgpa < 0 || data.eligibilityCgpa > 10) throw new Error("Enter a CGPA from 0 to 10.");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data.driveDate)) throw new Error("Choose a valid drive date.");
    return { ...data, companyName: data.companyName.trim(), jobRole: data.jobRole.trim(), jobDescription: data.jobDescription.trim() };
  })
  .handler(async ({ data, context }) => {
    const { data: role } = await context.supabase.from("user_roles").select("role").eq("user_id", context.userId).eq("role", "placement_admin").maybeSingle();
    if (!role) throw new Error("Only placement administrators can manage drives.");
    const { error } = await context.supabase.from("placement_companies").update({
      company_name: data.companyName,
      tier: data.tier,
      job_role: data.jobRole,
      job_description: data.jobDescription,
      eligibility_cgpa: data.eligibilityCgpa,
      drive_date: data.driveDate,
    }).eq("id", data.id);
    if (error) throw new Error("Unable to update this drive.");
    return { ok: true };
  });

export const deletePlacementDrive = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { id: string }) => data)
  .handler(async ({ data, context }) => {
    const { data: role } = await context.supabase.from("user_roles").select("role").eq("user_id", context.userId).eq("role", "placement_admin").maybeSingle();
    if (!role) throw new Error("Only placement administrators can remove drives.");
    const { error } = await context.supabase.from("placement_companies").delete().eq("id", data.id);
    if (error) throw new Error("This drive cannot be removed while applications are attached.");
    return { ok: true };
  });

export const updateDriveStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { id: string; isActive: boolean }) => data)
  .handler(async ({ data, context }) => {
    const { data: role } = await context.supabase.from("user_roles").select("role").eq("user_id", context.userId).eq("role", "placement_admin").maybeSingle();
    if (!role) throw new Error("Only placement administrators can manage drives.");
    const { error } = await context.supabase.from("placement_companies").update({ is_active: data.isActive }).eq("id", data.id);
    if (error) throw new Error("Unable to update this drive.");
    return { ok: true };
  });

export const updateCampusOutcome = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { id: string; status: CampusStatus }) => data)
  .handler(async ({ data, context }) => {
    const { data: role } = await context.supabase.from("user_roles").select("role").eq("user_id", context.userId).eq("role", "placement_admin").maybeSingle();
    if (!role) throw new Error("Only placement administrators can update campus outcomes.");
    const { error } = await context.supabase.from("campus_applications").update({ status: data.status }).eq("id", data.id);
    if (error) throw new Error(error.message.includes("maximum") ? error.message : "Unable to update this outcome.");
    return { ok: true };
  });

export const attachOfferLetter = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { applicationId: string; filePath: string }) => data)
  .handler(async ({ data, context }) => {
    const { data: role } = await context.supabase.from("user_roles").select("role").eq("user_id", context.userId).eq("role", "placement_admin").maybeSingle();
    if (!role) throw new Error("Only placement administrators can attach offer letters.");
    const { data: application, error: applicationError } = await context.supabase.from("campus_applications").select("student_id").eq("id", data.applicationId).maybeSingle();
    if (applicationError || !application || !data.filePath.startsWith(`${application.student_id}/${data.applicationId}/`)) throw new Error("Offer letter path does not match this application.");
    const { error } = await context.supabase.from("campus_applications").update({ offer_file_path: data.filePath }).eq("id", data.applicationId);
    if (error) throw new Error("Unable to attach this offer letter.");
    return { ok: true };
  });
