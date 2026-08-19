# Smart Study Planner 🎓

**AI-powered personalized study breakdown and time-block scheduling tool** — built for the Smart Education hackathon theme.

Enter broad topic or subject names (e.g. *"Physics - Thermodynamics"*, *"Data Structures"*, *"World War 2"*) along with optional scope hints. Claude AI automatically breaks them down into comprehensive subtopics with estimated difficulties and study hours. Review and fine-tune the subtopics before generating a granular **day-by-day, time-block-by-time-block** schedule.

---

## ✨ Features

- **Automated AI Subtopic Breakdown** — simply enter broad subject names and optional scope hints (e.g., *"Chapter 1-5 only"*, *"Class 12 board level"*). Claude AI automatically breaks each topic into 4–10 bite-sized subtopics with realistic difficulty ratings (1–5) and estimated study hours.
- **Interactive Subtopic Review & Editing** — review generated subtopics before scheduling. Edit subtopic titles, change difficulty ratings, adjust estimated study hours, delete unwanted subtopics, or add manual ones with real-time hour totals.
- **Seamless Step-by-Step Flow** — intuitive 3-step navigation (**1. Define Topics → 2. Review Subtopics → 3. Timetable & Progress**) with a visual breadcrumb bar. Go back from the review step to edit topics without losing entered data.
- **Time-Block Granularity** — schedules study sessions into dedicated time slots (e.g., 50 min study + 10 min break) with clear visual distinction.
- **Smart Focus Allocation** — schedules high-difficulty topics (difficulty 4-5) in the earliest daily slots when focus is highest.
- **AI-Powered Schedule Optimization** — Claude AI balances back-to-back difficulty, inserts review blocks, and generates personalized study tips.
- **Automatic Compression & Warning** — if topic hours exceed available time before the exam, automatically shortens breaks and extends daily study hours while warning the student.
- **Adaptive Rescheduling** — missed or incomplete study blocks are automatically redistributed into remaining slots across the calendar.
- **Minute-Based Progress Dashboard** — tracks percentage of planned minutes completed, total hours remaining today, and days left.
- **Offline & Fallback Capable** — works fully with or without an Anthropic API key via an algorithmic scheduling engine and rule-based subtopic generator.
- **Persistent Data** — SQLite database keeps your plan and progress across browser refreshes.
- **Modern Glassmorphism UI** — dark theme with smooth transitions, color-coded difficulty badges, and responsive layout.

---

## 🧭 Application Flow

```text
┌─────────────────────────┐
│ 1. Define Topics & Time │  Enter broad topic names, optional scope hints, exam date & study window
└────────────┬────────────┘
             │ (Calls POST /api/subtopics)
             ▼
┌─────────────────────────┐
│ 2. Review & Refine      │  AI generates subtopics; student edits titles, difficulties, hours, adds/deletes
└────────────┬────────────┘
             │ (Calls POST /api/plan)
             ▼
┌─────────────────────────┐
│ 3. Timetable & Progress │  Generates time blocks, interactive checkboxes, adaptive rescheduling
└─────────────────────────┘
```

---

## 📋 Prerequisites

- **Node.js** v18 or higher (tested on v18, v20, v22, v24)
- **npm** (comes with Node.js)
- *(Optional)* An Anthropic API key for AI-enhanced subtopic generation & schedule optimization

---

## 🚀 Setup & Run

### 1. Install dependencies

Open **two terminals** in the project root.

**Terminal 1 — Backend:**
```bash
cd smart-study-planner/backend
npm install
```

**Terminal 2 — Frontend:**
```bash
cd smart-study-planner/frontend
npm install
```

### 2. Configure environment (optional)

Create a `.env` file in `smart-study-planner/backend/`:
```bash
cp backend/.env.example backend/.env
```

Edit `backend/.env` and add your Anthropic API key:
```env
ANTHROPIC_API_KEY=sk-ant-api03-...
```

> **Note:** The app works fully without an API key by using the built-in algorithmic scheduling engine and rule-based subtopic breakdown fallback.

### 3. Run the app

**Terminal 1 — Backend (runs on port 5000):**
```bash
cd smart-study-planner/backend
node server.js
```

**Terminal 2 — Frontend (runs on port 5173):**
```bash
cd smart-study-planner/frontend
npm run dev
```

