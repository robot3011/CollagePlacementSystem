import { useMemo, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from "react";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { ArrowUpRight, BriefcaseBusiness, Building2, CalendarDays, Check, CircleHelp, FileUp, Filter, GraduationCap, LayoutDashboard, LogOut, Plus, Search, ShieldCheck, UserRound, Users, X, Pencil, Trash2, LockKeyhole } from "lucide-react";
import { Button } from "@/components/ui/button";
import { changePassword as changeAccountPassword, signOut as signOutRequest } from "@/lib/auth.functions";
import { applyToDrive, createPlacementDrive, deletePlacementDrive, getOfferLetter, getPlacementWorkspace, updateCampusOutcome, updateDriveStatus, updateOffCampusApplication, saveOffCampusApplication, updatePlacementDrive, updateStudentProfile, uploadOfferLetter } from "@/lib/placement.functions";
import { campusEligibility, tierLabel, type PlacementTier } from "@/lib/placement-rules";

const workspaceQuery = queryOptions({ queryKey: ["placement-workspace"], queryFn: () => getPlacementWorkspace() });

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({
    meta: [
      { title: "Placement workspace · College Placement System" },
      { name: "description", content: "Track placement drives, student applications, and campus recruitment outcomes." },
      { property: "og:title", content: "Placement workspace · College Placement System" },
      { property: "og:description", content: "Campus drives and placement progress in one secure workspace." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(workspaceQuery),
  errorComponent: ({ error }) => <div className="workspace-error" role="alert">{error instanceof Error ? error.message : "This workspace could not load."}</div>,
  notFoundComponent: () => <div className="workspace-error">Workspace not found.</div>,
  component: Dashboard,
});

type Section = "overview" | "drives" | "applications" | "off-campus" | "policy" | "candidates" | "company-management" | "reports" | "profile";

const campusStatuses = ["applied", "shortlisted", "selected", "offer_received", "accepted", "rejected"] as const;
const offCampusStatuses = ["saved", "applied", "interview", "offer", "rejected"] as const;
const statusName = (status: string) => status.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
const dateLabel = (date: string) => new Intl.DateTimeFormat("en", { month: "short", day: "numeric", year: "numeric" }).format(new Date(`${date.slice(0, 10)}T12:00:00`));

function Dashboard() {
  const router = useRouter();
  const { data: workspace } = useSuspenseQuery(workspaceQuery);
  const [section, setSection] = useState<Section>("overview");
  const [search, setSearch] = useState("");
  const [branchFilter, setBranchFilter] = useState("all");
  const [showDriveForm, setShowDriveForm] = useState(false);
  const [studentTab, setStudentTab] = useState<"all" | "open" | "applied">("all");
  const refresh = () => router.invalidate();
  const signOut = async () => {
    await signOutRequest();
    await router.navigate({ to: "/", replace: true });
  };
  const staff = workspace.isPlacementAdmin || workspace.isManagement;
  const placementAdmin = workspace.isPlacementAdmin;
  const management = workspace.isManagement;

  const navigation: { id: Section; label: string; icon: typeof LayoutDashboard; visible: boolean }[] = [
    { id: "overview", label: "Overview", icon: LayoutDashboard, visible: true },
    { id: "drives", label: "Recruitment drives", icon: BriefcaseBusiness, visible: true },
    { id: "applications", label: "Campus applications", icon: Check, visible: true },
    { id: "off-campus", label: "Off-campus tracker", icon: ArrowUpRight, visible: true },
    { id: "policy", label: "Placement policy", icon: CircleHelp, visible: true },
    { id: "profile", label: "Profile & security", icon: UserRound, visible: true },
    { id: "candidates", label: "Candidate search", icon: Users, visible: placementAdmin || management },
    { id: "company-management", label: "Company management", icon: Building2, visible: placementAdmin },
    { id: "reports", label: "Reports & analytics", icon: LayoutDashboard, visible: placementAdmin || management },
  ];

  const visibleCompanies = useMemo(() => {
    const q = search.trim().toLowerCase();
    return workspace.companies.filter((company) => {
      if (studentTab === "open" && !company.is_active) return false;
      const applied = workspace.campusApplications.some((item) => item.company_id === company.id);
      if (studentTab === "applied" && !applied) return false;
      if (q && !`${company.company_name} ${company.job_role} ${company.tier}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [workspace, search, studentTab]);

  const activeApplications = workspace.campusApplications.filter((item) => item.status !== "rejected");
  const accepted = workspace.campusApplications.filter((item) => item.status === "accepted");
  const openDrives = workspace.companies.filter((item) => item.is_active).length;
  const placedCount = workspace.students.filter((item) => item.placement_status === "placed").length;
  const branchStats = Object.entries(workspace.students.reduce<Record<string, { total: number; placed: number }>>((acc, student) => {
    const current = acc[student.branch] ?? { total: 0, placed: 0 };
    current.total += 1;
    if (student.placement_status === "placed") current.placed += 1;
    acc[student.branch] = current;
    return acc;
  }, {})).sort(([a], [b]) => a.localeCompare(b));

  function goTo(id: Section) {
    setSection(id);
    setSearch("");
    setShowDriveForm(false);
  }

  return (
    <div className="workspace-shell">
      <aside className="workspace-sidebar">
        <a className="workspace-brand" href="/dashboard" aria-label="College Placement System home">
          <span className="workspace-brand-mark"><GraduationCap size={20} /></span>
          <span><b>CAREER SERVICES</b><small>PLACEMENT PORTAL</small></span>
        </a>
        <div className="sidebar-caption">WORKSPACE</div>
        <nav aria-label="Workspace navigation" className="sidebar-nav">
          {navigation.filter((item) => item.visible).map(({ id, label, icon: Icon }) => (
            <button type="button" className={`sidebar-link ${section === id ? "active" : ""}`} onClick={() => goTo(id)} key={id}>
              <Icon size={17} strokeWidth={1.8} /><span>{label}</span>{section === id && <span className="nav-active-dot" />}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom"><div className="user-chip"><span className="user-avatar"><UserRound size={16} /></span><span className="user-chip-copy"><b>{workspace.student?.full_name ?? (staff ? "Placement team" : "Student profile")}</b><small>{placementAdmin ? "Placement administrator" : management ? "College management" : workspace.student?.usn ?? "Student account"}</small></span><button type="button" aria-label="Sign out" className="signout-icon" onClick={() => void signOut()} title="Sign out"><LogOut size={16} /></button></div></div>
      </aside>

      <main className="workspace-main">
        <header className="workspace-topbar">
          <div className="breadcrumb-label">PLACEMENT PORTAL <span>/</span> {navigation.find((item) => item.id === section)?.label.toUpperCase()}</div>
          <div className="topbar-actions"><span className="secure-label"><ShieldCheck size={15} /> SECURE WORKSPACE</span><Button variant="outline" size="sm" onClick={() => void signOut()}><LogOut size={15} /> Sign out</Button></div>
        </header>
        <div className="workspace-content">
          {section === "overview" && <Overview workspace={workspace} staff={staff} management={management} openDrives={openDrives} activeApplications={activeApplications.length} accepted={accepted.length} placedCount={placedCount} branchStats={branchStats} onNavigate={goTo} />}
          {section === "drives" && <section className="section-content"><PageHeading eyebrow="CAMPUS RECRUITMENT" title={staff ? "Recruitment drives" : "Find your next opportunity"} subtitle={staff ? "Review the campus recruitment calendar and participating companies." : "Explore open roles and see where you meet the eligibility criteria."} />
            <div className="filter-toolbar"><div className="search-control"><Search size={16} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search company or role" aria-label="Search company or role" /></div>{!staff && <div className="pill-switch" role="group" aria-label="Filter drives">{(["all", "open", "applied"] as const).map((tab) => <button key={tab} type="button" className={studentTab === tab ? "selected" : ""} onClick={() => setStudentTab(tab)}>{tab === "all" ? "All drives" : tab === "open" ? "Open now" : "My applications"}</button>)}</div>}</div>
            {visibleCompanies.length ? <div className="drive-grid">{visibleCompanies.map((company) => {
              const application = workspace.campusApplications.find((item) => item.company_id === company.id);
              const acceptedTiers = accepted.map((item) => workspace.companies.find((c) => c.id === item.company_id)?.tier).filter((tier): tier is PlacementTier => Boolean(tier));
              const eligibility = workspace.student ? campusEligibility({ cgpa: workspace.student.cgpa, cutoff: company.eligibility_cgpa, targetTier: company.tier, acceptedTiers, alreadyApplied: Boolean(application) }) : { ok: false, reason: "Register your student profile first" };
              return <DriveCard key={company.id} company={company} isStaff={staff} application={application} eligible={eligibility.ok} reason={eligibility.reason} onApply={async () => {
                try { await applyToDrive({ data: { companyId: company.id } }); toast.success(`Applied to ${company.company_name}`); await refresh(); }
                catch (error) { toast.error(error instanceof Error ? error.message : "Could not submit application."); }
              }} />;
            })}</div> : <EmptyState title="No matching drives" detail="Try a different search or check back as recruitment dates are added." />}
          </section>}
          {section === "applications" && <section className="section-content"><PageHeading eyebrow="YOUR PLACEMENT JOURNEY" title={staff ? "Campus applications" : "Application tracker"} subtitle={staff ? "Review student progress and keep outcomes up to date." : `${workspace.campusApplications.length} campus application${workspace.campusApplications.length === 1 ? "" : "s"} on your record.`} />
            <div className="table-wrap"><table><thead><tr><th>Company / role</th>{staff && <th>Candidate</th>}<th>Applied on</th><th>Stage</th><th>Offer letter</th>{placementAdmin && <th>Update stage</th>}</tr></thead><tbody>{workspace.campusApplications.map((application) => {
              const company = workspace.companies.find((item) => item.id === application.company_id);
              const student = workspace.students.find((item) => item.id === application.student_id);
              return <tr key={application.id}><td><b>{company?.company_name ?? "Company"}</b><small>{company?.job_role ?? "Campus role"}</small></td>{staff && <td><b>{student?.full_name ?? "Student"}</b><small>{student?.usn ?? ""}</small></td>}<td>{dateLabel(application.applied_at)}</td><td><StatusPill status={application.status} /></td><td>{application.offer_file_path ? <Button size="sm" variant="outline" onClick={async () => { try { const file = await getOfferLetter({ data: { applicationId: application.id } }); const binary = atob(file.contentBase64); const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0)); const url = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" })); window.open(url, "_blank", "noopener,noreferrer"); window.setTimeout(() => URL.revokeObjectURL(url), 60_000); } catch { toast.error("This offer letter is not available."); } }}>View PDF</Button> : <span className="quiet-cell">Not available</span>}</td>{placementAdmin && <td><select aria-label={`Update status for ${company?.company_name ?? "application"}`} value={application.status} onChange={async (event) => { try { await updateCampusOutcome({ data: { id: application.id, status: event.target.value as typeof campusStatuses[number] } }); toast.success("Application outcome updated."); await refresh(); } catch (error) { toast.error(error instanceof Error ? error.message : "Could not update outcome."); } }}>{campusStatuses.map((status) => <option key={status} value={status}>{statusName(status)}</option>)}</select></td>}</tr>;
            })}</tbody></table></div>{workspace.campusApplications.length === 0 && <EmptyState title="No campus applications yet" detail="Applications to campus drives will appear here." />}
          </section>}
          {section === "off-campus" && <OffCampusPanel applications={workspace.offCampusApplications} refresh={refresh} isStaff={staff} />}
          {section === "policy" && <PolicyPage />}
          {section === "company-management" && placementAdmin && <CompanyManagement companies={workspace.companies} applications={workspace.campusApplications} showForm={showDriveForm} setShowForm={setShowDriveForm} refresh={refresh} />}
          {section === "candidates" && staff && <CandidateSearch students={workspace.students} applications={workspace.campusApplications} companies={workspace.companies} search={search} setSearch={setSearch} branch={branchFilter} setBranch={setBranchFilter} placementAdmin={placementAdmin} refresh={refresh} />}
          {section === "reports" && staff && <ReportsPanel students={workspace.students} companies={workspace.companies} applications={workspace.campusApplications} branchStats={branchStats} placedCount={placedCount} acceptedCount={accepted.length} />}
          {section === "profile" && <ProfilePanel student={workspace.student} refresh={refresh} />}
        </div>
      </main>
    </div>
  );
}

type Workspace = Awaited<ReturnType<typeof getPlacementWorkspace>>;

function Overview({ workspace, staff, management, openDrives, activeApplications, accepted, placedCount, branchStats, onNavigate }: { workspace: Workspace; staff: boolean; management: boolean; openDrives: number; activeApplications: number; accepted: number; placedCount: number; branchStats: [string, { total: number; placed: number }][]; onNavigate: (section: Section) => void }) {
  const headingName = workspace.student?.full_name?.split(" ")[0] ?? (staff ? "team" : "there");
  const atRisk = workspace.students.filter((student) => Number(student.cgpa) >= 0 && Number(student.cgpa) < 7).length;
  return <section className="section-content">
    <div className="welcome-band"><div><p className="eyebrow">{staff ? management ? "COLLEGE-WIDE PLACEMENT VIEW" : "RECRUITMENT OVERVIEW" : "YOUR CAREER, IN MOTION"}</p><h1>{staff ? "Good morning, " : "Welcome back, "}<span>{headingName}.</span></h1><p>{staff ? "A clear view of current recruitment activity and student outcomes." : "Your opportunities and next steps, all in one place."}</p></div><span className="welcome-icon"><GraduationCap size={25} /></span></div>
    {!staff && !workspace.student && <div className="callout-warning" role="status"><span className="callout-icon"><CircleHelp size={18} /></span><span><b>Student details not linked yet</b><small>Sign out and register with your university information to browse eligible drives.</small></span></div>}
    <div className="metric-grid">{(staff ? [
      { label: "Open recruitment drives", value: openDrives, icon: BriefcaseBusiness, trend: "Active now" },
      { label: "Registered students", value: workspace.students.length, icon: Users, trend: "Across all branches" },
      { label: "Campus applications", value: workspace.campusApplications.length, icon: ArrowUpRight, trend: `${activeApplications} in progress` },
      { label: "Accepted offers", value: accepted, icon: Check, trend: `${placedCount} students placed` },
    ] : [
      { label: "Open drives", value: openDrives, icon: BriefcaseBusiness, trend: "Available to explore" },
      { label: "Campus applications", value: workspace.campusApplications.length, icon: ArrowUpRight, trend: `${activeApplications} active` },
      { label: "Accepted offers", value: accepted, icon: Check, trend: accepted >= 2 ? "Campus offer limit reached" : `${2 - accepted} campus offer${2 - accepted === 1 ? "" : "s"} available` },
      { label: "Off-campus roles", value: workspace.offCampusApplications.length, icon: Building2, trend: "In your tracker" },
    ]).map(({ label, value, icon: Icon, trend }, i) => <div className="metric-card" key={label}><div className={`metric-icon metric-${i + 1}`}><Icon size={18} /></div><div className="metric-label">{label}</div><div className="metric-value">{value}</div><div className="metric-trend"><span className="trend-dot" />{trend}</div></div>)}</div>
    <div className="overview-columns"><div className="overview-primary"><div className="panel-heading"><div><span className="eyebrow">{staff ? "RECRUITMENT CALENDAR" : "YOUR NEXT STEP"}</span><h2>{staff ? "Upcoming campus drives" : "Open campus drives"}</h2></div><Button variant="ghost" size="sm" onClick={() => onNavigate("drives")}>View all <ArrowRightSmall /></Button></div>
      {workspace.companies.filter((company) => company.is_active).slice(0, 4).map((company) => <div className="compact-drive" key={company.id}><span className="compact-drive-mark"><Building2 size={18} /></span><span className="compact-drive-name"><b>{company.company_name}</b><small>{company.job_role}</small></span><span className="compact-drive-tier">{company.tier.toUpperCase()}</span><span className="compact-drive-date"><CalendarDays size={14} />{dateLabel(company.drive_date)}</span></div>)}
      {openDrives === 0 && <p className="empty-inline">No active drives have been added yet.</p>}
    </div><aside className="overview-secondary"><div className="panel-heading"><div><span className="eyebrow">{staff ? "AT A GLANCE" : "PLACEMENT SNAPSHOT"}</span><h2>{staff ? "Branch activity" : "Application progress"}</h2></div></div>
      {staff ? <>{branchStats.slice(0, 5).map(([branch, stat]) => <div className="branch-meter" key={branch}><div><b>{branch}</b><span>{stat.placed} / {stat.total} placed</span></div><span className="meter-track"><i style={{ width: `${stat.total ? (stat.placed / stat.total) * 100 : 0}%` }} /></span></div>)}<Button variant="outline" className="full-width" onClick={() => onNavigate("reports")}>View placement reports <ArrowRightSmall /></Button></> : <><ProgressStep label="Applications submitted" count={workspace.campusApplications.length} total={Math.max(1, openDrives)} color="teal" /><ProgressStep label="Shortlisted" count={workspace.campusApplications.filter((app) => app.status === "shortlisted").length} total={Math.max(1, workspace.campusApplications.length)} color="blue" /><ProgressStep label="Offers received" count={workspace.campusApplications.filter((app) => app.status === "offer_received" || app.status === "accepted").length} total={Math.max(1, workspace.campusApplications.length)} color="amber" /><Button variant="outline" className="full-width" onClick={() => onNavigate("applications")}>View application tracker <ArrowRightSmall /></Button></>}
    </aside></div>
    {staff && <div className="footer-insight"><span className="insight-icon"><Filter size={16} /></span><span><b>{atRisk} students below a 7.0 CGPA</b><small>Review eligibility requirements before opening new drives.</small></span><button type="button" onClick={() => onNavigate("candidates")} aria-label="View candidate list"><ArrowRightSmall /></button></div>}
  </section>;
}

function ArrowRightSmall() { return <ArrowUpRight size={15} />; }

function PageHeading({ eyebrow, title, subtitle, action }: { eyebrow: string; title: string; subtitle: string; action?: ReactNode }) {
  return <div className="page-heading"><div><p className="eyebrow">{eyebrow}</p><h1>{title}</h1><p>{subtitle}</p></div>{action}</div>;
}

function DriveCard({ company, isStaff, application, eligible, reason, onApply }: { company: Workspace["companies"][number]; isStaff: boolean; application: Workspace["campusApplications"][number] | undefined; eligible: boolean; reason: string | undefined; onApply: () => void }) {
  const [busy, setBusy] = useState(false);
  return <article className="drive-card"><div className="drive-card-top"><span className="drive-company-mark"><Building2 size={21} /></span><StatusPill status={company.is_active ? "open" : "closed"} /></div><p className="tier-caption">{tierLabel[company.tier]}</p><h2>{company.company_name}</h2><p className="drive-role">{company.job_role}</p><p className="drive-description">{company.job_description}</p><div className="drive-facts"><span><span>MINIMUM CGPA</span><b>{company.eligibility_cgpa.toFixed(2)}</b></span><span><span>DRIVE DATE</span><b><CalendarDays size={14} />{dateLabel(company.drive_date)}</b></span></div>{application ? <div className="drive-card-bottom"><StatusPill status={application.status} /><span className="application-note">Your application</span></div> : isStaff ? <div className="drive-card-bottom"><span className="quiet-cell">{company.is_active ? "Taking applications" : "Drive closed"}</span></div> : <div className="drive-card-bottom"><Button size="sm" disabled={!eligible || busy || !company.is_active} onClick={async () => { setBusy(true); try { await onApply(); } finally { setBusy(false); } }}>{busy ? "Applying…" : "Apply now"} <ArrowUpRight size={15} /></Button><span className={`eligibility-note ${eligible ? "is-eligible" : ""}`}>{eligible ? <><Check size={13} /> Eligible</> : reason}</span></div>}</article>;
}

function StatusPill({ status }: { status: string }) {
  const normalized = status.toLowerCase().replaceAll("_", "-");
  return <span className={`status-pill status-${normalized}`}><span />{statusName(status)}</span>;
}

function EmptyState({ title, detail }: { title: string; detail: string }) {
  return <div className="empty-state"><span><BriefcaseBusiness size={21} /></span><h3>{title}</h3><p>{detail}</p></div>;
}

function OffCampusPanel({ applications, refresh, isStaff }: { applications: Workspace["offCampusApplications"]; refresh: () => void; isStaff: boolean }) {
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    const form = new FormData(event.currentTarget);
    try {
      await saveOffCampusApplication({ data: { companyName: String(form.get("companyName")), jobRole: String(form.get("jobRole")), appliedAt: String(form.get("appliedAt")), notes: String(form.get("notes")) } });
      toast.success("Off-campus application saved."); setAdding(false); refresh();
    } catch { toast.error("Could not save this application."); } finally { setBusy(false); }
  }
  return <section className="section-content"><PageHeading eyebrow={isStaff ? "STUDENT PLACEMENT RECORDS" : "YOUR INDEPENDENT SEARCH"} title="Off-campus tracker" subtitle={isStaff ? "Review off-campus opportunities recorded by students." : "Keep external applications, interviews, and offers organized."} action={!isStaff && <Button onClick={() => setAdding((open) => !open)}>{adding ? <X size={16} /> : <Plus size={16} />}{adding ? "Cancel" : "Add application"}</Button>} />
    {adding && <form className="inline-form-panel" onSubmit={submit}><div className="panel-heading"><div><span className="eyebrow">NEW ENTRY</span><h2>Add an application</h2></div></div><div className="form-grid-two"><label>Company name<input name="companyName" required placeholder="Company" /></label><label>Job role<input name="jobRole" required placeholder="Role title" /></label><label>Applied date<input name="appliedAt" type="date" required defaultValue={new Date().toISOString().slice(0, 10)} /></label><label>Notes<input name="notes" placeholder="Optional details" /></label></div><Button type="submit" disabled={busy}>{busy ? "Saving…" : "Save application"}</Button></form>}
    {applications.length ? <div className="application-list">{applications.map((application) => <article className="application-card" key={application.id}><span className="application-logo"><Building2 size={18} /></span><span className="application-info"><b>{application.company_name}</b><small>{application.job_role} · Applied {dateLabel(application.applied_at)}</small>{application.notes && <small>{application.notes}</small>}</span>{isStaff ? <StatusPill status={application.status} /> : <select aria-label={`Status for ${application.company_name}`} value={application.status} onChange={async (event) => { try { await updateOffCampusApplication({ data: { id: application.id, status: event.target.value as typeof offCampusStatuses[number], notes: application.notes } }); toast.success("Tracker updated."); refresh(); } catch { toast.error("Could not update tracker."); } }}>{offCampusStatuses.map((status) => <option key={status} value={status}>{statusName(status)}</option>)}</select>}</article>)}</div> : <EmptyState title={isStaff ? "No off-campus records" : "Your tracker is ready"} detail={isStaff ? "Student off-campus applications will appear here." : "Add an off-campus application to follow its progress here."} />}</section>;
}

function CandidateSearch({ students, applications, companies, search, setSearch, branch, setBranch, placementAdmin, refresh }: { students: Workspace["students"]; applications: Workspace["campusApplications"]; companies: Workspace["companies"]; search: string; setSearch: (value: string) => void; branch: string; setBranch: (value: string) => void; placementAdmin: boolean; refresh: () => void }) {
  const branches = Array.from(new Set(students.map((student) => student.branch))).sort();
  const courses = Array.from(new Set(students.map((student) => student.course))).sort();
  const sections = Array.from(new Set(students.map((student) => student.section))).sort();
  const [course, setCourse] = useState("all");
  const [section, setSection] = useState("all");
  const [status, setStatus] = useState("all");
  const filtered = students.filter((student) => {
    const q = search.trim().toLowerCase();
    return (branch === "all" || student.branch === branch) && (course === "all" || student.course === course) && (section === "all" || student.section === section) && (status === "all" || student.placement_status === status) && (!q || `${student.full_name} ${student.usn} ${student.email} ${student.course} ${student.branch} ${student.section}`.toLowerCase().includes(q));
  });
  return <section className="section-content"><PageHeading eyebrow="STUDENT RECORDS" title="Candidate search" subtitle="Filter the student register and review placement status." /><div className="filter-toolbar"><div className="search-control"><Search size={16} /><input aria-label="Search candidates" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Name, university number, email…" /></div><select aria-label="Filter candidates by branch" value={branch} onChange={(event) => setBranch(event.target.value)}><option value="all">All branches</option>{branches.map((item) => <option key={item}>{item}</option>)}</select><select aria-label="Filter candidates by course" value={course} onChange={(event) => setCourse(event.target.value)}><option value="all">All courses</option>{courses.map((item) => <option key={item}>{item}</option>)}</select><select aria-label="Filter candidates by section" value={section} onChange={(event) => setSection(event.target.value)}><option value="all">All sections</option>{sections.map((item) => <option key={item}>{item}</option>)}</select><select aria-label="Filter candidates by placement status" value={status} onChange={(event) => setStatus(event.target.value)}><option value="all">All statuses</option><option value="placed">Placed</option><option value="unplaced">Unplaced</option></select></div>
    <div className="table-wrap"><table><thead><tr><th>Student</th><th>Course / branch</th><th>Section</th><th>CGPA</th><th>Placement status</th><th>Applications</th></tr></thead><tbody>{filtered.map((student) => <tr key={student.id}><td><b>{student.full_name}</b><small>{student.usn} · {student.email}</small></td><td>{student.course} · {student.branch}</td><td>{student.section}</td><td>{student.cgpa.toFixed(2)}</td><td><StatusPill status={student.placement_status} /></td><td>{applications.filter((app) => app.student_id === student.id).length}</td></tr>)}</tbody></table></div>
    {placementAdmin && applications.length > 0 && <div className="panel-heading candidate-outcomes-heading"><div><span className="eyebrow">APPLICATION OUTCOMES</span><h2>Recent campus applications</h2></div></div>}
    {placementAdmin && applications.slice(0, 8).map((application) => { const company = companies.find((item) => item.id === application.company_id); const student = students.find((item) => item.id === application.student_id); return <CandidateOutcomeRow key={application.id} application={application} companyName={company?.company_name ?? "Company"} studentName={student?.full_name ?? "Student"} refresh={refresh} />; })}
  </section>;
}

function CandidateOutcomeRow({ application, companyName, studentName, refresh }: { application: Workspace["campusApplications"][number]; companyName: string; studentName: string; refresh: () => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (file.type !== "application/pdf" || file.size > 10 * 1024 * 1024) { toast.error("Choose a PDF under 10 MB."); return; }
    setBusy(true);
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      let binary = "";
      for (let offset = 0; offset < bytes.length; offset += 0x8000) binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
      await uploadOfferLetter({ data: { applicationId: application.id, fileName: file.name, contentBase64: btoa(binary) } });
      toast.success("Private offer letter attached.");
      refresh();
    } catch (error) { toast.error(error instanceof Error ? error.message : "Offer letter upload failed."); }
    setBusy(false);
    event.target.value = "";
  }
  return <div className="outcome-row"><span><b>{studentName}</b><small>{companyName}</small></span><StatusPill status={application.status} /><label className="upload-label"><input ref={inputRef} aria-label={`Upload offer letter for ${studentName} at ${companyName}`} type="file" accept="application/pdf" onChange={upload} /><Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => inputRef.current?.click()}>{busy ? "Uploading…" : <><FileUp size={15} /> {application.offer_file_path ? "Replace PDF" : "Upload PDF"}</>}</Button></label></div>;
}

function CompanyManagement({ companies, applications, showForm, setShowForm, refresh }: { companies: Workspace["companies"]; applications: Workspace["campusApplications"]; showForm: boolean; setShowForm: (show: boolean) => void; refresh: () => void }) {
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<Workspace["companies"][number] | null>(null);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true);
    const form = new FormData(event.currentTarget);
    try {
      const values = { companyName: String(form.get("companyName")), tier: String(form.get("tier")) as PlacementTier, jobRole: String(form.get("jobRole")), jobDescription: String(form.get("jobDescription")), eligibilityCgpa: Number(form.get("eligibilityCgpa")), driveDate: String(form.get("driveDate")) };
      if (editing) { await updatePlacementDrive({ data: { id: editing.id, ...values } }); toast.success("Recruitment drive updated."); }
      else { await createPlacementDrive({ data: values }); toast.success("Recruitment drive created."); }
      setShowForm(false); setEditing(null); refresh();
    } catch { toast.error("Could not create this drive."); } finally { setBusy(false); }
  }
  return <section className="section-content"><PageHeading eyebrow="DRIVE ADMINISTRATION" title="Company management" subtitle="Create campus drives and update company recruitment details." action={<Button onClick={() => { setEditing(null); setShowForm(!showForm); }}>{showForm ? <X size={16} /> : <Plus size={16} />}{showForm ? "Cancel" : "Add a drive"}</Button>} />
    {showForm && <form className="inline-form-panel" onSubmit={submit}><div className="panel-heading"><div><span className="eyebrow">{editing ? "EDIT CAMPUS DRIVE" : "NEW CAMPUS DRIVE"}</span><h2>Drive details</h2></div></div><div className="form-grid-two"><label>Company name<input name="companyName" required defaultValue={editing?.company_name ?? ""} placeholder="Company" /></label><label>Job role<input name="jobRole" required defaultValue={editing?.job_role ?? ""} placeholder="Role title" /></label><label>Tier<select name="tier" defaultValue={editing?.tier ?? "mass"}><option value="mass">Mass recruiter · Tier 1</option><option value="core">Core company · Tier 2</option><option value="dream">Dream company · Tier 3</option></select></label><label>Minimum CGPA<input name="eligibilityCgpa" type="number" min="0" max="10" step="0.01" required defaultValue={editing?.eligibility_cgpa ?? ""} placeholder="e.g. 7.0" /></label><label>Drive date<input name="driveDate" type="date" required defaultValue={editing?.drive_date ?? ""} /></label><label className="wide-field">Job description<textarea name="jobDescription" required rows={3} defaultValue={editing?.job_description ?? ""} placeholder="Role, skills, and other requirements" /></label></div><Button type="submit" disabled={busy}>{busy ? "Saving…" : editing ? "Save changes" : "Publish drive"} <ArrowUpRight size={15} /></Button></form>}
    <div className="table-wrap"><table><thead><tr><th>Company</th><th>Role</th><th>Tier</th><th>Minimum CGPA</th><th>Drive date</th><th>Applicants</th><th>Availability</th><th>Actions</th></tr></thead><tbody>{companies.map((company) => <tr key={company.id}><td><b>{company.company_name}</b></td><td>{company.job_role}</td><td>{company.tier.toUpperCase()}</td><td>{company.eligibility_cgpa.toFixed(2)}</td><td>{dateLabel(company.drive_date)}</td><td>{applications.filter((app) => app.company_id === company.id).length}</td><td><StatusPill status={company.is_active ? "open" : "closed"} /></td><td className="table-actions"><Button size="sm" variant="outline" aria-label={`Edit ${company.company_name}`} onClick={() => { setEditing(company); setShowForm(true); }}><Pencil size={14} />Edit</Button><Button size="sm" variant="outline" onClick={async () => { try { await updateDriveStatus({ data: { id: company.id, isActive: !company.is_active } }); toast.success(company.is_active ? "Drive closed." : "Drive reopened."); refresh(); } catch { toast.error("Could not update drive."); } }}>{company.is_active ? "Close drive" : "Reopen"}</Button><Button size="sm" variant="ghost" aria-label={`Delete ${company.company_name}`} onClick={async () => { if (!window.confirm(`Delete the ${company.company_name} drive? Drives with applications cannot be removed.`)) return; try { await deletePlacementDrive({ data: { id: company.id } }); toast.success("Drive removed."); refresh(); } catch (error) { toast.error(error instanceof Error ? error.message : "Could not remove this drive."); } }}><Trash2 size={14} /></Button></td></tr>)}</tbody></table></div>{companies.length === 0 && <EmptyState title="No campus drives yet" detail="Add a drive to start coordinating campus recruitment." />}</section>;
}

function ProfilePanel({ student, refresh }: { student: Workspace["student"]; refresh: () => void }) {
  const [busy, setBusy] = useState(false);
  const [passwordBusy, setPasswordBusy] = useState(false);
  async function saveName(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true);
    const form = new FormData(event.currentTarget);
    try { await updateStudentProfile({ data: { fullName: String(form.get("fullName") ?? "") } }); toast.success("Profile updated."); refresh(); }
    catch (error) { toast.error(error instanceof Error ? error.message : "Could not update profile."); }
    finally { setBusy(false); }
  }
  async function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setPasswordBusy(true);
    const passwordForm = event.currentTarget;
    const form = new FormData(event.currentTarget);
    const password = String(form.get("newPassword") ?? "");
    if (password.length < 8) { toast.error("Use at least 8 characters for your password."); setPasswordBusy(false); return; }
    try { await changeAccountPassword({ data: { password } }); passwordForm.reset(); toast.success("Password changed."); }
    catch (error) { toast.error(error instanceof Error ? error.message : "Could not change password."); }
    finally { setPasswordBusy(false); }
  }
  return <section className="section-content"><PageHeading eyebrow="ACCOUNT SETTINGS" title="Profile & security" subtitle="Manage your account details and sign-in security." /><div className="profile-grid"><form className="profile-panel" onSubmit={saveName}><div className="panel-heading"><div><span className="eyebrow">PERSONAL DETAILS</span><h2>Profile</h2></div><UserRound size={20} /></div>{student ? <><label>Full name<input name="fullName" required minLength={2} maxLength={120} defaultValue={student.full_name} /></label><label>Email address<input value={student.email} readOnly /></label><div className="profile-academics"><span><small>UNIVERSITY NUMBER</small><b>{student.usn}</b></span><span><small>COURSE / BRANCH</small><b>{student.course} · {student.branch}</b></span><span><small>SECTION · CGPA</small><b>{student.section} · {student.cgpa.toFixed(2)}</b></span><span><small>PLACEMENT STATUS</small><StatusPill status={student.placement_status} /></span></div><Button type="submit" disabled={busy}>{busy ? "Saving…" : "Save profile"}</Button></> : <p className="quiet-cell">This account does not have a student record. Contact your placement administrator to update staff details.</p>}</form><form className="profile-panel" onSubmit={changePassword}><div className="panel-heading"><div><span className="eyebrow">SIGN-IN SECURITY</span><h2>Change password</h2></div><LockKeyhole size={20} /></div><p className="profile-help">Choose a password with at least 8 characters.</p><label>New password<input name="newPassword" type="password" minLength={8} autoComplete="new-password" required /></label><Button type="submit" disabled={passwordBusy}>{passwordBusy ? "Updating…" : "Update password"}</Button></form></div></section>;
}

function ReportsPanel({ students, companies, applications, branchStats, placedCount, acceptedCount }: { students: Workspace["students"]; companies: Workspace["companies"]; applications: Workspace["campusApplications"]; branchStats: [string, { total: number; placed: number }][]; placedCount: number; acceptedCount: number }) {
  const max = Math.max(1, ...branchStats.map(([, values]) => values.total));
  const tierCounts = (["mass", "core", "dream"] as const).map((tier) => ({ tier, count: companies.filter((company) => company.tier === tier).length }));
  return <section className="section-content"><PageHeading eyebrow="COLLEGE-WIDE VIEW" title="Reports & analytics" subtitle="A concise view of placement outcomes and recruitment activity." />
    <div className="metric-grid reports-metrics">{[{ label: "Students on record", value: students.length }, { label: "Placed students", value: placedCount }, { label: "Accepted offers", value: acceptedCount }, { label: "Applications logged", value: applications.length }].map((item, i) => <div key={item.label} className="metric-card"><div className={`metric-icon metric-${i + 1}`}><ArrowUpRight size={18} /></div><div className="metric-label">{item.label}</div><div className="metric-value">{item.value}</div><div className="metric-trend">{item.label === "Placed students" ? `${students.length ? Math.round((placedCount / students.length) * 100) : 0}% of registered students` : "Current records"}</div></div>)}</div>
    <div className="report-grid"><div className="report-panel"><div className="panel-heading"><div><span className="eyebrow">STUDENT OUTCOMES</span><h2>Branch-wise placement</h2></div></div>{branchStats.length ? branchStats.map(([branch, item]) => <div className="report-bar-row" key={branch}><span>{branch}</span><span className="report-bar"><i style={{ width: `${(item.placed / max) * 100}%` }} /></span><b>{item.placed}<small> / {item.total}</small></b></div>) : <p className="empty-inline">Student data will appear as students register.</p>}</div>
      <div className="report-panel"><div className="panel-heading"><div><span className="eyebrow">COMPANY MIX</span><h2>Drive categories</h2></div></div>{tierCounts.map((item) => <div className="tier-stat" key={item.tier}><span className={`tier-dot tier-${item.tier}`} /><span>{tierLabel[item.tier]}</span><b>{item.count}</b></div>)}<div className="report-total"><span>Total listed companies</span><b>{companies.length}</b></div></div></div>
  </section>;
}

function ProgressStep({ label, count, total, color }: { label: string; count: number; total: number; color: string }) {
  const percent = Math.min(100, (count / total) * 100);
  return <div className="progress-step"><div><span>{label}</span><b>{count}</b></div><span className={`progress-track ${color}`}><i style={{ width: `${percent}%` }} /></span></div>;
}

function PolicyPage() {
  const policies = [
    ["Eligibility", "Students need to meet the minimum CGPA and any role-specific criteria shown on each campus drive."],
    ["Tier progression", "After accepting a campus offer, apply only to drives at the same or a higher tier. A Core or Dream offer does not allow applying to a Mass-tier drive."],
    ["Accepted offers", "A student may accept up to two campus offers. Applications that would exceed this limit are blocked."],
    ["Application accuracy", "Keep application information accurate and use the off-campus tracker to maintain your independent search history."],
    ["Offer documents", "Offer letters are private documents. They are available only to their student and authorized placement administrators."],
  ];
  return <section className="section-content"><PageHeading eyebrow="PLACEMENT GUIDELINES" title="Placement policy" subtitle="The principles that guide campus recruitment and application eligibility." /><div className="policy-list">{policies.map(([title, body], i) => <article className="policy-row" key={title}><span className="policy-number">0{i + 1}</span><div><h2>{title}</h2><p>{body}</p></div></article>)}</div><div className="policy-note"><ShieldCheck size={18} /><span><b>Applied consistently</b><small>Eligibility is checked when an application is submitted, not only when a button is pressed.</small></span></div></section>;
}
