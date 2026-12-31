const express = require('express');
const path = require('path');
const cookieParser = require('cookie-parser');
const middlewares = require('./helpers/middlewares');
const logger = require('./helpers/logger');
const mongoose = require('mongoose');
const session = require('express-session');
const MongoStore = require('connect-mongo');
const config = require('./config.json');
const ws = require('ws');
const crypto = require('crypto');
require('express-async-errors');

// Return the 'new' updated object by default when doing findByIdAndUpdate
mongoose.plugin(schema => {
    schema.pre('findOneAndUpdate', function () {
        if (!('new' in this.options)) {
            this.setOptions({ new: true });
        }
    });
});

const Logger = require('./models/log');
const automation = require('./helpers/automation');
const { websocketManager } = require('./helpers/websocket');

const indexRouter = require('./routes/index');
const bnAppRouter = require('./routes/bnApp');
const reportsRouter = require('./routes/reports');
const appEvalRouter = require('./routes/evaluations/appEval');
const bnEvalRouter = require('./routes/evaluations/bnEval').router;
const evalArchiveRouter = require('./routes/evaluations/evalArchive');
const publicArchiveRouter = require('./routes/evaluations/publicArchive');
const yourEvalsRouter = require('./routes/evaluations/yourEvals');
const dataCollectionRouter = require('./routes/dataCollection');
const manageReportsRouter = require('./routes/manageReports');
const usersRouter = require('./routes/users/users');
const natRouter = require('./routes/users/nat');
const vetoesRouter = require('./routes/vetoes');
const vetoesV2Router = require('./routes/vetoesV2');
const contentReviewsV2Router = require('./routes/contentReviewsV2');
const discussionVotesV2Router = require('./routes/discussionVotesV2');
const discussionsV2Router = require('./routes/discussionsV2');
const chatroomsV2Router = require('./routes/chatroomsV2');
const discussionVoteRouter = require('./routes/discussionVote');
const qualityAssuranceRouter = require('./routes/qualityAssurance');
const logsRouter = require('./routes/logs');
const interOpRouter = require('./routes/interOp');
const modRequestsRouter = require('./routes/modRequests');
const messageRouter = require('./routes/message');
const settingsRouter = require('./routes/settings');
const spamRouter = require('./routes/spam');
const debugRouter = require('./routes/debug');
const groupHistoryRouter = require('./routes/groupHistory');
const documentationRouter = require('./routes/documentation');
const chartsRouter = require('./routes/charts');
const penaltiesRouter = require('./routes/penalties');
const bnRecapRouter = require('./routes/bnRecap');
const bnRecapService = require('./services/bnRecapService');

// set after all models are loaded to avoid discriminator conflicts
mongoose.set('strictQuery', false);

const app = express();

global.ws = []; // array to access websocket clients
const wsServer = new ws.Server({ noServer: true, path: '/websocket/interOp' });

wsServer.on('connection', (socket, request) => {
    console.log(`${request.headers['username'] || request.socket.remoteAddress} is connected via websocket`);
});

// discord embeds
app.use(middlewares.discordEmbeds);

// view engine setup
app.set('views', path.join(__dirname, 'views'));
app.set('view engine', 'hbs');

// middlewares and such
app.use(logger);
app.use(express.json());
app.use(express.urlencoded({ extended: false }));
app.use(cookieParser());
app.use(express.static(path.join(__dirname, 'public')));

//natdb
mongoose.connect(config.connection, {
    keepAlive: true,
    keepAliveInitialDelay: 300000,
    serverSelectionTimeoutMS: 10000,
    socketTimeoutMS: 45000,
    maxPoolSize: 10,
    minPoolSize: 1,
});

const db = mongoose.connection;
db.on('connected', () => console.log('MongoDB connected'));
db.on('disconnected', () => console.warn('MongoDB disconnected'));
db.on('reconnected', () => console.log('MongoDB reconnected'));
db.on('error', err => console.error('MongoDB error:', err));
db.once('open', function () {
    console.log('natdb connected');
});

