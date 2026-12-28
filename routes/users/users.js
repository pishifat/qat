const express = require('express');
const User = require('../../models/user');
const Veto = require('../../models/veto');
const Logger = require('../../models/log');
const AppEvaluation = require('../../models/evaluations/appEvaluation');
const BnEvaluation = require('../../models/evaluations/bnEvaluation');
const Evaluation = require('../../models/evaluations/evaluation');
const Discussion = require('../../models/discussion');
const ResignationEvaluation = require('../../models/evaluations/resignationEvaluation');
const Aiess = require('../../models/aiess');
const Settings = require('../../models/settings');
const middlewares = require('../../helpers/middlewares');
const discord = require('../../helpers/discord');
const getGeneralEvents = require('../evaluations/bnEval').getGeneralEvents;
const { getEvalPeriods } = require('../../helpers/evalPeriods');
const getUserModsCount = require('../../helpers/scrap').getUserModsCount;
const findAdditionalBnMonths = require('../../helpers/scrap').findAdditionalBnMonths;
const util = require('../../helpers/util');
const { BnEvaluationConsensus, BnEvaluationAddition, AppEvaluationConsensus, GenrePreferences, LanguagePreferences, DetailPreferences, MapperPreferences, OsuStylePreferences, TaikoStylePreferences, CatchStylePreferences, ManiaStylePreferences } = require('../../shared/enums');
const { websocketManager } = require("../../helpers/websocket");
const osu = require('../../helpers/osu');
const { guard } = require('../../helpers/guard');
const bnRiskService = require('../../services/bnRiskService');

const router = express.Router();

const evaluationsPopulate = [
    {
        path: 'reviews',
        select: 'evaluator createdAt',
        populate: {
            path: 'evaluator',
            select: 'username osuId',
        },
    },
    {
        path: 'user',
        select: 'username osuId modesInfo groups',
    },
];

/* GET user list */
router.get('/relevantInfo', middlewares.optionalLogin, async (req, res) => {
    const users = await User
        .find({
            groups: { $in: ['bn', 'nat'] },
        });

    res.json({
        users: guard({
            data: users,
            allowed: !!(res.locals.userRequest && res.locals.userRequest.isNat),
            attributes: ['isBannedFromBn', 'history.relatedEvaluation'],
        }),
    });
});

/* GET extended user list */
router.get('/loadPreviousBnAndNat', middlewares.optionalLogin, async (req, res) => {
    const users = await User.find({
        history: { $exists: true, $ne: [] },
    }).sort({ username: 1 });

    res.json({
        users: guard({
            data: users,
            allowed: !!(res.locals.userRequest && res.locals.userRequest.isNat),
            attributes: ['isBannedFromBn', 'history.relatedEvaluation'],
        }),
    });
});

/* GET NAT list */
router.get('/loadNatInMode/:mode', middlewares.isLoggedIn, middlewares.isNatOrTrialNat, async (req, res) => {
    const users = await User.find({ groups: 'nat', 'modesInfo.mode': req.params.mode }).sort({ username: 1 });

    res.json(users);
});

/* GET trial NAT list */
router.get('/loadTrialNatInMode/:mode', middlewares.isLoggedIn, middlewares.isNatOrTrialNat, async (req, res) => {
    const users = await User
        .find({
            groups: 'bn',
            'modesInfo.mode': req.params.mode,
            isBnEvaluator: true,
            isTrialNat: true,
        })
        .sort({ username: 1 });

    res.json(users);
});

/* GET users banned from BN */
router.get('/loadBannedUsers', middlewares.isLoggedIn, middlewares.isNat, async (req, res) => {
    const users = await User.find({
        isBannedFromBn : true,
    }).sort({ username: 1 });

    res.json({ users });
});

/* GET user */
router.get('/loadUser/:userInput', middlewares.optionalLogin, async (req, res) => {
    if (!req.params.userInput.length) {
        return res.json({ error: 'No input' });
    }

    const user = util.isValidMongoId(req.params.userInput) ? await User.findById(req.params.userInput) : await User.findByUsernameOrOsuId(req.params.userInput);

    if (!user) {
        return res.json({ error: 'User not found' });
    }

    res.json(
        guard({
            data: user,
            allowed: !!(res.locals.userRequest && res.locals.userRequest.isNat),
            attributes: ['isBannedFromBn', 'history.relatedEvaluation'],
        })
    );
});

/* GET user next evaluation */
router.get('/loadNextEvaluation/:id/:mode', async (req, res) => {
    let eval = await BnEvaluation
        .findOne({ user: req.params.id, mode: req.params.mode, active: true })
        .select('reviews deadline discussion consensus active');

    if (!eval) {
        const user = await User.findById(req.params.id);

        if (user && user.modesInfo[0].mode == 'none' && !user.modesInfo[1]) {
            const noModeEvaluationRound = await BnEvaluation
                .findOne({ user: req.params.id, active: true })
                .select('reviews deadline discussion consensus active');

            if (!noModeEvaluationRound) {
                return res.json({ deadline: 'Never' });
            }

            eval = noModeEvaluationRound;
        } else {
            eval = await ResignationEvaluation
                .findOne({ user: req.params.id, mode: req.params.mode, active: true })
                .select('reviews deadline discussion consensus active');
        }
    }

    eval = eval.toJSON();
    eval.consensus = eval.consensus && eval.consensus.length ? 'fuck you' : undefined;

    res.json(eval);
});

/* POST adjust next evaluation deadline */
router.post('/adjustEvaluationDeadline/:id/:mode', middlewares.isLoggedIn, middlewares.isNat, async (req, res) => {
    const er = await BnEvaluation
        .findOne({ user: req.params.id, mode: req.params.mode, active: true })
        .populate({ path: 'user', select: 'username' });

    const newDeadline = new Date(req.body.newDeadline);

    er.deadline = newDeadline;
    await er.save();

    res.json({
        success: 'Updated',
        deadline: newDeadline,
    });

    Logger.generate(
        req.session.mongoId,
        `Adjusted "${er.user.username}" ${req.params.mode} current BN evaluation deadline to ${newDeadline.toISOString().slice(0,10)}`,
        'bnEvaluation',
        er._id
    );
});

/* POST reset next evaluation deadline based on previous evaluations */
router.post('/resetEvaluationDeadline/:id/:mode', middlewares.isLoggedIn, middlewares.isNat, async (req, res) => {
    const userId = req.params.id;
    const mode = req.params.mode;
    const [evaluation, pendingEvaluation] = await Promise.all([
        BnEvaluation
            .findOne({
                user: userId,
                mode,
                consensus: { $exists: true },
                active: false,
            })
            .populate({
                path: "user",
                select: "username",
            })
            .sort({ archivedAt: -1 }),

        BnEvaluation
            .findOne({
                user: userId,
                mode,
                active: true,
            })
            .populate({
                path: 'user',
                select: 'username',
            }),
    ]);

    let deadline = new Date(evaluation.archivedAt);

    if (evaluation.consensus === BnEvaluationConsensus.ProbationBn) {
        deadline.setDate(deadline.getDate() + 37);

        if (pendingEvaluation) {
            pendingEvaluation.deadline = deadline;
            await pendingEvaluation.save();
        } else {
            await BnEvaluation.createIfNoneActive({
                user: evaluation.user,
                mode: evaluation.mode,
                deadline,
                activityToCheck: 37,
            });
        }
    } else if (evaluation.consensus === BnEvaluationConsensus.FullBn) {
        let activityToCheck = 90;

        if (evaluation.addition === BnEvaluationAddition.LowActivityWarning) {
            deadline.setDate(deadline.getDate() + 37); // +37 days
        } else {
            const random90 = Math.round(Math.random() * (95 - 85) + 85); // between 85 and 95 days
            deadline.setDate(deadline.getDate() + random90);
            activityToCheck = random90;
        }

        if (pendingEvaluation) {
            pendingEvaluation.deadline = deadline;
            pendingEvaluation.activityToCheck = activityToCheck;
            await pendingEvaluation.save();
        } else {
            await BnEvaluation.createIfNoneActive({
                user: evaluation.user,
                mode: evaluation.mode,
                deadline,
                activityToCheck,
            });
        }
    }

    res.json({ deadline });

    Logger.generate(
        req.session.mongoId,
        `Reset ${evaluation?.user.username}'s ${mode} current BN evaluation deadline to ${deadline.toISOString().slice(0, 10)}`,
        'bnEvaluation',
        pendingEvaluation?._id || evaluation?.user._id
    );
});

