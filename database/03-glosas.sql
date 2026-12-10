-- Tabulka glos (krátké redakční poznámky na homepage)
--
-- Převzato z původního návodu zmeny-glosa.md (červenec 2025), který byl
-- jediným místem se schématem této tabulky. V produkci už tabulka existuje,
-- skript slouží pro novou databázi. Funkci update_updated_at_column
-- používá trigger na glosas – nemazat.

-- Vytvoření tabulky pro glosy
CREATE TABLE glosas (
    id SERIAL PRIMARY KEY,
    title VARCHAR(255) NOT NULL,
    content TEXT NOT NULL,  -- HTML obsah z Quill editoru
    content_plain TEXT,     -- Plain text verze pro počítání slov
    word_count INTEGER DEFAULT 0,
    is_active BOOLEAN DEFAULT false,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    author VARCHAR(100) DEFAULT 'Redakce'
);

-- Index pro rychlé vyhledávání aktivní glosy
CREATE INDEX idx_glosas_active ON glosas(is_active) WHERE is_active = true;

-- Trigger pro automatickou aktualizaci updated_at
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ language 'plpgsql';

CREATE TRIGGER update_glosas_updated_at BEFORE UPDATE
    ON glosas FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Funkce pro zajištění pouze jedné aktivní glosy
CREATE OR REPLACE FUNCTION ensure_single_active_glosa()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.is_active = true THEN
        UPDATE glosas SET is_active = false WHERE id != NEW.id;
    END IF;
    RETURN NEW;
END;
$$ language 'plpgsql';

CREATE TRIGGER ensure_single_active_glosa_trigger
    AFTER INSERT OR UPDATE ON glosas
    FOR EACH ROW
    WHEN (NEW.is_active = true)
    EXECUTE FUNCTION ensure_single_active_glosa();
