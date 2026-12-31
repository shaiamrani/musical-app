import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { admin, type AdminCourse, type AdminData, type AdminRegistration } from "./api";

type Tab = "overview" | "courses" | "students" | "waitlist";
const TABS: [Tab, string][] = [["overview", "סקירה"], ["courses", "חוגים"], ["students", "תלמידים"], ["waitlist", "רשימת המתנה"]];

const NEW_COURSE = { name: "", description: "", ages: "", days: "", hours: "", location: "", teacher: "", startDate: "", endDate: "",
  internalNotes: "", monthlyPrice: null, capacity: 20, sortOrder: 0, isActive: false };
const NEW_STUDENT = { participantName: "", participantAge: "", contactName: "", contactPhone: "", contactEmail: "",
  medicalInfo: "", emergencyAlert: "", photoConsent: false, signedForm: false };

type Form = Record<string, any>;
interface Field { key: string; label: string; type?: "number" | "date" | "tel" | "email" | "area" | "check" | "select"; required?: boolean; options?: [number, string][] }

const COURSE_FIELDS: Field[] = [
  { key: "name", label: "שם החוג", required: true }, { key: "description", label: "תיאור", type: "area" },
  { key: "ages", label: "גילאים" }, { key: "days", label: "ימים" }, { key: "hours", label: "שעות" }, { key: "location", label: "מיקום" },
  { key: "monthlyPrice", label: "מחיר חודשי (₪)", type: "number" }, { key: "capacity", label: "מכסה", type: "number", required: true },
  { key: "teacher", label: "שם המורה" }, { key: "startDate", label: "תאריך התחלה", type: "date" }, { key: "endDate", label: "תאריך סיום", type: "date" },
  { key: "sortOrder", label: "סדר הצגה", type: "number" }, { key: "internalNotes", label: "הערות פנימיות", type: "area" },
  { key: "isActive", label: "מוצג באתר", type: "check" },
];
const STUDENT_FIELDS: Field[] = [
  { key: "participantName", label: "שם המשתתף", required: true }, { key: "participantAge", label: "גיל או כיתה", required: true },
  { key: "contactName", label: "איש קשר", required: true }, { key: "contactPhone", label: "טלפון", type: "tel", required: true },
  { key: "contactEmail", label: "אימייל", type: "email" }, { key: "medicalInfo", label: "מידע רפואי ואלרגיות", type: "area" },
  { key: "emergencyAlert", label: "התראת חירום למדריך" }, { key: "photoConsent", label: "אישר צילום ופרסום", type: "check" },
];

