import Home from './pages/Home.vue';
import NotFound from './pages/NotFound.vue';
const ApplicationSubmission = () => import(/* webpackChunkName: "public", webpackPrefetch: true */ './pages/ApplicationSubmission.vue');
const ReportSubmission = () => import(/* webpackChunkName: "public", webpackPrefetch: true */ './pages/ReportSubmission.vue');
const Users = () => import(/* webpackChunkName: "public", webpackPrefetch: true */ './pages/UsersPage.vue');
const Vetoes = () => import(/* webpackChunkName: "public", webpackPrefetch: true */ './pages/VetoesPage.vue');
const VetoDetail = () => import(/* webpackChunkName: "public", webpackPrefetch: true */ './pages/VetoDetailPage.vue');
const ChatroomDetail = () => import(/* webpackChunkName: "public", webpackPrefetch: true */ './pages/ChatroomDetailPage.vue');
const QualityAssurance = () => import(/* webpackChunkName: "public", webpackPrefetch: true */ './pages/QualityAssurancePage.vue');
const YourEvals = () => import(/* webpackChunkName: "public", webpackPrefetch: true */ './pages/YourEvalsPage.vue');
const Message = () => import(/* webpackChunkName: "public", webpackPrefetch: true */ './pages/MessagePage.vue');
const GroupHistory = () => import(/* webpackChunkName: "public", webpackPrefetch: true */ './pages/GroupHistoryPage.vue');
const PublicEvalArchive = () => import(/* webpackChunkName: "public", webpackPrefetch: true */ './pages/PublicEvalArchivePage.vue');
const MarkdownPage = () => import(/* webpackChunkName: "public", webpackPrefetch: true */ './pages/MarkdownPage.vue');
const BnRecapLanding = () => import(/* webpackChunkName: "public", webpackPrefetch: true */ './pages/BnRecapLandingPage.vue');
const BnRecap = () => import(/* webpackChunkName: "public", webpackPrefetch: true */ './pages/BnRecapPage.vue');

import discussionLegacyRedirect from './utils/discussionLegacyRedirect';

const ModRequests = () => import(/* webpackChunkName: "bn", webpackPrefetch: true */ './pages/ModRequests.vue');
const BnCharts = () => import(/* webpackChunkName: "bn", webpackPrefetch: true */ './pages/BnCharts.vue');
const ContentReviews = () => import(/* webpackChunkName: "bn", webpackPrefetch: true */ './pages/ContentReviewsPage.vue');
const ContentReviewDetail = () => import(/* webpackChunkName: "bn", webpackPrefetch: true */ './pages/ContentReviewDetailPage.vue');
const DiscussionVotes = () => import(/* webpackChunkName: "bn", webpackPrefetch: true */ './pages/DiscussionVotesPage.vue');
const DiscussionVoteDetail = () => import(/* webpackChunkName: "bn", webpackPrefetch: true */ './pages/DiscussionVoteDetailPage.vue');
const AppEvalPage = () => import(/* webpackChunkName: "bn", webpackPrefetch: true */ './pages/AppEvalPage.vue');

const BnEvalPage = () => import(/* webpackChunkName: "bn", webpackPrefetch: true */ './pages/BnEvalPage.vue'); // trial NAT only

const ManageReports = () => import(/* webpackChunkName: "nat", webpackPrefetch: true */ './pages/ManageReportsPage.vue');
const EvalArchive = () => import(/* webpackChunkName: "nat", webpackPrefetch: true */ './pages/EvalArchivePage.vue');
const DataCollection = () => import(/* webpackChunkName: "nat", webpackPrefetch: true */ './pages/DataCollectionPage.vue');
const Logs = () => import(/* webpackChunkName: "nat", webpackPrefetch: true */ './pages/Logs.vue');
const Spam = () => import(/* webpackChunkName: "nat", webpackPrefetch: true */ './pages/Spam.vue');
const DocumentationIndex = () => import(/* webpackChunkName: "nat", webpackPrefetch: true */ './pages/DocumentationIndexPage.vue');
const Documentation = () => import(/* webpackChunkName: "nat", webpackPrefetch: true */ './pages/DocumentationPage.vue');

