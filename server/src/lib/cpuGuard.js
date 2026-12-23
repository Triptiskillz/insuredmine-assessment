// Returns true once usage has been at or above the threshold for `strikes` checks in a row.
export function createCpuGuard(threshold, strikes) {
  let count = 0;
  return (cpu) => {
    count = cpu >= threshold ? count + 1 : 0;
    return count >= strikes;
  };
}
