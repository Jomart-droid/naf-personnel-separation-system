# NAF Personnel Separation System

A full-stack personnel separation workflow system for retirement and deceased-personnel next-of-kin processing. It supports applicant registration, PMG review, Form 9B registry, PAG clearance, PIG retirement ID workflow, certificate processing, collection notices, reports, audit logs, and administrative controls.

> Portfolio/demo repository. Do not commit real personnel records, service numbers, documents, signatures, database dumps, or operational data.

## Core Modules

- Applicant portal for retirement application submission and review.
- NOK portal for deceased personnel claims.
- PMG console for signal registry, Form 9B, certificate desk, NHIS, and workflow control.
- PAG console for finance/mortgage-related processing and clearance.
- PIG console for investigation clearance and retirement ID handling.
- Admin workflows for users, audit logs, backups, settings, and reports.

## Tech Stack

- **Frontend:** React, TypeScript, Vite, Tailwind CSS.
- **Backend:** FastAPI, SQLAlchemy, Pydantic.
- **Database:** PostgreSQL.
- **Deployment support:** Docker, Gunicorn/Uvicorn, Nginx examples.

## Repository Structure

```text
backend/   FastAPI backend, database models, routes, services, setup scripts
frontend/  React/Vite frontend
docs/      Optional documentation, if added later
```

## Local Setup

### 1. Prepare PostgreSQL

Create a PostgreSQL database, for example:

```text
naf_retirement1
```

### 2. Configure backend environment

```bash
cd backend
copy .env.local.example .env
```

Edit `backend/.env` and update:

```text
DATABASE_URL=postgresql+psycopg2://postgres:YOUR_LOCAL_POSTGRES_PASSWORD@localhost:5432/naf_retirement1
SECRET_KEY=replace_with_a_long_random_secret
```

For local demo seeding, also set a strong temporary staff password:

```text
ALLOW_DEMO_SEED=true
DEMO_STAFF_PASSWORD=ChangeThisLocalDemo123
FORCE_DEFAULT_PASSWORD_CHANGE=true
```

### 3. Install and run backend

```bash
cd backend
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
python create_postgres_schema.py
uvicorn main:app --host 0.0.0.0 --port 5000 --reload
```

### 4. Install and run frontend

Open a second terminal:

```bash
cd frontend
npm install
npm run dev
```

Open the Vite URL, usually:

```text
http://localhost:5173
```

## Staff Account Setup

For production or clean local setup, create/repair the four initial staff accounts using:

```bash
cd backend
python reset_staff_logins.py
```

The script asks for a temporary password at runtime. No real password is stored in this repository.

## Security Notes

Do not commit:

- `.env` files
- database files or dumps
- applicant uploads
- passports, signatures, certificate files, NHIS/mortgage documents
- logs, backups, or real personnel data

The included `.gitignore` keeps these files out of Git. Use `.env.example` files as templates only.

## Production Notes

- Set `ALLOW_DEMO_SEED=false`.
- Set `FORCE_DEFAULT_PASSWORD_CHANGE=true`.
- Use a long random `SECRET_KEY`.
- Use PostgreSQL backups through `pg_dump` / `pg_restore`.
- Serve the frontend behind HTTPS in real deployment.

## Author

Josiah Ukandu Martins
