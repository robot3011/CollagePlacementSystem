import { createMiddleware, createServerFn } from "@tanstack/react-start";
import { deleteCookie, getCookie, getRequestUrl, setCookie } from "@tanstack/react-start/server";
import bcrypt from "bcryptjs";
import { collection, getDatabase, hashToken, newId, newToken, type UserDocument } from "@/lib/mongo.server";

const SESSION_COOKIE = "cps_session";
const SESSION_DAYS = 7;

type SessionDocument = { token_hash: string; user_id: string; expires_at: Date };

function cookieOptions() {
  return {
    httpOnly: true,
    secure: getRequestUrl().protocol === "https:",
    sameSite: "lax" as const,
    path: "/",
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  };
}

async function sendAuthEmail(to: string, subject: string, html: string) {
  const apiKey = process.env["RESEND_API_KEY"];
  const from = process.env["AUTH_EMAIL_FROM"];
  if (!apiKey || !from) {
    throw new Error("Email delivery is not configured. Set RESEND_API_KEY and AUTH_EMAIL_FROM on the server.");
  }
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from, to: [to], subject, html }),
  });
  if (!response.ok) throw new Error("The account email could not be sent. Check the email service configuration.");
}

function appUrl(path: string) {
  const configured = process.env["APP_URL"];
  const origin = configured || (process.env["NODE_ENV"] === "production" ? "" : getRequestUrl().origin);
  if (!origin) throw new Error("Set APP_URL to the public website origin before enabling account emails.");
  return `${origin.replace(/\/$/, "")}${path}`;
}

async function createSession(userId: string) {
  const db = await getDatabase();
  const token = newToken();
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  await collection<SessionDocument>(db, "sessions").insertOne({
    token_hash: await hashToken(token),
    user_id: userId,
    expires_at: expiresAt,
  });
  setCookie(SESSION_COOKIE, token, cookieOptions());
}

export const requireMongoAuth = createMiddleware({ type: "function" }).server(async ({ next }) => {
  const token = getCookie(SESSION_COOKIE);
  if (!token) throw new Error("Your session has expired. Sign in again.");
  const db = await getDatabase();
  const sessions = collection<SessionDocument>(db, "sessions");
  const session = await sessions.findOne({ token_hash: await hashToken(token), expires_at: { $gt: new Date() } });
  if (!session) throw new Error("Your session has expired. Sign in again.");
  const user = await collection<UserDocument>(db, "users").findOne({ _id: session.user_id });
  if (!user) throw new Error("Your account could not be found. Sign in again.");
  return next({ context: { db, user, userId: user._id } });
});

export const getCurrentUser = createServerFn({ method: "GET" }).handler(async () => {
  const token = getCookie(SESSION_COOKIE);
  if (!token) return null;
  const db = await getDatabase();
  const session = await collection<SessionDocument>(db, "sessions").findOne({
    token_hash: await hashToken(token),
    expires_at: { $gt: new Date() },
  });
  if (!session) return null;
  const user = await collection<UserDocument>(db, "users").findOne({ _id: session.user_id });
  if (!user) return null;
  return { id: user._id, email: user.email, role: user.role, fullName: user.student?.full_name ?? "Placement team" };
});

export const registerStudent = createServerFn({ method: "POST" })
  .inputValidator((data: { email: string; password: string; usn: string; fullName: string; course: string; branch: string; section: string; cgpa: number }) => {
    const email = data.email.trim().toLowerCase();
    const usn = data.usn.trim().toUpperCase();
    const fullName = data.fullName.trim();
    const course = data.course.trim();
    const branch = data.branch.trim();
    const section = data.section.trim().toUpperCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Enter a valid email address.");
    if (data.password.length < 8) throw new Error("Choose a password with at least 8 characters.");
    if (!usn || usn.length > 40 || !fullName || fullName.length > 120 || !course || !branch || !section) throw new Error("Complete every student field.");
    if (!Number.isFinite(data.cgpa) || data.cgpa < 0 || data.cgpa > 10) throw new Error("Enter a CGPA from 0 to 10.");
    return { email, password: data.password, usn, fullName, course, branch, section, cgpa: Math.round(data.cgpa * 100) / 100 };
  })
  .handler(async ({ data }) => {
    const db = await getDatabase();
    const users = collection<UserDocument>(db, "users");
    const userId = newId();
    const token = newToken();
    const now = new Date().toISOString();
    const user: UserDocument = {
      _id: userId,
      email: data.email,
      password_hash: await bcrypt.hash(data.password, 10),
      role: "student",
      email_verified: false,
      email_verification_hash: await hashToken(token),
      email_verification_expires: new Date(Date.now() + 24 * 60 * 60 * 1000),
      student: {
        id: userId,
        usn: data.usn,
        full_name: data.fullName,
        email: data.email,
        course: data.course,
        branch: data.branch,
        section: data.section,
        cgpa: data.cgpa,
        placement_status: "unplaced",
        created_at: now,
        updated_at: now,
      },
      created_at: now,
      updated_at: now,
    };
    try {
      await users.insertOne(user);
    } catch (error) {
      if (error && typeof error === "object" && "code" in error && error.code === 11000) {
        throw new Error("An account with this email or university number already exists.");
      }
      throw error;
    }
    let verifyUrl: string;
    try {
      verifyUrl = appUrl(`/?verify=${encodeURIComponent(token)}`);
    } catch (error) {
      await users.deleteOne({ _id: userId });
      throw error;
    }
    if (process.env["RESEND_API_KEY"] && process.env["AUTH_EMAIL_FROM"]) {
      try {
        await sendAuthEmail(data.email, "Confirm your placement portal account", `<p>Confirm your student account by opening this link:</p><p><a href="${verifyUrl}">Confirm email address</a></p><p>This link expires in 24 hours.</p>`);
      } catch (error) {
        await users.deleteOne({ _id: userId });
        throw error;
      }
      return { ok: true, message: "Account created. Check your email to confirm your address before signing in." };
    }
    if (process.env["NODE_ENV"] === "production") {
      await users.deleteOne({ _id: userId });
      throw new Error("Email delivery is not configured. Set RESEND_API_KEY and AUTH_EMAIL_FROM on the server.");
    }
    return { ok: true, message: `Account created. For local development, open this confirmation link: ${verifyUrl}` };
  });