/* GET find BN activity */
router.get('/findBnActivity/:days/:mode', async (req, res) => {
    let minDate = new Date();
    minDate.setDate(minDate.getDate() - parseInt(req.params.days));
    let maxDate = new Date();
    const [users, allEvents, allActiveBnEvaluations] = await Promise.all([
        User
            .find({
                groups: { $in: ['nat','bn'] },
                'modesInfo.mode': req.params.mode,
            })
            .sort({ username: 1 }),
        Aiess.getAllActivity(minDate, maxDate, req.params.mode),
        BnEvaluation.find({ active: true, mode: req.params.mode }),
    ]);

    if (allEvents.error) {
        return res.json({
            error: 'Something went wrong',
        });
    }

    let info = [];
    users.forEach(user => {
        let uniqueNominations = [];
        let nominationResets = 0;

        for (let i = 0; i < allEvents.length; i++) {
            const type = allEvents[i]._id;
            const events = allEvents[i].events;

            if (type == 'nominate' || type == 'qualify') {
                for (let j = 0; j < events.length; j++) {
                    let event = events[j];

                    if (event.userId == user.osuId) {
                        if (uniqueNominations.length == 0 || !uniqueNominations.find(n => n.beatmapsetId == event.beatmapsetId)) {
                            uniqueNominations.push(event);
                        }
                    }
                }
            } else if (type == 'nomination_reset' || type == 'disqualify') {
                nominationResets += events.filter(e => e.userId == user.osuId).length;
            }
        }

        let activeEval = allActiveBnEvaluations.find(e => e.user == user.id);

        let deadline;

        if (activeEval) {
            const firstDate = new Date(activeEval.deadline);
            const secondDate = new Date(activeEval.deadline);
            firstDate.setDate(firstDate.getDate() - 7);
            secondDate.setDate(secondDate.getDate() + 7);
            deadline = `Between ${firstDate.toISOString().slice(0,10)} and ${secondDate.toISOString().slice(0,10)}`;
        }

        const joinHistory = user.history.filter(h => h.kind === 'joined' &&  h.group === 'bn');
        const lastJoin = joinHistory[joinHistory.length - 1];

        info.push({
            username: user.username,
            osuId: user.osuId,
            uniqueNominations: uniqueNominations.length,
            nominationResets,
            joinDate: lastJoin && lastJoin.date,
            nextEvaluation: deadline,
            genrePreferences: user.genrePreferences,
            languagePreferences: user.languagePreferences,
            detailPreferences: user.detailPreferences,
            osuStylePreferences: user.osuStylePreferences,
            taikoStylePreferences: user.taikoStylePreferences,
            catchStylePreferences: user.catchStylePreferences,
            maniaStylePreferences: user.maniaStylePreferences,
            maniaKeymodePreferences: user.maniaKeymodePreferences,
            mapperPreferences: user.mapperPreferences,
        });
    });

    res.json(info);
});
/* GET gmt activity */
router.get('/findGmtActivity/:days', middlewares.hasFullReadAccess, async (req, res) => {
    let minDate = new Date();
    minDate.setDate(minDate.getDate() - parseInt(req.params.days));

    const [users, discussions] = await Promise.all([
        User
            .find({
                groups: 'gmt',
            })
            .sort({ username: 1 }),

        await Discussion
            .find({
                isContentReview: true,
                updatedAt: { $gt: minDate },
            })
            .populate('mediations'),
    ]);

    let info = [];

    for (const user of users) {
        let totalVotes = 0;

        for (const discussion of discussions) {
            const userMediations = discussion.mediations.filter(m => m.mediator.toString() == user.id);
            totalVotes += userMediations.length;
        }

        info.push({
            username: user.username,
            osuId: user.osuId,
            totalVotes,
        });
    }

    res.json({
        info,
    });
});

/* GET vibe check stats */
router.get('/findVibeCheckStats', middlewares.isLoggedIn, middlewares.isAdmin, async (req, res) => {
    const apps = await AppEvaluation
        .find({ 
            vibeChecks: { $exists: true, $ne: [] },
            consensus: { $exists: true },
            active: false,
        })
        .populate([
            { 
                path: 'vibeChecks',
                select: 'mediator vote',
                populate: {
                    path: 'mediator',
                    select: 'username osuId groups',
                },
            },
        ]);

    const users = [];

    for (const app of apps) {
        for (const vibeCheck of app.vibeChecks) {
            // add user if they don't exist yet
            if (!users.find(u => u.osuId == vibeCheck.mediator.osuId)) {
                users.push({
                    username: vibeCheck.mediator.username,
                    osuId: vibeCheck.mediator.osuId,
                    isNat: vibeCheck.mediator.groups.includes('nat'),
                    correct: 0,
                    incorrect: 0,
                    positiveVibes: 0,
                    negativeVibes: 0,
                    accuracy: 0,
                });
            }

            // count vibes
            const i = users.findIndex(u => u.osuId == vibeCheck.mediator.osuId);

            if (vibeCheck.vote == 1 && app.consensus == AppEvaluationConsensus.Pass) {
                users[i].correct++;
                users[i].positiveVibes++;
            } else if (vibeCheck.vote == 1 && app.consensus == AppEvaluationConsensus.Fail) {
                users[i].incorrect++;
                users[i].positiveVibes++;
            } else if (vibeCheck.vote == 3 && app.consensus == AppEvaluationConsensus.Pass) {
                users[i].incorrect++;
                users[i].negativeVibes++;
            } else if (vibeCheck.vote == 3 && app.consensus == AppEvaluationConsensus.Fail) {
                users[i].correct++;
                users[i].negativeVibes++;
            }
        }
    }

    for (let i = 0; i < users.length; i++) {
        const user = users[i];
        const total = user.correct + user.incorrect;
        const accuracy = user.correct/total;
        users[i].accuracy = Math.round(accuracy * 100);
    }

    res.json(users);
});

/* GET stored risk for all current BN/NAT in a mode */
router.get('/findModeRisk', middlewares.isLoggedIn, middlewares.isNat, async (req, res) => {
    const result = await bnRiskService.getStoredModeRisk(req.query.mode);

    if (result.error) {
        return res.json({ error: result.error });
    }

    res.json(result);
});

/* GET BN membership changes (added, removed, new, mentorship) for a given year */
router.get('/findBnYearStats', middlewares.isLoggedIn, middlewares.isNat, async (req, res) => {
    const year = parseInt(req.query.year, 10);

    if (isNaN(year) || year < 2007 || year > new Date().getFullYear()) {
        return res.json({ error: 'Invalid year' });
    }

    const start = new Date(Date.UTC(year, 0, 1));
    const end = new Date(Date.UTC(year + 1, 0, 1));
    const modes = ['osu', 'taiko', 'catch', 'mania'];
    // BN <-> NAT moves push both history entries back to back, so they're a few ms apart
    const transferWindow = 60 * 1000;

    const users = await User
        .find({ history: { $elemMatch: { group: { $in: ['bn', 'nat'] }, date: { $gte: start, $lt: end } } } })
        .select('username osuId history');

    // relatedEvaluation of a "joined" entry points to the application that added the user
    const relatedIds = [];

    for (const user of users) {
        for (const h of user.history) {
            if (h.group === 'bn' && h.kind === 'joined' && h.relatedEvaluation && h.date >= start && h.date < end) {
                relatedIds.push(h.relatedEvaluation);
            }
        }
    }

    // GUESS: mentorship graduates get a passing app evaluation whose feedback mentions "BN Mentorship"
    // will probably miss a couple apps but I can't be arsed
    const mentorshipApps = await AppEvaluation
        .find({ _id: { $in: relatedIds }, consensus: 'pass', feedback: /bn mentorship/i })
        .select('_id');
    const mentorshipAppIds = new Set(mentorshipApps.map(a => a.id));

    const emptyStats = () => ({
        added: [],
        removed: [],
        new: [],
        mentorship: [],
        normal: [],
        fromNat: [],
        toNat: [],
    });
    const stats = { total: emptyStats() };

    for (const mode of modes) stats[mode] = emptyStats();

    for (const user of users) {
        const history = [...user.history].sort((a, b) => a.date - b.date);
        const userInfo = { id: user.id, osuId: user.osuId, username: user.username };

        const isTransfer = (entry, natKind) => history.some(h =>
            h.group === 'nat' &&
            h.kind === natKind &&
            h.mode === entry.mode &&
            Math.abs(h.date - entry.date) <= transferWindow
        );

        let hadPreviousBnJoin = false;

        for (const entry of history) {
            const inYear = entry.date >= start && entry.date < end;
            const isJoin = entry.kind === 'joined';

            // any NAT addition/departure counts, whether they came from/went to BN or user
            if (entry.group === 'nat') {
                if (inYear && modes.includes(entry.mode)) {
                    const category = isJoin ? 'toNat' : 'fromNat';
                    stats[entry.mode][category].push({ ...userInfo, date: entry.date });
                    stats.total[category].push({ ...userInfo, date: entry.date, mode: entry.mode });
                }

                continue;
            }

            if (entry.group !== 'bn') continue;

            if (inYear && modes.includes(entry.mode)) {
                const categories = [];

                if (isJoin) {
                    // NAT -> BN moves are already counted through the NAT "left" entry
                    if (!isTransfer(entry, 'left')) {
                        categories.push('added');

                        // mentorship/normal split only applies to first-time BNs
                        if (!hadPreviousBnJoin) {
                            const isMentorship = entry.relatedEvaluation && mentorshipAppIds.has(entry.relatedEvaluation.toString());
                            categories.push('new', isMentorship ? 'mentorship' : 'normal');
                        }
                    }
                } else {
                    // BN -> NAT moves are already counted through the NAT "joined" entry
                    if (!isTransfer(entry, 'joined')) categories.push('removed');
                }

                for (const category of categories) {
                    stats[entry.mode][category].push({ ...userInfo, date: entry.date });
                    stats.total[category].push({ ...userInfo, date: entry.date, mode: entry.mode });
                }
            }

            if (isJoin) hadPreviousBnJoin = true;
        }
    }

    for (const key of Object.keys(stats)) {
        for (const category of Object.keys(stats[key])) {
            stats[key][category].sort((a, b) => a.date - b.date);
        }
    }

    res.json({ year, stats });
});