setInterval(async () => {
    try {
        await mongoose.connection.db.admin().ping();
    } catch (err) {
        console.error('no connection. hopefully the next line initiates `pm2 restart`');
        process.exit(1);
    }
}, 300000);

const sessionConfig = {
    name: 'bnsite_session',
    secret: config.session,
    store: MongoStore.create({ mongoUrl: config.connection }),
    resave: false,
    saveUninitialized: false,
    cookie: {
        sameSite: 'lax',
        httpOnly: true,
    },
};

if (app.get('env') === 'production') {
    app.set('trust proxy', 1);
    sessionConfig.cookie.secure = true;
    sessionConfig.cookie.sameSite = 'none';
}

app.use(session(sessionConfig));

// setup api routes
const apiRouter = express.Router();

apiRouter.use('/', indexRouter);
apiRouter.use('/bnApps', bnAppRouter);
apiRouter.use('/reports', reportsRouter);
apiRouter.use('/appEval', appEvalRouter);
apiRouter.use('/bnEval', bnEvalRouter);
apiRouter.use('/dataCollection', dataCollectionRouter);
apiRouter.use('/evalArchive', evalArchiveRouter);
apiRouter.use('/publicArchive', publicArchiveRouter);
apiRouter.use('/yourEvals', yourEvalsRouter);
apiRouter.use('/manageReports', manageReportsRouter);
apiRouter.use('/users', usersRouter);
apiRouter.use('/users/nat', natRouter);
apiRouter.use('/vetoes', vetoesRouter);
apiRouter.use('/discussionVote', discussionVoteRouter);
apiRouter.use('/qualityassurance', qualityAssuranceRouter);
apiRouter.use('/logs', logsRouter);
apiRouter.use('/interOp', interOpRouter);
apiRouter.use('/modrequests', modRequestsRouter);
apiRouter.use('/message', messageRouter);
apiRouter.use('/settings', settingsRouter);
apiRouter.use('/spam', spamRouter);
apiRouter.use('/debug', debugRouter);
apiRouter.use('/groupHistory', groupHistoryRouter);
apiRouter.use('/docs', documentationRouter);
apiRouter.use('/charts', chartsRouter);
apiRouter.use('/penalties', penaltiesRouter);
apiRouter.use('/bnRecap', middlewares.isLoggedIn, middlewares.isNatLeader); // TEMP: bn recap
apiRouter.use('/bnRecap', bnRecapRouter);

apiRouter.use('/v2/vetoes', vetoesV2Router);
apiRouter.use('/v2/chatrooms', chatroomsV2Router);
apiRouter.use('/v2/content-reviews', contentReviewsV2Router);
apiRouter.use('/v2/discussion-votes', discussionVotesV2Router);
apiRouter.use('/v2/discussions', discussionsV2Router);

app.use('/api', apiRouter);

// don't break 3rd party access
app.use('/interOp/*', (req, res) => {
    res.redirect(req.originalUrl.replace('/interOp', '/api/interOp'));
});


