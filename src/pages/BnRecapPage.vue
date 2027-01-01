<template>
    <div class="row">
        <div class="col-md-12">
            <section class="card card-body">
                <div class="d-flex justify-content-between align-items-center mb-2">
                    <router-link to="/bnrecap" class="small">
                        <i class="fas fa-arrow-left me-1" />All recaps
                    </router-link>
                    <div v-if="isOwnPage" class="small">
                        <router-link v-if="year > minYear" :to="`/bnrecap/${year - 1}/${osuId}`" class="me-3">
                            <i class="fas fa-angle-left me-1" />{{ year - 1 }}
                        </router-link>
                        <router-link v-if="year < maxYear" :to="`/bnrecap/${year + 1}/${osuId}`">
                            {{ year + 1 }}<i class="fas fa-angle-right ms-1" />
                        </router-link>
                    </div>
                </div>

                <section v-if="!view" class="card card-body text-center text-secondary">
                    {{ loaded ? 'Recap unavailable.' : 'Loading...' }}
                </section>

                <section v-else-if="!view.user" class="card card-body text-center">
                    User not found.
                </section>

                <template v-else>
                    <recap-hero v-if="!view.isHidden" :user="view.user" :year="year" :stats="stats" />

                    <!-- private or doesn't exist -->
                    <section v-if="view.isHidden" class="card card-body text-center">
                        <div>
                            <i class="fas fa-lock me-1" />This recap is private or doesn't exist.
                        </div>
                        <div v-if="!loggedInUser" class="small text-secondary mt-1">
                            If it's yours, <a href="/api/login">log in</a> to see it.
                        </div>
                    </section>

                    <!-- not eligible -->
                    <section v-else-if="!view.eligible" class="card card-body text-center">
                        {{ view.user.username }} wasn't a BN/NAT in {{ year }}.
                    </section>

                    <!-- queue status -->
                    <section v-else-if="isPending" class="card card-body text-center">
                        <div class="spinner-border mx-auto mb-2" role="status" />
                        <div v-if="recap.status === 'queued'">
                            Queued for generation, position <b>#{{ recap.queuePosition }}</b>
                        </div>
                        <div v-else>
                            Generating recap...
                        </div>
                        <div class="small text-secondary">
                            {{ isRecapSeason ? 'This page will update automatically.' : 'Refresh the page in a bit to check on it.' }}
                        </div>
                    </section>

                    <!-- failed / not generated -->
                    <section v-else-if="!stats" class="card card-body text-center">
                        <div v-if="recap && recap.status === 'failed'" class="text-danger mb-2">
                            Generation failed: {{ recap.error }}
                        </div>
                        <div v-else class="mb-2">
                            This recap hasn't been generated yet.
                        </div>
                        <generate-button
                            :can-generate="view.canGenerate"
                            :label="recap && recap.status === 'failed' ? 'Retry' : 'Generate recap'"
                            @generate="generate"
                        />
                    </section>

                    <!-- recap -->
                    <template v-if="stats && view.eligible">
                        <section v-if="view.isOwner && recap.status === 'done'" class="card card-body py-2 small">
                            <div class="form-check form-switch mb-0">
                                <input
                                    id="recapVisibility"
                                    class="form-check-input"
                                    type="checkbox"
                                    role="switch"
                                    :checked="recap.isPublic"
                                    @change="updateVisibility($event)"
                                >
                                <label class="form-check-label" for="recapVisibility">
                                    <i class="fas fa-fw me-1" :class="recap.isPublic ? 'fa-eye' : 'fa-eye-slash'" />{{ recap.isPublic ? 'Visible to anyone with the link' : 'Private, only you can see it' }}
                                </label>
                            </div>
                        </section>

                        <section v-if="view.canGenerate && recap.status === 'done'" class="card card-body py-2 small d-flex flex-row align-items-center justify-content-between">
                            <span class="text-secondary">
                                <template v-if="view.isOutdated">This recap was generated with an older version.</template>
                                <template v-else>Generated {{ toStandardDate(recap.completedAt) }}.</template>
                            </span>
                            <generate-button
                                :can-generate="view.canGenerate"
                                label="Regenerate"
                                small
                                @generate="generate"
                            />
                        </section>

                        <section v-if="!stats.totalNominations" class="card card-body text-center">
                            No nominations in {{ year }}.
                        </section>

                        <template v-else>
                            <recap-stat-tiles :stats="stats" />

                            <div class="row g-3 mb-3">
                                <div class="col-lg-8">
                                    <recap-monthly-chart :by-month="stats.byMonth" :active-months-mask="stats.activeMonthsMask" />
                                </div>
                                <div class="col-lg-4">
                                    <recap-mapper-share :unique-mappers="stats.uniqueMappers" :total-nominations="stats.totalNominations" />
                                </div>
                            </div>

                            <div v-if="stats.features.genreLanguage || hasMultipleModes" class="row g-3 mb-3">
                                <div v-if="stats.features.genreLanguage" :class="pieColumnClass">
                                    <recap-pie-chart title="Genres" :counts="stats.genres" />
                                </div>
                                <div v-if="stats.features.genreLanguage" :class="pieColumnClass">
                                    <recap-pie-chart title="Languages" :counts="stats.languages" />
                                </div>
                                <div v-if="hasMultipleModes" :class="pieColumnClass">
                                    <recap-pie-chart
                                        title="Nominations by mode"
                                        :counts="stats.byMode"
                                        footnote="Hybrid sets count once per mode"
                                    />
                                </div>
                            </div>

                            <recap-sr-histogram
                                v-if="stats.features.srDrain"
                                :histogram="stats.srHistogram"
                                :difficulties="stats.srDifficulties"
                                :tiers="stats.srTiers"
                                :avg="stats.srAvg"
                                :max="stats.srMax"
                                :coverage="stats.srDrainCoverage"
                            />

                            <recap-heatmap :year="year" :heatmap="stats.heatmap" />

                            <recap-records :records="stats.records" />

                            <div class="row g-3 mb-3">
                                <div class="col-lg-7">
                                    <recap-mapper-table :mappers="stats.mappers" />
                                </div>
                                <div class="col-lg-5">
                                    <recap-partners :partners="stats.partners" />
                                </div>
                            </div>
                        </template>
                    </template>
                </template>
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
import RecapHero from '../components/bnRecap/RecapHero.vue';
import RecapStatTiles from '../components/bnRecap/RecapStatTiles.vue';
import RecapPieChart from '../components/bnRecap/RecapPieChart.vue';
import RecapMonthlyChart from '../components/bnRecap/RecapMonthlyChart.vue';
import RecapSrHistogram from '../components/bnRecap/RecapSrHistogram.vue';
import RecapMapperShare from '../components/bnRecap/RecapMapperShare.vue';
import RecapMapperTable from '../components/bnRecap/RecapMapperTable.vue';
import RecapPartners from '../components/bnRecap/RecapPartners.vue';
import RecapRecords from '../components/bnRecap/RecapRecords.vue';
import RecapHeatmap from '../components/bnRecap/RecapHeatmap.vue';
import GenerateButton from '../components/bnRecap/GenerateButton.vue';

