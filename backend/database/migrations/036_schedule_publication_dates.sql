CREATE TABLE IF NOT EXISTS schedule_publication_dates (
    shul_id TEXT NOT NULL REFERENCES shuls(id) ON DELETE CASCADE,
    hebrew_year INTEGER NOT NULL CHECK (hebrew_year BETWEEN 1 AND 9999),
    congregation_date TEXT NOT NULL,
    PRIMARY KEY (shul_id, hebrew_year)
) STRICT;
