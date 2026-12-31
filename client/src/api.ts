// The only place the client talks to the server.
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
