import type { Transition, Variants } from "framer-motion";

export const LIQUID_SPRING: Transition = {
  type: "spring",
  stiffness: 260,
  damping: 28,
  mass: 0.9,
};

export const SNAPPY_SPRING: Transition = {
  type: "spring",
  stiffness: 340,
  damping: 30,
};

// Note: avoid keeping CSS `filter` or `transform` on `visible` so `position: fixed`
// descendants (modals/drawers) are never trapped inside a tall page container.
export const pageTransitionVariants: Variants = {
  hidden: { opacity: 0, y: 8 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.24, ease: [0.22, 1, 0.36, 1] },
    transitionEnd: { transform: "none" },
  },
  exit: {
    opacity: 0,
    y: -4,
    transition: { duration: 0.14, ease: "easeIn" },
  },
};

export const reducedPageVariants: Variants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: { duration: 0.15 } },
  exit: { opacity: 0, transition: { duration: 0.1 } },
};

export function staggerDelay(index: number): number {
  if (index < 0 || index >= 12) return 0;
  return index * 0.035;
}
