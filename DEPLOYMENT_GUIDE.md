# NAF Personnel Separation System - Deployment Guide

This build is designed to run safely on localhost for demo/testing and to be hardened for production deployment.

## Localhost Mode

Use this mode while testing on your laptop/LAN.

1. Copy:

```text
backend/.env.local.example
```

to:

```text
backend/.env
```

2. Edit `DATABASE_URL` and put your local PostgreSQL password.

3. Start backend:

```bash
cd backend
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
python create_postgres_schema.py
uvicorn main:app --host 0.0.0.0 --port 5000 --reload
```

4. Start frontend:

```bash
cd frontend
npm install
npm run dev
```

## Production Mode

Use `backend/.env.production.example` as a template. Do not commit or share the real `.env`.

Production values must include:

```text
APP_ENV=production
ALLOW_DEMO_SEED=false
FORCE_DEFAULT_PASSWORD_CHANGE=true
SECRET_KEY=<long-random-secret>
DATABASE_URL=<server-postgresql-url>
```

## PostgreSQL Backup and Restore

This build is PostgreSQL-only. In-app database restore is intentionally disabled to prevent accidental data loss.

### Backup

```bash
pg_dump -Fc -f naf_separation_backup.dump "$DATABASE_URL"
```

### Restore

Run restore only from the server/DBA console after stopping the backend or ensuring maintenance mode:

```bash
pg_restore --clean --if-exists -d "$DATABASE_URL" naf_separation_backup.dump
```

Then restart the backend.

## Frontend Production Build

```bash
cd frontend
npm install
npm run build
```

The compiled frontend will be in:

```text
frontend/dist
```

## Final Pre-Demo Checklist

- Applicant can register.
- Applicant can save draft by Next/Save Draft.
- Draft remains after logout/login.
- Applicant can submit final application.
- PMG can see applicant documents.
- PMG can generate and release Form 9B.
- Applicant can approve/query Form 9B.
- PMG can finally lock Form 9B.
- PMG can send to PAG.
- PAG can approve once; repeated approval does not duplicate workflow.
- PMG can send to PIG.
- PIG can approve once; repeated approval does not duplicate workflow.
- PIG can manage retirement ID.
- PMG can generate certificate when workflow is ready.
- Applicant can approve/query certificate.
- PMG can send collection instruction.
- Case can be completed/archived only when final readiness is satisfied.