/* POST update discord ID */
router.post('/updateDiscordId', middlewares.isLoggedIn, middlewares.hasFullReadAccessOrTrialNat, async (req, res) => {
    let user;

    if (req.body.userId && req.body.userId !== req.session.mongoId) {
        if (!res.locals.userRequest.isNat) {
            return res.json({ error: 'Only NAT can update other users\' Discord IDs' });
        }
        user = await User.findById(req.body.userId);
    } else {
        user = res.locals.userRequest;
    }

    user.discordId = req.body.discordId == null
        ? req.body.discordId
        : String(req.body.discordId).trim();
    await user.save();

    res.json({
        success: 'Updated',
        discordId: user.discordId
    });

    Logger.generate(
        req.session.mongoId,
        `Updated "${user.username}" discord ID to ${user.discordId}`,
        'user',
        user._id
    );
});

/* POST switch bn evaluator */
router.post('/:id/switchBnEvaluator', middlewares.isLoggedIn, middlewares.isBnOrNat, async (req, res) => {
    const user = await User.findById(req.params.id).orFail();

    if (req.session.mongoId != user.id && !res.locals.userRequest.isNat) {
        return res.json({
            error: 'Unauthorized',
        });
    }

    user.isBnEvaluator = !user.isBnEvaluator;
    await user.save();

    if(res.locals.userRequest.isNat) {
        user.modes.forEach(async mode => {
            await discord.webhookPost(
                [{
                    author: discord.defaultWebhookAuthor(req.session),
                    color: discord.webhookColors.orange,
                    description: `Toggled **${user.isBnEvaluator ? "on" : "off"}** ${user.isBn ? "mock evaluations" : "evaluations"} for [**${user.username}**](https://osu.ppy.sh/users/${user.osuId})`,
                }],
                mode
            );
            await util.sleep(500);
        });
    }

    res.json({
        user,
        success: 'Toggled mock evaluations',
    });

    Logger.generate(
        req.session.mongoId,
        `Opted "${user.username}" ${user.isBnEvaluator ? 'in to' : 'out of'} mock evaluations`,
        'user',
        user._id
    );
});

/* POST toggle showExplicitContent */
router.post('/:id/toggleShowExplicitContent', middlewares.isLoggedIn, async (req, res) => {
    const user = await User.findById(req.params.id).orFail();

    if (req.session.mongoId != user.id && !res.locals.userRequest.isNat) {
        return res.json({
            error: 'Unauthorized',
        });
    }

    user.showExplicitContent = !user.showExplicitContent;
    await user.save();

    res.json({
        user,
        success: 'Toggled explicit content',
    });

    Logger.generate(
        req.session.mongoId,
        `Toggled "${user.username}" ${user.showExplicitContent ? 'on' : 'off'} for show explicit content setting`,
        'user',
        user._id
    );
});

/* POST toggle isActiveContentReviewer */
router.post('/:id/toggleIsActiveContentReviewer', middlewares.isLoggedIn, middlewares.hasFullReadAccess, async (req, res) => {
    const user = await User.findById(req.params.id).orFail();

    if (req.session.mongoId != user.id && !res.locals.userRequest.isNat) {
        return res.json({
            error: 'Unauthorized',
        });
    }

    user.isActiveContentReviewer = !user.isActiveContentReviewer;
    await user.save();

    res.json({
        user,
        success: 'Toggled content review pings',
    });

    Logger.generate(
        req.session.mongoId,
        `Opted "${user.username}" ${user.showExplicitContent ? 'in' : 'out of'} content review pings`,
        'user',
        user._id
    );
});

/* POST switch/update request status */
router.post('/:id/updateRequestStatus', middlewares.isLoggedIn, middlewares.isBnOrNat, async (req, res) => {
    if (req.body.requestLink) {
        try {
            util.isValidUrlOrThrow(req.body.requestLink);
        } catch (error) {
            return res.json({
                error: 'Invalid URL',
            });
        }
    }

    const user = await User.findById(req.params.id).orFail();

    if (req.session.mongoId != user.id && !res.locals.userRequest.isNat) {
        return res.json({
            error: 'Unauthorized',
        });
    }

    // Send websocket notification + update lastOpenedForRequests if request status has changed
    if (user.requestStatus.filter((s) => s == "closed").length != req.body.requestStatus.filter((s) => s == "closed").length) {
        websocketManager.sendNotification("users:request_status_update", {
            isOpen: !req.body.requestStatus.includes("closed"),
            user: user
        });

        user.lastOpenedForRequests = new Date();
    }
    
    user.requestStatus = req.body.requestStatus;
    user.requestLink = req.body.requestLink;
    await user.save();

    res.json({
        success: 'Updated request status',
        user,
    });

    Logger.generate(
        req.session.mongoId,
        `Updated "${user.username}" status to ${user.requestStatus} (${req.body.requestStatus.includes("closed") ? "closed" : "open"}) (${user.requestLink || 'No link'})`,
        'user',
        user._id
    );
});

/* POST update languages */
router.post('/:id/updateLanguages', middlewares.isLoggedIn, middlewares.isBnOrNat, async (req, res) => {
    const user = await User.findById(req.params.id).orFail();

    if (req.session.mongoId != user.id && !res.locals.userRequest.isNat) {
        return res.json({
            error: 'Unauthorized',
        });
    }
    
    const language = req.body.language;

    const i = user.languages.indexOf(language);

    if (i == -1) {
        user.languages.push(language);
    } else {
        user.languages.splice(i, 1);
    }

    await user.save();

    res.json({
        success: 'Updated',
        user,
    });

    Logger.generate(
        req.session.mongoId,
        `${i == -1 ? 'Added ' + language + ' to' : 'Removed ' + language + ' from'} "${user.username}"'s language list`,
        'user',
        user._id
    );
});

/* POST update genre preferences */
router.post('/:id/updateGenrePreferences', middlewares.isLoggedIn, middlewares.isBnOrNat, async (req, res) => {
    const user = await User.findById(req.params.id).orFail();

    if (req.session.mongoId != user.id) {
        return res.json({
            error: 'Unauthorized',
        });
    }

    const genre = req.body.genre;
    const isPreference = req.body.isPreference;

    if (genre.length && !user.genrePreferences.includes(genre) && isPreference) {
        user.genrePreferences.push(genre);

        if (user.genreNegativePreferences.indexOf(genre) >= 0) {
            const i = user.genreNegativePreferences.indexOf(genre);
            user.genreNegativePreferences.splice(i,1);
        }
    } else if (user.genrePreferences.includes(genre) && isPreference) {
        const i = user.genrePreferences.indexOf(genre);
        user.genrePreferences.splice(i,1);
    } else if (genre.length && !user.genreNegativePreferences.includes(genre) && !isPreference) {
        user.genreNegativePreferences.push(genre);

        if (user.genrePreferences.indexOf(genre) >= 0) {
            const i = user.genrePreferences.indexOf(genre);
            user.genrePreferences.splice(i,1);
        }
    } else if (user.genreNegativePreferences.includes(genre) && !isPreference) {
        const i = user.genreNegativePreferences.indexOf(genre);
        user.genreNegativePreferences.splice(i,1);
    }

    await user.save();

    res.json({
        success: 'Updated',
        user,
    });
});

