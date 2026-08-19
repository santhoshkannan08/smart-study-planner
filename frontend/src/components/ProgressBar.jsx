/**
 * ProgressBar — a horizontal CSS-only progress bar with shimmer effect.
 * Displays completion percentage with label.
 */
export default function ProgressBar({ percent }) {
  return (
    <div className="progress-bar-container">
      <div className="progress-bar-label">
        <span>Syllabus Completion</span>
        <span>{percent}%</span>
      </div>
      <div className="progress-bar-track">
        <div
          className="progress-bar-fill"
          style={{ width: `${percent}%` }}
          role="progressbar"
          aria-valuenow={percent}
          aria-valuemin={0}
          aria-valuemax={100}
        />
      </div>
    </div>
  );
}
