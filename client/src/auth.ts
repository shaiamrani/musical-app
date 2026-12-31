import { createClient, type Session } from "@supabase/supabase-js";
import { useEffect, useState } from "react";

// Used for Google sign-in only. All data goes through the server.
const supabase = createClient("https://pdsphewbszobermapfbu.supabase.co", "sb_publishable_y6YyPv7kfzgyp4jvu1JLHg_doeL2Las");

export const signIn = () => supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo: window.location.origin } });
export const signOut = () => supabase.auth.signOut();
export const getToken = async () => (await supabase.auth.getSession()).data.session?.access_token;

export function useSession() {
  const [session, setSession] = useState<Session | null>(null);
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_event, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);
  return session;
}
