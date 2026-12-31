<template>
    <div
        v-cloak
        id="app"
    >
        <div class="header-container">
            <header v-if="loggedInUser">
                <nav
                    id="top"
                    class="navbar navbar-expand-lg navbar-dark navbar-nat"
                >
                    <button
                        class="navbar-toggler ms-3"
                        type="button"
                        data-bs-toggle="collapse"
                        data-bs-target="#navbar"
                    >
                        <span class="navbar-toggler-icon" />
                    </button>

                    <div id="navbar" class="collapse navbar-collapse justify-content-center">
                        <ul class="navbar-nav">
                            <li
                                v-for="item in navItems"
                                :key="item.label"
                                class="nav-item"
                                :class="{ dropdown: item.children }"
                            >
                                <template v-if="item.children">
                                    <a class="nav-link dropdown-toggle" href="#" data-bs-toggle="dropdown">
                                        {{ item.label + ' ' }} <!-- trailing space separates the label from the caret -->
                                    </a>
                                    <div class="dropdown-menu">
                                        <router-link
                                            v-for="child in item.children"
                                            :key="child.to"
                                            class="dropdown-item"
                                            :to="child.to"
                                        >
                                            {{ child.label }}
                                        </router-link>
                                    </div>
                                </template>
                                <router-link v-else class="nav-link" :to="item.to">
                                    {{ item.label }}
                                </router-link>
                            </li>

                            <li v-if="loggedInUser.isPishifat" class="nav-item">
                                <a
                                    class="nav-link"
                                    href="#"
                                    data-bs-toggle="modal"
                                    data-bs-target="#DebugMenu"
                                >
                                    <i class="fas fa-bug text-warning" />
                                </a>
                            </li>

                            <li class="nav-item">
                                <a
                                    class="nav-link"
                                    href="#"
                                    data-bs-toggle="modal"
                                    data-bs-target="#globalSettings"
                                >
                                    <i class="fas fa-cog text-info" />
                                </a>
                            </li>

                            <li class="nav-item">
                                <a class="nav-link" href="#" @click.prevent="logout">
                                    <i class="fas fa-sign-out-alt text-danger" />
                                </a>
                            </li>
                        </ul>
                    </div>
                </nav>
            </header>
            <div class="header-background-container">
                <div class="header-background" />
            </div>
        </div>

        <div
            class="container py-4"
            :class="{ 'body-content-padding': loggedInUser }"
        >
            <div v-if="loggedInUser" class="card">
                <div class="card-header d-flex align-items-center" style="--bs-card-cap-padding-y: 0.75rem;">
                    <div class="card-header-img" />
                    <h4 class="mb-0">
                        {{ title || 'Home' }}
                    </h4>
                </div>
            </div>

            <loading-page>
                <section v-if="initialized && !loggedInUser" class="card card-body">
                    <div class="row">
                        <div class="col-lg-5 text-center mb-3 mb-lg-0">
                            <div class="my-3">
                                <img
                                    src="/images/qatlogo.png"
                                    alt="NAT"
                                    class="me-1"
                                    style="border-radius: 100%; box-shadow: 0px 1px 5px #41bba12e; width: 130px;"
                                >
                            </div>
                            <div v-if="!isPublicPage" class="text-danger fw-bold my-3 text-center">
                                Login first to visit this page!
                            </div>
                            <a href="/api/login" class="btn btn-lg btn-primary" type="submit">
                                Authorize your osu! account
                            </a>
                        </div>

                        <div class="col-lg-7 d-flex flex-column justify-content-center">
                            <p><b>"Authorizing" will identify you through your osu! account.</b> You'll need to authorize before doing most things on this website, like...</p>
                            <ul>
                                <li>Apply to join the Beatmap Nominators</li>
                                <li>Report members of the BN/NAT</li>
                                <li>Use BN/NAT tools</li>
                            </ul>
                        </div>
                    </div>
                </section>
                <transition name="route-transition" mode="out-in">
                    <router-view v-if="loggedInUser || isPublicPage" />
                </transition>
            </loading-page>
        </div>

        <div class="screen-background-overlays">
            <div class="overlay-triangles" />
        </div>
        <debug-modal v-if="loggedInUser && loggedInUser.isPishifat" />
        <settings-modal v-if="loggedInUser" />
    </div>
</template>

<script>
import { mapState } from 'vuex';
import LoadingPage from './components/LoadingPage.vue';
import SettingsModal from './components/settingsModal/SettingsModal.vue';
import DebugModal from './components/debugModal/DebugModal.vue';

/**
 * Navbar layout for each role. Items with a falsy `show` are hidden, items without one are always visible.
 */
