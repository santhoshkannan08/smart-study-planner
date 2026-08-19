import { useState, useEffect } from "react";

/**
 * InputForm — collects broad topic names and optional scope hints,
 * exam date, daily start/end times, and break duration.
 */
export default function InputForm({ onSubmit, loading, initialData = null }) {
  const [topics, setTopics] = useState(
    initialData?.topics?.length
      ? initialData.topics
      : [{ name: "", scopeHint: "" }]
  );
  const [examDate, setExamDate] = useState(initialData?.examDate || "");
  const [startTime, setStartTime] = useState(initialData?.startTime || "09:00");
  const [endTime, setEndTime] = useState(initialData?.endTime || "21:00");
  const [breakMinutes, setBreakMinutes] = useState(
    initialData?.breakMinutes !== undefined ? String(initialData.breakMinutes) : "10"
  );
  const [errors, setErrors] = useState({});

  useEffect(() => {
    if (initialData) {
      if (initialData.topics?.length) setTopics(initialData.topics);
      if (initialData.examDate) setExamDate(initialData.examDate);
      if (initialData.startTime) setStartTime(initialData.startTime);
      if (initialData.endTime) setEndTime(initialData.endTime);
      if (initialData.breakMinutes !== undefined) setBreakMinutes(String(initialData.breakMinutes));
    }
  }, [initialData]);

  const addTopic = () => {
    setTopics([...topics, { name: "", scopeHint: "" }]);
  };

  const removeTopic = (index) => {
    if (topics.length <= 1) return;
    setTopics(topics.filter((_, i) => i !== index));
    setErrors((prev) => {
      const copy = { ...prev };
      delete copy[`topic_${index}`];
      return copy;
    });
  };

  const updateTopic = (index, field, value) => {
    const updated = topics.map((t, i) =>
      i === index ? { ...t, [field]: value } : t
    );
    setTopics(updated);
    if (field === "name") {
      setErrors((prev) => {
        const copy = { ...prev };
        delete copy[`topic_${index}`];
        return copy;
      });
    }
  };

  const clearError = (key) => {
    setErrors((prev) => {
      const copy = { ...prev };
      delete copy[key];
      return copy;
    });
  };

  const validate = () => {
    const newErrors = {};

    topics.forEach((t, i) => {
      if (!t.name || !t.name.trim()) {
        newErrors[`topic_${i}`] = "Topic name is required.";
      }
    });

    if (!examDate) {
      newErrors.examDate = "Exam date is required.";
    } else {
      const chosen = new Date(examDate);
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      if (chosen <= today) {
        newErrors.examDate = "Exam date must be in the future.";
      }
    }

    if (!startTime) newErrors.startTime = "Start time is required.";
    if (!endTime) newErrors.endTime = "End time is required.";
    if (startTime && endTime && startTime >= endTime) {
      newErrors.endTime = "End time must be after start time.";
    }

    const brk = parseInt(breakMinutes, 10);
    if (isNaN(brk) || brk < 0) {
      newErrors.breakMinutes = "Must be a non-negative number.";
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!validate()) return;

    onSubmit({
      topics: topics.map((t) => ({
        name: t.name.trim(),
        scopeHint: t.scopeHint ? t.scopeHint.trim() : "",
      })),
      examDate,
      startTime,
      endTime,
      breakMinutes: parseInt(breakMinutes, 10),
    });
  };

  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const minDate = tomorrow.toISOString().slice(0, 10);

  return (
    <form className="glass-card" onSubmit={handleSubmit} id="input-form">
      <div className="form-header">
        <h2 className="section-title">
          <span className="icon">🎯</span> What Do You Want to Study?
        </h2>
        <p className="form-subtitle">
          Enter your subjects or syllabus topics. AI will intelligently break them down into bite-sized subtopics with difficulty &amp; time estimates.
        </p>
      </div>

      {/* ── Topics Entry ─────────────────────────── */}
      <div className="form-group">
        <label className="form-label">
          Topics &amp; Optional Scope Hints
        </label>

        <div className="topics-list">
          {topics.map((t, i) => (
            <div className="topic-input-row" key={i}>
              <div className="topic-input-main">
                <input
                  id={`topic-name-${i}`}
                  type="text"
                  className={`form-input ${errors[`topic_${i}`] ? "input-error" : ""}`}
                  placeholder="e.g. Thermodynamics, Data Structures, Modern History"
                  value={t.name}
                  onChange={(e) => updateTopic(i, "name", e.target.value)}
                />
                {errors[`topic_${i}`] && (
                  <div className="error-text">{errors[`topic_${i}`]}</div>
                )}
              </div>

              <div className="topic-input-scope">
                <input
                  id={`topic-scope-${i}`}
                  type="text"
                  className="form-input form-input-secondary"
                  placeholder="Optional scope hint (e.g. Chapter 1-4, University exam level)"
                  value={t.scopeHint}
                  onChange={(e) => updateTopic(i, "scopeHint", e.target.value)}
                />
              </div>

              <button
                type="button"
                className="btn-remove-topic"
                onClick={() => removeTopic(i)}
                disabled={topics.length <= 1}
                title="Remove topic"
                id={`remove-topic-${i}`}
              >
                ×
              </button>
            </div>
          ))}
        </div>

        <button
          type="button"
          className="btn-add-subject"
          onClick={addTopic}
          id="add-topic-btn"
        >
          ＋ Add Another Topic
        </button>
      </div>

      {/* ── Exam Date ────────────────────────────── */}
      <div className="form-group">
        <label className="form-label" htmlFor="exam-date">
          Target Exam / Goal Date
        </label>
        <input
          id="exam-date"
          type="date"
          className={`form-input ${errors.examDate ? "input-error" : ""}`}
          value={examDate}
          min={minDate}
          onChange={(e) => {
            setExamDate(e.target.value);
            clearError("examDate");
          }}
        />
        {errors.examDate && <div className="error-text">{errors.examDate}</div>}
      </div>

      {/* ── Time Window + Break ──────────────────── */}
      <div className="form-row-3">
        <div className="form-group">
          <label className="form-label" htmlFor="start-time">
            Daily Study Start
          </label>
          <input
            id="start-time"
            type="time"
            className={`form-input ${errors.startTime ? "input-error" : ""}`}
            value={startTime}
            onChange={(e) => {
              setStartTime(e.target.value);
              clearError("startTime");
              clearError("endTime");
            }}
          />
          {errors.startTime && <div className="error-text">{errors.startTime}</div>}
        </div>

        <div className="form-group">
          <label className="form-label" htmlFor="end-time">
            Daily Study End
          </label>
          <input
            id="end-time"
            type="time"
            className={`form-input ${errors.endTime ? "input-error" : ""}`}
            value={endTime}
            onChange={(e) => {
              setEndTime(e.target.value);
              clearError("endTime");
            }}
          />
          {errors.endTime && <div className="error-text">{errors.endTime}</div>}
        </div>

        <div className="form-group">
          <label className="form-label" htmlFor="break-minutes">
            Break Between Blocks (min)
          </label>
          <input
            id="break-minutes"
            type="number"
            className={`form-input ${errors.breakMinutes ? "input-error" : ""}`}
            placeholder="10"
            min="0"
            step="1"
            value={breakMinutes}
            onChange={(e) => {
              setBreakMinutes(e.target.value);
              clearError("breakMinutes");
            }}
          />
          {errors.breakMinutes && <div className="error-text">{errors.breakMinutes}</div>}
        </div>
      </div>

      {/* ── Submit Button ─────────────────────────── */}
      <button
        type="submit"
        className="btn-primary"
        disabled={loading}
        id="generate-subtopics-btn"
      >
        {loading ? (
          <>
            <span className="spinner" /> AI Analyzing &amp; Generating Subtopics…
          </>
        ) : (
          <>✨ Analyze &amp; Generate Subtopics</>
        )}
      </button>
    </form>
  );
}
