import { useEffect, useState } from "react";
import { getCourses, type Course } from "./api";
import { CourseCard } from "./CourseCard";

export function App() {
  const [courses, setCourses] = useState<Course[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    getCourses().then(setCourses).catch(() => setFailed(true));
  }, []);

  const message = failed
    ? "לא הצלחנו לטעון את החוגים. נסו לרענן את הדף."
    : !courses ? "טוען חוגים…" : courses.length === 0 ? "עדיין אין חוגים להצגה." : null;

  return (
    <>
      <header className="stage">
        <img className="hero" src="/hero.jpg" width={960} height={366}
          alt="ילדים עם מסכות תיאטרון סביב ספר קסום, ועליו הכיתוב: תגלו את הקסם של המיוזיקל" />
        <h1>האקדמיה למיוזיקל</h1>
        <p className="sub">חוגי תיאטרון והעשרה. הבמה שלכם.</p>
        <a className="cta" href="#courses">לכל החוגים</a>
      </header>
      <section className="program" id="courses">
        <h2>החוגים שלנו</h2>
        <div id="list" aria-live="polite">
          {message ? <p id="status">{message}</p> : courses!.map((c) => <CourseCard key={c.id} course={c} />)}
        </div>
      </section>
      <footer>
        <a href="https://www.instagram.com/musical_academy_il/" target="_blank" rel="noopener">עקבו אחרינו באינסטגרם</a>
      </footer>
    </>
  );
}
