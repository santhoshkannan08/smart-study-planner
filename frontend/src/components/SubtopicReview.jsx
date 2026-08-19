import { useState } from "react";

/**
 * SubtopicReview — displays AI-generated subtopics per broad topic,
 * allowing students to edit titles, adjust difficulties & hours,
 * delete subtopics, or add new ones before generating the final schedule.
 */
export default function SubtopicReview({
  breakdowns = [],
  fallbackUsed = false,
  onConfirmSchedule,
  onBackToInput,
  loading = false,
}) {
  // Local state for the editable breakdowns: array of { topic, subtopics: [{ name, difficulty, estimated_hours }] }
  const [data, setData] = useState(
    breakdowns.map((b) => ({
      topic: b.topic,
      subtopics: b.subtopics.map((st) => ({
        name: st.name || "",
        difficulty: Number(st.difficulty) || 3,
        estimated_hours: Number(st.estimated_hours || st.estimatedHours) || 2,
      })),
    }))
  );

  const [errors, setErrors] = useState({});

  // Total stats
  const totalSubtopics = data.reduce((acc, curr) => acc + curr.subtopics.length, 0);
  const totalHours = data.reduce(
    (acc, curr) =>
      acc + curr.subtopics.reduce((sAcc, s) => sAcc + (parseFloat(s.estimated_hours) || 0), 0),
    0
  );

  const updateSubtopicField = (topicIdx, subtopicIdx, field, value) => {
    const newData = data.map((tGroup, tI) => {
      if (tI !== topicIdx) return tGroup;
      const newSubtopics = tGroup.subtopics.map((st, sI) => {
        if (sI !== subtopicIdx) return st;
        return {
          ...st,
          [field]: field === "difficulty" ? Number(value) : field === "estimated_hours" ? value : value,
        };
      });
      return { ...tGroup, subtopics: newSubtopics };
    });
    setData(newData);

    // Clear error for this item
    setErrors((prev) => {
      const copy = { ...prev };
      delete copy[`${topicIdx}_${subtopicIdx}_${field}`];
      delete copy["global"];
      return copy;
    });
  };

  const removeSubtopic = (topicIdx, subtopicIdx) => {
    const newData = data.map((tGroup, tI) => {
      if (tI !== topicIdx) return tGroup;
      return {
        ...tGroup,
        subtopics: tGroup.subtopics.filter((_, sI) => sI !== subtopicIdx),
      };
    });
    setData(newData);
  };

  const addSubtopic = (topicIdx) => {
    const topicName = data[topicIdx]?.topic || "Topic";
    const nextIndex = data[topicIdx]?.subtopics.length + 1;
    const newData = data.map((tGroup, tI) => {
      if (tI !== topicIdx) return tGroup;
      return {
        ...tGroup,
        subtopics: [
          ...tGroup.subtopics,
          {
            name: `${topicName} - Topic ${nextIndex}`,
            difficulty: 3,
            estimated_hours: 2,
          },
        ],
      };
    });
    setData(newData);
  };

  const validate = () => {
    const newErrors = {};
    let validCount = 0;

    data.forEach((tGroup, tI) => {
      tGroup.subtopics.forEach((st, sI) => {
        validCount++;
        if (!st.name || !st.name.trim()) {
          newErrors[`${tI}_${sI}_name`] = "Subtopic name cannot be empty.";
        }
        const hrs = parseFloat(st.estimated_hours);
        if (isNaN(hrs) || hrs <= 0) {
          newErrors[`${tI}_${sI}_hours`] = "Hours must be > 0.";
        }
      });
    });

    if (validCount === 0) {
      newErrors.global = "You must have at least one subtopic to generate a schedule.";
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleGenerate = () => {
    if (!validate()) return;

    // Flatten into subjects format expected by /api/plan:
    // [{ topic: "Subtopic Name", difficulty: 3, estimatedHours: 2 }]
    const subjects = [];
    data.forEach((tGroup) => {
      tGroup.subtopics.forEach((st) => {
        subjects.push({
          topic: st.name.trim(),
          difficulty: Number(st.difficulty) || 3,
          estimatedHours: parseFloat(st.estimated_hours) || 2,
        });
      });
    });

    onConfirmSchedule(subjects);
  };

  return (
    <div className="glass-card subtopic-review-card" id="subtopic-review">
      <div className="review-header">
        <div>
          <h2 className="section-title">
            <span className="icon">✨</span> Review &amp; Refine Subtopics
          </h2>
          <p className="form-subtitle">
            AI broke your syllabus down into {totalSubtopics} targeted subtopics totaling ~{totalHours.toFixed(1)} study hours. Tweak names, adjust difficulty ratings, or fine-tune hours before scheduling.
          </p>
        </div>

        <div className="review-summary-badges">
          <span className="badge badge-indigo">{data.length} Subject{data.length > 1 ? "s" : ""}</span>
          <span className="badge badge-emerald">{totalSubtopics} Subtopics</span>
          <span className="badge badge-amber">{totalHours.toFixed(1)} Total Hours</span>
        </div>
      </div>

      {fallbackUsed && (
        <div className="banner banner-warning-subtle" id="fallback-notice">
          <span>ℹ️</span>
          <span>
            Couldn't auto-generate detailed subtopics, showing a general breakdown — feel free to edit before scheduling.
          </span>
        </div>
      )}

      {errors.global && (
        <div className="banner banner-error">
          <span>⚠️</span>
          <span>{errors.global}</span>
        </div>
      )}

      {/* ── Topic Groups ──────────────────────────── */}
      <div className="subtopic-groups">
        {data.map((tGroup, topicIdx) => (
          <div className="subtopic-group-card" key={topicIdx}>
            <div className="subtopic-group-header">
              <div className="topic-title-badge">
                <span className="topic-icon">📚</span>
                <span className="topic-title-text">{tGroup.topic}</span>
              </div>
              <span className="subtopic-count-pill">
                {tGroup.subtopics.length} Subtopic{tGroup.subtopics.length !== 1 ? "s" : ""}
              </span>
            </div>

            {tGroup.subtopics.length === 0 ? (
              <div className="subtopics-empty-state">
                No subtopics for this subject. Click below to add one.
              </div>
            ) : (
              <div className="subtopics-table">
                <div className="subtopics-table-header">
                  <span className="col-name">Subtopic Name</span>
                  <span className="col-diff">Difficulty</span>
                  <span className="col-hours">Est. Hours</span>
                  <span className="col-action"></span>
                </div>

                {tGroup.subtopics.map((st, subtopicIdx) => {
                  const nameErr = errors[`${topicIdx}_${subtopicIdx}_name`];
                  const hoursErr = errors[`${topicIdx}_${subtopicIdx}_hours`];

                  return (
                    <div className="subtopic-row" key={subtopicIdx}>
                      <div className="subtopic-name-cell">
                        <input
                          type="text"
                          className={`form-input form-input-compact ${nameErr ? "input-error" : ""}`}
                          value={st.name}
                          placeholder="Subtopic Title"
                          onChange={(e) =>
                            updateSubtopicField(topicIdx, subtopicIdx, "name", e.target.value)
                          }
                        />
                        {nameErr && <div className="error-text">{nameErr}</div>}
                      </div>

                      <div className="subtopic-diff-cell">
                        <select
                          className="form-select form-select-compact"
                          value={st.difficulty}
                          onChange={(e) =>
                            updateSubtopicField(topicIdx, subtopicIdx, "difficulty", e.target.value)
                          }
                        >
                          <option value={1}>★ 1 Easy</option>
                          <option value={2}>★★ 2 Mod</option>
                          <option value={3}>★★★ 3 Med</option>
                          <option value={4}>★★★★ 4 Hard</option>
                          <option value={5}>★★★★★ 5 Expert</option>
                        </select>
                      </div>

                      <div className="subtopic-hours-cell">
                        <input
                          type="number"
                          className={`form-input form-input-compact ${hoursErr ? "input-error" : ""}`}
                          value={st.estimated_hours}
                          min="0.25"
                          step="0.25"
                          placeholder="Hrs"
                          onChange={(e) =>
                            updateSubtopicField(topicIdx, subtopicIdx, "estimated_hours", e.target.value)
                          }
                        />
                        {hoursErr && <div className="error-text">{hoursErr}</div>}
                      </div>

                      <div className="subtopic-action-cell">
                        <button
                          type="button"
                          className="btn-icon-danger"
                          title="Delete subtopic"
                          onClick={() => removeSubtopic(topicIdx, subtopicIdx)}
                        >
                          ✕
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <button
              type="button"
              className="btn-add-subtopic"
              onClick={() => addSubtopic(topicIdx)}
            >
              ＋ Add Subtopic to {tGroup.topic}
            </button>
          </div>
        ))}
      </div>

      {/* ── Actions Footer ────────────────────────── */}
      <div className="review-actions-footer">
        <button
          type="button"
          className="btn-secondary"
          onClick={onBackToInput}
          disabled={loading}
          id="back-to-input-btn"
        >
          ← Back to Topics
        </button>

        <button
          type="button"
          className="btn-primary"
          onClick={handleGenerate}
          disabled={loading || totalSubtopics === 0}
          id="generate-schedule-btn"
        >
          {loading ? (
            <>
              <span className="spinner" /> Building Timetable…
            </>
          ) : (
            <>🚀 Generate My Schedule ({totalSubtopics} Topics)</>
          )}
        </button>
      </div>
    </div>
  );
}
