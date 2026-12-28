const AppEvaluation = require('../models/evaluations/appEvaluation');
const Evaluation = require('../models/evaluations/evaluation');
const { isNatEvaluation } = require('../shared/isNatEvaluation');

/**
 * Eval periods are only visible to the evaluated user, NAT, and trial NAT.
 *
 * @param {object|null} viewer logged in user
 * @param {string} userId mongo id of the evaluated user
 * @returns {boolean}
 */
function canViewEvalPeriods(viewer, userId) {
    return Boolean(viewer && (viewer.isNatOrTrialNat || viewer.id === userId));
}

/**
 * A user's own archived evals within a time frame, used to separate activity by eval period.
 * Includes current BN/NAT evals, resignations, and passed applications.
 *
 * @param {object|null} viewer logged in user
 * @param {string} userId mongo id of the evaluated user
 * @param {string[]} modes
 * @param {Date} minDate
 * @param {Date} maxDate
 * @returns {Promise<Array<{ id: string, kind: string, mode: string, archivedAt: Date }>>} oldest first
 */
async function getEvalPeriods(viewer, userId, modes, minDate, maxDate) {
    if (!canViewEvalPeriods(viewer, userId)) return [];

    const query = {
        user: userId,
        mode: { $in: modes },
        active: false,
        archivedAt: { $gt: minDate, $lt: maxDate },
    };

    const [applications, evaluations] = await Promise.all([
        AppEvaluation.find({ ...query, consensus: 'pass' }).select('mode archivedAt'),
        Evaluation.find({ ...query, consensus: { $exists: true } }).select('mode archivedAt kind consensus'),
    ]);

    return [
        ...applications.map(a => ({ id: a.id, kind: 'application', mode: a.mode, archivedAt: a.archivedAt })),
        ...evaluations.map(e => ({
            id: e.id,
            kind: e.kind === 'resignation' ? 'resignation' : isNatEvaluation(e) ? 'natEval' : 'bnEval',
            mode: e.mode,
            archivedAt: e.archivedAt,
        })),
    ].sort((a, b) => a.archivedAt - b.archivedAt);
}

module.exports = { canViewEvalPeriods, getEvalPeriods };
