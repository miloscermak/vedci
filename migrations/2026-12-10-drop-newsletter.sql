-- Zrušení newsletteru v databázi
--
-- Proč: newsletter už nevychází a kód webu ani adminu tyhle tabulky nepoužívá
-- (odstraněno 10. prosince 2026). Držet e-maily odběratelů bez důvodu nemá
-- smysl a podle GDPR by se osobní údaje bez účelu neměly uchovávat.
--
-- POZOR: smaže natrvalo všechny adresy odběratelů a záznamy o rozeslaných
-- emailech. Kdo si je chce nechat, stáhne si je předem v Supabase:
-- Table Editor → newsletter_subscribers → Export → CSV.
--
-- Spouští se ručně v Supabase → SQL Editor. Lze spustit opakovaně.
-- Funkce update_updated_at_column zůstává, můžou ji používat jiné tabulky.
-- Triggery a pravidla RLS na mazaných tabulkách zmizí spolu s nimi.

DROP TABLE IF EXISTS newsletter_emails;
DROP TABLE IF EXISTS newsletter_subscribers;
