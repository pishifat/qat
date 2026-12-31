<template>
    <section class="card card-body mb-3">
        <div class="d-flex flex-wrap justify-content-between align-items-baseline">
            <h5>Star rating of nominated difficulties</h5>
            <div class="small text-secondary">
                average <b>{{ avg.toFixed(2) }}★</b> · highest <b>{{ max.toFixed(2) }}★</b>
            </div>
        </div>

        <div v-if="tiers" class="mb-3">
            <div class="recap-tier-strip">
                <div
                    v-for="tier in visibleTiers"
                    :key="tier.name"
                    class="recap-tier-segment"
                    data-bs-toggle="tooltip"
                    :title="`${tier.name}: ${tier.count} (${percent(tier.count)}%)`"
                    :style="{ flexGrow: tier.count, backgroundColor: tierColor(tier) }"
                />
            </div>
            <div class="d-flex flex-wrap gap-3 mt-2 small">
                <div v-for="tier in tiers" :key="tier.name" class="d-flex align-items-center" :class="{ 'opacity-50': !tier.count }">
                    <span class="recap-tier-swatch me-1" :style="{ backgroundColor: tierColor(tier) }" />
                    <b class="me-1">{{ tier.name }}</b>
                    <span class="text-secondary">{{ tier.count }} · {{ percent(tier.count) }}%</span>
                </div>
            </div>
        </div>

        <div class="recap-bar">
            <bar :data="chartData" :options="options" />
        </div>
        <div class="small text-secondary mt-2">
            {{ difficulties }} difficulties across {{ coverage.withData }} sets.
            <template v-if="coverage.withData < coverage.total">
                Based on {{ coverage.withData }} of {{ coverage.total }} sets with difficulty data.
            </template>
        </div>
    </section>
</template>

<script>
import { Bar } from 'vue-chartjs';
import { starRatingColor } from './chartSetup';

const SR_BUCKET_SIZE = 0.5;

export default {
    name: 'RecapSrHistogram',
    components: {
        Bar,
    },
    props: {
        histogram: {
            type: Array,
            required: true,
        },
        tiers: {
            type: Array,
            default: null,
        },
        difficulties: {
            type: Number,
            required: true,
        },
        avg: {
            type: Number,
            required: true,
        },
        max: {
            type: Number,
            required: true,
        },
        coverage: {
            type: Object,
            required: true,
        },
    },
    computed: {
        /** @returns {Array} */
        visibleTiers () {
            return this.tiers.filter(tier => tier.count);
        },
        chartData () {
            return {
                labels: this.histogram.map(b => `${b.from.toFixed(1)}★`),
                datasets: [{
                    label: 'Difficulties',
                    data: this.histogram.map(b => b.count),
                    backgroundColor: this.histogram.map(b => starRatingColor(b.from + SR_BUCKET_SIZE / 2)),
                    // keeps the darkest (9★+) bars visible on the dark background
                    borderColor: 'rgba(255, 255, 255, 0.2)',
                    borderWidth: 1,
                    borderRadius: 4,
                }],
            };
        },
        options () {
            return {
                interaction: { mode: 'index', intersect: false },
                plugins: {
                    legend: { display: false },
                    tooltip: {
                        callbacks: {
                            title: (items) => {
                                const from = this.histogram[items[0].dataIndex].from;

                                return `${from.toFixed(1)}★ – ${(from + SR_BUCKET_SIZE).toFixed(1)}★`;
                            },
                        },
                    },
                },
                scales: {
                    y: { beginAtZero: true, ticks: { precision: 0 } },
                },
            };
        },
    },
    methods: {
        percent (count) {
            return Math.round(count / this.difficulties * 100);
        },
        tierColor (tier) {
            // Expert+ has no upper bound
            return starRatingColor(tier.to === null ? tier.from + 0.5 : (tier.from + tier.to) / 2);
        },
    },
};
</script>

<style scoped>
.recap-bar {
    height: 240px;
}

.recap-tier-strip {
    display: flex;
    height: 14px;
    border-radius: 7px;
    overflow: hidden;
    gap: 2px;
}

.recap-tier-segment {
    min-width: 4px;
}

.recap-tier-swatch {
    display: inline-block;
    width: 10px;
    height: 10px;
    border-radius: 2px;
}
</style>
