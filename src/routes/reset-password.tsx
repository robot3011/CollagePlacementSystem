import { useEffect, useState, type FormEvent } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowRight, Check, GraduationCap, LockKeyhole } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "Reset password · College Placement System" },
      { name: "description", content: "Choose a new password for your College Placement System account." },
      { property: "og:title", content: "Reset password · College Placement System" },
      { property: "og:description", content: "Securely restore access to your placement workspace." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ResetPasswordPage,
});

function ResetPasswordPage() {
  const navigate = useNavigate();
  const [checking, setChecking] = useState(true);
  const [recoveryReady, setRecoveryReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    const recoveryType = new URLSearchParams(window.location.hash.slice(1)).get("type");

    if (recoveryType !== "recovery") {
      setError("This reset link is invalid or expired. Request a new one to continue.");
      setChecking(false);
      return () => {
        active = false;
      };
    }

    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (active && event === "PASSWORD_RECOVERY" && session) {
        setError("");
        setRecoveryReady(true);
        setChecking(false);
      }
    });

    void supabase.auth.getSession().then(({ data, error: sessionError }) => {
      if (!active) return;
      if (sessionError || !data.session) {
        setError("This reset link is invalid or expired. Request a new one to continue.");
      } else {
        setRecoveryReady(true);
      }
      setChecking(false);
    });

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    const form = new FormData(event.currentTarget);
    const password = String(form.get("password") ?? "");
    const confirmPassword = String(form.get("confirmPassword") ?? "");

    try {
      if (password.length < 8) throw new Error("Choose a password with at least 8 characters.");
      if (password !== confirmPassword) throw new Error("The passwords do not match.");
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) throw updateError;
      setMessage("Password updated. Opening your placement workspace…");
      await navigate({ to: "/dashboard", replace: true });
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Unable to update your password.");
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
          <p className="eyebrow">ACCOUNT SECURITY</p>
          <h1>Back to your workspace.</h1>
          <p className="aside-summary">Set a new password to continue to your placement workspace.</p>
        </div>
        <div className="aside-foot"><span className="live-dot" /> A secure campus recruiting space</div>
      </section>

      <section className="entry-main">
        <div className="entry-card">
          <div className="mobile-brand"><GraduationCap size={20} /> CAREER SERVICES</div>
          <p className="eyebrow">SECURE ACCOUNT RECOVERY</p>
          <h2>Choose a new password.</h2>
          <p className="entry-subtitle">Enter your new password twice to restore access.</p>
          {checking && <p className="entry-subtitle" role="status">Checking your reset link…</p>}
          {!checking && recoveryReady && (
            <form className="entry-form" onSubmit={submit}>
              <label>New password<span className="input-wrap"><LockKeyhole size={16} /><input name="password" type="password" autoComplete="new-password" minLength={8} placeholder="At least 8 characters" required /></span></label>
              <label>Confirm new password<span className="input-wrap"><LockKeyhole size={16} /><input name="confirmPassword" type="password" autoComplete="new-password" minLength={8} placeholder="Enter it again" required /></span></label>
              {error && <p className="form-alert" role="alert">{error}</p>}
              {message && <p className="form-success" role="status"><Check size={16} />{message}</p>}
              <Button type="submit" className="entry-submit" disabled={busy}>
                {busy ? "Please wait…" : "Save new password"}<ArrowRight size={17} />
              </Button>
            </form>
          )}
          {!checking && !recoveryReady && <p className="form-alert" role="alert">{error}</p>}
          {!recoveryReady && <Button asChild variant="link" size="sm" className="mt-3 px-0"><Link to="/">Return to sign in</Link></Button>}
          <p className="entry-note"><LockKeyhole size={13} /> Your password is private and is never shown to staff.</p>
        </div>
        <footer className="entry-footer"><span>COLLEGE PLACEMENT SYSTEM</span><span>Secure account access.</span></footer>
      </section>
    </main>
  );
}