/* POST update language preferences */
router.post('/:id/updateLanguagePreferences', middlewares.isLoggedIn, middlewares.isBnOrNat, async (req, res) => {
    const user = await User.findById(req.params.id).orFail();

    if (req.session.mongoId != user.id) {
        return res.json({
            error: 'Unauthorized',
        });
    }

    const language = req.body.language;
    const isPreference = req.body.isPreference;

    if (language.length && !user.languagePreferences.includes(language) && isPreference) {
        user.languagePreferences.push(language);

        if (user.languageNegativePreferences.indexOf(language) >= 0) {
            const i = user.languageNegativePreferences.indexOf(language);
            user.languageNegativePreferences.splice(i,1);
        }
    } else if (user.languagePreferences.includes(language) && isPreference) {
        const i = user.languagePreferences.indexOf(language);
        user.languagePreferences.splice(i,1);
    } else if (language.length && !user.languageNegativePreferences.includes(language) && !isPreference) {
        user.languageNegativePreferences.push(language);

        if (user.languagePreferences.indexOf(language) >= 0) {
            const i = user.languagePreferences.indexOf(language);
            user.languagePreferences.splice(i,1);
        }
    } else if (user.languageNegativePreferences.includes(language) && !isPreference) {
        const i = user.languageNegativePreferences.indexOf(language);
        user.languageNegativePreferences.splice(i,1);
    }

    await user.save();

    res.json({
        success: 'Updated',
        user,
    });

    Logger.generate(
        req.session.mongoId,
        `Updated "${user.username}" language preferences to ${user.languagePreferences}`,
        'user',
        user._id
    );
});

/* POST update custom genre preferences */
router.post('/:id/updateCustomGenrePreferences', middlewares.isLoggedIn, middlewares.isBnOrNat, async (req, res) => {
    const user = await User.findById(req.params.id).orFail();

    if (req.session.mongoId != user.id) {
        return res.json({
            error: 'Unauthorized',
        });
    }

    const genre = req.body.genre.trim();

    if (!genre || genre.length === 0) {
        return res.json({
            error: 'Genre cannot be empty',
        });
    }

    if (GenrePreferences.map(g => g.toLowerCase()).includes(genre.toLowerCase())) {
        return res.json({
            error: 'This genre already exists in the standard options',
        });
    }

    if (!user.customGenrePreferences.includes(genre)) {
        user.customGenrePreferences.push(genre);
    }

    await user.save();

    res.json({
        success: 'Updated',
        user,
    });

    Logger.generate(
        req.session.mongoId,
        `Added custom genre preference "${genre}" for "${user.username}"`,
        'user',
        user._id
    );

    discord.webhookPost(
        [{
            author: discord.defaultWebhookAuthor(req.session),
            description: `Added [**${user.username}**'s custom genre preference](https://bn.mappersguild.com/home?id=${user.id}): **${genre}**`,
            color: discord.webhookColors.lightYellow,
        }],
        'preferenceModeration'
    );
});

/* POST remove custom genre */
router.post('/:id/removeCustomGenre', middlewares.isLoggedIn, middlewares.isBnOrNat, async (req, res) => {
    const user = await User.findById(req.params.id).orFail();

    if (req.session.mongoId != user.id && !res.locals.userRequest.hasFullReadAccess) {
        return res.json({
            error: 'Unauthorized',
        });
    }

    const genre = req.body.genre;

    if (user.customGenrePreferences.includes(genre)) {
        const i = user.customGenrePreferences.indexOf(genre);
        user.customGenrePreferences.splice(i, 1);
    }

    await user.save();

    res.json({
        success: 'Removed',
        user,
    });

    Logger.generate(
        req.session.mongoId,
        `Removed custom genre preference "${genre}" for "${user.username}"`,
        'user',
        user._id
    );

    discord.webhookPost(
        [{
            author: discord.defaultWebhookAuthor(req.session),
            description: `Removed [**${user.username}**'s custom genre preference](https://bn.mappersguild.com/home?id=${user.id}): **${genre}**`,
            color: discord.webhookColors.darkOrange,
        }],
        'preferenceModeration'
    );
});

/* POST update custom language preferences */
router.post('/:id/updateCustomLanguagePreferences', middlewares.isLoggedIn, middlewares.isBnOrNat, async (req, res) => {
    const user = await User.findById(req.params.id).orFail();

    if (req.session.mongoId != user.id) {
        return res.json({
            error: 'Unauthorized',
        });
    }

    const language = req.body.language.trim();

    if (!language || language.length === 0) {
        return res.json({
            error: 'Language cannot be empty',
        });
    }

    if (LanguagePreferences.map(l => l.toLowerCase()).includes(language.toLowerCase())) {
        return res.json({
            error: 'This language already exists in the standard options',
        });
    }

    if (!user.customLanguagePreferences.includes(language)) {
        user.customLanguagePreferences.push(language);
    }

    await user.save();

    res.json({
        success: 'Updated',
        user,
    });

    Logger.generate(
        req.session.mongoId,
        `Added custom language preference "${language}" for "${user.username}"`,
        'user',
        user._id
    );

    discord.webhookPost(
        [{
            author: discord.defaultWebhookAuthor(req.session),
            description: `Added [**${user.username}**'s custom language preference](https://bn.mappersguild.com/home?id=${user.id}): **${language}**`,
            color: discord.webhookColors.lightYellow,
        }],
        'preferenceModeration'
    );
});

/* POST remove custom language */
router.post('/:id/removeCustomLanguage', middlewares.isLoggedIn, middlewares.isBnOrNat, async (req, res) => {
    const user = await User.findById(req.params.id).orFail();

    if (req.session.mongoId != user.id && !res.locals.userRequest.hasFullReadAccess) {
        return res.json({
            error: 'Unauthorized',
        });
    }

    const language = req.body.language;

    if (user.customLanguagePreferences.includes(language)) {
        const i = user.customLanguagePreferences.indexOf(language);
        user.customLanguagePreferences.splice(i, 1);
    }

    await user.save();

    res.json({
        success: 'Removed',
        user,
    });

    Logger.generate(
        req.session.mongoId,
        `Removed custom language preference "${language}" for "${user.username}"`,
        'user',
        user._id
    );

    discord.webhookPost(
        [{
            author: discord.defaultWebhookAuthor(req.session),
            description: `Removed [**${user.username}**'s custom language preference](https://bn.mappersguild.com/home?id=${user.id}): **${language}**`,
            color: discord.webhookColors.darkOrange,
        }],
        'preferenceModeration'
    );
});

/* POST update custom map preferences */
router.post('/:id/updateCustomMapPreferences', middlewares.isLoggedIn, middlewares.isBnOrNat, async (req, res) => {
    const user = await User.findById(req.params.id).orFail();

    if (req.session.mongoId != user.id) {
        return res.json({
            error: 'Unauthorized',
        });
    }

    const map = req.body.map.trim();

    if (!map || map.length === 0) {
        return res.json({
            error: 'Map preference cannot be empty',
        });
    }

    const mapLower = map.toLowerCase();
    if (OsuStylePreferences.map(p => p.toLowerCase()).includes(mapLower) || 
        TaikoStylePreferences.map(p => p.toLowerCase()).includes(mapLower) || 
        CatchStylePreferences.map(p => p.toLowerCase()).includes(mapLower) || 
        ManiaStylePreferences.map(p => p.toLowerCase()).includes(mapLower)) {
        return res.json({
            error: 'This map preference already exists in the standard options',
        });
    }

    if (!user.customMapPreferences.includes(map)) {
        user.customMapPreferences.push(map);
    }

    await user.save();

    res.json({
        success: 'Updated',
        user,
    });

    Logger.generate(
        req.session.mongoId,
        `Added custom map preference "${map}" for "${user.username}"`,
        'user',
        user._id
    );

    discord.webhookPost(
        [{
            author: discord.defaultWebhookAuthor(req.session),
            description: `Added [**${user.username}**'s custom map preference](https://bn.mappersguild.com/home?id=${user.id}): **${map}**`,
            color: discord.webhookColors.lightYellow,
        }],
        'preferenceModeration'
    );
});

