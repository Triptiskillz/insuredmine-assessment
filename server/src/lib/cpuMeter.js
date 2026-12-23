import pidusage from 'pidusage';

// Returns a function that gives the CPU % used since its previous call (100 = one full core).
// pidusage's own percentage is not used: on macOS it measures elapsed time in whole seconds,
// so a busy process can wrongly read as 0%.
export async function createCpuMeter(pid, read = pidusage, clock = () => performance.now()) {
  let previous = { cpuMs: (await read(pid)).ctime, at: clock() };
  return async () => {
    const current = { cpuMs: (await read(pid)).ctime, at: clock() };
    const percent = ((current.cpuMs - previous.cpuMs) / (current.at - previous.at)) * 100;
    previous = current;
    return Math.max(0, percent);
  };
}
