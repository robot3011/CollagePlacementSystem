import { useEffect, useState, type FormEvent } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { ArrowRight, BriefcaseBusiness, Check, GraduationCap, LockKeyhole, Mail, UserRound } from "lucide-react";
import { getCurrentUser, registerStudent, requestPasswordReset, signIn, verifyStudentEmail } from "@/lib/auth.functions";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Sign in · College Placement System" },
      { name: "description", content: "Sign in or register to track campus drives, placement applications, and outcomes." },
      { property: "og:title", content: "College Placement System · Student and Staff Access" },
      { property: "og:description", content: "Secure access to campus recruitment and placement tracking." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: EntryPage,
});

type EntryMode = "sign-in" | "register" | "forgot-password";

function EntryPage() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<EntryMode>("sign-in");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams(window.location.search);
    const verificationToken = params.get("verify");
    if (verificationToken) {
      void verifyStudentEmail({ data: { token: verificationToken } }).then(() => {
        if (!active) return;
        setMode("sign-in");
        setMessage("Email confirmed. You can now sign in to your placement workspace.");
        window.history.replaceState({}, "", window.location.pathname);
      }).catch((verificationError) => {
        if (active) setError(verificationError instanceof Error ? verificationError.message : "This confirmation link is invalid or expired.");
      });
    }
    if (!verificationToken) {
      void getCurrentUser().then((user) => {
        if (active && user) void navigate({ to: "/dashboard", replace: true });
      }).catch(() => undefined);
    }
    return () => {
      active = false;
    };
  }, [navigate]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email") ?? "").trim().toLowerCase();
    const password = String(form.get("password") ?? "");
    try {
      if (mode === "sign-in") {
        await signIn({ data: { email, password } });
        void navigate({ to: "/dashboard", replace: true });
      } else if (mode === "forgot-password") {
        const result = await requestPasswordReset({ data: { email } });
        setMessage(result.message);
      } else {
        const usn = String(form.get("usn") ?? "").trim().toUpperCase();
        const fullName = String(form.get("fullName") ?? "").trim();
        const course = String(form.get("course") ?? "").trim();
        const branch = String(form.get("branch") ?? "").trim();
        const section = String(form.get("section") ?? "").trim().toUpperCase();
        const cgpa = Number(form.get("cgpa"));
        if (!usn || !fullName || !course || !branch || !section || !Number.isFinite(cgpa) || cgpa < 0 || cgpa > 10) {
          throw new Error("Complete every student field and enter a CGPA from 0 to 10.");
        }
        const result = await registerStudent({ data: {
          email,
          password,
          usn,
          fullName,
          course,
          branch,
          section,
          cgpa,
        } });
        setMessage(result.message);
      }
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "We could not complete that request.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="entry-shell">
      <section className="entry-aside">
        <div className="brand-lockup">
          <span className="brand-mark"><GraduationCap size={22} strokeWidth={2.2} /></span>
          <span>CAREER SERVICES <b>·</b> PLACEMENT PORTAL</span>
        </div>
        <div className="entry-aside-copy">
          <p className="eyebrow">YOUR NEXT CHAPTER STARTS HERE</p>
          <h1>Make your<br />move.</h1>
          <p className="aside-summary">One place for campus opportunities, application progress, and the next step in your career.</p>
          <div className="portal-list">
            <div><span className="portal-icon"><UserRound size={17} /></span><span><b>Student</b><small>Find drives. Track every application.</small></span><ArrowRight size={15} /></div>
            <div><span className="portal-icon"><BriefcaseBusiness size={17} /></span><span><b>Placement team</b><small>Coordinate candidates and outcomes.</small></span><ArrowRight size={15} /></div>
            <div><span className="portal-icon"><LockKeyhole size={17} /></span><span><b>College management</b><small>Review placements and activity.</small></span><ArrowRight size={15} /></div>
          </div>
        </div>
        <div className="aside-foot"><span className="live-dot" /> A secure campus recruiting space</div>
      </section>

      <section className="entry-main">
        <div className="entry-card">
          <div className="mobile-brand"><GraduationCap size={20} /> CAREER SERVICES</div>
          <p className="eyebrow">WELCOME TO YOUR PORTAL</p>
          <h2>{mode === "sign-in" ? "Good to see you." : mode === "register" ? "Let’s get you started." : "Reset your password."}</h2>
          <p className="entry-subtitle">{mode === "sign-in" ? "Sign in to continue to your placement workspace." : mode === "register" ? "Create your student account with your university details." : "Enter the email address linked to your account."}</p>
          {mode !== "forgot-password" && (
            <div className="mode-switch" role="tablist" aria-label="Account access">
              <button type="button" role="tab" aria-selected={mode === "sign-in"} className={mode === "sign-in" ? "selected" : ""} onClick={() => { setMode("sign-in"); setError(""); setMessage(""); }}>Sign in</button>
              <button type="button" role="tab" aria-selected={mode === "register"} className={mode === "register" ? "selected" : ""} onClick={() => { setMode("register"); setError(""); setMessage(""); }}>Student registration</button>
            </div>
          )}
          <form className="entry-form" onSubmit={submit}>
            {mode === "register" && (
              <>
                <div className="form-grid-two">
                  <label>Full name<input name="fullName" autoComplete="name" placeholder="Your name" required /></label>
                  <label>University number<input name="usn" placeholder="e.g. 1AB23CS001" required /></label>
                </div>
                <label>Course<input name="course" placeholder="e.g. B.E." required /></label>
                <div className="form-grid-three">
                  <label>Branch<input name="branch" placeholder="e.g. CSE" required /></label>
                  <label>Section<input name="section" placeholder="e.g. A" required /></label>
                  <label>CGPA<input name="cgpa" type="number" min="0" max="10" step="0.01" placeholder="0–10" required /></label>
                </div>
              </>
            )}
            <label>Email address<span className="input-wrap"><Mail size={16} /><input name="email" type="email" autoComplete="email" placeholder="you@college.edu" required /></span></label>
            {mode !== "forgot-password" && (
              <label>Password<span className="input-wrap"><LockKeyhole size={16} /><input name="password" type="password" autoComplete={mode === "sign-in" ? "current-password" : "new-password"} minLength={8} placeholder="At least 8 characters" required /></span></label>
            )}
            {mode === "sign-in" && (
              <Button type="button" variant="link" size="sm" className="justify-self-start px-0" onClick={() => { setMode("forgot-password"); setError(""); setMessage(""); }}>
                Forgot password?
              </Button>
            )}
            {mode === "forgot-password" && (
              <Button type="button" variant="link" size="sm" className="justify-self-start px-0" onClick={() => { setMode("sign-in"); setError(""); setMessage(""); }}>
                Back to sign in
              </Button>
            )}
            {error && <p className="form-alert" role="alert">{error}</p>}
            {message && <p className="form-success" role="status"><Check size={16} />{message}</p>}
            <Button type="submit" className="entry-submit" disabled={busy}>
              {busy ? "Please wait…" : mode === "sign-in" ? "Continue to portal" : mode === "register" ? "Create student account" : "Send reset link"}<ArrowRight size={17} />
            </Button>
          </form>
          {mode !== "forgot-password" && <p className="entry-note"><LockKeyhole size={13} /> Your academic details are only visible to you and authorized placement staff.</p>}
        </div>
        <footer className="entry-footer"><span>COLLEGE PLACEMENT SYSTEM</span><span>Built for your next opportunity.</span></footer>
      </section>
    </main>
  );
}
