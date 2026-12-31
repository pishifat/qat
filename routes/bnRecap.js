const express = require('express');
const User = require('../models/user');
const middlewares = require('../helpers/middlewares');
const bnRecapService = require('../services/bnRecapService');

const router = express.Router();

/* GET generation queue */
router.get('/queue', middlewares.optionalLogin, async (req, res) => {
    res.json(await bnRecapService.getQueueView(res.locals.userRequest));
});

/* GET own recaps */
router.get('/mine', middlewares.isLoggedIn, async (req, res) => {
    res.json(await bnRecapService.getOwnRecaps(res.locals.userRequest));
});

/* GET find a user to view the recap of */
router.get('/search/:userInput', middlewares.isLoggedIn, middlewares.isNatLeader, async (req, res) => {
    const user = await User.findByUsernameOrOsuId(req.params.userInput).select('osuId username');

    if (!user) {
        return res.json({ error: 'User not found' });
    }

    res.json({ osuId: user.osuId, username: user.username });
});

/* GET recap for a user and year */
router.get('/:year/:osuId', middlewares.optionalLogin, async (req, res) => {
    const year = parseInt(req.params.year);
    const osuId = parseInt(req.params.osuId);

    if (isNaN(year) || isNaN(osuId)) {
        return res.json({ error: 'Invalid year or user' });
    }

    res.json(await bnRecapService.getRecapView(osuId, year, res.locals.userRequest));
});

/* POST queue recap generation for all current BN/NATs */
router.post('/:year/generateAll', middlewares.isLoggedIn, middlewares.isNatLeader, async (req, res) => {
    res.json(await bnRecapService.requestAllRecaps({
        year: parseInt(req.params.year),
        requester: res.locals.userRequest,
    }));
});

/* POST queue recap generation */
router.post('/:year/:osuId/generate', middlewares.isLoggedIn, async (req, res) => {
    const year = parseInt(req.params.year);
    const osuId = parseInt(req.params.osuId);

    if (isNaN(year) || isNaN(osuId)) {
        return res.json({ error: 'Invalid year or user' });
    }

    const targetUser = await User.findOne({ osuId });

    if (!targetUser) {
        return res.json({ error: 'User not found' });
    }

    const result = await bnRecapService.requestRecap({
        targetUser,
        year,
        requester: res.locals.userRequest,
    });

    if (result.error) {
        return res.json(result);
    }

    res.json(await bnRecapService.getRecapView(osuId, year, res.locals.userRequest));
});

/* POST recap visibility */
router.post('/:year/:osuId/visibility', middlewares.isLoggedIn, async (req, res) => {
    const year = parseInt(req.params.year);
    const osuId = parseInt(req.params.osuId);

    if (isNaN(year) || isNaN(osuId) || typeof req.body.isPublic !== 'boolean') {
        return res.json({ error: 'Invalid request' });
    }

    if (res.locals.userRequest.osuId !== osuId) {
        return res.json({ error: 'You can only change the visibility of your own recap' });
    }

    res.json(await bnRecapService.setVisibility(res.locals.userRequest, year, req.body.isPublic));
});

module.exports = router;