/* POST remove custom map */
router.post('/:id/removeCustomMap', middlewares.isLoggedIn, middlewares.isBnOrNat, async (req, res) => {
    const user = await User.findById(req.params.id).orFail();

    if (req.session.mongoId != user.id && !res.locals.userRequest.hasFullReadAccess) {
        return res.json({
            error: 'Unauthorized',
        });
    }

    const map = req.body.map;

    if (user.customMapPreferences.includes(map)) {
        const i = user.customMapPreferences.indexOf(map);
        user.customMapPreferences.splice(i, 1);
    }

    await user.save();

    res.json({
        success: 'Removed',
        user,
    });

    Logger.generate(
        req.session.mongoId,
        `Removed custom map preference "${map}" for "${user.username}"`,
        'user',
        user._id
    );

    discord.webhookPost(
        [{
            author: discord.defaultWebhookAuthor(req.session),
            description: `Removed [**${user.username}**'s custom map preference](https://bn.mappersguild.com/home?id=${user.id}): **${map}**`,
            color: discord.webhookColors.darkOrange,
        }],
        'preferenceModeration'
    );
});

/* POST update custom detail preferences */
router.post('/:id/updateCustomDetailPreferences', middlewares.isLoggedIn, middlewares.isBnOrNat, async (req, res) => {
    const user = await User.findById(req.params.id).orFail();

    if (req.session.mongoId != user.id) {
        return res.json({
            error: 'Unauthorized',
        });
    }

    const detail = req.body.detail.trim();

    if (!detail || detail.length === 0) {
        return res.json({
            error: 'Detail preference cannot be empty',
        });
    }

    if (DetailPreferences.map(d => d.toLowerCase()).includes(detail.toLowerCase())) {
        return res.json({
            error: 'This detail preference already exists in the standard options',
        });
    }

    if (!user.customDetailPreferences.includes(detail)) {
        user.customDetailPreferences.push(detail);
    }

    await user.save();

    res.json({
        success: 'Updated',
        user,
    });

    Logger.generate(
        req.session.mongoId,
        `Added custom detail preference "${detail}" for "${user.username}"`,
        'user',
        user._id
    );

    discord.webhookPost(
        [{
            author: discord.defaultWebhookAuthor(req.session),
            description: `Added [**${user.username}**'s custom detail preference](https://bn.mappersguild.com/home?id=${user.id}): **${detail}**`,
            color: discord.webhookColors.lightYellow,
        }],
        'preferenceModeration'
    );
});

/* POST remove custom detail */
router.post('/:id/removeCustomDetail', middlewares.isLoggedIn, middlewares.isBnOrNat, async (req, res) => {
    const user = await User.findById(req.params.id).orFail();

    if (req.session.mongoId != user.id && !res.locals.userRequest.hasFullReadAccess) {
        return res.json({
            error: 'Unauthorized',
        });
    }

    const detail = req.body.detail;

    if (user.customDetailPreferences.includes(detail)) {
        const i = user.customDetailPreferences.indexOf(detail);
        user.customDetailPreferences.splice(i, 1);
    }

    await user.save();

    res.json({
        success: 'Removed',
        user,
    });

    Logger.generate(
        req.session.mongoId,
        `Removed custom detail preference "${detail}" for "${user.username}"`,
        'user',
        user._id
    );

    discord.webhookPost(
        [{
            author: discord.defaultWebhookAuthor(req.session),
            description: `Removed [**${user.username}**'s custom detail preference](https://bn.mappersguild.com/home?id=${user.id}): **${detail}**`,
            color: discord.webhookColors.darkOrange,
        }],
        'preferenceModeration'
    );
});

/* POST update custom mapper preferences */
router.post('/:id/updateCustomMapperPreferences', middlewares.isLoggedIn, middlewares.isBnOrNat, async (req, res) => {
    const user = await User.findById(req.params.id).orFail();

    if (req.session.mongoId != user.id) {
        return res.json({
            error: 'Unauthorized',
        });
    }

    const mapper = req.body.mapper.trim();

    if (!mapper || mapper.length === 0) {
        return res.json({
            error: 'Mapper preference cannot be empty',
        });
    }

    if (MapperPreferences.map(m => m.toLowerCase()).includes(mapper.toLowerCase())) {
        return res.json({
            error: 'This mapper preference already exists in the standard options',
        });
    }

    if (!user.customMapperPreferences.includes(mapper)) {
        user.customMapperPreferences.push(mapper);
    }

    await user.save();

    res.json({
        success: 'Updated',
        user,
    });

    Logger.generate(
        req.session.mongoId,
        `Added custom mapper preference "${mapper}" for "${user.username}"`,
        'user',
        user._id
    );

    discord.webhookPost(
        [{
            author: discord.defaultWebhookAuthor(req.session),
            description: `Added [**${user.username}**'s custom mapper preference](https://bn.mappersguild.com/home?id=${user.id}): **${mapper}**`,
            color: discord.webhookColors.lightYellow,
        }],
        'preferenceModeration'
    );
});

/* POST remove custom mapper */
router.post('/:id/removeCustomMapper', middlewares.isLoggedIn, middlewares.isBnOrNat, async (req, res) => {
    const user = await User.findById(req.params.id).orFail();

    if (req.session.mongoId != user.id && !res.locals.userRequest.hasFullReadAccess) {
        return res.json({
            error: 'Unauthorized',
        });
    }

    const mapper = req.body.mapper;

    if (user.customMapperPreferences.includes(mapper)) {
        const i = user.customMapperPreferences.indexOf(mapper);
        user.customMapperPreferences.splice(i, 1);
    }

    await user.save();

    res.json({
        success: 'Removed',
        user,
    });

    Logger.generate(
        req.session.mongoId,
        `Removed custom mapper preference "${mapper}" for "${user.username}"`,
        'user',
        user._id
    );

    discord.webhookPost(
        [{
            author: discord.defaultWebhookAuthor(req.session),
            description: `Removed [**${user.username}**'s custom mapper preference](https://bn.mappersguild.com/home?id=${user.id}): **${mapper}**`,
            color: discord.webhookColors.darkOrange,
        }],
        'preferenceModeration'
    );
});

/* POST update map style preferences */
router.post('/:id/updateStylePreferences/:mode', middlewares.isLoggedIn, middlewares.isBnOrNat, async (req, res) => {
    const user = await User.findById(req.params.id).orFail();

    if (req.session.mongoId != user.id) {
        return res.json({
            error: 'Unauthorized',
        });
    }

    const style = req.body.style;
    const mode = req.params.mode;
    const isPreference = req.body.isPreference;

    let relevantStylePreferences = mode == 'osu' ? user.osuStylePreferences : mode == 'taiko' ? user.taikoStylePreferences : mode == 'catch' ? user.catchStylePreferences : user.maniaStylePreferences;
    let relevantStyleNegativePreferences = mode == 'osu' ? user.osuStyleNegativePreferences : mode == 'taiko' ? user.taikoStyleNegativePreferences : mode == 'catch' ? user.catchStyleNegativePreferences : user.maniaStyleNegativePreferences;

    if (style.length && !relevantStylePreferences.includes(style) && isPreference) {
        relevantStylePreferences.push(style);

        if (relevantStyleNegativePreferences.indexOf(style) >= 0) {
            const i = relevantStyleNegativePreferences.indexOf(style);
            relevantStyleNegativePreferences.splice(i,1);
        }
    } else if (relevantStylePreferences.includes(style) && isPreference) {
        const i = relevantStylePreferences.indexOf(style);
        relevantStylePreferences.splice(i,1);
    } else if (style.length && !relevantStyleNegativePreferences.includes(style) && !isPreference) {
        relevantStyleNegativePreferences.push(style);

        if (relevantStylePreferences.indexOf(style) >= 0) {
            const i = relevantStylePreferences.indexOf(style);
            relevantStylePreferences.splice(i,1);
        }
    } else if (relevantStyleNegativePreferences.includes(style) && !isPreference) {
        const i = relevantStyleNegativePreferences.indexOf(style);
        relevantStyleNegativePreferences.splice(i,1);
    }

    if (mode == 'osu') {
        user.osuStylePreferences = relevantStylePreferences;
        user.osuStyleNegativePreferences = relevantStyleNegativePreferences;
    } else if (mode == 'taiko') {
        user.taikoStylePreferences = relevantStylePreferences;
        user.taikoStyleNegativePreferences = relevantStyleNegativePreferences;
    } else if (mode == 'catch') {
        user.catchStylePreferences = relevantStylePreferences;
        user.catchStyleNegativePreferences = relevantStyleNegativePreferences;
    } else if (mode == 'mania') {
        user.maniaStylePreferences = relevantStylePreferences;
        user.maniaStyleNegativePreferences = relevantStyleNegativePreferences;
    }

    await user.save();

    res.json({
        success: 'Updated',
        user,
    });

    Logger.generate(
        req.session.mongoId,
        `Updated "${user.username}" ${mode} style preferences to ${relevantStylePreferences}`,
        'user',
        user._id
    );
});

