import { useState, useEffect } from "react";

/**
 * CursorGlow — creates an ambient interactive cursor spotlight & luminous trail
 * that follows the mouse smoothly and highlights glassmorphic elements in real time.
 */
export default function CursorGlow() {
  const [pos, setPos] = useState({ x: -200, y: -200 });
  const [trailingPos, setTrailingPos] = useState({ x: -200, y: -200 });
  const [isVisible, setIsVisible] = useState(false);
  const [isClicking, setIsClicking] = useState(false);

  useEffect(() => {
    let animationFrameId;
    let targetX = -200;
    let targetY = -200;
    let currentX = -200;
    let currentY = -200;

    const handleMouseMove = (e) => {
      targetX = e.clientX;
      targetY = e.clientY;
      setPos({ x: e.clientX, y: e.clientY });
      if (!isVisible) setIsVisible(true);
    };

    const handleMouseDown = () => setIsClicking(true);
    const handleMouseUp = () => setIsClicking(false);
    const handleMouseLeave = () => setIsVisible(false);
    const handleMouseEnter = () => setIsVisible(true);

    // Smooth trailing animation loop
    const animateTrail = () => {
      // Linear interpolation (lerp) for smooth trailing
      currentX += (targetX - currentX) * 0.15;
      currentY += (targetY - currentY) * 0.15;
      setTrailingPos({ x: currentX, y: currentY });

      animationFrameId = requestAnimationFrame(animateTrail);
    };

    window.addEventListener("mousemove", handleMouseMove, { passive: true });
    window.addEventListener("mousedown", handleMouseDown);
    window.addEventListener("mouseup", handleMouseUp);
    document.addEventListener("mouseleave", handleMouseLeave);
    document.addEventListener("mouseenter", handleMouseEnter);

    animationFrameId = requestAnimationFrame(animateTrail);

    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mousedown", handleMouseDown);
      window.removeEventListener("mouseup", handleMouseUp);
      document.removeEventListener("mouseleave", handleMouseLeave);
      document.removeEventListener("mouseenter", handleMouseEnter);
      cancelAnimationFrame(animationFrameId);
    };
  }, [isVisible]);

  if (!isVisible) return null;

  return (
    <div className="cursor-effects-wrapper" aria-hidden="true">
      {/* Large ambient cursor spotlight glow */}
      <div
        className="cursor-spotlight"
        style={{
          transform: `translate3d(${pos.x - 300}px, ${pos.y - 300}px, 0)`,
        }}
      />

      {/* Smooth trailing luminous halo */}
      <div
        className={`cursor-trail ${isClicking ? "clicking" : ""}`}
        style={{
          transform: `translate3d(${trailingPos.x - 20}px, ${trailingPos.y - 20}px, 0)`,
        }}
      />

      {/* Crisp central pointer dot */}
      <div
        className={`cursor-dot ${isClicking ? "clicking" : ""}`}
        style={{
          transform: `translate3d(${pos.x - 4}px, ${pos.y - 4}px, 0)`,
        }}
      />
    </div>
  );
}
