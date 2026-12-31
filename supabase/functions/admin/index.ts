import { createClient } from "jsr:@supabase/supabase-js@2";

// Management service. Only Google accounts listed in the admins table may call it.
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json; charset=utf-8" } });

class Invalid extends Error {}
const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const whole = (v: unknown, min: number) => {
  const n = Number(v);
  if (v === "" || v === null || !Number.isInteger(n) || n < min) throw new Invalid("invalid_details");
  return n;
};
const date = (v: unknown) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v)) ? String(v) : null);

function courseRow(b: any) {
  const name = text(b.name, 80);
  if (name.length < 2) throw new Invalid("invalid_details");
  return {
    name,
    description: text(b.description, 500) || null,
    ages: text(b.ages, 40) || null,
    days: text(b.days, 60) || null,
    hours: text(b.hours, 40) || null,
    location: text(b.location, 120) || null,
    teacher: text(b.teacher, 80) || null,
    start_date: date(b.startDate),
    end_date: date(b.endDate),
    internal_notes: text(b.internalNotes, 1000) || null,
    monthly_price: b.monthlyPrice === "" || b.monthlyPrice === null ? null : whole(b.monthlyPrice, 0),
    capacity: whole(b.capacity, 1),
    sort_order: whole(b.sortOrder ?? 0, 0),
    is_active: b.isActive === true,
  };
}

function registrationRow(b: any) {
  const row = {
    participant_name: text(b.participantName, 80),
    participant_age: text(b.participantAge, 30),
    contact_name: text(b.contactName, 80),
    contact_phone: text(b.contactPhone, 20),
    contact_email: text(b.contactEmail, 120),
    medical_info: text(b.medicalInfo, 1000) || null,
    emergency_alert: text(b.emergencyAlert, 200) || null,
    photo_consent: b.photoConsent === true,
  };
  if (row.participant_name.length < 2 || !row.participant_age || row.contact_name.length < 2 || !/^[0-9+ -]{9,20}$/.test(row.contact_phone)) {
    throw new Invalid("invalid_details");
  }
  return row;
}

async function load() {
  const [c, r] = await Promise.all([
    db.from("courses").select("*").order("sort_order").order("id"),
    db.from("registrations").select("*").neq("status", "cancelled").order("created_at").order("id"),
  ]);
  if (c.error) throw c.error;
  if (r.error) throw r.error;

  const courses = c.data.map((x) => ({
    id: x.id, name: x.name, description: x.description ?? "", ages: x.ages ?? "", days: x.days ?? "",
    hours: x.hours ?? "", location: x.location ?? "", teacher: x.teacher ?? "", startDate: x.start_date ?? "",
    endDate: x.end_date ?? "", internalNotes: x.internal_notes ?? "", monthlyPrice: x.monthly_price,
    capacity: x.capacity, sortOrder: x.sort_order, isActive: x.is_active,
    registered: x.seats_taken,
    waiting: r.data.filter((y) => y.course_id === x.id && y.status === "waitlist").length,
  }));
  const registrations = r.data.map((x) => ({
    id: x.id, courseId: x.course_id, status: x.status, participantName: x.participant_name,
    participantAge: x.participant_age, contactName: x.contact_name, contactPhone: x.contact_phone,
    contactEmail: x.contact_email ?? "", medicalInfo: x.medical_info ?? "", emergencyAlert: x.emergency_alert ?? "",
    photoConsent: x.photo_consent, manual: x.user_id === null, createdAt: x.created_at,
  }));
  const summary = {
    registered: courses.reduce((s, x) => s + x.registered, 0),
    waiting: courses.reduce((s, x) => s + x.waiting, 0),
    freeSeats: courses.filter((x) => x.isActive).reduce((s, x) => s + x.capacity - x.registered, 0),
    monthlyRevenue: courses.reduce((s, x) => s + x.registered * (x.monthlyPrice ?? 0), 0),
  };
  return { courses, registrations, summary };
}

