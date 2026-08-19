import { useState, useMemo } from "react";
import TimeBlockRow from "./TimeBlockRow.jsx";

function getLocalDateStr(d = new Date()) {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * DayTabs — tab-based navigation for each day in the schedule.
 * Shows one day at a time; each day renders its time blocks.
 *
 * Props:
 *   days        – array of { date, blocks: [...] } from the schedule
 *   blockItems  – array of DB block rows { id, day_date, start_time, end_time, topic, difficulty, type, completed }
 *   onToggle    – callback (blockId, newDoneValue)
 */
export default function DayTabs({ days, blockItems, onToggle }) {
  const [activeIdx, setActiveIdx] = useState(0);

  // Build a lookup: "date|start|topic" → block row (with id and completed)
  const blockMap = useMemo(() => {
    const map = new Map();
    for (const b of blockItems) {
      const key = `${b.day_date}|${b.start_time}|${b.type}|${b.topic || ""}`;
      map.set(key, b);
    }
    return map;
  }, [blockItems]);

  const todayStr = getLocalDateStr();

  const formatDate = (isoDate) => {
    const d = new Date(isoDate + "T00:00:00");
    return d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
  };

  const formatTabDate = (isoDate) => {
    const d = new Date(isoDate + "T00:00:00");
    return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  };

  if (!days || days.length === 0) {
    return <p style={{ color: "var(--text-muted)" }}>No schedule to display.</p>;
  }

  // Clamp active index
  const safeActiveIdx = Math.min(activeIdx, days.length - 1);
  const currentDay = days[safeActiveIdx] || days[0];

  /** Get the DB block row for a schedule block */
  const getBlockItem = (date, block) => {
    const key = `${date}|${block.start}|${block.type}|${block.topic || ""}`;
    return blockMap.get(key) || null;
  };

  /** Check if all study blocks on a day are completed */
  const isDayCompleted = (day) => {
    const studyBlocks = day.blocks.filter((b) => b.type === "study");
    if (studyBlocks.length === 0) return false;
    return studyBlocks.every((b) => {
      const item = getBlockItem(day.date, b);
      return item && item.completed === 1;
    });
  };

  const isDayOverdue = (day) => {
    if (day.date >= todayStr) return false;
    return !isDayCompleted(day);
  };

  return (
    <div className="day-tabs-container">
      {/* ── Tab bar ───────────────────────────────── */}
      <div className="tab-bar" role="tablist">
        {days.map((day, idx) => {
          const isToday = day.date === todayStr;
          const completed = isDayCompleted(day);
          const overdue = isDayOverdue(day);
          let statusClass = "";
          if (isToday) statusClass = "tab-today";
          else if (completed) statusClass = "tab-completed";
          else if (overdue) statusClass = "tab-overdue";

          return (
            <button
              key={`${day.date}-${idx}`}
              role="tab"
              aria-selected={idx === safeActiveIdx}
              className={`tab-btn ${idx === safeActiveIdx ? "tab-active" : ""} ${statusClass}`}
              onClick={() => setActiveIdx(idx)}
              id={`tab-${day.date}`}
            >
              {formatTabDate(day.date)}
              {isToday && <span className="tab-dot today-dot" />}
              {completed && <span className="tab-dot done-dot" />}
              {overdue && <span className="tab-dot overdue-dot" />}
            </button>
          );
        })}
      </div>

      {/* ── Day content ──────────────────────────── */}
      {currentDay && (
        <div className="day-content" role="tabpanel">
          <div className="day-content-header">
            <h3 className="day-content-title">{formatDate(currentDay.date)}</h3>
            {currentDay.date === todayStr && (
              <span className="day-badge badge-today">Today</span>
            )}
            {isDayCompleted(currentDay) && (
              <span className="day-badge badge-completed">Done ✓</span>
            )}
            {isDayOverdue(currentDay) && (
              <span className="day-badge badge-overdue">Overdue</span>
            )}
          </div>

          <div className="blocks-list">
            {currentDay.blocks.map((block, bIdx) => {
              const item = getBlockItem(currentDay.date, block);
              return (
                <TimeBlockRow
                  key={`${currentDay.date}-${bIdx}`}
                  block={{
                    id: item?.id,
                    start_time: block.start,
                    end_time: block.end,
                    topic: block.topic,
                    difficulty: block.difficulty,
                    type: block.type,
                    completed: item?.completed || 0,
                  }}
                  onToggle={onToggle}
                />
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