const { BnRecap } = enums;
const POLL_INTERVAL = 3000;
const SLOW_POLL_INTERVAL = 10000; // far back in the queue, or the last poll failed
const NEAR_FRONT_POSITION = 3;

export default {
    name: 'BnRecapPage',
    components: {
        ToastMessages,
        RecapHero,
        RecapStatTiles,
        RecapPieChart,
        RecapMonthlyChart,
        RecapSrHistogram,
        RecapMapperShare,
        RecapMapperTable,
        RecapPartners,
        RecapRecords,
        RecapHeatmap,
        GenerateButton,
    },
    data () {
        return {
            view: null,
            loaded: false,
            pollTimeout: null,
            loadId: 0,
            minYear: BnRecap.MIN_YEAR,
            maxYear: BnRecap.MAX_YEAR,
            isRecapSeason: isBnRecapSeason(),
        };
    },
    computed: {
        ...mapState([
            'loggedInUser',
        ]),
        /** @returns {number} */
        year () {
            return parseInt(this.$route.params.year);
        },
        /** @returns {number} */
        osuId () {
            return parseInt(this.$route.params.osuId);
        },
        /** @returns {boolean} */
        isOwnPage () {
            return Boolean(this.loggedInUser && this.loggedInUser.osuId === this.osuId);
        },
        recap () {
            return this.view && this.view.recap;
        },
        stats () {
            return this.recap && this.recap.stats;
        },
        /** @returns {boolean} */
        hasMultipleModes () {
            return Boolean(this.stats && Object.keys(this.stats.byMode).length > 1);
        },
        /** @returns {string} */
        pieColumnClass () {
            const count = (this.stats.features.genreLanguage ? 2 : 0) + (this.hasMultipleModes ? 1 : 0);

            return count === 3 ? 'col-lg-4' : count === 2 ? 'col-lg-6' : 'col-12';
        },
        /** @returns {boolean} */
        isPending () {
            return Boolean(this.recap && ['queued', 'processing'].includes(this.recap.status));
        },
    },
    watch: {
        '$route.params': {
            handler () {
                if (this.$route.name === 'bnRecap') this.load(true);
            },
        },
    },
    created () {
        this.load(true);
        document.addEventListener('visibilitychange', this.onVisibilityChange);
    },
    unmounted () {
        this.loadId++;
        clearTimeout(this.pollTimeout);
        document.removeEventListener('visibilitychange', this.onVisibilityChange);
    },
    methods: {
        async load (initial) {
            clearTimeout(this.pollTimeout);

            const loadId = ++this.loadId;

            if (initial) {
                this.view = null;
                this.loaded = false;
            }

            const res = initial
                ? await this.$http.initialRequest(`/bnRecap/${this.year}/${this.osuId}`)
                : await this.$http.executeGet(`/bnRecap/${this.year}/${this.osuId}`);

            // unmounted or replaced by a newer load
            if (loadId !== this.loadId) return;

            this.loaded = true;

            const isValid = this.$http.isValid(res);
            if (isValid) this.view = res;

            this.schedulePoll(!isValid);
        },
        schedulePoll (failed) {
            clearTimeout(this.pollTimeout);

            if (!isBnRecapSeason() || !this.isPending || document.visibilityState !== 'visible') return;

            const isSlow = failed || this.recap.queuePosition > NEAR_FRONT_POSITION;
            this.pollTimeout = setTimeout(() => this.load(false), isSlow ? SLOW_POLL_INTERVAL : POLL_INTERVAL);
        },
        onVisibilityChange () {
            if (document.visibilityState !== 'visible') {
                clearTimeout(this.pollTimeout);
            } else if (this.isPending) {
                this.load(false);
            }
        },
        async updateVisibility (e) {
            const view = this.view;
            const isPublic = e.target.checked;
            const res = await this.$http.executePost(`/bnRecap/${this.year}/${this.osuId}/visibility`, { isPublic }, e);

            if (this.$http.isValid(res)) {
                view.recap.isPublic = res.isPublic;
            } else {
                e.target.checked = !isPublic;
            }
        },
        async generate (e) {
            const loadId = ++this.loadId;
            const res = await this.$http.executePost(`/bnRecap/${this.year}/${this.osuId}/generate`, {}, e);

            if (loadId !== this.loadId) return;

            if (this.$http.isValid(res)) {
                this.view = res;
                this.schedulePoll();
            }
        },
    },
};
</script>
