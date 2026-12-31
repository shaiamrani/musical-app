import { createClient } from "jsr:@supabase/supabase-js@2";

// Public, read-only list of courses. All business rules live here.
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json; charset=utf-8" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (req.method !== "GET") return json({ error: "method_not_allowed" }, 405);

  const { data, error } = await db
    .from("courses")
    .select("id,name,description,ages,days,hours,location,monthly_price,capacity,seats_taken")
    .eq("is_active", true)
    .order("sort_order");
  if (error) {
    console.error(error);
    return json({ error: "server_error" }, 500);
  }

  const waiting = await db.from("registrations").select("course_id").eq("status", "waitlist");
  if (waiting.error) {
    console.error(waiting.error);
    return json({ error: "server_error" }, 500);
  }
  const hasWaitlist = new Set(waiting.data.map((r) => r.course_id));

  return json({
    courses: data.map(({ monthly_price, seats_taken, ...c }) => {
      const seatsLeft = hasWaitlist.has(c.id) ? 0 : Math.max(c.capacity - seats_taken, 0);
      return {
        ...c,
        monthlyPrice: monthly_price,
        seatsLeft,
        status: seatsLeft === 0 ? "full" : seatsLeft <= 3 ? "low" : "open",
      };
    }),
  });
});