// Excel-friendly CSV; values that look like formulas are neutralised.
function csv(rows: unknown[][]) {
  const cell = (v: unknown) => {
    let s = String(v ?? "");
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return `"${s.replaceAll('"', '""')}"`;
  };
  return "\uFEFF" + rows.map((row) => row.map(cell).join(",")).join("\r\n");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  try {
    const token = req.headers.get("Authorization")?.replace("Bearer ", "") ?? "";
    const { data: auth } = await db.auth.getUser(token);
    const user = auth?.user;
    if (!user) return json({ error: "unauthorized" }, 401);

    const verified = user.email_confirmed_at && user.app_metadata?.providers?.includes("google");
    const { data: admin, error: adminError } = await db.from("admins").select("email").eq("email", user.email?.toLowerCase() ?? "").maybeSingle();
    if (adminError) throw adminError;
    const isAdmin = Boolean(verified && admin);

    const b = await req.json().catch(() => ({}));
    if (b.action === "me") return json({ isAdmin });
    if (!isAdmin) return json({ error: "forbidden" }, 403);

    let result: any;
    switch (b.action) {
      case "load":
        return json(await load());
      case "saveCourse":
        result = b.id
          ? await db.from("courses").update(courseRow(b)).eq("id", whole(b.id, 1))
          : await db.from("courses").insert(courseRow(b));
        break;
      case "saveRegistration":
        result = await db.from("registrations").update(registrationRow(b)).eq("id", whole(b.id, 1)).neq("status", "cancelled");
        break;
      case "addRegistration": {
        if (b.signedForm !== true) return json({ error: "consent_required" }, 400);
        const x = registrationRow(b);
        const courseId = whole(b.courseId, 1);
        const same = await db.from("registrations").select("id").eq("course_id", courseId).eq("participant_name", x.participant_name)
          .eq("contact_phone", x.contact_phone).neq("status", "cancelled");
        if (same.error) throw same.error;
        if (same.data.length) return json({ error: "already_registered" }, 409);
        result = await db.rpc("register_participant", {
          p_user: null,
          p_course: courseId,
          p: {
            participantName: x.participant_name, participantAge: x.participant_age, isAdult: false,
            contactName: x.contact_name, contactPhone: x.contact_phone, contactEmail: x.contact_email,
            medicalInfo: x.medical_info, emergencyAlert: x.emergency_alert, photoConsent: x.photo_consent,
            consentVersion: "signed-form",
          },
        });
        if (result.error) throw result.error;
        return json({ status: result.data });
      }
      case "approve":
      case "cancel":
      case "move":
        result = await db.rpc("admin_set_registration", {
          p_id: whole(b.id, 1), p_action: b.action, p_course: b.action === "move" ? whole(b.courseId, 1) : null,
        });
        break;
      case "export": {
        const { courses, registrations } = await load();
        const names = new Map(courses.map((x) => [x.id, x.name]));
        return json({
          csv: csv([
            ["חוג", "סטטוס", "משתתף", "גיל/כיתה", "איש קשר", "טלפון", "אימייל", "התראת חירום", "מידע רפואי", "אישור צילום", "תאריך הרשמה"],
            ...registrations.map((x) => [
              names.get(x.courseId), x.status === "waitlist" ? "המתנה" : "רשום", x.participantName, x.participantAge,
              x.contactName, x.contactPhone, x.contactEmail, x.emergencyAlert, x.medicalInfo,
              x.photoConsent ? "כן" : "לא", x.createdAt.slice(0, 10),
            ]),
          ]),
        });
      }
      default:
        return json({ error: "unknown_action" }, 400);
    }
    if (result.error) throw result.error;
    return json({ ok: true });
  } catch (e: any) {
    if (e instanceof Invalid) return json({ error: e.message }, 400);
    if (e?.code === "23514" && e.message?.includes("seats_within_capacity")) return json({ error: "capacity_below_registered" }, 409);
    if (e?.code === "23505") return json({ error: "already_registered" }, 409);
    if (e?.message === "course_full") return json({ error: "course_full" }, 409);
    console.error(e);
    return json({ error: "server_error" }, 500);
  }
});