Open your browser to **http://localhost:5173**.

---

## 📝 Input Fields & Workflow

### Step 1: Topics & Time Window
| Field | Description | Validation |
|-------|-------------|------------|
| **Topic Name** | Broad subject or syllabus topic (e.g. *"Data Structures"*, *"Thermodynamics"*) | Required, non-empty text |
| **Scope Hint** | Optional context (e.g. *"Chapter 1-4"*, *"University Exam"*) | Optional free text |
| **Exam Date** | Target exam date | Future date |
| **Study Start Time** | Daily start time (e.g. `09:00`) | 24-hour time format |
| **Study End Time** | Daily end time (e.g. `21:00`) | Must be after start time |
| **Break Duration** | Minutes between study blocks | Non-negative integer (default `10`) |

### Step 2: Subtopic Review & Customization
- **Subtopic Title**: Editable text for each generated concept.
- **Difficulty Rating**: 1 (Easy) to 5 (Expert) selector.
- **Estimated Study Hours**: Editable number (e.g., `1.5`, `2.0`, `3.5`).
- **Delete / Add**: Remove subtopics or add custom subtopics under any subject.
- **Summary**: Live badges showing total subjects, total subtopics, and total estimated study hours.

### Step 3: Timetable & Dashboard
- Day tabs navigation, time-block breakdown, checkbox completion tracking, and one-click rescheduling.

---

## 🏗️ Tech Stack

| Layer     | Technology                |
|-----------|---------------------------|
| Frontend  | React 18 (Vite)          |
| Styling   | Vanilla CSS (Design Tokens, Glassmorphism, Micro-animations) |
| Backend   | Node.js + Express (ES Modules) |
| Database  | SQLite (`sql.js` WASM engine — works offline with zero native compilation) |
| AI        | Anthropic Claude API (`claude-3-5-sonnet-20241022`) |

---

## 📁 Project Structure

```
smart-study-planner/
  backend/
    server.js           # Express server entry point with CORS & error handling
    db.js               # SQLite database init & time-block schema
    routes/
      subtopics.js      # AI subtopic breakdown & fallback generator
      plan.js           # Time-block scheduling engine, Claude AI, reschedule
      progress.js       # Minute-based progress calculation & block completion
    .env.example        # Environment template
    package.json
  frontend/
    src/
      components/
        StepIndicator.jsx # Visual 3-stage progress breadcrumb
        InputForm.jsx     # Topic name + scope hint input form
        SubtopicReview.jsx# Editable subtopic review table & controls
        DayTabs.jsx       # Tab-based day-by-day timetable navigation
        TimeBlockRow.jsx  # Individual study & break time-slot rows
        ProgressBar.jsx   # Animated CSS progress bar
      App.jsx             # Main application component & multi-step flow
      main.jsx            # React entry point
      App.css             # Global stylesheet & design tokens
    index.html            # HTML entry point
    package.json
    vite.config.js
  README.md
```

---

## 🧠 How the Scheduling Engine Works

1. **AI Topic Decomposition** — breaks broad topics into modular subtopics with tailored difficulty and estimated study hours.
2. **Calculate Daily Study Window** — calculates available daily minutes `(endTime - startTime)`.
3. **Determine Block Cycles** — splits the day into 50-minute study blocks separated by break intervals.
4. **Difficulty-Based Priority** — sorts subtopics by difficulty in descending order; highest-difficulty subtopics (4-5) are placed in the earliest daily blocks to leverage peak morning focus.
5. **Block Allocation** — assigns each subtopic `ceil(estimatedHours * 60 / 50)` dedicated time blocks.
6. **Smart Compression** — if total study time needed exceeds the available time before the exam:
   - First shortens break durations down to 3 minutes.
   - If still insufficient, extends daily study hours up to 23:00.
   - Displays a warning banner explaining the compression.
7. **Claude AI Optimization** — refines the schedule to avoid back-to-back high-difficulty topics, adds quick review blocks during open slots, and provides a motivational tip.
8. **Minute-Based Progress Tracking** — calculates completion based on total study minutes completed vs total planned minutes, alongside hours remaining today and days left.

---

## 📝 License

MIT — built for educational purposes.
