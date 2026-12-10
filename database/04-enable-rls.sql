-- Row Level Security (RLS) – kdo smí co číst a měnit
--
-- Anon klíč v config.js je veřejný, data proto chrání tato pravidla:
-- veřejnost jen čte, měnit smí jen přihlášený admin. Netlify funkce používají
-- service role klíč, na který se RLS nevztahuje.
--
-- Registrace nových účtů je v Supabase vypnutá (ověřeno 10. 12. 2026), takže
-- „přihlášený" = admin. Admin účet se zakládá v Supabase → Authentication →
-- Users → Add user. Kdyby se registrace zapnula, mohl by si účet založit
-- kdokoli a s ním přepisovat články.
--
-- Pozor: veřejné čtení článků z tohoto skriptu nahradila migrace
-- migrations/2026-11-10-hide-drafts.sql (veřejnost vidí jen publikované).

ALTER TABLE articles ENABLE ROW LEVEL SECURITY;
ALTER TABLE glosas ENABLE ROW LEVEL SECURITY;
ALTER TABLE pages ENABLE ROW LEVEL SECURITY;

-- ============================================
-- ARTICLES
-- ============================================

CREATE POLICY "Veřejné čtení článků"
ON articles FOR SELECT TO public USING (true);

CREATE POLICY "Pouze autentizovaní mohou vkládat články"
ON articles FOR INSERT TO authenticated WITH CHECK (true);

CREATE POLICY "Pouze autentizovaní mohou aktualizovat články"
ON articles FOR UPDATE TO authenticated USING (true) WITH CHECK (true);

CREATE POLICY "Pouze autentizovaní mohou mazat články"
ON articles FOR DELETE TO authenticated USING (true);

-- ============================================
-- GLOSAS
-- ============================================

CREATE POLICY "Veřejné čtení glos"
ON glosas FOR SELECT TO public USING (true);

CREATE POLICY "Pouze autentizovaní mohou vkládat glosy"
ON glosas FOR INSERT TO authenticated WITH CHECK (true);

CREATE POLICY "Pouze autentizovaní mohou aktualizovat glosy"
ON glosas FOR UPDATE TO authenticated USING (true) WITH CHECK (true);

CREATE POLICY "Pouze autentizovaní mohou mazat glosy"
ON glosas FOR DELETE TO authenticated USING (true);

-- ============================================
-- PAGES (stránka O projektu)
-- ============================================
-- V produkci je RLS zapnuté – anonymní zápis databáze odmítne (ověřeno
-- 10. 12. 2026). Původní pravidla v repu nebyla; tohle je zamýšlený stav
-- pro novou databázi.

CREATE POLICY "Veřejné čtení stránek"
ON pages FOR SELECT TO public USING (true);

CREATE POLICY "Pouze autentizovaní mohou vkládat stránky"
ON pages FOR INSERT TO authenticated WITH CHECK (true);

CREATE POLICY "Pouze autentizovaní mohou aktualizovat stránky"
ON pages FOR UPDATE TO authenticated USING (true) WITH CHECK (true);

CREATE POLICY "Pouze autentizovaní mohou mazat stránky"
ON pages FOR DELETE TO authenticated USING (true);
