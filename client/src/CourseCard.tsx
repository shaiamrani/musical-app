import type { Course } from "./api";

function seatsText(n: number) {
  if (n === 0) return "מלא – רשימת המתנה";
  return n === 1 ? "נשאר מקום אחד" : `נשארו ${n} מקומות`;
}

export function CourseCard({ course: c, signedIn, onRegister }: { course: Course; signedIn: boolean; onRegister: () => void }) {
  const details = [["גילאים", c.ages], ["יום", c.days], ["שעות", c.hours], ["מיקום", c.location]];
  return (
    <article>
      <div className="top">
        <h3>{c.name}</h3>
        <p className="desc">{c.description}</p>
        <dl>
          {details.filter(([, value]) => value).map(([label, value]) => (
            <div key={label} style={{ display: "contents" }}>
              <dt>{label}</dt>
              <dd>{label === "שעות" ? <bdi dir="ltr">{value}</bdi> : value}</dd>
            </div>
          ))}
        </dl>
      </div>
      <div className="tear" />
      <div className="stub">
        <div className="line">
          <span className="price">{c.monthlyPrice != null ? `₪${c.monthlyPrice} לחודש` : "מחיר יפורסם"}</span>
          <span className={`seats ${c.status}`}>{seatsText(c.seatsLeft)}</span>
        </div>
        <div className="map" aria-hidden="true">
          {Array.from({ length: c.capacity }, (_, i) => (
            <i key={i} className={i < c.capacity - c.seatsLeft ? "taken" : ""} />
          ))}
        </div>
        <button className="primary" onClick={onRegister}>{!signedIn ? (c.status === "full" ? "התחברות והצטרפות להמתנה" : "התחברות והרשמה") : c.status === "full" ? "הצטרפות לרשימת המתנה" : "הרשמה לחוג"}</button>
      </div>
    </article>
  );
}
