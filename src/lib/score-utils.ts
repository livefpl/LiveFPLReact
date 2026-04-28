// Score formatting utilities

/**
 * Format score with hit display
 * If hit > 0: "74(-4) = 70"
 * If no hit: "74"
 */
export function formatScoreWithHit(points: number, transferCost: number): string {
  if (transferCost > 0) {
    return `${points}(-${transferCost}) = ${points - transferCost}`;
  }
  return String(points);
}

/**
 * Get net points after transfer cost
 */
export function getNetPoints(points: number, transferCost: number): number {
  return points - transferCost;
}
