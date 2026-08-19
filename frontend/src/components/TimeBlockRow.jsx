/**
 * TimeBlockRow — renders a single time block (study or break).
 * Study blocks show checkbox, topic, difficulty badge, and time range.
 * Break blocks are greyed out with no checkbox.
 */
export default function TimeBlockRow({ block, onToggle }) {
  const isBreak = block.type === "break";
  const isDone = block.completed === 1;

  const diffLabels = ["", "Easy", "Med", "Hard", "V.Hard", "Expert"];

  /** Difficulty → color class */
  const diffClass = (d) => {
    if (d <= 2) return "diff-easy";
    if (d === 3) return "diff-medium";
    return "diff-hard";
  };

  const handleChange = () => {
    if (isBreak) return;
    onToggle(block.id, isDone ? 0 : 1);
  };

  if (isBreak) {
    return (
      <div className="block-row block-break" id={`block-${block.id}`}>
        <span className="block-time">{block.start_time} – {block.end_time}</span>
        <span className="block-break-label">☕ Break</span>
      </div>
    );
  }

  return (
    <div className={`block-row block-study ${isDone ? "block-done" : ""}`} id={`block-${block.id}`}>
      <input
        type="checkbox"
        className="topic-checkbox"
        checked={isDone}
        onChange={handleChange}
        id={`block-check-${block.id}`}
        aria-label={`Mark ${block.topic} as ${isDone ? "incomplete" : "complete"}`}
      />
      <span className="block-time">{block.start_time} – {block.end_time}</span>
      <span className={`block-topic ${isDone ? "done" : ""}`}>{block.topic}</span>
      <span className={`difficulty-badge ${diffClass(block.difficulty)}`}>
        {diffLabels[block.difficulty] || "Med"}
      </span>
    </div>
  );
}
