import { createClient } from "jsr:@supabase/supabase-js@2";

// Registrations of the signed-in user. Every call is authenticated here.
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const CONSENT_VERSION = "draft-1";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PATCH, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json; charset=utf-8" } });

const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

// Fields the user may set, validated on the server.
function details(body: Record<string, unknown>) {
  const participantName = text(body.participantName, 80);
  const isAdult = body.isAdult === true;
  const d = {
    participantName,
    participantAge: text(body.participantAge, 30),
    isAdult,
    contactName: isAdult ? participantName : text(body.contactName, 80),
    contactPhone: text(body.contactPhone, 20),
    medicalInfo: text(body.medicalInfo, 1000),
    emergencyAlert: text(body.emergencyAlert, 200),
  };
  const valid = d.participantName.length >= 2 && d.participantAge && d.contactName.length >= 2 && /^[0-9+ -]{9,20}$/.test(d.contactPhone);
  return valid ? d : null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });

  const token = req.headers.get("Authorization")?.replace("Bearer ", "") ?? "";
  const { data: auth } = await db.auth.getUser(token);
  const user = auth?.user;
  if (!user) return json({ error: "unauthorized" }, 401);

  try {
    if (req.method === "GET") {
      const { data, error } = await db
        .from("registrations")
        .select("id,participant_name,participant_age,is_adult,contact_name,contact_phone,medical_info,emergency_alert,status,courses(name)")
        .eq("user_id", user.id)
        .neq("status", "cancelled")
        .order("created_at");
      if (error) throw error;
      return json({
        registrations: data.map((r: any) => ({
          id: r.id,
          courseName: r.courses.name,
          status: r.status,
          participantName: r.participant_name,
          participantAge: r.participant_age,
          isAdult: r.is_adult,
          contactName: r.contact_name,
          contactPhone: r.contact_phone,
          medicalInfo: r.medical_info ?? "",
          emergencyAlert: r.emergency_alert ?? "",
        })),
      });
    }

    const body = await req.json().catch(() => ({}));

    if (req.method === "DELETE") {
      const { error } = await db.rpc("cancel_registration", { p_user: user.id, p_id: Number(body.id) });
      if (error) throw error;
      return json({ ok: true });
    }

    const d = details(body);
    if (!d) return json({ error: "invalid_details" }, 400);

    if (req.method === "POST") {
      if (body.acceptTerms !== true || body.healthDeclaration !== true || body.dataConsent !== true) {
        return json({ error: "consent_required" }, 400);
      }
      const { data: status, error } = await db.rpc("register_participant", {
        p_user: user.id,
        p_course: Number(body.courseId),
        p: { ...d, contactEmail: user.email, photoConsent: body.photoConsent === true, consentVersion: CONSENT_VERSION },
      });
      if (error) throw error;
      return json({ status }, 201);
    }

    if (req.method === "PATCH") {
      const { data, error } = await db
        .from("registrations")
        .update({
          participant_name: d.participantName,
          participant_age: d.participantAge,
          contact_name: d.contactName,
          contact_phone: d.contactPhone,
          medical_info: d.medicalInfo || null,
          emergency_alert: d.emergencyAlert || null,
        })
        .eq("id", Number(body.id))
        .eq("user_id", user.id)
        .neq("status", "cancelled")
        .select("id");
      if (error) throw error;
      return data.length ? json({ ok: true }) : json({ error: "registration_not_found" }, 404);
    }

    return json({ error: "method_not_allowed" }, 405);
  } catch (e: any) {
    if (e?.code === "23505") return json({ error: "already_registered" }, 409);
    console.error(e);
    return json({ error: "server_error" }, 500);
  }
});