function EditDialog({ title, fields, initial, onSave, onClose }: {
  title: string; fields: Field[]; initial: Form; onSave: (f: Form) => Promise<void>; onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [form, setForm] = useState<Form>(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => { ref.current?.showModal(); }, []);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try { await onSave(form); onClose(); }
    catch (err) { setError((err as Error).message); setBusy(false); }
  }

  return (
    <dialog ref={ref} onClose={onClose}>
      <form onSubmit={submit}>
        <h2>{title}</h2>
        {fields.map((f) => f.type === "check" ? (
          <label key={f.key} className="check">
            <input type="checkbox" required={f.required} checked={Boolean(form[f.key])} onChange={(e) => setForm({ ...form, [f.key]: e.target.checked })} />
            {f.label}
          </label>
        ) : (
          <label key={f.key}>{f.label}
            {f.type === "select"
              ? <select value={form[f.key]} onChange={(e) => setForm({ ...form, [f.key]: Number(e.target.value) })}>
                  {f.options!.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              : f.type === "area"
              ? <textarea value={form[f.key] ?? ""} onChange={(e) => setForm({ ...form, [f.key]: e.target.value })} />
              : <input type={f.type ?? "text"} min={f.type === "number" ? 0 : undefined} required={f.required} value={form[f.key] ?? ""}
                  onChange={(e) => setForm({ ...form, [f.key]: e.target.value })} />}
          </label>
        ))}
        {error && <p className="error" role="alert">{error}</p>}
        <button className="primary" disabled={busy}>{busy ? "שומר…" : "שמירה"}</button>
        <button type="button" onClick={onClose}>סגירה</button>
      </form>
    </dialog>
  );
}

const whatsapp = (phone: string) => "https://wa.me/" + phone.replace(/\D/g, "").replace(/^0/, "972");

export function Admin() {
  const [data, setData] = useState<AdminData | null>(null);
  const [tab, setTab] = useState<Tab>("overview");
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [courseFilter, setCourseFilter] = useState(0);
  const [statusFilter, setStatusFilter] = useState("");
  const [course, setCourse] = useState<Form | null>(null);
  const [student, setStudent] = useState<Form | null>(null);

  const load = () => admin<AdminData>("load").then(setData).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  async function act(action: string, payload: object) {
    setError("");
    try { await admin(action, payload); }
    catch (e) { setError((e as Error).message); }
    await load();
  }
  async function save(action: string, payload: object) {
    await admin(action, payload);
    await load();
  }
  async function download() {
    try {
      const { csv } = await admin<{ csv: string }>("export");
      const link = document.createElement("a");
      link.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
      link.download = "registrations.csv";
      link.click();
      URL.revokeObjectURL(link.href);
    } catch (e) { setError((e as Error).message); }
  }

  if (!data) return <main className="admin"><p>{error || "טוען…"}</p></main>;
  const { courses, registrations, summary } = data;
  const courseOf = (id: number) => courses.find((c) => c.id === id)!;

  const row = (r: AdminRegistration, extra?: ReactNode) => (
    <div className="mine" key={r.id}>
      <span>
        <strong>{r.participantName}</strong> ({r.participantAge}), {courseOf(r.courseId).name}
        {r.status === "waitlist" && " · בהמתנה"}{r.manual && " · נוסף ידנית"}
        <br />{r.contactName}, <a href={`tel:${r.contactPhone}`}><bdi dir="ltr">{r.contactPhone}</bdi></a>{" "}
        <a href={whatsapp(r.contactPhone)} target="_blank" rel="noopener">WhatsApp</a>
        {r.emergencyAlert && <><br /><b className="error">⚠ {r.emergencyAlert}</b></>}
      </span>
      {extra}
      <button onClick={() => setStudent(r)}>עריכה</button>
      <button onClick={() => window.confirm(`לבטל את ההרשמה של ${r.participantName}?`) && act("cancel", { id: r.id })}>ביטול</button>
    </div>
  );

  const term = search.trim();
  const shown = registrations.filter((r) =>
    (!courseFilter || r.courseId === courseFilter) && (!statusFilter || r.status === statusFilter) &&
    (!term || r.participantName.includes(term) || r.contactName.includes(term) || r.contactPhone.includes(term)));
  const waiting = registrations.filter((r) => r.status === "waitlist");

  return (
    <main className="admin">
      <div className="tabs">
        {TABS.map(([key, label]) => (
          <button key={key} className={tab === key ? "primary" : ""} onClick={() => setTab(key)}>{label}</button>
        ))}
      </div>
      {error && <p className="error" role="alert">{error}</p>}

      {tab === "overview" && (
        <>
          <div className="stats">
            {[["רשומים", summary.registered], ["ממתינים", summary.waiting], ["מקומות פנויים", summary.freeSeats], ["הכנסה חודשית צפויה", `₪${summary.monthlyRevenue.toLocaleString("he-IL")}`]]
              .map(([label, value]) => <div key={label}><b>{value}</b>{label}</div>)}
          </div>
          {courses.map((c) => (
            <div className="mine" key={c.id}>
              <span><strong>{c.name}</strong>{!c.isActive && " (מוסתר)"}<br />{c.registered} מתוך {c.capacity} רשומים, {c.waiting} ממתינים</span>
              <button onClick={() => { setCourseFilter(c.id); setStatusFilter(""); setSearch(""); setTab("students"); }}>לרשימה</button>
            </div>
          ))}
        </>
      )}

      {tab === "courses" && (
        <>
          <button className="primary" onClick={() => setCourse(NEW_COURSE)}>הוספת חוג</button>
          {courses.map((c) => (
            <div className="mine" key={c.id}>
              <span><strong>{c.name}</strong>{!c.isActive && " (מוסתר)"}<br />{[c.days, c.hours, c.location, c.teacher].filter(Boolean).join(", ")}<br />מכסה {c.capacity}, רשומים {c.registered}</span>
              <button onClick={() => setCourse(c)}>עריכה</button>
              <button onClick={() => setCourse({ ...c, id: undefined, name: `${c.name} (עותק)`, isActive: false })}>שכפול</button>
            </div>
          ))}
        </>
      )}

      {tab === "students" && (
        <>
          <div className="filters">
            <input type="search" placeholder="חיפוש לפי שם או טלפון" aria-label="חיפוש" value={search} onChange={(e) => setSearch(e.target.value)} />
            <select aria-label="חוג" value={courseFilter} onChange={(e) => setCourseFilter(Number(e.target.value))}>
              <option value={0}>כל החוגים</option>
              {courses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <select aria-label="סטטוס" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="">כל הסטטוסים</option><option value="registered">רשומים</option><option value="waitlist">ממתינים</option>
            </select>
            <button className="primary" disabled={!courses.length} onClick={() => setStudent({ ...NEW_STUDENT, courseId: courseFilter || courses[0].id })}>הוספה ידנית</button>
            <button onClick={download}>ייצוא לאקסל</button>
          </div>
          {shown.length ? shown.map((r) => row(r)) : <p>אין הרשמות להצגה.</p>}
        </>
      )}

      {tab === "waitlist" && (
        waiting.length === 0 ? <p>אין ממתינים.</p> : courses.filter((c) => c.waiting).map((c) => (
          <section key={c.id}>
            <h3>{c.name} ({c.registered} מתוך {c.capacity})</h3>
            {c.registered >= c.capacity && <p>החוג מלא. <button onClick={() => setCourse(c)}>הגדלת מכסה</button></p>}
            {waiting.filter((r) => r.courseId === c.id).map((r) => row(r,
              <button className="primary" disabled={c.registered >= c.capacity} onClick={() => act("approve", { id: r.id })}>אישור</button>))}
          </section>
        ))
      )}

      {course && (
        <EditDialog title={course.id ? "עריכת חוג" : "חוג חדש"} fields={COURSE_FIELDS} initial={course}
          onClose={() => setCourse(null)} onSave={(f) => save("saveCourse", f)} />
      )}
      {student && (
        <EditDialog title={student.id ? "עריכת תלמיד" : "הוספה ידנית"}
          fields={[
            { key: "courseId", label: "חוג", type: "select" as const, options: courses.map((c) => [c.id, `${c.name} (${c.registered}/${c.capacity})`] as [number, string]) },
            ...STUDENT_FIELDS,
            ...(student.id ? [] : [{ key: "signedForm", label: "ההורה אישר את התקנון והצהרת הבריאות בטופס חתום", type: "check" as const, required: true }]),
          ]}
          initial={student} onClose={() => setStudent(null)}
          onSave={async (f) => {
            if (!f.id) return save("addRegistration", f);
            await save("saveRegistration", f);
            if (f.courseId !== student.courseId) await save("move", { id: f.id, courseId: f.courseId });
          }} />
      )}
    </main>
  );
}
