import "dotenv/config"; // Load .env — must be first import
import express from "express";
import cors from "cors";
import { initDB } from "./db.js";
import planRoutes from "./routes/plan.js";
import progressRoutes from "./routes/progress.js";
import subtopicsRoutes from "./routes/subtopics.js";

const app = express();
const PORT = process.env.PORT || 5000;

// ── Middleware ───────────────────────────────────
app.use(cors({ origin: "http://localhost:5173" }));
app.use(express.json());

// ── API key check (warning, not crash) ──────────
if (!process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_API_KEY === "your_key_here") {
  console.warn("⚠️  ANTHROPIC_API_KEY is not set. The app will use algorithmic scheduling and rule-based subtopic breakdown.");
}

// ── Routes ──────────────────────────────────────
app.use("/api/subtopics", subtopicsRoutes);
app.use("/api/plan", planRoutes);
app.use("/api/progress", progressRoutes);

// Health check
app.get("/api/health", (_req, res) => {
  res.json({ status: "ok", timestamp: new Date().toISOString() });
});

// ── Database init (async for sql.js) then start server ──
async function start() {
  try {
    await initDB();
    console.log("✅ SQLite database initialised.");
  } catch (dbErr) {
    console.error("❌ Failed to initialise database:", dbErr.message);
    process.exit(1);
  }

  app.listen(PORT, () => {
    console.log(`🚀 Smart Study Planner backend running on http://localhost:${PORT}`);
  });
}

start();
