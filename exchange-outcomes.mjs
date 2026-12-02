// This is a snapshot of the active catalogue. Withdrawn works drop out of the cohort.
export function catalogueOutcomes(entries) {
  const listed = new Set(), requested = new Set(), shared = new Set(), started = new Set();
  for (const entry of entries) {
    listed.add(entry.number);
    for (const request of entry.requests) {
      requested.add(entry.number);
      if (request.stage === 'sample-shared') shared.add(entry.number);
      if (request.stage === 'pilot-started') started.add(entry.number);
    }
  }
  return {listed:listed.size, requested:requested.size, shared:shared.size, started:started.size};
}
