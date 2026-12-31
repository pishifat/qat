const Aiess = require('../models/aiess');
const BnRecap = require('../models/bnRecap');
const User = require('../models/user');
const Logger = require('../models/log');
const { getGeneralEvents } = require('../routes/evaluations/bnEval');
const { getTenurePeriodsInRange, getModesFromHistory } = require('../helpers/scrap');
const { BnRecap: RecapConfig } = require('../shared/enums');

const ALL_MODES = ['osu', 'taiko', 'catch', 'mania'];
const DAY_MS = 24 * 60 * 60 * 1000;
const AVG_MONTH_DAYS = 30.44;
const SR_BUCKET_SIZE = 0.5;
const SR_BUCKET_CAP = 10;
const MAX_PARTNERS = 15;
const SR_TIERS = [
    { name: 'Easy', from: 0, to: 2 },
    { name: 'Normal', from: 2, to: 2.7 },
    { name: 'Hard', from: 2.7, to: 4 },
    { name: 'Insane', from: 4, to: 5.3 },
    { name: 'Expert', from: 5.3, to: 6.5 },
    { name: 'Expert+', from: 6.5, to: null },
];

const RETRY_DELAY = 5000;
const QUEUE_CACHE_MS = 2500;
const QUEUE_ORDER = { isBulk: 1, queuedAt: 1 }; // personal requests first

let ready = false;
let running = 0;
let kicking = false;
let rekick = false;

const activeRequesters = new Set();

let queueCache = null;
let queueCachedAt = 0;
let queuePromise = null;

function wait(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

function isValidYear(year) {
    return Number.isInteger(year) && year >= RecapConfig.MIN_YEAR && year <= RecapConfig.MAX_YEAR;
}

function yearRange(year) {
    return {
        start: new Date(Date.UTC(year, 0, 1)),
        end: new Date(Date.UTC(year + 1, 0, 1)),
    };
}

function yearFeatures(year) {
    return {
        genreLanguage: true,
        srDrain: true,
        ...(RecapConfig.YEAR_FEATURES[year] || {}),
    };
}

function toDayKey(date) {
    return new Date(date).toISOString().slice(0, 10);
}

/** Monday of the UTC week containing date */
function toWeekKey(date) {
    const d = new Date(date);
    const day = (d.getUTCDay() + 6) % 7;

    return toDayKey(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - day));
}

function mergePeriods(periods) {
    const sorted = [...periods].sort((a, b) => a.start - b.start);
    const merged = [];

    for (const period of sorted) {
        const last = merged[merged.length - 1];

        if (last && period.start <= last.end) {
            if (period.end > last.end) last.end = period.end;
        } else {
            merged.push({ start: period.start, end: period.end });
        }
    }

    return merged;
}

/**
 * @param {object} user
 * @param {number} year
 * @returns {{ eligible: boolean, roles: { bn: boolean, nat: boolean }, roleModes: { bn: string[], nat: string[] }, modes: string[], periods: Array<{ start: Date, end: Date }> }}
 */
function checkEligibility(user, year) {
    const { start, end } = yearRange(year);
    const history = user.history || [];
    const bnHistory = history.filter(h => (h.group || 'bn') === 'bn');
    const natHistory = history.filter(h => h.group === 'nat');

    const bnPeriods = getTenurePeriodsInRange(bnHistory, start, end);
    const natPeriods = getTenurePeriodsInRange(natHistory, start, end);
    const periods = mergePeriods([...bnPeriods, ...natPeriods]);

    const roleModes = {
        bn: getModesFromHistory(bnHistory, start, end),
        nat: getModesFromHistory(natHistory, start, end),
    };
    const modes = [...new Set([...roleModes.bn, ...roleModes.nat])];

    return {
        eligible: periods.length > 0,
        roles: { bn: bnPeriods.length > 0, nat: natPeriods.length > 0 },
        roleModes,
        modes,
        periods,
    };
}

function toRecord(nomination, value) {
    if (!nomination) return null;

    return {
        beatmapsetId: nomination.beatmapsetId,
        artistTitle: nomination.artistTitle,
        creatorId: nomination.creatorId,
        creatorName: nomination.creatorName,
        timestamp: nomination.timestamp,
        value,
    };
}

