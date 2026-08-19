export default function StepIndicator({ currentStep }) {
  const steps = [
    { id: "input", label: "1. Topics & Time", icon: "🎯" },
    { id: "review", label: "2. Review Subtopics", icon: "📝" },
    { id: "schedule", label: "3. Timetable & Tracker", icon: "📅" },
  ];

  const getStepStatus = (stepId, index) => {
    const stepOrder = ["input", "review", "schedule"];
    const currentIndex = stepOrder.indexOf(currentStep);
    if (index < currentIndex) return "completed";
    if (index === currentIndex) return "active";
    return "pending";
  };

  return (
    <div className="step-indicator-container">
      <div className="step-indicator">
        {steps.map((step, idx) => {
          const status = getStepStatus(step.id, idx);
          return (
            <div key={step.id} className={`step-item ${status}`}>
              <div className="step-badge">
                {status === "completed" ? "✓" : step.icon}
              </div>
              <span className="step-label">{step.label}</span>
              {idx < steps.length - 1 && <div className="step-line" />}
            </div>
          );
        })}
      </div>
    </div>
  );
}
