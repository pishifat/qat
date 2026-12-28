/**
 * Works out where eval separators go in a list of events sorted oldest first.
 *
 * @param {Array} events
 * @param {Array} evalPeriods archived evals, sorted oldest first
 * @returns {{ before: Object<number, Array>, after: Array, max: number }}
 *  before: evals to show above the event at that index
 *  after: evals archived after the last event
 *  max: most evals sharing one separator
 */
export function placeEvalPeriods (events, evalPeriods) {
    const before = {};
    const after = [];

    if (!events.length) return { before, after, max: 0 };

    for (const evaluation of evalPeriods) {
        const archivedAt = new Date(evaluation.archivedAt);
        const i = events.findIndex(e => new Date(e.timestamp) > archivedAt);

        if (i === -1) after.push(evaluation);
        else (before[i] = before[i] || []).push(evaluation);
    }

    return {
        before,
        after,
        max: Math.max(after.length, ...Object.values(before).map(e => e.length)),
    };
}
