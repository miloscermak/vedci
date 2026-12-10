// Supabase konfigurace pro prohlížeč.
// Anon klíč je veřejný z principu – data chrání pravidla RLS v Supabase.
const SUPABASE_CONFIG = {
    url: 'https://qcwuieppccnozzcsjlxy.supabase.co',
    anonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFjd3VpZXBwY2Nub3p6Y3NqbHh5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NDkzODYyMjAsImV4cCI6MjA2NDk2MjIyMH0.rU2_ECyGH5Hfcd0FZQwRIa2l8iXJ9eMiO3DiiiZBUMQ'
};

window.SUPABASE_CONFIG = SUPABASE_CONFIG;
