"use client";

import { motion, useReducedMotion } from "motion/react";

/** Sliding highlight behind the active item of a toggle group. Render it inside
    the active item (which needs `relative isolate`); one id per group. */
export function Thumb({ id, className = "bg-lime" }: { id: string; className?: string }) {
  const reduce = useReducedMotion();
  return (
    <motion.span
      layoutId={id}
      transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 500, damping: 38 }}
      aria-hidden
      className={`absolute inset-0 -z-10 rounded-[inherit] ${className}`}
    />
  );
}
