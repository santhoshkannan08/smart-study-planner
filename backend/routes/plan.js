import { Router } from "express";
import Anthropic from "@anthropic-ai/sdk";
import { queryAll, queryOne, execute, runAndGetLastId } from "../db.js";

const router = Router();

// ── Configurable constants ──────────────────────
/** Default study block length in minutes */
const BLOCK_MINUTES = 50;
/** Minimum break that the compression algorithm will shrink to */
const MIN_BREAK_MINUTES = 3;
/** Absolute latest end-of-day the compressor will stretch to (24h format) */
const MAX_END_TIME = "23:00";

// ═══════════════════════════════════════════════
// UTILITY: time & date helpers
// ═══════════════════════════════════════════════
/** Convert "HH:MM" → total minutes since midnight */
function timeToMin(t) {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
}
/** Convert total minutes since midnight → "HH:MM" */
function minToTime(m) {
  const hh = String(Math.floor(m / 60)).padStart(2, "0");
  const mm = String(m % 60).padStart(2, "0");
  return `${hh}:${mm}`;
}

/** Return "YYYY-MM-DD" in local time */
function getLocalDateStr(d = new Date()) {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

// ──────────────────────────────────────────────
// POST /api/plan — Generate a new time-block study schedule
// ──────────────────────────────────────────────
router.post("/", async (req, res) => {
  try {
    const { subjects, examDate, startTime, endTime, breakMinutes } = req.body;

    // ── Validation ──────────────────────────────
    if (!subjects || !Array.isArray(subjects) || subjects.length === 0) {
      return res.status(400).json({ error: "subjects must be a non-empty array." });
    }
    for (const s of subjects) {
      if (!s.topic || typeof s.topic !== "string" || s.topic.trim() === "") {
        return res.status(400).json({ error: "Each subject must have a non-empty 'topic'." });
      }
      if (s.difficulty == null || s.difficulty < 1 || s.difficulty > 5) {
        return res.status(400).json({ error: `Difficulty for "${s.topic}" must be between 1 and 5.` });
      }
      if (s.estimatedHours == null || s.estimatedHours <= 0) {
        return res.status(400).json({ error: `Estimated hours for "${s.topic}" must be > 0.` });
      }
    }
    if (!examDate || isNaN(Date.parse(examDate))) {
      return res.status(400).json({ error: "examDate must be a valid ISO date." });
    }
    if (!startTime || !endTime) {
      return res.status(400).json({ error: "startTime and endTime are required (HH:MM)." });
    }
    if (timeToMin(endTime) <= timeToMin(startTime)) {
      return res.status(400).json({ error: "endTime must be after startTime." });
    }
    const brk = breakMinutes ?? 10;
    if (brk < 0) {
      return res.status(400).json({ error: "breakMinutes must be >= 0." });
    }

    // ── Algorithmic time-block schedule ──────────
    const result = buildTimeBlockSchedule(subjects, examDate, startTime, endTime, brk);

    // ── AI enhancement (optional) ───────────────
    let finalDays = result.days;
    let aiTip = "";
    let aiUsed = false;

    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (apiKey && apiKey !== "your_key_here") {
      try {
        const aiResult = await enhanceWithClaude(apiKey, subjects, result.days, startTime, endTime);
        finalDays = aiResult.days;
        aiTip = aiResult.tip || "";
        aiUsed = true;
      } catch (aiErr) {
        console.warn("Claude API call failed, using algorithmic fallback:", aiErr.message);
      }
    } else {
      console.warn("ANTHROPIC_API_KEY not set — using algorithmic schedule only.");
    }

    // ── Persist ─────────────────────────────────
    const planId = runAndGetLastId(
      `INSERT INTO plans (subjects, exam_date, start_time, end_time, break_minutes, schedule, ai_tip, warning)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        JSON.stringify(subjects), examDate, startTime, endTime, brk,
        JSON.stringify(finalDays), aiTip, result.warning || "",
      ]
    );

    // Insert individual blocks into the blocks table
    for (const day of finalDays) {
      for (const block of day.blocks) {
        execute(
          `INSERT INTO blocks (plan_id, day_date, start_time, end_time, topic, difficulty, type, completed)
           VALUES (?, ?, ?, ?, ?, ?, ?, 0)`,
          [planId, day.date, block.start, block.end, block.topic, block.difficulty, block.type]
        );
      }
    }

    return res.json({ planId: Number(planId), days: finalDays, aiTip, aiUsed, warning: result.warning || null });
  } catch (err) {
    console.error("POST /api/plan error:", err);
    return res.status(500).json({ error: "Internal server error while creating the plan." });
  }
});

// ──────────────────────────────────────────────
// GET /api/plan/:id
// ──────────────────────────────────────────────
router.get("/:id", (req, res) => {
  try {
    const plan = queryOne("SELECT * FROM plans WHERE id = ?", [Number(req.params.id)]);
    if (!plan) return res.status(404).json({ error: "Plan not found." });
    return res.json({
      ...plan,
      subjects: JSON.parse(plan.subjects),
      schedule: JSON.parse(plan.schedule),
    });
  } catch (err) {
    console.error("GET /api/plan/:id error:", err);
    return res.status(500).json({ error: "Internal server error." });
  }
});

// ──────────────────────────────────────────────
// GET /api/plan  — list all plans
// ──────────────────────────────────────────────
router.get("/", (req, res) => {
  try {
    const plans = queryAll("SELECT id, exam_date, start_time, end_time, ai_tip, warning, created_at FROM plans ORDER BY id DESC");
    return res.json(plans);
  } catch (err) {
    console.error("GET /api/plan error:", err);
    return res.status(500).json({ error: "Internal server error." });
  }
});

// ──────────────────────────────────────────────
// POST /api/plan/:id/reschedule
// Redistributes incomplete study blocks across remaining time
// ──────────────────────────────────────────────
router.post("/:id/reschedule", async (req, res) => {
  try {
    const plan = queryOne("SELECT * FROM plans WHERE id = ?", [Number(req.params.id)]);
    if (!plan) return res.status(404).json({ error: "Plan not found." });

    const subjects = JSON.parse(plan.subjects);
    const examDate = plan.exam_date;
    const startTime = plan.start_time;
    const endTime = plan.end_time;
    const breakMinutes = plan.break_minutes;

    // Find all incomplete study blocks
    const incomplete = queryAll(
      "SELECT * FROM blocks WHERE plan_id = ? AND type = 'study' AND completed = 0",
      [Number(req.params.id)]
    );

    if (incomplete.length === 0) {
      return res.json({
        message: "All topics are already complete!",
        days: JSON.parse(plan.schedule),
        warning: null,
      });
    }

    // Build remaining topics list: aggregate remaining minutes per topic
    const subjectMap = {};
    for (const s of subjects) subjectMap[s.topic] = s;

    const remainingMinPerTopic = {};
    for (const block of incomplete) {
      const dur = timeToMin(block.end_time) - timeToMin(block.start_time);
      remainingMinPerTopic[block.topic] = (remainingMinPerTopic[block.topic] || 0) + dur;
    }

    const remainingSubjects = Object.entries(remainingMinPerTopic).map(([topic, mins]) => ({
      topic,
      difficulty: subjectMap[topic]?.difficulty || 3,
      estimatedHours: mins / 60,
    }));

    // Rebuild schedule for remaining topics starting from today
    const rescheduled = buildTimeBlockSchedule(remainingSubjects, examDate, startTime, endTime, breakMinutes);

    // Fetch all completed blocks from DB to preserve them
    const completedBlocks = queryAll(
      "SELECT * FROM blocks WHERE plan_id = ? AND completed = 1 ORDER BY day_date, start_time",
      [Number(req.params.id)]
    );

    // Group completed blocks by day_date
    const completedByDate = {};
    for (const b of completedBlocks) {
      if (!completedByDate[b.day_date]) completedByDate[b.day_date] = [];
      completedByDate[b.day_date].push({
        start: b.start_time,
        end: b.end_time,
        topic: b.topic,
        difficulty: b.difficulty,
        type: b.type,
      });
    }

    // Merge without duplicate dates
    const dayMap = new Map();
    // 1. Add past days that are fully or partially completed
    for (const [date, blocks] of Object.entries(completedByDate)) {
      dayMap.set(date, { date, blocks: [...blocks] });
    }
    // 2. Add rescheduled days
    for (const day of rescheduled.days) {
      if (dayMap.has(day.date)) {
        // If today already had completed blocks, append the new uncompleted blocks
        const existing = dayMap.get(day.date);
        existing.blocks = [...existing.blocks, ...day.blocks];
      } else {
        dayMap.set(day.date, { date: day.date, blocks: day.blocks });
      }
    }

    const newDays = Array.from(dayMap.values()).sort((a, b) => a.date.localeCompare(b.date));

    // Update DB
    execute("UPDATE plans SET schedule = ?, warning = ? WHERE id = ?", [
      JSON.stringify(newDays), rescheduled.warning || "", Number(req.params.id),
    ]);
    execute("DELETE FROM blocks WHERE plan_id = ? AND completed = 0", [Number(req.params.id)]);
    for (const day of rescheduled.days) {
      for (const block of day.blocks) {
        execute(
          `INSERT INTO blocks (plan_id, day_date, start_time, end_time, topic, difficulty, type, completed)
           VALUES (?, ?, ?, ?, ?, ?, ?, 0)`,
          [Number(req.params.id), day.date, block.start, block.end, block.topic, block.difficulty, block.type]
        );
      }
    }

    return res.json({ days: newDays, warning: rescheduled.warning || null });
  } catch (err) {
    console.error("POST /api/plan/:id/reschedule error:", err);
    return res.status(500).json({ error: "Internal server error during reschedule." });
  }
});

// ──────────────────────────────────────────────
// DELETE /api/plan/:id
// ──────────────────────────────────────────────
router.delete("/:id", (req, res) => {
  try {
    const planId = Number(req.params.id);
    const existing = queryOne("SELECT id FROM plans WHERE id = ?", [planId]);
    if (!existing) return res.status(404).json({ error: "Plan not found." });
    execute("DELETE FROM blocks WHERE plan_id = ?", [planId]);
    execute("DELETE FROM plans WHERE id = ?", [planId]);
    return res.json({ message: "Plan deleted." });
  } catch (err) {
    console.error("DELETE /api/plan/:id error:", err);
    return res.status(500).json({ error: "Internal server error." });
  }
});

// ═══════════════════════════════════════════════
// CORE: Time-Block Scheduling Algorithm
// ═══════════════════════════════════════════════
function buildTimeBlockSchedule(subjects, examDate, startTime, endTime, breakMinutes) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const exam = new Date(examDate);
  exam.setHours(0, 0, 0, 0);
  const totalDays = Math.max(1, Math.ceil((exam - today) / (1000 * 60 * 60 * 24)));

  let dayStartMin = timeToMin(startTime);
  let dayEndMin = timeToMin(endTime);
  let brk = breakMinutes;
  let warning = null;

  // Sort by difficulty DESC so hardest topics land in early (high-focus) blocks
  const sorted = [...subjects].sort((a, b) => b.difficulty - a.difficulty);

  // Calculate how many blocks each topic needs
  const topicBlocks = sorted.map((s) => ({
    ...s,
    blocksNeeded: Math.max(1, Math.ceil((s.estimatedHours * 60) / BLOCK_MINUTES)),
  }));
  const totalBlocksNeeded = topicBlocks.reduce((sum, t) => sum + t.blocksNeeded, 0);

  function blocksPerDay() {
    const dayMinutes = dayEndMin - dayStartMin;
    if (dayMinutes <= 0) return 0;
    const cycleMin = BLOCK_MINUTES + brk;
    if (dayMinutes < BLOCK_MINUTES) return 0;
    return 1 + Math.floor((dayMinutes - BLOCK_MINUTES) / cycleMin);
  }

  let bpd = blocksPerDay();
  let totalAvailable = bpd * totalDays;

  // Compression if needed
  if (totalBlocksNeeded > totalAvailable) {
    brk = MIN_BREAK_MINUTES;
    bpd = blocksPerDay();
    totalAvailable = bpd * totalDays;
    warning = "Schedule compressed: breaks shortened to fit all topics.";
  }

  if (totalBlocksNeeded > totalAvailable) {
    const maxEndMin = timeToMin(MAX_END_TIME);
    while (totalBlocksNeeded > totalAvailable && dayEndMin < maxEndMin) {
      dayEndMin = Math.min(dayEndMin + 60, maxEndMin);
      bpd = blocksPerDay();
      totalAvailable = bpd * totalDays;
    }
    warning = "Schedule compressed: breaks shortened and study day extended to fit all topics.";
  }

  if (totalBlocksNeeded > totalAvailable) {
    warning = "Not enough time before the exam to cover all topics — some blocks are overloaded. Prioritise the hardest topics.";
  }

  const topicQueue = [];
  for (const t of topicBlocks) {
    for (let i = 0; i < t.blocksNeeded; i++) {
      topicQueue.push({ topic: t.topic, difficulty: t.difficulty });
    }
  }

  let queueIdx = 0;
  const days = [];

  for (let d = 0; d < totalDays; d++) {
    const dayDate = new Date(today);
    dayDate.setDate(dayDate.getDate() + d);
    const dateStr = getLocalDateStr(dayDate);

    const blocks = [];
    let cursor = dayStartMin;

    for (let b = 0; b < bpd && queueIdx < topicQueue.length; b++) {
      const blockEnd = Math.min(cursor + BLOCK_MINUTES, dayEndMin);
      if (blockEnd <= cursor) break;

      const entry = topicQueue[queueIdx];
      blocks.push({
        start: minToTime(cursor),
        end: minToTime(blockEnd),
        topic: entry.topic,
        difficulty: entry.difficulty,
        type: "study",
      });
      queueIdx++;
      cursor = blockEnd;

      if (b < bpd - 1 && queueIdx < topicQueue.length && brk > 0 && cursor + brk <= dayEndMin) {
        blocks.push({
          start: minToTime(cursor),
          end: minToTime(cursor + brk),
          topic: null,
          difficulty: null,
          type: "break",
        });
        cursor += brk;
      }
    }

    if (blocks.length > 0) {
      days.push({ date: dateStr, blocks });
    }
  }

  // Handle overflow if topics still remain
  if (queueIdx < topicQueue.length && days.length > 0) {
    const lastDay = days[days.length - 1];
    let cursor = lastDay.blocks.length > 0
      ? timeToMin(lastDay.blocks[lastDay.blocks.length - 1].end)
      : dayStartMin;

    while (queueIdx < topicQueue.length) {
      if (brk > 0) {
        lastDay.blocks.push({
          start: minToTime(cursor),
          end: minToTime(cursor + brk),
          topic: null,
          difficulty: null,
          type: "break",
        });
        cursor += brk;
      }
      const blockEnd = cursor + BLOCK_MINUTES;
      const entry = topicQueue[queueIdx];
      lastDay.blocks.push({
        start: minToTime(cursor),
        end: minToTime(blockEnd),
        topic: entry.topic,
        difficulty: entry.difficulty,
        type: "study",
      });
      cursor = blockEnd;
      queueIdx++;
    }
    if (!warning) {
      warning = "Some topics overflow past the planned end time on the last day.";
    }
  }

  return { days, warning };
}

// ═══════════════════════════════════════════════
// Claude AI Enhancement
// ═══════════════════════════════════════════════
async function enhanceWithClaude(apiKey, subjects, draftDays, startTime, endTime) {
  const client = new Anthropic({ apiKey });

  const prompt = `You are a study planning assistant. A student is preparing for an exam.

Subjects (with difficulty 1-5 and estimated hours):
${JSON.stringify(subjects, null, 2)}

Here is a draft day-by-day, block-by-block schedule:
${JSON.stringify(draftDays, null, 2)}

Daily study window: ${startTime} to ${endTime}.

Please optimize this schedule:
1. Avoid placing two high-difficulty (4-5) topics in back-to-back study blocks — alternate with easier topics or insert a revision block.
2. If there is any genuinely free time, insert short revision blocks for already-covered topics.
3. Keep the same dates and time boundaries.
4. Include a short, encouraging motivational tip for the student (1-2 sentences).

IMPORTANT: Respond with ONLY valid JSON in this exact format — no markdown, no code fences, no extra text:
{
  "days": [
    {
      "date": "YYYY-MM-DD",
      "blocks": [
        { "start": "HH:MM", "end": "HH:MM", "topic": "...", "difficulty": N, "type": "study" },
        { "start": "HH:MM", "end": "HH:MM", "topic": null, "difficulty": null, "type": "break" }
      ]
    }
  ],
  "tip": "Your motivational tip here"
}`;

  const message = await client.messages.create({
    model: "claude-sonnet-4-6",
    max_tokens: 4096,
    messages: [{ role: "user", content: prompt }],
  });

  const text = message.content
    .filter((block) => block.type === "text")
    .map((block) => block.text)
    .join("");

  const cleaned = text.replace(/```json\s*/g, "").replace(/```\s*/g, "").trim();
  const parsed = JSON.parse(cleaned);

  if (!parsed.days || !Array.isArray(parsed.days)) {
    throw new Error("AI response missing 'days' array.");
  }
  for (const day of parsed.days) {
    if (!day.blocks || !Array.isArray(day.blocks)) {
      throw new Error("AI response has a day missing 'blocks' array.");
    }
  }

  return { days: parsed.days, tip: parsed.tip || "" };
}

export default router;
