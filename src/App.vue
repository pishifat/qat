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
                            <!-- this is going to be very repetitive and i don't care. optimizing makes organization a pain -->

                            <!-- everyone -->
                            <li class="nav-item">
                                <router-link class="nav-link" to="/home">
                                    Home
                                </router-link>
                            </li>
                            <li class="nav-item">
                                <router-link class="nav-link" to="/bnapps">
                                    BN Application
                                </router-link>
                            </li>
                            <li class="nav-item">
                                <router-link class="nav-link" to="/users">
                                    BN/NAT listing
                                </router-link>
                            </li>

                            <!-- normal user -->
                            <template v-if="!loggedInUser.hasBasicAccess && !loggedInUser.hasFullReadAccess">
                                <li class="nav-item">
                                    <router-link class="nav-link" to="/modrequests">
                                        Request a BN
                                    </router-link>
                                </li>
                                <li class="nav-item dropdown">
                                    <a class="nav-link dropdown-toggle" href="#" data-bs-toggle="dropdown">
                                        Other
                                    </a>
                                    <div class="dropdown-menu">
                                        <router-link class="dropdown-item" to="/reports">
                                            Reports
                                        </router-link>
                                        <router-link class="dropdown-item" to="/vetoes">
                                            Vetoes
                                        </router-link>
                                        <router-link class="dropdown-item" to="/contentreview">
                                            Content Review (read-only)
                                        </router-link>
                                        <router-link class="dropdown-item" to="/grouphistory">
                                            Group History
                                        </router-link>
                                        <template v-if="loggedInUser.isNatLeader"> <!-- TEMP: bn recap -->
                                        <router-link class="dropdown-item" to="/bnrecap">
                                            BN Recap
                                        </router-link>
                                        </template> <!-- TEMP: bn recap -->
                                    </div>
                                </li>
                                <li class="nav-item dropdown">
                                    <a class="nav-link dropdown-toggle" href="#" data-bs-toggle="dropdown">
                                        Evaluations
                                    </a>
                                    <div class="dropdown-menu">
                                        <router-link class="dropdown-item" to="/publicarchive">
                                            Public Evaluation Archives
                                        </router-link>
                                        <router-link class="dropdown-item" to="/yourevals">
                                            Your Evaluations
                                        </router-link>
                                    </div>
                                </li>
                            </template>

                            <!-- BN -->

                            <template v-else-if="loggedInUser.hasBasicAccess && !loggedInUser.hasFullReadAccess">
                                <li class="nav-item">
                                    <router-link class="nav-link" to="/modrequests">
                                        Request a BN
                                    </router-link>
                                </li>
                                <li class="nav-item dropdown">
                                    <a class="nav-link dropdown-toggle" href="#" data-bs-toggle="dropdown">
                                        Other
                                    </a>
                                    <div class="dropdown-menu">
                                        <router-link class="dropdown-item" to="/reports">
                                            Reports
                                        </router-link>
                                        <router-link class="dropdown-item" to="/grouphistory">
                                            Group History
                                        </router-link>
                                    </div>
                                </li>
                                <li class="nav-item dropdown">
                                    <a class="nav-link dropdown-toggle" href="#" data-bs-toggle="dropdown">
                                        Evaluations
                                    </a>
                                    <div class="dropdown-menu">
                                        <router-link class="dropdown-item" to="/publicarchive">
                                            Public Evaluation Archives
                                        </router-link>
                                        <router-link class="dropdown-item" to="/yourevals">
                                            Your Evaluations
                                        </router-link>
                                        <span v-if="loggedInUser.isBnEvaluator">
                                            <router-link class="dropdown-item" to="/appeval">
                                                Applications
                                            </router-link>
                                            <router-link class="dropdown-item" to="/bneval">
                                                Current BNs
                                            </router-link>
                                            <router-link v-if="loggedInUser.isTrialNat" class="dropdown-item" to="/evalarchive">
                                                Archive
                                            </router-link>
                                        </span>
                                    </div>
                                </li>
                                <li class="nav-item dropdown">
                                    <a class="nav-link dropdown-toggle" href="#" data-bs-toggle="dropdown">
                                        BN pages
                                    </a>
                                    <div class="dropdown-menu">
                                        <router-link class="dropdown-item" to="/contentreview">
                                            Content Review
                                        </router-link>
                                        <router-link class="dropdown-item" to="/discussionvote">
                                            Discussion Votes
                                        </router-link>
                                        <router-link class="dropdown-item" to="/vetoes">
                                            Vetoes
                                        </router-link>
                                        <template v-if="loggedInUser.isNatLeader"> <!-- TEMP: bn recap -->
                                        <router-link class="dropdown-item" to="/bnrecap">
                                            BN Recap
                                        </router-link>
                                        </template> <!-- TEMP: bn recap -->
                                    </div>
                                </li>
                            </template>

                            <!-- GMT -->

                            <template v-else-if="loggedInUser.hasFullReadAccess && !loggedInUser.isNat">
                                <li class="nav-item dropdown">
                                    <a class="nav-link dropdown-toggle" href="#" data-bs-toggle="dropdown">
                                        Reports
                                    </a>
                                    <div class="dropdown-menu">
                                        <router-link class="dropdown-item" to="/reports">
                                            Reports
                                        </router-link>
                                        <router-link class="dropdown-item" to="/managereports">
                                            Manage Reports
                                        </router-link>
                                    </div>
                                </li>
                                <li class="nav-item dropdown">
                                    <a class="nav-link dropdown-toggle" href="#" data-bs-toggle="dropdown">
                                        Other
                                    </a>
                                    <div class="dropdown-menu">
                                        <router-link class="dropdown-item" to="/modrequests">
                                            Request a BN
                                        </router-link>
                                        <router-link class="dropdown-item" to="/contentreview">
                                            Content Review
                                        </router-link>
                                        <router-link class="dropdown-item" to="/discussionvote">
                                            Discussion Votes
                                        </router-link>
                                        <router-link class="dropdown-item" to="/vetoes">
                                            Vetoes {{ loggedInUser.isBn ? '' : '(read-only)' }}
                                        </router-link>
                                        <router-link class="dropdown-item" to="/grouphistory">
                                            Group History
                                        </router-link>
                                        <template v-if="loggedInUser.isNatLeader"> <!-- TEMP: bn recap -->
                                        <router-link class="dropdown-item" to="/bnrecap">
                                            BN Recap
                                        </router-link>
                                        </template> <!-- TEMP: bn recap -->
                                    </div>
                                </li>
                                <li class="nav-item dropdown">
                                    <a class="nav-link dropdown-toggle" href="#" data-bs-toggle="dropdown">
                                        Evaluations
                                    </a>
                                    <div class="dropdown-menu">
                                        <router-link class="dropdown-item" to="/yourevals">
                                            Your Evaluations
                                        </router-link>
                                        <router-link class="dropdown-item" to="/publicarchive">
                                            Public Evaluation Archives
                                        </router-link>
                                        <span v-if="loggedInUser.isTrialNat">
                                            <router-link class="dropdown-item" to="/appeval">
                                                Applications
                                            </router-link>
                                            <router-link class="dropdown-item" to="/bneval">
                                                Current BNs
                                            </router-link>
                                            <router-link class="dropdown-item" to="/evalarchive">
                                                Archive
                                            </router-link>
                                        </span>
                                    </div>
                                </li>
                            </template>

                            <!-- NAT -->

                            <template v-else-if="loggedInUser.hasFullReadAccess">
                                <li v-if="loggedInUser.hasFullReadAccess" class="nav-item dropdown">
                                    <a class="nav-link dropdown-toggle" href="#" data-bs-toggle="dropdown">
                                        Reports
                                    </a>
                                    <div class="dropdown-menu">
                                        <router-link class="dropdown-item" to="/reports">
                                            Reports
                                        </router-link>
                                        <router-link class="dropdown-item" to="/managereports">
                                            Manage Reports
                                        </router-link>
                                    </div>
                                </li>
                                <li class="nav-item dropdown">
                                    <a class="nav-link dropdown-toggle" href="#" data-bs-toggle="dropdown">
                                        Other
                                    </a>
                                    <div class="dropdown-menu">
                                        <router-link class="dropdown-item" to="/vetoes">
                                            Vetoes
                                        </router-link>
                                        <router-link class="dropdown-item" to="/contentreview">
                                            Content Review
                                        </router-link>
                                        <router-link class="dropdown-item" to="/discussionvote">
                                            Discussion Votes
                                        </router-link>
                                        <router-link class="dropdown-item" to="/modrequests">
                                            Request a BN
                                        </router-link>
                                        <template v-if="loggedInUser.isNatLeader"> <!-- TEMP: bn recap -->
                                        <router-link class="dropdown-item" to="/bnrecap">
                                            BN Recap
                                        </router-link>
                                        </template> <!-- TEMP: bn recap -->
                                    </div>
                                </li>
                                <li class="nav-item dropdown">
                                    <a class="nav-link dropdown-toggle" href="#" data-bs-toggle="dropdown">
                                        Evaluations
                                    </a>
                                    <div class="dropdown-menu">
                                        <router-link class="dropdown-item" to="/appeval">
                                            Applications
                                        </router-link>
                                        <router-link class="dropdown-item" to="/bneval">
                                            Current BNs
                                        </router-link>
                                        <router-link class="dropdown-item" to="/evalarchive">
                                            Archives
                                        </router-link>
                                        <router-link class="dropdown-item" to="/publicarchive">
                                            Public Archives
                                        </router-link>
                                        <router-link class="dropdown-item" to="/datacollection">
                                            Manage Resets
                                        </router-link>
                                        <router-link class="dropdown-item" to="/yourevals">
                                            Your Evaluations
                                        </router-link>
                                    </div>
                                </li>
                                <li class="nav-item">
                                    <router-link class="nav-link" to="/docs">
                                        Docs
                                    </router-link>
                                </li>
                                <li class="nav-item">
                                    <router-link class="nav-link" to="/spam">
                                        Spam
                                    </router-link>
                                </li>
                                <li class="nav-item dropdown">
                                    <a class="nav-link dropdown-toggle" href="#" data-bs-toggle="dropdown">
                                        Logs
                                    </a>
                                    <div class="dropdown-menu">
                                        <router-link class="dropdown-item" to="/logs">
                                            BN website logs
                                        </router-link>
                                        <router-link class="dropdown-item" to="/grouphistory">
                                            Group History
                                        </router-link>
                                    </div>
                                </li>
                            </template>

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
    },
    methods: {
        async logout () {
            await this.$http.executePost('/logout', {});
            window.location.href = '/';
        },
    },
};
</script>
