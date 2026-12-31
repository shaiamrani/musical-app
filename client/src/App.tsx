import { useEffect, useState } from "react";
import { Admin } from "./Admin";
import { admin, cancelRegistration, getCourses, getMyRegistrations, register, updateRegistration, type Course, type Registration } from "./api";
import { signIn, signOut, useSession } from "./auth";
import { RegistrationForm } from "./RegistrationForm";
import { CourseCard } from "./CourseCard";

export function App() {
  const [courses, setCourses] = useState<Course[] | null>(null);
  const [failed, setFailed] = useState(false);

  const session = useSession();
  const userId = session?.user.id;
  const [mine, setMine] = useState<Registration[]>([]);
  const [joining, setJoining] = useState<Course | null>(null);
  const [editing, setEditing] = useState<Registration | null>(null);
  const [notice, setNotice] = useState("");
  const [isAdmin, setIsAdmin] = useState(false);
  const [managing, setManaging] = useState(false);

  const loadCourses = () => getCourses().then(setCourses).catch(() => setFailed(true));
  const loadMine = () => getMyRegistrations().then(setMine).catch((e) => setNotice(e.message));
  const refresh = () => Promise.all([loadCourses(), loadMine()]);

  useEffect(() => { loadCourses(); }, []);
  useEffect(() => {
    if (userId) loadMine();
    else setMine([]);
  }, [userId]);

  useEffect(() => {
    setIsAdmin(false);
    setManaging(false);
    if (userId) admin<{ isAdmin: boolean }>("me").then((r) => setIsAdmin(r.isAdmin)).catch(() => {});
  }, [userId]);

  // After Google sign-in, reopen the course the visitor chose.
  useEffect(() => {
    const wanted = Number(sessionStorage.getItem("join"));
    const course = courses?.find((c) => c.id === wanted);
    if (userId && course) {
      sessionStorage.removeItem("join");
      setJoining(course);
    }
  }, [userId, courses]);

  function join(course: Course) {
    setNotice("");
    if (userId) return setJoining(course);
    sessionStorage.setItem("join", String(course.id));
    signIn();
  }

  async function cancel(r: Registration) {
    if (!window.confirm(`לבטל את ההרשמה של ${r.participantName} ל${r.courseName}?`)) return;
    try {
      await cancelRegistration(r.id);
      setNotice("ההרשמה בוטלה.");
      await refresh();
    } catch (e) {
      setNotice((e as Error).message);
    }
  }

  const message = failed
    ? "לא הצלחנו לטעון את החוגים. נסו לרענן את הדף."
    : !courses ? "טוען חוגים…" : courses.length === 0 ? "עדיין אין חוגים להצגה." : null;

  return (
    <>
      <nav>
        {userId
          ? <><span>{session!.user.email}</span>{isAdmin && <button onClick={() => { if (managing) refresh(); setManaging(!managing); }}>{managing ? "חזרה לאתר" : "ניהול"}</button>}<button onClick={() => signOut()}>התנתקות</button></>
          : <button onClick={() => signIn()}>התחברות עם Google</button>}
      </nav>
      {managing ? <Admin /> : <>
      <header className="stage">
        <img className="hero" src="/hero.jpg" width={960} height={366}
          alt="ילדים עם מסכות תיאטרון סביב ספר קסום, ועליו הכיתוב: תגלו את הקסם של המיוזיקל" />
        <h1>האקדמיה למיוזיקל</h1>
        <p className="sub">חוגי תיאטרון והעשרה. הבמה שלכם.</p>
        <a className="cta" href="#courses">לכל החוגים</a>
      </header>
      {notice && <p className="notice" role="status">{notice}</p>}
      {mine.length > 0 && (
        <section className="program">
          <h2>ההרשמות שלי</h2>
          {mine.map((r) => (
            <div className="mine" key={r.id}>
              <span><strong>{r.participantName}</strong>, {r.courseName} ({r.status === "waitlist" ? "ברשימת המתנה" : "רשום"})</span>
              <button onClick={() => setEditing(r)}>עדכון פרטים</button>
              <button onClick={() => cancel(r)}>ביטול הרשמה</button>
            </div>
          ))}
        </section>
      )}
      <section className="program" id="courses">
        <h2>החוגים שלנו</h2>
        <div id="list" aria-live="polite">
          {message ? <p id="status">{message}</p> : courses!.map((c) => <CourseCard key={c.id} course={c} signedIn={Boolean(userId)} onRegister={() => join(c)} />)}
        </div>
      </section>
      {userId && joining && (
        <RegistrationForm title={`הרשמה: ${joining.name}`} withConsents onClose={() => setJoining(null)}
          onSubmit={async (d) => {
            const status = await register(joining.id, d);
            setJoining(null);
            setNotice(status === "waitlist" ? "נוספתם לרשימת ההמתנה." : "ההרשמה נקלטה.");
            await refresh();
          }} />
      )}
      {editing && (
        <RegistrationForm title="עדכון פרטים" initial={editing} withConsents={false} onClose={() => setEditing(null)}
          onSubmit={async (d) => {
            await updateRegistration(editing.id, d);
            setEditing(null);
            setNotice("הפרטים עודכנו.");
            await loadMine();
          }} />
      )}
      <footer>
        <a href="https://www.instagram.com/musical_academy_il/" target="_blank" rel="noopener">עקבו אחרינו באינסטגרם</a>
      </footer>
      </>}
    </>
  );
}