/**
 * ! when adding/editing routes here, make sure you do the same adjustments in /helpers/middlewares.js (discordEmbeds)
 */

const routes = [
    // Public
    { path: '/', component: Home, alias: '/home', name: 'home', meta: { public: true } },
    { path: '/bnapps', component: ApplicationSubmission, meta: { title: 'Beatmap Nominator Application', public: true } },
    { path: '/reports', component: ReportSubmission, meta: { title: 'Report Submission', public: true } },
    { path: '/users', component: Users, meta: { title: 'BN/NAT Listing', public: true } },
    { path: '/vetoes', component: Vetoes, meta: { title: 'Vetoes', public: true }, beforeEnter: (to, from, next) => {
        // redirect old query links (e.g. /vetoes?id=123) to new route
        if (to.query.id) {
            next({ path: `/vetoes/${to.query.id}`, replace: true });
        } else {
            next();
        }
    } },
    { path: '/vetoes/:id', component: VetoDetail, name: 'vetoDetail', meta: { title: 'Veto Details', public: true } },
    { path: '/chatrooms/:id', component: ChatroomDetail, name: 'chatroomDetail', meta: { title: 'Chatroom', public: true } },
    { path: '/qualityassurance', component: QualityAssurance, meta: { title: 'Quality Assurance' } },
    { path: '/yourevals', component: YourEvals, meta: { title: 'Your Evaluations' } },
    { path: '/message', component: Message, meta: { title: 'Message from the NAT' } },
    { path: '/modrequests', component: ModRequests, meta: { title: 'Request a BN', public: true } },
    { path: '/charts', component: BnCharts, meta: { title: 'BN Charts' } },
    { path: '/contentreview', component: ContentReviews, meta: { title: 'Content Review' }, beforeEnter: discussionLegacyRedirect },
    { path: '/contentreview/:id', component: ContentReviewDetail, name: 'contentReviewDetail', meta: { title: 'Content Review' } },
    { path: '/discussionvote', component: DiscussionVotes, meta: { title: 'Discussion Votes' }, beforeEnter: discussionLegacyRedirect },
    { path: '/discussionvote/:id', component: DiscussionVoteDetail, name: 'discussionVoteDetail', meta: { title: 'Discussion Vote' } },
    { path: '/grouphistory', component: GroupHistory, meta: { title: 'Group History', public: true } },
    { path: '/publicarchive', component: PublicEvalArchive, meta: { title: 'Public Evaluation Archives', public: true } },
    { path: '/markdown', component: MarkdownPage, meta: { title: 'Markdown Editor', public: true } },
    { path: '/bnrecap', component: BnRecapLanding, meta: { title: 'BN Recap', public: true } },
    { path: '/bnrecap/:year/:osuId', component: BnRecap, name: 'bnRecap', meta: { title: 'BN Recap', public: true } },

    // BN/NAT
    { path: '/appeval', component: AppEvalPage, meta: { title: 'BN Application Evaluations', requiresBnOrNat: true } },
    { path: '/bneval', component: BnEvalPage, meta: { title: 'Current BN Evaluations', requiresBnOrNat: true } },

    // NAT/Trial NAT
    { path: '/evalarchive', component: EvalArchive, meta: { title: 'Evaluation Archives', requiresNatOrTrialNat: true } },

    // NAT/GMT
    { path: '/managereports', component: ManageReports, meta: { title: 'Manage Reports', requiresFullReadAccess: true } },
    { path: '/docs', component: DocumentationIndex, meta: { title: 'Documentation', requiresFullReadAccess: true } },
    { path: '/docs/:slug', component: Documentation, meta: { title: 'Documentation', requiresFullReadAccess: true } },

    // NAT
    { path: '/datacollection', component: DataCollection, meta: { title: 'Manage Resets', requiresNat: true } },
    { path: '/logs', component: Logs, meta: { title: 'Logs' } },
    { path: '/spam', component: Spam, meta: { title: 'Spam', requiresNat: true } },

    { path: '/:pathMatch(.*)*', component: NotFound, meta: { title: 'Oops', public: true } },
];

export default routes;