function countBy(items, keyFn) {
    const counts = {};

    for (const item of items) {
        const key = keyFn(item);
        counts[key] = (counts[key] || 0) + 1;
    }

    return counts;
}

function maxEntry(counts) {
    let best = null;

    for (const [key, count] of Object.entries(counts)) {
        if (!best || count > best.count) best = { date: key, count };
    }

    return best;
}

async function computeRecap(user, year) {
    const { start, end } = yearRange(year);
    const eligibility = checkEligibility(user, year);
    const features = yearFeatures(year);

    const generalEvents = await getGeneralEvents(user.osuId, user._id, ALL_MODES, start, end, false, false, false);

    if (generalEvents.error) {
        throw new Error(generalEvents.error);
    }

    const { uniqueNominations, nominationsDisqualified, nominationsPopped, disqualifications, pops } = generalEvents;
    const total = uniqueNominations.length;

    const activeDays = eligibility.periods.reduce((sum, p) => sum + (p.end - p.start), 0) / DAY_MS;
    const activeMonthsMask = Array.from({ length: 12 }, (_, month) => {
        const monthStart = new Date(Date.UTC(year, month, 1));
        const monthEnd = new Date(Date.UTC(year, month + 1, 1));

        return eligibility.periods.some(p => p.start < monthEnd && p.end > monthStart);
    });
    const activeMonths = Math.max(activeDays / AVG_MONTH_DAYS, 1);

    const byMonth = Array(12).fill(0);
    const byMode = {};
    const heatmap = {};

    for (const nomination of uniqueNominations) {
        byMonth[new Date(nomination.timestamp).getUTCMonth()]++;

        // event modes are the whole set's, not just the ones the user nominated for
        const setModes = nomination.modes || [];
        const heldModes = setModes.filter(m => eligibility.modes.includes(m));

        for (const mode of heldModes.length ? heldModes : setModes) {
            byMode[mode] = (byMode[mode] || 0) + 1;
        }

        const day = toDayKey(nomination.timestamp);
        heatmap[day] = (heatmap[day] || 0) + 1;
    }

    const genres = features.genreLanguage ? countBy(uniqueNominations, n => n.genre || 'Unknown') : null;
    const languages = features.genreLanguage ? countBy(uniqueNominations, n => n.language || 'Unknown') : null;

    const setsWithData = uniqueNominations
        .filter(n => n.beatmaps && n.beatmaps.length && n.beatmaps.some(b => b.starRating != null))
        .map(n => ({
            nomination: n,
            starRatings: n.beatmaps.map(b => b.starRating).filter(sr => sr != null),
            topSr: Math.max(...n.beatmaps.map(b => b.starRating || 0)),
            combinedDrain: n.beatmaps.reduce((sum, b) => sum + (b.drain || 0), 0),
        }));

    const srDrainCoverage = { withData: setsWithData.length, total };
    features.srDrain = features.srDrain && total > 0 && setsWithData.length / total >= RecapConfig.SR_DRAIN_MIN_COVERAGE;

    let srHistogram = null;
    let srDifficulties = null;
    let srTiers = null;
    let srAvg = null;
    let srMax = null;
    let totalDrainSec = null;
    let avgDrainSec = null;
    let highestSr = null;
    let longest = null;

    if (features.srDrain) {
        const starRatings = setsWithData.flatMap(s => s.starRatings);
        const bucketCount = SR_BUCKET_CAP / SR_BUCKET_SIZE;
        const buckets = Array(bucketCount).fill(0);

        for (const sr of starRatings) {
            const index = Math.min(Math.floor(sr / SR_BUCKET_SIZE), bucketCount - 1);
            buckets[index]++;
        }

        const first = buckets.findIndex(c => c > 0);
        const last = buckets.length - 1 - [...buckets].reverse().findIndex(c => c > 0);
        srHistogram = buckets
            .map((count, i) => ({ from: i * SR_BUCKET_SIZE, count }))
            .slice(first, last + 1);

        srDifficulties = starRatings.length;
        srTiers = SR_TIERS.map(tier => ({
            ...tier,
            count: starRatings.filter(sr => sr >= tier.from && (tier.to === null || sr < tier.to)).length,
        }));
        srAvg = starRatings.reduce((sum, sr) => sum + sr, 0) / starRatings.length;
        srMax = Math.max(...starRatings);
        totalDrainSec = setsWithData.reduce((sum, s) => sum + s.combinedDrain, 0);
        avgDrainSec = totalDrainSec / setsWithData.length;

        const highest = setsWithData.reduce((best, s) => (!best || s.topSr > best.topSr ? s : best), null);
        const longestSet = setsWithData.reduce((best, s) => (!best || s.combinedDrain > best.combinedDrain ? s : best), null);
        highestSr = toRecord(highest.nomination, highest.topSr);
        longest = toRecord(longestSet.nomination, longestSet.combinedDrain);
    }

    const mappersById = new Map();

    for (const nomination of uniqueNominations) {
        const key = nomination.creatorId || nomination.creatorName;
        const mapper = mappersById.get(key) || { osuId: nomination.creatorId, username: nomination.creatorName, count: 0 };
        mapper.count++;
        mapper.username = nomination.creatorName || mapper.username;
        mappersById.set(key, mapper);
    }

    const mappers = [...mappersById.values()].sort((a, b) => b.count - a.count || String(a.username).localeCompare(String(b.username)));

    const beatmapsetIds = uniqueNominations.map(n => n.beatmapsetId);
    const nominationTimeBySet = new Map(uniqueNominations.map(n => [n.beatmapsetId, new Date(n.timestamp)]));
    const relatedEvents = beatmapsetIds.length
        ? await Aiess
            .find({
                beatmapsetId: { $in: beatmapsetIds },
                type: { $in: ['nominate', 'qualify', 'rank'] },
                timestamp: { $gt: start, $lt: end },
            })
            .select('beatmapsetId userId type timestamp')
            .lean()
        : [];

    const partnersBySet = new Map();
    const rankedSets = new Set();

    for (const event of relatedEvents) {
        if (event.type === 'rank') {
            if (new Date(event.timestamp) > nominationTimeBySet.get(event.beatmapsetId)) {
                rankedSets.add(event.beatmapsetId);
            }
        } else if (event.userId && event.userId !== user.osuId) {
            if (!partnersBySet.has(event.beatmapsetId)) partnersBySet.set(event.beatmapsetId, new Set());
            partnersBySet.get(event.beatmapsetId).add(event.userId);
        }
    }

    const partnerCounts = {};

    for (const partnerIds of partnersBySet.values()) {
        for (const osuId of partnerIds) {
            partnerCounts[osuId] = (partnerCounts[osuId] || 0) + 1;
        }
    }

    const topPartners = Object.entries(partnerCounts)
        .map(([osuId, count]) => ({ osuId: parseInt(osuId), count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, MAX_PARTNERS);

    const partnerUsers = topPartners.length
        ? await User.find({ osuId: { $in: topPartners.map(p => p.osuId) } }).select('osuId username').lean()
        : [];

    const partners = topPartners.map(p => ({
        ...p,
        username: (partnerUsers.find(u => u.osuId === p.osuId) || {}).username || null,
    }));

    const findBusiest = keyFn => {
        const busiest = maxEntry(countBy(uniqueNominations, n => keyFn(n.timestamp)));
        if (!busiest) return null;

        return {
            ...busiest,
            beatmapsetIds: uniqueNominations.filter(n => keyFn(n.timestamp) === busiest.date).map(n => n.beatmapsetId),
        };
    };

    const records = {
        first: toRecord(uniqueNominations[0]),
        last: toRecord(uniqueNominations[total - 1]),
        highestSr,
        longest,
        busiestDay: findBusiest(toDayKey),
        busiestWeek: findBusiest(toWeekKey),
    };

    return {
        modes: eligibility.modes,
        roles: eligibility.roles,
        roleModes: eligibility.roleModes,
        activeDays: Math.round(activeDays),
        activeMonthsMask,
        totalNominations: total,
        avgPerActiveMonth: total / activeMonths,
        nominationsDisqualified: nominationsDisqualified.length,
        nominationsPopped: nominationsPopped.length,
        disqualificationsDone: disqualifications.length,
        popsDone: pops.length,
        byMonth,
        byMode,
        genres,
        languages,
        srHistogram,
        srDifficulties,
        srTiers,
        srAvg,
        srMax,
        srDrainCoverage,
        totalDrainSec,
        avgDrainSec,
        uniqueMappers: mappers.length,
        mappers,
        partners,
        records,
        rankedInYear: rankedSets.size,
        heatmap,
        features,
    };
}

/** Retries until it saves, otherwise the job would be stuck in processing */
async function markFailed(job, message) {
    for (;;) {
        try {
            await BnRecap.updateOne({ _id: job._id }, {
                $set: {
                    status: 'failed',
                    error: message || 'Something went wrong!',
                    completedAt: new Date(),
                },
            });

            return;
        } catch (error) {
            console.log('BN recap status update error', error);
            await wait(RETRY_DELAY);
        }
    }
}

async function processJob(job) {
    try {
        const user = await User.findById(job.user).orFail();
        const stats = await computeRecap(user, job.year);

        await BnRecap.updateOne({ _id: job._id }, {
            $set: {
                status: 'done',
                version: RecapConfig.VERSION,
                stats,
                completedAt: new Date(),
            },
            $unset: { error: 1 },
        });
    } catch (error) {
        await markFailed(job, error.message);

        Logger.generateError(`BN recap generation failed (${job.year})`, error.stack, JSON.stringify({ recap: job._id }), job.requestedBy);
    }
}

async function kick() {
    if (!ready) return;

    if (kicking) {
        rekick = true;

        return;
    }

    kicking = true;

    try {
        do {
            rekick = false;

            while (running < RecapConfig.CONCURRENCY) {
                const job = await BnRecap.findOneAndUpdate(
                    { status: 'queued' },
                    { $set: { status: 'processing', startedAt: new Date() } },
                    { sort: QUEUE_ORDER, new: true }
                );

                if (!job) break;

                running++;
                processJob(job).finally(() => {
                    running--;
                    kick();
                });
            }
        } while (rekick && running < RecapConfig.CONCURRENCY);
    } catch (error) {
        console.log('BN recap queue error', error);
        setTimeout(kick, RETRY_DELAY);
    } finally {
        kicking = false;
    }
}

/** Requeue jobs interrupted by a restart */
async function init() {
    while (!ready) {
        try {
            await BnRecap.updateMany({ status: 'processing' }, { $set: { status: 'queued' } });
            ready = true;
        } catch (error) {
            console.log('BN recap queue init error', error);
            await wait(RETRY_DELAY);
        }
    }

    kick();
}

function isOutdated(recap) {
    return Boolean(recap && recap.status === 'done' && recap.version !== RecapConfig.VERSION);
}

function canGenerate(recap, targetUser, viewer, eligible) {
    if (!viewer || !eligible) return false;

    if (!isOwner(targetUser, viewer) && !viewer.isNat) return false;

    if (!recap || recap.status === 'failed' || isOutdated(recap)) return true;
    if (recap.status === 'done') return viewer.isNat;

    return false;
}

function isOwner(targetUser, viewer) {
    return Boolean(viewer && viewer.id == targetUser.id);
}

function canView(recap, targetUser, viewer) {
    if (viewer && (viewer.isNat || isOwner(targetUser, viewer))) return true;

    return Boolean(recap && recap.status === 'done' && recap.isPublic);
}

async function getQueuePosition(recap) {
    if (recap.status !== 'queued') return null;

    const isBefore = { queuedAt: { $lt: recap.queuedAt } };
    const ahead = recap.isBulk
        ? { $or: [{ isBulk: { $ne: true } }, isBefore] }
        : { isBulk: { $ne: true }, ...isBefore };

    return await BnRecap.countDocuments({ status: 'queued', ...ahead }) + 1;
}

async function getRecapView(osuId, year, viewer) {
    if (!isValidYear(year)) return { error: 'Invalid year' };

    const user = await User.findOne({ osuId });
    if (!user) return { user: null, eligible: false };

    const { eligible } = checkEligibility(user, year);
    const recap = eligible
        ? await BnRecap
            .findOne({ user: user._id, year })
            .populate('user', 'username osuId cover')
            .lean()
        : null;

    const targetUser = recap ? recap.user : user;

    // don't reveal whether the recap is private or doesn't exist
    if (!canView(recap, user, viewer)) {
        return {
            user: { id: user.id, osuId: user.osuId, username: user.username, cover: user.cover },
            year,
            isHidden: true,
        };
    }

    return {
        user: {
            id: user.id,
            osuId: targetUser.osuId,
            username: targetUser.username,
            cover: targetUser.cover,
        },
        year,
        eligible,
        recap: recap && {
            status: recap.status,
            version: recap.version,
            isPublic: Boolean(recap.isPublic),
            stats: recap.stats,
            error: recap.error,
            completedAt: recap.completedAt,
            queuePosition: await getQueuePosition(recap),
        },
        isOwner: isOwner(user, viewer),
        isOutdated: isOutdated(recap),
        canGenerate: canGenerate(recap, user, viewer, eligible),
    };
}

const QUEUE_LIST_LIMIT = 50;
const RECENT_LIMIT = 5;

function toQueueEntry(recap) {
    return {
        id: recap._id,
        year: recap.year,
        status: recap.status,
        user: recap.user && { osuId: recap.user.osuId, username: recap.user.username },
        queuedAt: recap.queuedAt,
        startedAt: recap.startedAt,
        completedAt: recap.completedAt,
    };
}

async function fetchQueue() {
    const populate = { path: 'user', select: 'username osuId' };
    const select = '-stats';

    const [processing, queued, recent] = await Promise.all([
        BnRecap.find({ status: 'processing' }).select(select).populate(populate).sort({ startedAt: 1 }).lean(),
        BnRecap.find({ status: 'queued' }).select(select).populate(populate).sort(QUEUE_ORDER).lean(),
        BnRecap.find({ status: 'done' }).select(select).populate(populate).sort({ completedAt: -1 }).limit(RECENT_LIMIT).lean(),
    ]);

    return {
        processing: processing.map(toQueueEntry),
        queued: queued.map((recap, i) => ({ ...toQueueEntry(recap), position: i + 1 })),
        recent: recent.map(toQueueEntry),
    };
}

/** Shared between all viewers. Contains names, so never send it as is */
async function getQueue() {
    if (queueCache && Date.now() - queueCachedAt < QUEUE_CACHE_MS) return queueCache;

    if (!queuePromise) {
        const promise = fetchQueue()
            .then(queue => {
                // the cache may have been cleared while fetching
                if (queuePromise === promise) {
                    queueCache = queue;
                    queueCachedAt = Date.now();
                }

                return queue;
            })
            .finally(() => {
                if (queuePromise === promise) queuePromise = null;
            });

        queuePromise = promise;
    }

    return await queuePromise;
}

function clearQueueCache() {
    queueCache = null;
    queuePromise = null;
}

/** Everyone gets the counts and their own entries, only NATs get the lists */
async function getQueueView(viewer) {
    const { processing, queued, recent } = await getQueue();
    const isOwn = entry => Boolean(viewer && entry.user && entry.user.osuId === viewer.osuId);

    const view = {
        processingCount: processing.length,
        queuedCount: queued.length,
        own: [...processing, ...queued].filter(isOwn),
    };

    if (viewer && viewer.isNat) {
        view.processing = processing;
        view.queued = queued.slice(0, QUEUE_LIST_LIMIT);
        view.recent = recent;
    }

    return view;
}

/**
 * @returns {Promise<Object<number, { eligible: boolean, status: string | null, isPublic: boolean, completedAt: Date | null }>>}
 */
async function getOwnRecaps(user) {
    const recaps = await BnRecap.find({ user: user._id }).select('year status isPublic completedAt').lean();
    const byYear = {};

    for (let year = RecapConfig.MIN_YEAR; year <= RecapConfig.MAX_YEAR; year++) {
        const recap = recaps.find(r => r.year === year);

        byYear[year] = {
            eligible: checkEligibility(user, year).eligible,
            status: recap ? recap.status : null,
            isPublic: Boolean(recap && recap.isPublic),
            completedAt: recap ? recap.completedAt : null,
        };
    }

    return byYear;
}

async function setVisibility(owner, year, isPublic) {
    const result = await BnRecap.updateOne({ user: owner._id, year }, { $set: { isPublic } });
    if (!result.matchedCount) return { error: 'Recap not found' };

    return { isPublic };
}

async function requestRecap(options) {
    const requesterId = options.requester.id;

    // simultaneous requests would all pass the one job per requester check in queueRecap
    if (activeRequesters.has(requesterId)) return { error: 'Your previous request is still being handled' };

    activeRequesters.add(requesterId);

    try {
        return await queueRecap(options);
    } finally {
        activeRequesters.delete(requesterId);
    }
}

async function queueRecap({ targetUser, year, requester }) {
    if (!isValidYear(year)) return { error: 'Invalid year' };

    const isOwnRecap = isOwner(targetUser, requester);
    if (!isOwnRecap && !requester.isNat) return { error: 'You can only generate your own recap' };

    const { eligible } = checkEligibility(targetUser, year);
    if (!eligible) return { error: `${targetUser.username} was not a BN/NAT in ${year}` };

    const [existing, requesterHasJob] = await Promise.all([
        BnRecap.findOne({ user: targetUser._id, year }),
        BnRecap.exists({ requestedBy: requester._id, isBulk: { $ne: true }, status: { $in: ['queued', 'processing'] } }),
    ]);

    if (!canGenerate(existing, targetUser, requester, eligible)) {
        return { error: existing && ['queued', 'processing'].includes(existing.status) ? 'This recap is already being generated' : 'This recap is already generated' };
    }

    if (requesterHasJob) return { error: 'You already have a recap in the queue, wait for it to finish' };

    try {
        // if the recap is already pending, the upsert fails on the unique index instead of requeueing it
        await BnRecap.findOneAndUpdate(
            { user: targetUser._id, year, status: { $nin: ['queued', 'processing'] } },
            {
                $set: {
                    status: 'queued',
                    requestedBy: requester._id,
                    queuedAt: new Date(),
                },
                $unset: { error: 1, isBulk: 1 },
            },
            { upsert: true }
        );
    } catch (error) {
        if (error.code === 11000) return { error: 'This recap is already being generated' };
        throw error;
    }

    if (!isOwnRecap) {
        Logger.generate(requester._id, `Requested ${year} BN recap for "${targetUser.username}"`, 'user');
    }

    clearQueueCache();
    kick();

    return { success: true };
}

async function requestAllRecaps({ year, requester }) {
    if (!isValidYear(year)) return { error: 'Invalid year' };

    const [users, recaps] = await Promise.all([
        User.find({ groups: { $in: ['bn', 'nat'] } }),
        BnRecap.find({ year }).select('user status version completedAt').lean(),
    ]);
    const recapsByUser = new Map(recaps.map(r => [String(r.user), r]));
    const now = new Date();
    const { end } = yearRange(year);

    const targets = users.filter(user => {
        if (!checkEligibility(user, year).eligible) return false;

        const recap = recapsByUser.get(user.id);
        if (!recap || recap.status === 'failed' || isOutdated(recap)) return true;

        // generated before the year ended, so it's missing events
        return recap.status === 'done' && now >= end && recap.completedAt < end;
    });

    if (!targets.length) return { error: `There are no ${year} recaps left to create` };

    try {
        // already pending recaps fail on the unique index, same as in queueRecap
        await BnRecap.bulkWrite(targets.map((user, i) => ({
            updateOne: {
                filter: { user: user._id, year, status: { $nin: ['queued', 'processing'] } },
                update: {
                    $set: {
                        status: 'queued',
                        requestedBy: requester._id,
                        isBulk: true,
                        queuedAt: new Date(now.getTime() + i), // distinct queue positions
                    },
                    $unset: { error: 1 },
                },
                upsert: true,
            },
        })), { ordered: false });
    } catch (error) {
        if (error.code !== 11000) throw error;
    } finally {
        clearQueueCache();
        kick();
    }

    Logger.generate(requester._id, `Requested ${year} BN recaps for all current BN/NATs (${targets.length})`, 'user');

    return { success: `Added ${targets.length} ${targets.length === 1 ? 'recap' : 'recaps'} to the queue` };
}

module.exports = {
    checkEligibility,
    computeRecap,
    getRecapView,
    getQueueView,
    getOwnRecaps,
    setVisibility,
    requestRecap,
    requestAllRecaps,
    init,
};