/* POST update mania keymode preferences */
router.post('/:id/updateKeymodePreferences', middlewares.isLoggedIn, middlewares.isBnOrNat, async (req, res) => {
    const user = await User.findById(req.params.id).orFail();

    if (req.session.mongoId != user.id) {
        return res.json({
            error: 'Unauthorized',
        });
    }

    const keymode = req.body.keymode;
    const isPreference = req.body.isPreference;

    if (keymode.length && !user.maniaKeymodePreferences.includes(keymode) && isPreference) {
        user.maniaKeymodePreferences.push(keymode);

        if (user.maniaKeymodeNegativePreferences.indexOf(keymode) >= 0) {
            const i = user.maniaKeymodeNegativePreferences.indexOf(keymode);
            user.maniaKeymodeNegativePreferences.splice(i,1);
        }
    } else if (user.maniaKeymodePreferences.includes(keymode) && isPreference) {
        const i = user.maniaKeymodePreferences.indexOf(keymode);
        user.maniaKeymodePreferences.splice(i,1);
    } else if (keymode.length && !user.maniaKeymodeNegativePreferences.includes(keymode) && !isPreference) {
        user.maniaKeymodeNegativePreferences.push(keymode);

        if (user.maniaKeymodePreferences.indexOf(keymode) >= 0) {
            const i = user.maniaKeymodePreferences.indexOf(keymode);
            user.maniaKeymodePreferences.splice(i,1);
        }
    } else if (user.maniaKeymodeNegativePreferences.includes(keymode) && !isPreference) {
        const i = user.maniaKeymodeNegativePreferences.indexOf(keymode);
        user.maniaKeymodeNegativePreferences.splice(i,1);
    }

    await user.save();

    res.json({
        success: 'Updated',
        user,
    });

    Logger.generate(
        req.session.mongoId,
        `Updated "${user.username}" keymode preferences to ${user.maniaKeymodePreferences}`,
        'user',
        user._id
    );
});

/* POST update song detail preferences */
router.post('/:id/updateDetailPreferences', middlewares.isLoggedIn, middlewares.isBnOrNat, async (req, res) => {
    const user = await User.findById(req.params.id).orFail();

    if (req.session.mongoId != user.id) {
        return res.json({
            error: 'Unauthorized',
        });
    }

    const detail = req.body.detail;
    const isPreference = req.body.isPreference;

    if (detail.length && !user.detailPreferences.includes(detail) && isPreference) {
        user.detailPreferences.push(detail);

        if (user.detailNegativePreferences.indexOf(detail) >= 0) {
            const i = user.detailNegativePreferences.indexOf(detail);
            user.detailNegativePreferences.splice(i,1);
        }
    } else if (user.detailPreferences.includes(detail) && isPreference) {
        const i = user.detailPreferences.indexOf(detail);
        user.detailPreferences.splice(i,1);
    } else if (detail.length && !user.detailNegativePreferences.includes(detail) && !isPreference) {
        user.detailNegativePreferences.push(detail);

        if (user.detailPreferences.indexOf(detail) >= 0) {
            const i = user.detailPreferences.indexOf(detail);
            user.detailPreferences.splice(i,1);
        }
    } else if (user.detailNegativePreferences.includes(detail) && !isPreference) {
        const i = user.detailNegativePreferences.indexOf(detail);
        user.detailNegativePreferences.splice(i,1);
    }

    await user.save();

    res.json({
        success: 'Updated',
        user,
    });

    Logger.generate(
        req.session.mongoId,
        `Updated "${user.username}" detail preferences to ${user.detailPreferences}`,
        'user',
        user._id
    );
});

/* POST update mapper preferences */
router.post('/:id/updateMapperPreferences', middlewares.isLoggedIn, middlewares.isBnOrNat, async (req, res) => {
    const user = await User.findById(req.params.id).orFail();

    if (req.session.mongoId != user.id) {
        return res.json({
            error: 'Unauthorized',
        });
    }

    const mapper = req.body.mapper;
    const isPreference = req.body.isPreference;

    if (mapper.length && !user.mapperPreferences.includes(mapper) && isPreference) {
        user.mapperPreferences.push(mapper);

        if (user.mapperNegativePreferences.indexOf(mapper) >= 0) {
            const i = user.mapperNegativePreferences.indexOf(mapper);
            user.mapperNegativePreferences.splice(i,1);
        }
    } else if (user.mapperPreferences.includes(mapper) && isPreference) {
        const i = user.mapperPreferences.indexOf(mapper);
        user.mapperPreferences.splice(i,1);
    } else if (mapper.length && !user.mapperNegativePreferences.includes(mapper) && !isPreference) {
        user.mapperNegativePreferences.push(mapper);

        if (user.mapperPreferences.indexOf(mapper) >= 0) {
            const i = user.mapperPreferences.indexOf(mapper);
            user.mapperPreferences.splice(i,1);
        }
    } else if (user.mapperNegativePreferences.includes(mapper) && !isPreference) {
        const i = user.mapperNegativePreferences.indexOf(mapper);
        user.mapperNegativePreferences.splice(i,1);
    }

    await user.save();

    res.json({
        success: 'Updated',
        user,
    });

    Logger.generate(
        req.session.mongoId,
        `Updated "${user.username}" mapper preferences to ${user.mapperPreferences}`,
        'user',
        user._id
    );
});

/* POST add to NAT */
router.post('/:id/addToNat', middlewares.isLoggedIn, middlewares.isNat, async (req, res) => {
    const user = await User.findById(req.params.id).orFail();
    const mode = req.body.mode;
    let isFormer = false;

    if (!mode)
        return res.json({
            error: 'You must select a game mode!',
        });

    await Evaluation.deleteMany({ user: user._id, mode, active: true });
    user.isTrialNat = false;
    const i = user.groups.findIndex(g => g === 'bn');
    if (i !== -1) user.groups.splice(i, 1, 'nat');
    else {
        user.groups.push('nat');
        isFormer = true;
    }
    

    for (let i = 0; i < user.modesInfo.length; i++) {
        if (user.modesInfo[i].mode == mode) {
            user.modesInfo[i].level = 'evaluator';
        }
    }

    if (!user.modesInfo.length) {
        user.modesInfo.push({
            mode: mode,
            level: 'evaluator',
        })
    }

    const activityToCheck = Math.floor(Math.random() * (80 - 70) + 70); // between 70 and 80 days;
    let deadline = new Date();
    deadline.setDate(deadline.getDate() + activityToCheck);

    await BnEvaluation.createIfNoneActive({
        user: user._id,
        mode,
        deadline,
        activityToCheck,
    });
    
    if (!isFormer) 
        user.history.push({
            date: new Date(),
            mode,
            kind: 'left',
            group: 'bn',
            relatedEvaluation: null,
        });

    user.history.push({
        date: new Date(),
        mode,
        kind: 'joined',
        group: 'nat',
        relatedEvaluation: null,
    });

    await user.save();

    await util.invalidateSessions(user.id);

    discord.webhookPost(
        [{
            author: discord.defaultWebhookAuthor(req.session),
            color: discord.webhookColors.darkGreen,
            description: `Moved [**${user.username}**](http://osu.ppy.sh/users/${user.osuId}) to **NAT** (${util.formatMode(mode)})`,
        }],
        'all'
    );

    res.json({
        user,
        success: 'Added to NAT',
    });

    Logger.generate(
        req.session.mongoId,
        `Moved "${user.username}" from "${user.isNat ? 'BN' : 'NAT'}" to "${user.isNat ? 'NAT' : 'BN'}"`,
        'user',
        user._id
    );
});