const navLayouts = {
    user: (user) => [
        { label: 'Request a BN', to: '/modrequests' },
        { label: 'Other', children: [
            { label: 'Reports', to: '/reports' },
            { label: 'Vetoes', to: '/vetoes' },
            { label: 'Content Review (read-only)', to: '/contentreview' },
            { label: 'Group History', to: '/grouphistory' },
            bnRecap(user),
        ] },
        { label: 'Evaluations', children: [
            { label: 'Public Evaluation Archives', to: '/publicarchive' },
            { label: 'Your Evaluations', to: '/yourevals' },
        ] },
    ],
    bn: (user) => [
        { label: 'Request a BN', to: '/modrequests' },
        { label: 'Other', children: [
            { label: 'Reports', to: '/reports' },
            { label: 'Group History', to: '/grouphistory' },
        ] },
        { label: 'Evaluations', children: [
            { label: 'Public Evaluation Archives', to: '/publicarchive' },
            { label: 'Your Evaluations', to: '/yourevals' },
            { label: 'Applications', to: '/appeval', show: user.isBnEvaluator },
            { label: 'Current BNs', to: '/bneval', show: user.isBnEvaluator },
            { label: 'Archive', to: '/evalarchive', show: user.isBnEvaluator && user.isTrialNat },
        ] },
        { label: 'BN pages', children: [
            { label: 'Content Review', to: '/contentreview' },
            { label: 'Discussion Votes', to: '/discussionvote' },
            { label: 'Vetoes', to: '/vetoes' },
            bnRecap(user),
        ] },
    ],
    gmt: (user) => [
        { label: 'Reports', children: [
            { label: 'Reports', to: '/reports' },
            { label: 'Manage Reports', to: '/managereports' },
        ] },
        { label: 'Other', children: [
            { label: 'Request a BN', to: '/modrequests' },
            { label: 'Content Review', to: '/contentreview' },
            { label: 'Discussion Votes', to: '/discussionvote' },
            { label: user.isBn ? 'Vetoes' : 'Vetoes (read-only)', to: '/vetoes' },
            { label: 'Group History', to: '/grouphistory' },
            bnRecap(user),
        ] },
        { label: 'Evaluations', children: [
            { label: 'Your Evaluations', to: '/yourevals' },
            { label: 'Public Evaluation Archives', to: '/publicarchive' },
            { label: 'Applications', to: '/appeval', show: user.isNatOrTrialNat },
            { label: 'Current BNs', to: '/bneval', show: user.isNatOrTrialNat },
            { label: 'Archive', to: '/evalarchive', show: user.isNatOrTrialNat },
        ] },
    ],
    nat: (user) => [
        { label: 'Reports', children: [
            { label: 'Reports', to: '/reports' },
            { label: 'Manage Reports', to: '/managereports' },
        ] },
        { label: 'Other', children: [
            { label: 'Vetoes', to: '/vetoes' },
            { label: 'Content Review', to: '/contentreview' },
            { label: 'Discussion Votes', to: '/discussionvote' },
            { label: 'Request a BN', to: '/modrequests' },
            bnRecap(user),
        ] },
        { label: 'Evaluations', children: [
            { label: 'Applications', to: '/appeval' },
            { label: 'Current BNs', to: '/bneval' },
            { label: 'Archives', to: '/evalarchive' },
            { label: 'Public Archives', to: '/publicarchive' },
            { label: 'Manage Resets', to: '/datacollection' },
            { label: 'Your Evaluations', to: '/yourevals' },
        ] },
        { label: 'Docs', to: '/docs' },
        { label: 'Spam', to: '/spam' },
        { label: 'Logs', children: [
            { label: 'BN website logs', to: '/logs' },
            { label: 'Group History', to: '/grouphistory' },
        ] },
    ],
};

// TEMP: bn recap
function bnRecap (user) {
    return { label: 'BN Recap', to: '/bnrecap', show: user.isNatLeader };
}

function getNavRole (user) {
    if (user.isNat) return 'nat';
    if (user.hasFullReadAccess) return 'gmt';
    if (user.hasBasicAccess) return 'bn';

    return 'user';
}

function filterVisible (items) {
    return items
        .filter(item => !('show' in item) || item.show)
        .map(item => item.children ? { ...item, children: filterVisible(item.children) } : item);
}

export default {
    components: {
        LoadingPage,
        SettingsModal,
        DebugModal,
    },
    computed: {
        ...mapState([
            'initialized',
            'loggedInUser',
        ]),
        /** @returns {string} */
        title () {
            return this.$route.meta.title;
        },
        /** @returns {boolean} */
        isPublicPage () {
            return this.$route.meta.public;
        },
        /** @returns {object[]} */
        navItems () {
            if (!this.loggedInUser) return [];

            return filterVisible([
                { label: 'Home', to: '/home' },
                { label: 'BN Application', to: '/bnapps' },
                { label: 'BN/NAT listing', to: '/users' },
                ...navLayouts[getNavRole(this.loggedInUser)](this.loggedInUser),
            ]);
        },
    },
    methods: {
        async logout () {
            await this.$http.executePost('/logout', {});
            window.location.href = '/';
        },
    },
};
</script>
