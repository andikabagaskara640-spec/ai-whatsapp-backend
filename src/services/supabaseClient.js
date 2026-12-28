import { createClient } from "@supabase/supabase-js";
import { config } from "../config.js";

// Singleton Supabase client
const supabase = createClient(
  config.SUPABASE_URL,
  config.SUPABASE_SERVICE_ROLE_KEY
);

export default supabase;