/* POST change evaluator mode */
router.post('/:id/changeEvaluatorMode', middlewares.isLoggedIn, middlewares.isNat, async (req, res) => {
    const user = await User.findById(req.params.id).orFail();
    const mode = req.body.mode;
    let oldMode = '';

    if (!mode)
        return res.json({
            error: 'You must select a game mode!',
        });

    for (let i = 0; i < user.modesInfo.length; i++) {
        if (user.modesInfo[i].level == 'evaluator') {
            oldMode = user.modesInfo[i].mode;
            user.modesInfo[i].mode = mode;
        }
    }
    
    await user.save();

    discord.webhookPost(
        [{
            author: discord.defaultWebhookAuthor(req.session),
            color: discord.webhookColors.darkGreen,
            description: `Moved [**${user.username}**](http://osu.ppy.sh/users/${user.osuId}) from **${util.formatMode(oldMode)}** to **${util.formatMode(mode)}** NAT`,
        }],
        'all'
    );

    res.json({
        user,
        success: 'Changed NAT responsibility',
    });

    Logger.generate(
        req.session.mongoId,
        `Moved "${user.username}" from "${util.formatMode(oldMode)} NAT" to "${util.formatMode(mode)} NAT"`,
        'user',
        user._id
    );
});

/* POST force move from probation to full BN */
router.post('/:id/forceFullBn', middlewares.isLoggedIn, middlewares.isAdmin, async (req, res) => {
    const user = await User.findById(req.params.id).orFail();
    const mode = req.body.mode;

    if (!mode)
        return res.json({
            error: 'Failed to get game mode!',
        });
    
    for (const modeInfo of user.modesInfo) {
        if (modeInfo.mode == mode) {
            modeInfo.level = 'full';
        }
    }

    const [evaluation, pendingEvaluation] = await Promise.all([
        AppEvaluation
            .findOne({
                user,
                mode,
                consensus: 'pass',
                active: false,
            })
            .sort({ archivedAt: -1 }),

        BnEvaluation
            .findOne({
                user,
                mode,
                active: true,
            }),
    ]);

    let deadline = new Date(evaluation.archivedAt);
    deadline.setDate(deadline.getDate() + 90);

    if (pendingEvaluation) {
        pendingEvaluation.deadline = deadline;
        await pendingEvaluation.save();
    } else {
        await BnEvaluation.createIfNoneActive({
            user,
            mode,
            deadline,
            activityToCheck: 90,
        });
    }

    await user.save();

    discord.webhookPost(
        [{
            author: discord.defaultWebhookAuthor(req.session),
            color: discord.webhookColors.darkGreen,
            description: `Force moved [**${user.username}**](http://osu.ppy.sh/users/${user.osuId}) to **full BN**`,
        }],
        mode
    );

    res.json({
        user,
        success: 'Force moved to full BN',
    });

    Logger.generate(
        req.session.mongoId,
        `Force moved "${user.username}" to full BN`,
        'user',
        user._id
    );
});


/* GET aiess info */
router.get('/activity', middlewares.optionalLogin, async (req, res) => {
    let days = parseInt(req.query.days);
    if (isNaN(days)) days = 90;
    else if (days > 10000) days = 9999;
    else if (days < 2) days = 2;

    const { osuId, mongoId } = req.query;
    const modes = req.query.modes.split(',');

    const deadline = parseInt(req.query.deadline);
    let minDate = new Date(deadline);
    minDate.setDate(minDate.getDate() - days);
    let maxDate = new Date(deadline);

    // find all AppEvaluations & BnEvaluations/Resignations for NAT
    let [appEvaluations, bnEvaluations] = await Promise.all([
        AppEvaluation
            .find({
                createdAt: { $gt: minDate },
                mode: { $in: modes },
                active: false,
                bnEvaluators: { $ne: mongoId },
            })
            .populate(evaluationsPopulate)
            .select('-feedback -id -_id -mods -reasons -oszs -bnEvaluators -user')
            .sort({ deadline: 1 }),

        Evaluation
            .find({
                deadline: { $gt: minDate },
                mode: { $in: modes },
                active: false,
            })
            .populate(evaluationsPopulate)
            .select('-feedback -id -_id -user')
            .sort({ deadline: 1 }),
    ]);

    // extract apps that user evaluated
    appEvaluations = appEvaluations.filter(a => 
        a.reviews.some(r => r.evaluator.id == mongoId)
    );

    // extract BnEvaluations/Resignations that user evaluated
    bnEvaluations = bnEvaluations.filter(e =>
        e.reviews.some(r => r.evaluator.id == mongoId)
    );

    const isNatOrTrialNat = res.locals.userRequest && res.locals.userRequest.isNatOrTrialNat;
    const isNat = Boolean(res.locals.userRequest && res.locals.userRequest.isNat);
    const generalEvents = await getGeneralEvents(osuId, mongoId, modes, minDate, maxDate, isNatOrTrialNat, isNat);

    const evalPeriods = await getEvalPeriods(res.locals.userRequest, mongoId, modes, minDate, maxDate);

    res.json({
        ...generalEvents,
        evalPeriods,
        appEvaluations,
        bnEvaluations,
    });
});

/* GET modding info */
router.get('/findModsCount/:username', async (req, res) => {
    res.json(await getUserModsCount(req.session.accessToken, req.params.username));
});

/* GET user next evaluation isResignation field */
router.post('/resignFromBn/:id', async (req, res) => {
    const user = await User.findById(req.params.id).orFail();
    const mode = req.body.mode;

    if (req.session.mongoId != user.id) {
        return res.json({ error: 'Unauthorized' });
    }

    const evaluation = await ResignationEvaluation.findOne({ user: user._id, mode, active: true });

    if (evaluation) {
        return res.json({ error: 'Resignation is currently being handled by the NAT!' });
    }

    await Evaluation.deleteUserActiveEvaluations(user._id, mode);

    const comment = typeof req.body.comment === 'string' ? req.body.comment.trim().slice(0, 1000) : '';

    let resignation = new ResignationEvaluation();
    resignation.user = user._id;
    resignation.mode = mode;
    resignation.deadline = new Date();

    if (comment) {
        resignation.comment = comment;
    }

    const fields = [];

    const assignedNat = await User.getAssignedNat(mode, req.session.mongoId, [user.osuId]);
    resignation.natEvaluators = assignedNat;
    const natList = assignedNat.map(e => e.username).join(', ');

    fields.push({
        name: 'Assigned NAT',
        value: natList,
    });

    let discordIds = assignedNat.map(e => e.discordId).filter(e => e);

    if (await Settings.getModeHasTrialNat(mode)) {
        const assignedTrialNat = await User.getAssignedTrialNat(mode, [user.osuId]);
        resignation.bnEvaluators = assignedTrialNat;
        const trialNatList = assignedTrialNat.map(e => e.username).join(', ');

        fields.push({
            name: 'Assigned BN',
            value: trialNatList,
        });

        discordIds = discordIds.concat(assignedTrialNat.map(e => e.discordId).filter(e => e));
    }

    if (comment) {
        fields.push({
            name: 'Comment',
            value: comment.length > 950 ? comment.slice(0, 950) + '... *(truncated)*' : comment,
        });
    }

    await resignation.save();

    await discord.webhookPost(
        [{
            author: discord.defaultWebhookAuthor(req.session),
            color: discord.webhookColors.white,
            description: `Created [**${user.username}**'s resignation eval](http://bn.mappersguild.com/bneval?id=${resignation.id})`,
            fields,
        }],
        mode
    );
    await util.sleep(500);

    await discord.userHighlightWebhookPost(mode, discordIds);

    res.json({
        success: 'Your resignation will be processed soon',
    });
});

/* POST cycle bag */
router.post('/cycleBag/:mode', middlewares.isLoggedIn, middlewares.isAdmin, async (req, res) => {
    const tempEvaluation = await BnEvaluation.findOne({ active: true }); // a random eval for getAssignedNat to work
    const users = await User.getAssignedNat(req.params.mode, tempEvaluation.user.toString());

    res.json({ success: 'ok' });
});

/* GET additional user BN months (for people who were in NAT but still nominated maps) */
router.post('/:id/findAdditionalBnMonths', async (req, res) => {
    let user = await User.findById(req.params.id);

    res.json(await findAdditionalBnMonths(user));
});

/* POST update request info */
router.post('/:id/updateRequestInfo', async (req, res) => {
    const user = await User.findById(req.params.id).orFail();

    if (req.session.mongoId != user.id) {
        return res.json({
            error: 'Unauthorized',
        });
    }

    user.requestInfo = req.body.requestInfo;
    await user.save();

    res.json({
        success: 'Updated',
        user,
    });

    Logger.generate(
        req.session.mongoId,
        `User "${user.username}" updated their request info`,
        'user',
        user._id
    );
});

