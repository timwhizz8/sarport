-- MOSHOMO HUB - CLOUDFLARE D1 EDGE DATABASE SCHEMA

CREATE TABLE IF NOT EXISTS opportunities (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  organization TEXT,
  location TEXT,
  stipend TEXT,
  type TEXT,
  status TEXT,
  closingDate TEXT,
  requirements TEXT,
  description TEXT,
  isFeatured INTEGER DEFAULT 0,
  tags TEXT,
  externalApplyUrl TEXT,
  source TEXT,
  createdAt DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  fullName TEXT,
  email TEXT,
  phone TEXT,
  location TEXT,
  headline TEXT,
  education TEXT,
  skills TEXT,
  updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS user_cvs (
  id TEXT PRIMARY KEY,
  userId TEXT,
  cvText TEXT,
  templateId TEXT DEFAULT 'ats-modern',
  updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Indexing for high-speed edge search queries
CREATE INDEX IF NOT EXISTS idx_opp_category ON opportunities(category);
CREATE INDEX IF NOT EXISTS idx_opp_featured ON opportunities(isFeatured);
