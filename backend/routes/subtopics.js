import { Router } from "express";
import Anthropic from "@anthropic-ai/sdk";

const router = Router();

/**
 * Generate fallback subtopics for a list of topics.
 * Returns 5 standard structured subtopics per topic with difficulty 3 and 2 hours each.
 */
function generateFallbackSubtopics(topics) {
  return topics.map((t) => {
    const topicName = typeof t === "string" ? t.trim() : t.name.trim();
    return {
      topic: topicName,
      subtopics: [
        { name: `${topicName} - Part 1: Core Fundamentals`, difficulty: 3, estimated_hours: 2 },
        { name: `${topicName} - Part 2: Key Principles & Theory`, difficulty: 3, estimated_hours: 2 },
        { name: `${topicName} - Part 3: Problem Solving & Applications`, difficulty: 3, estimated_hours: 2 },
        { name: `${topicName} - Part 4: Advanced Topics & Edge Cases`, difficulty: 3, estimated_hours: 2 },
        { name: `${topicName} - Part 5: Comprehensive Review & Practice`, difficulty: 3, estimated_hours: 2 },
      ],
    };
  });
}

/**
 * Clean & validate AI generated subtopics structure
 */
function sanitizeAndValidateBreakdowns(rawList, originalTopics) {
  if (!Array.isArray(rawList) || rawList.length === 0) {
    throw new Error("AI output is not a non-empty array");
  }

  const results = [];

  for (let i = 0; i < originalTopics.length; i++) {
    const orig = originalTopics[i];
    const origName = typeof orig === "string" ? orig.trim() : orig.name.trim();

    // Find corresponding item in rawList by matching topic name or position
    const match = rawList.find(
      (item) => item.topic && item.topic.toLowerCase().trim() === origName.toLowerCase()
    ) || rawList[i];

    if (!match || !Array.isArray(match.subtopics) || match.subtopics.length === 0) {
      // Fallback for this particular topic
      const fallbackItem = generateFallbackSubtopics([orig])[0];
      results.push(fallbackItem);
      continue;
    }

    const sanitizedSubtopics = match.subtopics.map((st, idx) => {
      const name = st.name && typeof st.name === "string" && st.name.trim() !== ""
        ? st.name.trim()
        : `${origName} - Topic ${idx + 1}`;
      
      let difficulty = parseInt(st.difficulty, 10);
      if (isNaN(difficulty) || difficulty < 1 || difficulty > 5) {
        difficulty = 3;
      }

      let estimated_hours = parseFloat(st.estimated_hours ?? st.estimatedHours);
      if (isNaN(estimated_hours) || estimated_hours <= 0) {
        estimated_hours = 2;
      }
      // Round to 1 decimal place
      estimated_hours = Math.round(estimated_hours * 10) / 10;

      return {
        name,
        difficulty,
        estimated_hours,
      };
    });

    results.push({
      topic: origName,
      subtopics: sanitizedSubtopics,
    });
  }

  return results;
}

// ──────────────────────────────────────────────
// POST /api/subtopics — Auto-generate subtopics from broad topics
// ──────────────────────────────────────────────
router.post("/", async (req, res) => {
  try {
    const { topics } = req.body;

    // ── Input Validation ─────────────────────────
    if (!topics || !Array.isArray(topics) || topics.length === 0) {
      return res.status(400).json({ error: "topics must be a non-empty array." });
    }

    const normalizedTopics = [];
    for (let i = 0; i < topics.length; i++) {
      const item = topics[i];
      const name = typeof item === "string" ? item.trim() : item?.name?.trim();
      const scopeHint = typeof item === "object" && item?.scopeHint ? item.scopeHint.trim() : "";

      if (!name) {
        return res.status(400).json({ error: `Topic at index ${i + 1} must have a non-empty name.` });
      }

      normalizedTopics.push({ name, scopeHint });
    }

    const apiKey = process.env.ANTHROPIC_API_KEY;
    const hasValidKey = apiKey && apiKey !== "your_key_here" && !apiKey.startsWith("your_");

    if (!hasValidKey) {
      console.warn("ANTHROPIC_API_KEY not configured — using rule-based subtopic generation.");
      const fallbackResults = generateFallbackSubtopics(normalizedTopics);
      return res.json({
        breakdowns: fallbackResults,
        fallbackUsed: true,
        message: "Generated standard subtopics breakdown (AI key not configured).",
      });
    }

    // ── Call Claude AI for breakdown ─────────────
    try {
      const client = new Anthropic({ apiKey });

      const topicsPrompt = normalizedTopics
        .map((t, idx) => `${idx + 1}. Topic: "${t.name}"${t.scopeHint ? ` (Scope/Context: "${t.scopeHint}")` : ""}`)
        .join("\n");

      const prompt = `You are an expert academic curriculum designer and study planner.
A student needs to study the following topic(s):
${topicsPrompt}

For EACH topic provided above:
1. Break it down into a realistic, logical sequence of subtopics (typically 4-10 subtopics depending on topic scope and complexity).
2. For each subtopic:
   - "name": Concise, student-friendly subtopic title (e.g., "Newton's Laws of Motion", not a long paragraph).
   - "difficulty": Estimated difficulty rating as an integer from 1 (easiest) to 5 (most challenging).
   - "estimated_hours": Realistic study time needed in hours as a number or decimal (e.g. 1.5, 2, 2.5, 3).

IMPORTANT: Return ONLY valid JSON in this exact structure — no prose, no commentary, no markdown code fences:
[
  {
    "topic": "Topic Name Here",
    "subtopics": [
      { "name": "Subtopic Name", "difficulty": 3, "estimated_hours": 2 },
      { "name": "Another Subtopic", "difficulty": 4, "estimated_hours": 1.5 }
    ]
  }
]`;

      const message = await client.messages.create({
        model: "claude-3-5-sonnet-20241022",
        max_tokens: 4096,
        messages: [{ role: "user", content: prompt }],
      });

      const text = message.content
        .filter((block) => block.type === "text")
        .map((block) => block.text)
        .join("");

      const cleaned = text.replace(/```json\s*/g, "").replace(/```\s*/g, "").trim();
      let parsed = JSON.parse(cleaned);

      // If single object returned instead of array, wrap it
      if (!Array.isArray(parsed) && parsed.topic && parsed.subtopics) {
        parsed = [parsed];
      } else if (!Array.isArray(parsed) && parsed.breakdowns) {
        parsed = parsed.breakdowns;
      }

      const validatedBreakdowns = sanitizeAndValidateBreakdowns(parsed, normalizedTopics);

      return res.json({
        breakdowns: validatedBreakdowns,
        fallbackUsed: false,
      });
    } catch (aiErr) {
      console.warn("Claude AI subtopic generation failed, falling back to rule-based breakdown:", aiErr.message);
      const fallbackResults = generateFallbackSubtopics(normalizedTopics);
      return res.json({
        breakdowns: fallbackResults,
        fallbackUsed: true,
        message: "AI breakdown encountered an error, applied standard breakdown fallback.",
      });
    }
  } catch (err) {
    console.error("Subtopics endpoint error:", err);
    return res.status(500).json({ error: "Internal server error generating subtopics." });
  }
});

export default router;
