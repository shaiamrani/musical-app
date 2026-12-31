import { useEffect, useRef, useState, type FormEvent } from "react";
import type { Consents, Details } from "./api";
import { TERMS } from "./terms";

const EMPTY: Details = { participantName: "", participantAge: "", isAdult: false, contactName: "", contactPhone: "", medicalInfo: "", emergencyAlert: "" };

interface Props {
  title: string;
  initial?: Details;
  withConsents: boolean;
  onSubmit: (d: Details & Consents) => Promise<void>;
  onClose: () => void;
}

export function RegistrationForm({ title, initial = EMPTY, withConsents, onSubmit, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [d, setD] = useState<Details>(initial);
  const [consents, setConsents] = useState<Consents>({ acceptTerms: false, healthDeclaration: false, dataConsent: false, photoConsent: false });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => { dialog.current?.showModal(); }, []);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await onSubmit({ ...d, ...consents });
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  const field = (key: "participantName" | "participantAge" | "contactName" | "contactPhone", label: string, type = "text") => (
    <label>{label}
      <input type={type} required maxLength={key === "contactPhone" ? 20 : key === "participantAge" ? 30 : 80}
        value={d[key]} onChange={(e) => setD({ ...d, [key]: e.target.value })} />
    </label>
  );

  return (
    <dialog ref={dialog} onClose={onClose}>
      <form onSubmit={submit}>
        <h2>{title}</h2>
        {withConsents && (
          <label className="check">
            <input type="checkbox" checked={d.isAdult} onChange={(e) => setD({ ...d, isAdult: e.target.checked })} />
            אני בן/בת 18 ומעלה ונרשם/ת בעצמי
          </label>
        )}
        {field("participantName", "שם המשתתף")}
        {field("participantAge", "גיל או כיתה")}
        {!d.isAdult && field("contactName", "שם ההורה")}
        {field("contactPhone", "טלפון", "tel")}
        <label>מידע רפואי ואלרגיות (רק המנהל רואה)
          <textarea maxLength={1000} value={d.medicalInfo} onChange={(e) => setD({ ...d, medicalInfo: e.target.value })} />
        </label>
        <label>התראת חירום למדריך, למשל אלרגיה מסוכנת
          <input maxLength={200} value={d.emergencyAlert} onChange={(e) => setD({ ...d, emergencyAlert: e.target.value })} />
        </label>
        {withConsents && TERMS.map((t) => (
          <div key={t.key}>
            <label className="check">
              <input type="checkbox" required={t.required} checked={consents[t.key]}
                onChange={(e) => setConsents({ ...consents, [t.key]: e.target.checked })} />
              {t.label}
            </label>
            <details><summary>לקריאה (טיוטה)</summary><p>{t.text}</p></details>
          </div>
        ))}
        {error && <p className="error" role="alert">{error}</p>}
        <button className="primary" disabled={busy}>{busy ? "שולח…" : withConsents ? "שליחת הרשמה" : "שמירת שינויים"}</button>
        <button type="button" onClick={onClose}>סגירה</button>
      </form>
    </dialog>
  );
}