/* POST toggle eval visibility */
router.post('/toggleEvalVisibility/:id', async (req, res) => {
    let isApp = true;
    let eval = await AppEvaluation
        .findById(req.params.id)
        .populate(evaluationsPopulate);
    
    if (!eval) {
        isApp = false;
        eval = await BnEvaluation
            .findById(req.params.id)
            .populate(evaluationsPopulate);
    }

    if (!eval) {
        return res.json({
            error: 'Evaluation not found',
        });
    }

    //check eval ownership
    if (req.session.mongoId != eval.user.id) {
        return res.json({
            error: 'Unauthorized',
        });
    }

    // disallow editing nat evals
    if (eval.isNatEvaluation) {
        return res.json({
            error: 'Unauthorized',
        });
    }

    eval.isPublic = req.body.isPublic;
    await eval.save();

    res.json({ isPublic: eval.isPublic });

    Logger.generate(
        req.session.mongoId,
        `Changed visibility of ${eval.user.username}'s ${eval.mode} ${isApp ? 'BN app' : 'current BN eval'} to "${eval.isPublic ? 'public' : 'private'}"`,
        isApp ? 'appEvaluation' : 'bnEvaluation',
        eval._id
    );
});

/* GET get various bn stats in a time period */
router.get('/getEliteNominatorStats', middlewares.isLoggedIn, middlewares.isAdmin, async (req, res) => {
    const minDate = new Date(req.query.minDate);
    const maxDate = new Date(req.query.maxDate);

    if (isNaN(minDate.getTime()) || isNaN(maxDate.getTime())) {
        return res.json({
            error: 'Invalid date',
        });
    }

    // get nominate or qualify events
    const events = await Aiess
        .find({ timestamp: { $gte: minDate, $lte: maxDate }, type: { $in: ['nominate', 'qualify'] } });

    // get disqualify or nomination_reset events
    const disqualifyEvents = await Aiess
        .find({ timestamp: { $gte: minDate, $lte: maxDate }, type: { $in: ['disqualify', 'nomination_reset'] } });

    // parse mode stats
    // get unique nominations and mappers for each mode
    let modeStats = [];
    const modes = ['osu', 'taiko', 'catch', 'mania'];

    for (const mode of modes) {
        const modeEvents = events.filter(e => e.modes == mode);
        const uniqueNominations = new Set(modeEvents.map(e => e.beatmapsetId));
        const uniqueMappers = new Set(modeEvents.map(e => e.creatorId));

        modeStats.push({
            mode,
            uniqueNominations: uniqueNominations.size,
            uniqueMappers: uniqueMappers.size,
            uniqueMappersPercentage: Math.round(uniqueMappers.size / uniqueNominations.size * 100),
        });
    }

    // parse nominator stats
    const uniqueNominators = new Set(events.map(e => e.userId).filter(e => e));

    let nominatorStats = [];

    // infer main game mode from the most popular mode in nominations
    const inferMainMode = (nominatorEvents) => {
        const modeCounts = nominatorEvents.reduce((acc, e) => {
            acc[e.modes] = (acc[e.modes] || 0) + 1;
            return acc;
        }, {});

        return Object.keys(modeCounts).reduce((a, b) => modeCounts[a] > modeCounts[b] ? a : b);
    }

    for (const nominatorId of uniqueNominators) {
        const nominatorEvents = events.filter(e => e.userId == nominatorId);
        const uniqueNominations = new Set(nominatorEvents.map(e => e.beatmapsetId));
        const uniqueMappers = new Set(nominatorEvents.map(e => e.creatorId));
        const nominator = await User.findOne({ osuId: nominatorId });
        const uniqueNominationCount = uniqueNominations.size;
        const disqualifyCount = disqualifyEvents.filter(e => e.userId == nominatorId).length;
        const minorDisqualifyCount = disqualifyEvents.filter(e => e.userId == nominatorId && e.impactNum === 0 || (e.obviousness + e.severity < 2 && e.obviousness !== 2)).length;
        const notableDisqualifyCount = disqualifyEvents.filter(e => e.userId == nominatorId && e.impactNum === 1 || (e.obviousness + e.severity >= 2 && e.obviousness + e.severity < 4 && e.obviousness !== 2 && e.severity !== 3)).length;
        const severeDisqualifyCount = disqualifyEvents.filter(e => e.userId == nominatorId && e.impactNum === 2 || (e.obviousness + e.severity >= 4 || e.obviousness == 2 || e.severity == 3)).length;

        // nomScore = uniqueNominationCount * (0.995^minorDisqualifyCount) * (0.98^notableDisqualifyCount) * (0.95^severeDisqualifyCount)
        const nomScore = uniqueNominationCount * Math.pow(0.995, minorDisqualifyCount) * Math.pow(0.98, notableDisqualifyCount) * Math.pow(0.95, severeDisqualifyCount);

        nominatorStats.push({
            username: nominator.username,
            userId: nominator.osuId,
            modes: nominator.modes.length ? nominator.modes : [inferMainMode(nominatorEvents)],
            uniqueNominationCount: uniqueNominations.size,
            uniqueMapperCount: uniqueMappers.size,
            uniqueMappersPercentage: Math.round(uniqueMappers.size / uniqueNominations.size * 100),
            disqualifyCount,
            minorDisqualifyCount,
            notableDisqualifyCount,
            severeDisqualifyCount,
            nomScore: Math.round(nomScore * 100) / 100,
        });
    }

    nominatorStats.sort((a, b) => b.uniqueNominationCount - a.uniqueNominationCount);

    res.json({
        modeStats,
        nominatorStats,
    });
});

/* POST temporary things */
router.post('/doTemporaryThing', middlewares.isLoggedIn, middlewares.isAdmin, async (req, res) => {
    const input = req.body.input;
    console.log('executing temporary thing with input: ' + input);
    console.log('---');

    /* Migration: veto chatroomMessages isSystem/isModerator/isVetoer -> role. Two runs: (1) bools, (2) vetoer/voucher from user.
    if (input === 'vetoChatroomRoleMigration') {
        const vetoes = await Veto.find({ 'chatroomMessages.0': { $exists: true } }).lean();
        let updated = 0;
        let messagesUpdated = 0;
        for (const veto of vetoes) {
            const messages = veto.chatroomMessages || [];
            const vetoerId = veto.vetoer && (veto.vetoer.toString ? veto.vetoer.toString() : String(veto.vetoer));
            const voucherIds = (veto.vouchingUsers || []).map(u => (u && u.toString ? u.toString() : String(u)));

            // Run 1: set role from bools. isVetoer (meant vetoer or voucher) defaults to 'vetoer'; run 2 corrects vouchers.
            let migrated = messages.map((msg) => {
                let role = msg.role != null ? msg.role : null;
                const hasOld = 'isSystem' in msg || 'isModerator' in msg || 'isVetoer' in msg;

                if (role == null && hasOld) {
                    role = 'user';
                    if (msg.isSystem) role = 'system';
                    else if (msg.isModerator) role = 'moderator';
                    else if (msg.isVetoer) role = 'vetoer';
                    messagesUpdated++;
                } else if (role == null) {
                    role = 'user';
                    messagesUpdated++;
                }

                return { ...msg, role };
            });

            // Run 2: (1) For role === 'user', set vetoer/voucher from message.user. (2) For role === 'vetoer', correct to 'voucher' when user is in vouchingUsers.
            migrated = migrated.map((msg) => {
                const userId = msg.user && (msg.user.toString ? msg.user.toString() : String(msg.user));
                if (msg.role === 'user') {
                    if (userId === vetoerId) {
                        messagesUpdated++;
                        return { ...msg, role: 'vetoer' };
                    }
                    if (userId && voucherIds.includes(userId)) {
                        messagesUpdated++;
                        return { ...msg, role: 'voucher' };
                    }
                    return msg;
                }
                if (msg.role === 'vetoer' && userId && voucherIds.includes(userId) && userId !== vetoerId) {
                    messagesUpdated++;
                    return { ...msg, role: 'voucher' };
                }
                return msg;
            });

            if (messages.length > 0) {
                await Veto.updateOne(
                    { _id: veto._id },
                    { $set: { chatroomMessages: migrated } }
                );
                updated++;
            }
        }
        console.log(`vetoChatroomRoleMigration: ${updated} vetoes updated, ${messagesUpdated} messages migrated`);
        return res.json({ success: 'ok', updated, messagesUpdated });
    } */

    /* users with nomination badges */

    /* const users = await User
        .find({
            nominationsProfileBadge: { $exists: true, $gt: 0 },
        });

    for (const user of users) {
        console.log(user.username + ": " + user.nominationsProfileBadge);
        user.nominationsProfileBadge++;
        await user.save();
        console.log(user.username + ": " + user.nominationsProfileBadge);
    }*/

    console.log(users.length);

    res.json({
        success: 'ok'
    });
});

module.exports = router;