// catch 404 and serve SPA for non-API routes
app.use(function (req, res) {
    if (req.path.startsWith('/api')) {
        return res.status(404).json({ error: 'Not found' });
    }

    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// error handler
app.use(function (err, req, res, next) {
    let customErrorMessage;
    if (err.name == 'DocumentNotFoundError') customErrorMessage = 'Not found';

    if (err instanceof mongoose.Error.ValidationError) {
        // @ts-ignore
        customErrorMessage = err._message + ':';

        const keys = Object.keys(err.errors);

        for (const key of keys) {
            const error = err.errors[key];

            // @ts-ignore
            if (error.kind === 'required') {
                // @ts-ignore
                customErrorMessage += `\n'${error.path}' is missing.`;
                // @ts-ignore
            } else if (error.kind === 'maxlength') {
                // @ts-ignore
                customErrorMessage += `\nMax length for input is ${error.properties.maxlength}.`;
            } else {
                customErrorMessage += '\n' + error.message;
            }
        }
    }

    // set locals, only providing error in development
    res.locals.message = err.message;
    res.locals.error = {};

    if (req.app.get('env') === 'development') {
        //console.log(err);
        res.locals.error = err;
    }

    // render the error page or return json error obj
    if (req.accepts(['html', 'json']) === 'json') {
        res.json({ error: customErrorMessage || err.message || 'Something went wrong!' });
    } else {
        res.status(err.status || 500);
        res.render('error');
    }

    Logger.generateError(
        err.message,
        err.stack,
        JSON.stringify(err.response),
        req.session.mongoId
    );
});

// server start
const port = process.env.PORT || '3001';
app.set('port', port);

const webhookConfig = require('./helpers/webhookConfig');

webhookConfig.init().then(() => {
    const server = app.listen(port, () => {
        console.log(`Listening on ${port} in ${app.get('env')} mode`);

        bnRecapService.init();

        if (config.enableAutomation) {
            automation.notifyReports.start();
            automation.expirePendingVetoes.start();
            automation.notifyVetoes.start();
            automation.notifyApplicationEvaluations.start();
            automation.notifyCurrentBnEvaluations.start();
            automation.archiveInvalidEvaluations.start();
            automation.lockEvaluationMessages.start();
            automation.notifyContentReviews.start();
            automation.checkBnEvaluationDeadlines.start();
            automation.checkTenureValidity.start();
            automation.badgeTracker.start();
            automation.notifyBeatmapReports.start();
            automation.spawnProbationEvaluations.start();
            automation.spawnHighActivityEvaluations.start();
            automation.spawnLowActivityEvaluations.start();
            automation.syncUserRisks.start();
        }
    });

    // setup websocket
    server.on('upgrade', (request, socket, head) => {
        wsServer.handleUpgrade(request, socket, head, (socket, request) => {
            const secret = request.headers?.secret;
            const username = request.headers?.username;
            const tags = request.headers?.tags;

            if (!config.interOpAccess[username?.toString()]) return sendError(401, 'User not found!');

            if (!tags || tags.toString().split('+').length == 0) return sendError(400, 'Provide valid tags to listen to!');

            if (!secret || !username || config.interOpAccess[username?.toString()].secret !== secret)
                return sendError(401, 'Invalid key!');

            function sendError(code, text) {
                socket.send(
                    JSON.stringify({
                        status: code,
                        statusText: text,
                    })
                );

                socket.close();
            }

            const socketId = crypto.randomBytes(25).toString('hex');

            const stopPingListener = () => {
                const socketIndex = global.ws.findIndex((s) => s.id == socketId);

                if (socketIndex == -1) return;

                if (global.ws[socketIndex]) {
                    clearInterval(global.ws[socketIndex].pingInterval);

                    return console.log(
                        `Stopped websocket ping listener for ${request.headers['username'] || request.socket.remoteAddress}`
                    );
                }
            };

            (global.ws || []).push({
                tags: sanitizeTags(tags),
                ws: socket,
                pingInterval: setInterval(() => {
                    socket.send(
                        JSON.stringify({
                            type: 'PING',
                            data: null,
                        }),
                        (err) => {
                            if (err) return stopPingListener;

                            return console.log(
                                `Sent websocket ping for ${request.headers['username'] || request.socket.remoteAddress}`
                            );
                        }
                    );
                }, 300000), // Ping at every 5 minutes
                id: socketId,
            });

            socket.onclose = stopPingListener;

            wsServer.emit('connection', socket, request);
        });

        function sanitizeTags(requestTags) {
            const tags = requestTags.toString().split('+');
            const availableTags = websocketManager.availableTags;
            const sanitizedTags = tags
                .map((t) => (t || '').toLowerCase().trim())
                .filter((t) => t.trim().toLowerCase() != '')
                .filter((t) => availableTags.includes(t));

            return sanitizedTags;
        }
    });
});

module.exports = app;
