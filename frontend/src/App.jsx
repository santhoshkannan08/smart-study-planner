import { useState, useEffect, useCallback } from "react";
import InputForm from "./components/InputForm.jsx";
import SubtopicReview from "./components/SubtopicReview.jsx";
import DayTabs from "./components/DayTabs.jsx";
import ProgressBar from "./components/ProgressBar.jsx";
import StepIndicator from "./components/StepIndicator.jsx";
import CursorGlow from "./components/CursorGlow.jsx";

const API_BASE = "http://localhost:5000/api";

/**
 * App — Smart Study Planner main component.
 *
 * Flow:
 * 1. Define Topics & Time (InputForm)
 * 2. Review & Refine Subtopics (SubtopicReview)
 * 3. Time-Block Schedule & Dashboard (DayTabs + ProgressBar)
 */
export default function App() {
  const [currentStep, setCurrentStep] = useState("input"); // "input" | "review" | "schedule"

  // Topic input state (persisted when navigating back from review)
  const [formData, setFormData] = useState({
    topics: [{ name: "", scopeHint: "" }],
    examDate: "",
    startTime: "09:00",
    endTime: "21:00",
    breakMinutes: 10,
  });

  // Generated subtopic breakdowns for review
  const [breakdowns, setBreakdowns] = useState([]);
  const [subtopicsFallbackUsed, setSubtopicsFallbackUsed] = useState(false);

  // Final schedule & progress state
  const [planId, setPlanId] = useState(null);
  const [days, setDays] = useState([]);
  const [aiTip, setAiTip] = useState("");
  const [aiUsed, setAiUsed] = useState(false);

  const [progressData, setProgressData] = useState({
    totalMinutes: 0,
    completedMinutes: 0,
    percent: 0,
    daysRemaining: 0,
    hoursRemainingToday: 0,
    items: [],
  });

  const [loading, setLoading] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);
  const [error, setError] = useState(null);
  const [warning, setWarning] = useState(null);
  const [notice, setNotice] = useState(null);

  // ── Fetch progress for a given plan ────────────
  const fetchProgress = useCallback(async (id) => {
    try {
      const res = await fetch(`${API_BASE}/progress/${id}`);
      if (!res.ok) throw new Error("Failed to fetch progress.");
      const data = await res.json();
      setProgressData(data);
    } catch (err) {
      console.error("fetchProgress error:", err);
    }
  }, []);

  // ── Load existing plan on mount ────────────────
  useEffect(() => {
    const loadExisting = async () => {
      try {
        const res = await fetch(`${API_BASE}/plan`);
        if (!res.ok) throw new Error("Backend not reachable.");
        const plans = await res.json();

        if (plans.length > 0) {
          const latest = plans[0];
          const detailRes = await fetch(`${API_BASE}/plan/${latest.id}`);
          if (!detailRes.ok) throw new Error("Failed to load plan.");
          const detail = await detailRes.json();

          setPlanId(detail.id);
          setDays(detail.schedule);
          setAiTip(detail.ai_tip || "");
          if (detail.warning) setWarning(detail.warning);
          await fetchProgress(detail.id);
          setCurrentStep("schedule");
        }
      } catch (err) {
        console.error("loadExisting error:", err);
        setError("Could not connect to the backend. Make sure the server is running on port 5000.");
      } finally {
        setInitialLoading(false);
      }
    };
    loadExisting();
  }, [fetchProgress]);

  // ── Step 1 Submit: Generate Subtopics ──────────
  const handleGenerateSubtopics = async (inputFormData) => {
    setLoading(true);
    setError(null);
    setWarning(null);
    setNotice(null);
    setFormData(inputFormData);

    try {
      const res = await fetch(`${API_BASE}/subtopics`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topics: inputFormData.topics }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to generate subtopics.");

      setBreakdowns(data.breakdowns || []);
      setSubtopicsFallbackUsed(Boolean(data.fallbackUsed));
      setCurrentStep("review");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  // ── Step 2 Confirm: Create Schedule from Subtopics ─
  const handleConfirmSchedule = async (reviewedSubjects) => {
    setLoading(true);
    setError(null);
    setWarning(null);
    setNotice(null);

    try {
      const payload = {
        subjects: reviewedSubjects,
        examDate: formData.examDate,
        startTime: formData.startTime,
        endTime: formData.endTime,
        breakMinutes: formData.breakMinutes,
      };

      const res = await fetch(`${API_BASE}/plan`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to create study plan.");

      setPlanId(data.planId);
      setDays(data.days);
      setAiTip(data.aiTip || "");
      setAiUsed(data.aiUsed);
      if (data.warning) setWarning(data.warning);

      if (!data.aiUsed) {
        setNotice("AI schedule optimization unavailable — using algorithmic schedule. Your plan is 100% ready!");
      }

      await fetchProgress(data.planId);
      setCurrentStep("schedule");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  // ── Toggle a block's completion ────────────────
  const handleToggle = async (blockId, newDone) => {
    if (!blockId) return;
    try {
      const res = await fetch(`${API_BASE}/progress/${blockId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ done: newDone }),
      });
      if (!res.ok) throw new Error("Failed to update progress.");
      await fetchProgress(planId);
    } catch (err) {
      setError(err.message);
    }
  };

  // ── Reschedule ─────────────────────────────────
  const handleReschedule = async () => {
    setLoading(true);
    setError(null);
    setWarning(null);

    try {
      const res = await fetch(`${API_BASE}/plan/${planId}/reschedule`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Reschedule failed.");

      setDays(data.days);
      if (data.warning) setWarning(data.warning);
      await fetchProgress(planId);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  // ── New plan ───────────────────────────────────
  const handleNewPlan = async () => {
    if (planId) {
      try {
        await fetch(`${API_BASE}/plan/${planId}`, { method: "DELETE" });
      } catch (err) {
        console.error("Delete plan error:", err);
      }
    }
    setPlanId(null);
    setDays([]);
    setAiTip("");
    setAiUsed(false);
    setProgressData({
      totalMinutes: 0,
      completedMinutes: 0,
      percent: 0,
      daysRemaining: 0,
      hoursRemainingToday: 0,
      items: [],
    });
    setBreakdowns([]);
    setSubtopicsFallbackUsed(false);
    setError(null);
    setWarning(null);
    setNotice(null);
    setCurrentStep("input");
  };

  // ── Format helpers ─────────────────────────────
  const formatMinutes = (mins) => {
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    if (h === 0) return `${m}m`;
    if (m === 0) return `${h}h`;
    return `${h}h ${m}m`;
  };

  // ── Render ─────────────────────────────────────
  if (initialLoading) {
    return (
      <div className="app-container">
        <div className="loading-overlay">
          <div className="spinner spinner-large" />
          <span>Loading Smart Study Planner…</span>
        </div>
      </div>
    );
  }

  return (
    <div className="app-container">
      {/* Interactive Cursor Effects */}
      <CursorGlow />

      {/* Header */}
      <header className="app-header">
        <h1>Smart Study Planner</h1>
        <p>AI-powered adaptive study breakdown &amp; time-block scheduling</p>
      </header>

      {/* Step Indicator */}
      <StepIndicator currentStep={currentStep} />

      {/* Banners */}
      {error && (
        <div className="banner banner-error" id="error-banner">
          <span>⚠️</span>
          <span>{error}</span>
          <button className="banner-dismiss" onClick={() => setError(null)}>×</button>
        </div>
      )}
      {warning && (
        <div className="banner banner-warning" id="warning-banner">
          <span>⚡</span>
          <span>{warning}</span>
          <button className="banner-dismiss" onClick={() => setWarning(null)}>×</button>
        </div>
      )}
      {notice && (
        <div className="banner banner-info" id="notice-banner">
          <span>ℹ️</span>
          <span>{notice}</span>
          <button className="banner-dismiss" onClick={() => setNotice(null)}>×</button>
        </div>
      )}

      {/* Step 1: Input Form */}
      {currentStep === "input" && (
        <InputForm
          onSubmit={handleGenerateSubtopics}
          loading={loading}
          initialData={formData}
        />
      )}

      {/* Step 2: Subtopic Review & Editing */}
      {currentStep === "review" && (
        <SubtopicReview
          breakdowns={breakdowns}
          fallbackUsed={subtopicsFallbackUsed}
          onConfirmSchedule={handleConfirmSchedule}
          onBackToInput={() => setCurrentStep("input")}
          loading={loading}
        />
      )}

      {/* Step 3: Timetable & Progress Dashboard */}
      {currentStep === "schedule" && planId && (
        <>
          {/* AI Tip */}
          {aiTip && (
            <div className="ai-tip" id="ai-tip-box">
              <span className="tip-icon">✨</span>
              <div>
                <div className="tip-label">AI Study Tip</div>
                <div className="tip-text">{aiTip}</div>
              </div>
            </div>
          )}

          {/* Progress Dashboard */}
          <div className="glass-card progress-dashboard" id="progress-dashboard">
            <h2 className="section-title">
              <span className="icon">📊</span> Progress Dashboard
            </h2>

            <div className="progress-stats">
              <div className="stat-card">
                <div className="stat-value success">{progressData.percent}%</div>
                <div className="stat-label">Completed</div>
              </div>
              <div className="stat-card">
                <div className="stat-value warm">{progressData.daysRemaining}</div>
                <div className="stat-label">Days Left</div>
              </div>
              <div className="stat-card">
                <div className="stat-value">{progressData.hoursRemainingToday}h</div>
                <div className="stat-label">Left Today</div>
              </div>
              <div className="stat-card">
                <div className="stat-value success">
                  {formatMinutes(progressData.completedMinutes)}
                </div>
                <div className="stat-label">of {formatMinutes(progressData.totalMinutes)}</div>
              </div>
            </div>

            <ProgressBar percent={progressData.percent} />
          </div>

          {/* Schedule Section */}
          <div className="glass-card" id="schedule-section">
            <h2 className="section-title">
              <span className="icon">📅</span> Your Time-Block Timetable
            </h2>

            <div className="calendar-actions">
              <button
                className="btn-secondary"
                onClick={handleReschedule}
                disabled={loading}
                id="reschedule-btn"
              >
                {loading ? (
                  <>
                    <span className="spinner" /> Rescheduling…
                  </>
                ) : (
                  <>🔄 Reschedule Remaining</>
                )}
              </button>
              <button
                className="btn-danger"
                onClick={handleNewPlan}
                disabled={loading}
                id="new-plan-btn"
              >
                🗑️ Create New Plan
              </button>
            </div>

            <DayTabs days={days} blockItems={progressData.items} onToggle={handleToggle} />
          </div>
        </>
      )}
    </div>
  );
}
