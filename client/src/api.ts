// The only place the client talks to the server.
import { getToken } from "./auth";
const API = "https://pdsphewbszobermapfbu.supabase.co/functions/v1";

export interface Course {
  id: number;
  name: string;
  description: string | null;
  ages: string | null;
  days: string | null;
  hours: string | null;
  location: string | null;
  monthlyPrice: number | null;
  capacity: number;
  seatsLeft: number;
  status: "open" | "low" | "full";
}

export async function getCourses(): Promise<Course[]> {
  const res = await fetch(`${API}/courses`);
  if (!res.ok) throw new Error(`courses: ${res.status}`);
  return (await res.json()).courses;
}

export interface Details {
  participantName: string;
  participantAge: string;
  isAdult: boolean;
  contactName: string;
  contactPhone: string;
  medicalInfo: string;
  emergencyAlert: string;
}

export interface Consents {
  acceptTerms: boolean;
  healthDeclaration: boolean;
  dataConsent: boolean;
  photoConsent: boolean;
}

export interface Registration extends Details {
  id: number;
  courseName: string;
  status: "registered" | "waitlist";
}

const ERRORS: Record<string, string> = {
  unauthorized: "צריך להתחבר מחדש.",
  invalid_details: "בדקו את השם, הגיל ומספר הטלפון.",
  consent_required: "צריך לאשר את התקנון, הצהרת הבריאות ושמירת הפרטים.",
  already_registered: "המשתתף כבר רשום לחוג הזה.",
};

async function registrations(method: string, body?: object) {
  const res = await fetch(`${API}/registrations`, {
    method,
    headers: { Authorization: `Bearer ${await getToken()}`, "Content-Type": "application/json" },
    body: body && JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(ERRORS[data.error] ?? "הפעולה לא הצליחה. נסו שוב.");
  return data;
}

export const getMyRegistrations = async (): Promise<Registration[]> => (await registrations("GET")).registrations;
export const register = async (courseId: number, d: Details & Consents): Promise<Registration["status"]> =>
  (await registrations("POST", { courseId, ...d })).status;
export const updateRegistration = (id: number, d: Details) => registrations("PATCH", { id, ...d });
export const cancelRegistration = (id: number) => registrations("DELETE", { id });

// ---- Management (the server checks that the user is an admin) ----

export interface AdminCourse {
  id: number;
  name: string;
  description: string;
  ages: string;
  days: string;
  hours: string;
  location: string;
  teacher: string;
  startDate: string;
  endDate: string;
  internalNotes: string;
  monthlyPrice: number | null;
  capacity: number;
  sortOrder: number;
  isActive: boolean;
  registered: number;
  waiting: number;
}

export interface AdminRegistration {
  id: number;
  courseId: number;
  status: "registered" | "waitlist";
  participantName: string;
  participantAge: string;
  contactName: string;
  contactPhone: string;
  contactEmail: string;
  medicalInfo: string;
  emergencyAlert: string;
  photoConsent: boolean;
  manual: boolean;
  createdAt: string;
}

export interface AdminData {
  courses: AdminCourse[];
  registrations: AdminRegistration[];
  summary: { registered: number; waiting: number; freeSeats: number; monthlyRevenue: number };
}

const ADMIN_ERRORS: Record<string, string> = {
  unauthorized: "צריך להתחבר מחדש.",
  forbidden: "אין הרשאת ניהול.",
  invalid_details: "בדקו את השדות. יש ערך חסר או לא תקין.",
  consent_required: "צריך לאשר שהטופס נחתם.",
  already_registered: "המשתתף כבר רשום לחוג הזה.",
  course_full: "החוג מלא. אפשר להגדיל את המכסה בלשונית החוגים.",
  capacity_below_registered: "המכסה נמוכה ממספר הרשומים.",
};

export async function admin<T = { ok: true }>(action: string, payload: object = {}): Promise<T> {
  const res = await fetch(`${API}/admin`, {
    method: "POST",
    headers: { Authorization: `Bearer ${await getToken()}`, "Content-Type": "application/json" },
    body: JSON.stringify({ ...payload, action }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(ADMIN_ERRORS[data.error] ?? "הפעולה לא הצליחה. נסו שוב.");
  return data;
}
