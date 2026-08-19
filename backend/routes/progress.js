import { Router } from "express";
import { queryAll, queryOne, execute } from "../db.js";

const router = Router();

// ──────────────────────────────────────────────
// GET /api/progress/:planId — Progress stats for a plan
// Now calculates completion as minutes-based, not topic-count-based.
// ──────────────────────────────────────────────
router.get("/:planId", (req, res) => {
  try {
    const planId = Number(req.params.planId);

    // Fetch all study blocks (exclude breaks — they don't count toward progress)
    const studyBlocks = queryAll(
      "SELECT * FROM blocks WHERE plan_id = ? AND type = 'study' ORDER BY day_date, start_time",
      [planId]
    );

    const plan = queryOne("SELECT exam_date FROM plans WHERE id = ?", [planId]);
    if (!plan) return res.status(404).json({ error: "Plan not found." });

    // Calculate total planned minutes and completed minutes
    let totalMinutes = 0;
    let completedMinutes = 0;
    for (const b of studyBlocks) {
      const dur = timeDiff(b.start_time, b.end_time);
      totalMinutes += dur;
      if (b.completed === 1) completedMinutes += dur;
    }

    const percent = totalMinutes > 0 ? Math.round((completedMinutes / totalMinutes) * 100) : 0;

    // Days remaining until exam
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const exam = new Date(plan.exam_date);
    exam.setHours(0, 0, 0, 0);
    const daysRemaining = Math.max(0, Math.ceil((exam - today) / (1000 * 60 * 60 * 24)));

    // Hours remaining today: find today's incomplete study blocks
    const todayStr = today.toISOString().slice(0, 10);
    const todayBlocks = studyBlocks.filter((b) => b.day_date === todayStr && b.completed === 0);
    let hoursRemainingToday = 0;
    for (const b of todayBlocks) {
      hoursRemainingToday += timeDiff(b.start_time, b.end_time);
    }
    hoursRemainingToday = +(hoursRemainingToday / 60).toFixed(1);

    // Return all blocks (study + break) for the frontend to render
    const allBlocks = queryAll(
      "SELECT * FROM blocks WHERE plan_id = ? ORDER BY day_date, start_time",
      [planId]
    );

    return res.json({
      totalMinutes,
      completedMinutes,
      percent,
      daysRemaining,
      hoursRemainingToday,
      items: allBlocks,
    });
  } catch (err) {
    console.error("GET /api/progress/:planId error:", err);
    return res.status(500).json({ error: "Internal server error." });
  }
});

// ──────────────────────────────────────────────
// PATCH /api/progress/:id — Toggle a block's completed status
// ──────────────────────────────────────────────
router.patch("/:id", (req, res) => {
  try {
    const { done } = req.body;
    if (done === undefined || (done !== 0 && done !== 1)) {
      return res.status(400).json({ error: "'done' must be 0 or 1." });
    }

    const blockId = Number(req.params.id);
    const existing = queryOne("SELECT id FROM blocks WHERE id = ?", [blockId]);
    if (!existing) return res.status(404).json({ error: "Block not found." });

    execute("UPDATE blocks SET completed = ? WHERE id = ?", [done, blockId]);
    return res.json({ message: "Progress updated.", id: blockId, done });
  } catch (err) {
    console.error("PATCH /api/progress/:id error:", err);
    return res.status(500).json({ error: "Internal server error." });
  }
});

/** Helper: compute difference in minutes between two "HH:MM" strings */
function timeDiff(start, end) {
  const [sh, sm] = start.split(":").map(Number);
  const [eh, em] = end.split(":").map(Number);
  return (eh * 60 + em) - (sh * 60 + sm);
}

export default router;