export const verifyStudentEmail = createServerFn({ method: "POST" })
  .inputValidator((data: { token: string }) => ({ token: data.token.trim() }))
  .handler(async ({ data }) => {
    if (!data.token) throw new Error("This confirmation link is invalid or expired. Register again to continue.");
    const db = await getDatabase();
    const users = collection<UserDocument>(db, "users");
    const user = await users.findOne({ email_verification_hash: await hashToken(data.token), email_verification_expires: { $gt: new Date() } });
    if (!user) throw new Error("This confirmation link is invalid or expired. Register again to continue.");
    await users.updateOne({ _id: user._id }, { $set: { email_verified: true, updated_at: new Date().toISOString() }, $unset: { email_verification_hash: "", email_verification_expires: "" } });
    return { ok: true };
  });

export const signIn = createServerFn({ method: "POST" })
  .inputValidator((data: { email: string; password: string }) => ({ email: data.email.trim().toLowerCase(), password: data.password }))
  .handler(async ({ data }) => {
    const db = await getDatabase();
    const user = await collection<UserDocument>(db, "users").findOne({ email: data.email });
    if (!user || !(await bcrypt.compare(data.password, user.password_hash))) throw new Error("Email or password is incorrect.");
    if (!user.email_verified) throw new Error("Confirm your email address before signing in.");
    await createSession(user._id);
    return { ok: true };
  });

export const signOut = createServerFn({ method: "POST" }).handler(async () => {
  const token = getCookie(SESSION_COOKIE);
  if (token) {
    const db = await getDatabase();
    await collection<SessionDocument>(db, "sessions").deleteOne({ token_hash: await hashToken(token) });
  }
  deleteCookie(SESSION_COOKIE, { path: "/", httpOnly: true, secure: getRequestUrl().protocol === "https:", sameSite: "lax" });
  return { ok: true };
});

export const requestPasswordReset = createServerFn({ method: "POST" })
  .inputValidator((data: { email: string }) => ({ email: data.email.trim().toLowerCase() }))
  .handler(async ({ data }) => {
    const emailConfigured = Boolean(process.env["RESEND_API_KEY"] && process.env["AUTH_EMAIL_FROM"]);
    if (process.env["NODE_ENV"] === "production" && !emailConfigured) throw new Error("Password recovery email is not configured on the server.");
    const db = await getDatabase();
    const users = collection<UserDocument>(db, "users");
    const user = await users.findOne({ email: data.email, email_verified: true });
    let developmentResetUrl: string | undefined;
    if (user) {
      const token = newToken();
      await users.updateOne({ _id: user._id }, { $set: { password_reset_hash: await hashToken(token), password_reset_expires: new Date(Date.now() + 60 * 60 * 1000) } });
      try {
        const resetUrl = appUrl(`/reset-password?token=${encodeURIComponent(token)}`);
        if (emailConfigured) await sendAuthEmail(user.email, "Reset your placement portal password", `<p>Choose a new password using this link:</p><p><a href="${resetUrl}">Reset password</a></p><p>This link expires in one hour.</p>`);
        else developmentResetUrl = resetUrl;
      } catch (error) {
        console.error("Password reset email delivery failed:", error instanceof Error ? error.message : "unknown error");
      }
    }
    if (developmentResetUrl) return { ok: true, message: `For local development, open this password reset link: ${developmentResetUrl}` };
    return { ok: true, message: "If an account exists for this email, a password reset link has been sent." };
  });

export const completePasswordReset = createServerFn({ method: "POST" })
  .inputValidator((data: { token: string; password: string }) => {
    if (data.password.length < 8) throw new Error("Choose a password with at least 8 characters.");
    return { token: data.token.trim(), password: data.password };
  })
  .handler(async ({ data }) => {
    const db = await getDatabase();
    const users = collection<UserDocument>(db, "users");
    const user = await users.findOne({ password_reset_hash: await hashToken(data.token), password_reset_expires: { $gt: new Date() } });
    if (!user) throw new Error("This reset link is invalid or expired. Request a new one to continue.");
    await users.updateOne({ _id: user._id }, { $set: { password_hash: await bcrypt.hash(data.password, 10), updated_at: new Date().toISOString() }, $unset: { password_reset_hash: "", password_reset_expires: "" } });
    await collection<SessionDocument>(db, "sessions").deleteMany({ user_id: user._id });
    await createSession(user._id);
    return { ok: true };
  });

export const changePassword = createServerFn({ method: "POST" })
  .middleware([requireMongoAuth])
  .inputValidator((data: { password: string }) => {
    if (data.password.length < 8) throw new Error("Choose a password with at least 8 characters.");
    return { password: data.password };
  })
  .handler(async ({ data, context }) => {
    await collection<UserDocument>(context.db, "users").updateOne({ _id: context.userId }, { $set: { password_hash: await bcrypt.hash(data.password, 10), updated_at: new Date().toISOString() } });
    return { ok: true };
  });
