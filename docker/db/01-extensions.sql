-- Runs once, when the database volume is created (docker compose up on a fresh volume).
-- pgvector stores the embeddings the AI assistant searches (services/agent).
CREATE EXTENSION IF NOT EXISTS vector;
