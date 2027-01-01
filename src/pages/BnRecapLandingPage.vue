<template>
    <div class="row">
        <div class="col-md-12">
            <div v-if="!loggedInUser" class="alert alert-danger text-center">
                You need to log in to access the recap page!
            </div>
            <section v-else class="card card-body text-center">
                <h2 class="mb-1">
                    BN Recap
                </h2>
                <p class="text-secondary">
                    A look back at your nomination activity over a year
                </p>

                <div class="row g-2 justify-content-center">
                    <div class="col-sm-4 col-md-3">
                        <select v-model.number="year" class="form-select">
                            <option v-for="y in years" :key="y" :value="y">
                                {{ y }}
                            </option>
                        </select>
                    </div>
                </div>

                <div class="mt-3">
                    <template v-if="ownRecap">
                        <div v-if="!ownRecap.eligible" class="fs-5 my-2">
                            You weren't a BN/NAT that year!
                        </div>
                        <router-link
                            v-else-if="ownRecap.status === 'done'"
                            class="btn btn-lg btn-primary"
                            :to="`/bnrecap/${year}/${loggedInUser.osuId}`"
                        >
                            View my {{ year }} recap
                        </router-link>
                        <button v-else-if="isPending(ownRecap)" class="btn btn-lg btn-primary" type="button" disabled>
                            <span class="spinner-border spinner-border-sm me-2" />Creating my {{ year }} recap...
                        </button>
                        <template v-else>
                            <div v-if="ownRecap.status === 'failed'" class="small text-danger mb-2">
                                Something went wrong while creating this recap, try again.
                            </div>
                            <button class="btn btn-lg btn-primary" type="button" @click="create($event)">
                                Create my {{ year }} recap
                            </button>
                        </template>
                        <div v-if="!isRecapSeason && isPending(ownRecap)" class="small text-secondary mt-2">
                            Refresh the page in a bit to check on it.
                        </div>
                    </template>
                </div>

                <template v-if="loggedInUser.isNatLeader">
                    <hr>

                    <form class="row g-2 justify-content-center" @submit.prevent="search($event)">
                        <div class="col-md-6">
                            <input
                                v-model="userInput"
                                class="form-control"
                                type="text"
                                autocomplete="off"
                                placeholder="username or osu! ID..."
                            >
                        </div>
                        <div class="col-md-auto">
                            <button class="btn btn-primary w-100" type="submit" :disabled="!userInput.trim().length">
                                Find recap
                            </button>
                        </div>
                    </form>
                    <button class="btn btn-sm btn-outline-secondary mt-3 align-self-center" type="button" @click="createAll($event)">
                        Create {{ year }} recaps for all current BN/NATs
                    </button>
                </template>

                <div class="row g-3 mt-0 justify-content-center">
                    <div v-if="isRecapSeason" class="col-lg-6">
                        <div class="card card-body h-100">
                            <recap-queue ref="queue" @update="onQueueUpdate" />
                        </div>
                    </div>
                    <div class="col-lg-6">
                        <div class="card card-body h-100 text-start">
                            <h5>Your recaps</h5>
                            <div v-if="!ownRecaps" class="small text-secondary">
                                Loading...
                            </div>
                            <div v-else-if="!generatedRecaps.length" class="small text-secondary">
                                You don't have any recaps yet.
                            </div>
                            <div v-else class="d-flex flex-column gap-1">
                                <router-link
                                    v-for="recap in generatedRecaps"
                                    :key="recap.year"
                                    :to="`/bnrecap/${recap.year}/${loggedInUser.osuId}`"
                                    class="bg-blue-gray text-reset text-decoration-none rounded d-flex align-items-center px-2 py-1"
                                >
                                    <b>{{ recap.year }}</b>
                                    <span class="ms-2 small text-secondary">
                                        <i class="fas me-1" :class="recap.isPublic ? 'fa-link' : 'fa-lock'" />{{ recap.isPublic ? 'visible with link' : 'private' }}
                                    </span>
                                    <span class="ms-auto ps-2 small text-secondary text-nowrap">{{ toRelativeDate(recap.completedAt) }}</span>
                                </router-link>
                            </div>
                        </div>
                    </div>
                </div>
            </section>
        </div>

        <toast-messages />
    </div>
</template>

<script>
import { mapState } from 'vuex';
import enums from 'shared/enums';
import { isBnRecapSeason } from '../filters';
import ToastMessages from '../components/ToastMessages.vue';
import RecapQueue from '../components/bnRecap/RecapQueue.vue';

const { BnRecap } = enums;

export default {
    name: 'BnRecapLandingPage',
    components: {
        ToastMessages,
        RecapQueue,
    },
    data () {
        return {
            year: BnRecap.MAX_YEAR,
            isRecapSeason: isBnRecapSeason(),
            userInput: '',
            ownRecaps: null,
        };
    },
    computed: {
        ...mapState([
            'loggedInUser',
        ]),
        ownRecap () {
            return this.ownRecaps && this.ownRecaps[this.year];
        },
        generatedRecaps () {
            return this.years
                .map(year => ({ year, ...this.ownRecaps?.[year] }))
                .filter(recap => recap.status === 'done');
        },
        /** @returns {number[]} */
        years () {
            const years = [];

            for (let y = BnRecap.MAX_YEAR; y >= BnRecap.MIN_YEAR; y--) years.push(y);

            return years;
        },
    },
    created () {
        if (this.loggedInUser) this.loadOwnRecaps();
    },
    methods: {
        /** @returns {boolean} */
        isPending (recap) {
            return ['queued', 'processing'].includes(recap.status);
        },
        async loadOwnRecaps () {
            const res = await this.$http.executeGet('/bnRecap/mine');

            if (this.$http.isValid(res)) this.ownRecaps = res;
        },
        async create (e) {
            const res = await this.$http.executePost(`/bnRecap/${this.year}/${this.loggedInUser.osuId}/generate`, {}, e);

            if (this.$http.isValid(res)) {
                await this.loadOwnRecaps();
                this.$refs.queue?.load();
            }
        },
        async createAll (e) {
            const isYearOver = Date.now() >= Date.UTC(this.year + 1, 0, 1);
            const warning = isYearOver ? '' : `\n\n${this.year} isn't over yet (UTC), so these recaps will be missing its last events. You can run this again after it ends to update them.`;

            if (!confirm(`Create ${this.year} recaps for all current BN/NATs? Recaps that are already complete are skipped.${warning}`)) return;

            const res = await this.$http.executePost(`/bnRecap/${this.year}/generateAll`, {}, e);

            if (this.$http.isValid(res)) {
                await this.loadOwnRecaps();
                this.$refs.queue?.load();
            }
        },
        /** Refresh the button once a pending recap leaves the queue */
        onQueueUpdate (queue) {
            if (!this.ownRecaps) return;

            const hasFinished = Object.entries(this.ownRecaps).some(([year, recap]) =>
                this.isPending(recap) && !queue.own.some(entry => entry.year === parseInt(year))
            );

            if (hasFinished) this.loadOwnRecaps();
        },
        async search (e) {
            const user = await this.$http.executeGet(`/bnRecap/search/${encodeURIComponent(this.userInput.trim())}`, e);

            if (this.$http.isValid(user)) {
                this.$router.push(`/bnrecap/${this.year}/${user.osuId}`);
            }
        },
    },
};
</script>
