# AI-Assisted Programming Research Platform

Research platform for: **"The Impact of AI-Assisted Programming on Developer Productivity and Debugging Performance"**

## Project Structure

```
research-methodology/
├── frontend/          ← Next.js app (deploy to Vercel)
└── backend/           ← Express API (deploy to Render)
```

## Quick Start (Local Development)

### Prerequisites
- Node.js 18+
- PostgreSQL (local or cloud)
- GCC (for C code compilation on backend)
- Gemini API Key

### Backend Setup

```bash
cd backend
cp .env.example .env
# Edit .env with your DATABASE_URL and GEMINI_API_KEY
npm install
npm run db:migrate     # Create database tables
npm run dev            # Start on port 3001
```

### Frontend Setup

```bash
cd frontend
# Edit .env.local if needed (NEXT_PUBLIC_API_URL)
npm run dev            # Start on port 3000
```

## Environment Variables

### Backend (`backend/.env`)
| Variable | Description |
|---|---|
| `DATABASE_URL` | PostgreSQL connection string |
| `GEMINI_API_KEY` | Google Gemini API key |
| `PORT` | Server port (default: 3001) |
| `FRONTEND_URL` | Frontend URL for CORS |
| `NODE_ENV` | `development` or `production` |

### Frontend (`frontend/.env.local`)
| Variable | Description |
|---|---|
| `NEXT_PUBLIC_API_URL` | Backend API URL |

## Experiment Flow

```
/ (Identity)  →  /info  →  /task/1  →  /task/2  →  /task/3  →  /task/4  →  /complete
```

| Page | Description |
|---|---|
| `/` | Participant name registration |
| `/info` | Experiment overview & rules |
| `/task/1` | Task 1: Coding without AI (M1, M2) |
| `/task/2` | Task 2: Coding with AI (M1, M2, M5) |
| `/task/3` | Task 3: Debugging without AI (M3, M4) |
| `/task/4` | Task 4: Debugging with AI (M3, M4, M5) |
| `/complete` | Summary & thank you |

## Metrics Collected

| Metric | Description | Tasks |
|---|---|---|
| M1: Task Completion Time | Minutes from start to submit (max 15) | 1, 2 |
| M2: Task Completeness | % of test cases passed (0-100%) | 1, 2 |
| M3: Bugs Fixed | Number of bugs correctly fixed (0-3) | 3, 4 |
| M4: Time-to-Fix | Minutes until all bugs fixed | 3, 4 |
| M5: AI Prompts | Number of prompts sent to AI | 2, 4 |

**M3 Rule:** A bug is only counted as fixed if its test case passes AND all regression tests still pass.

## Adding Problem PDFs

Place PDF files in `frontend/public/problems/`:
- `task1.pdf` — Coding problem (no AI)
- `task2.pdf` — Coding problem (with AI)
- `task3.pdf` — Debugging problem (no AI)
- `task4.pdf` — Debugging problem (with AI)

## Updating Test Cases

Edit `backend/src/tasks/taskDefinitions.js` to update:
- Starter code for each task
- Test cases (input to expected output)
- Bug definitions for debugging tasks

## Exporting Research Data

```bash
# Get all data in SPSS-ready flat table format
GET https://your-backend.render.com/api/results/export

# Get summary statistics
GET https://your-backend.render.com/api/results/summary
```

## Deployment

### Backend to Render

1. Create a new Web Service on Render
2. Connect your GitHub repo, set root directory to `backend/`
3. Build command: `npm install`
4. Start command: `npm start`
5. Add environment variables (DATABASE_URL, GEMINI_API_KEY, etc.)
6. Create a PostgreSQL database on Render and copy the connection string
7. Run migration via one-off job: `node src/db/migrate.js`

### Frontend to Vercel

1. Import your GitHub repo to Vercel
2. Set root directory to `frontend/`
3. Add environment variable: `NEXT_PUBLIC_API_URL=https://your-backend.render.com`
4. Deploy!
