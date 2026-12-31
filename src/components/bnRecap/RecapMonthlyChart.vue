<template>
    <div class="card card-body h-100">
        <h5>Nominations per month</h5>
        <div class="recap-line">
            <line-chart :data="chartData" :options="options" :plugins="[inactiveMonthsPlugin]" />
        </div>
        <div v-if="hasInactiveMonths" class="small text-secondary mt-2">
            Shaded months: not a BN/NAT
        </div>
    </div>
</template>

<script>
import { Line as LineChart } from 'vue-chartjs';
import { accent, monthLabels } from './chartSetup';

export default {
    name: 'RecapMonthlyChart',
    components: {
        LineChart,
    },
    props: {
        byMonth: {
            type: Array,
            required: true,
        },
        activeMonthsMask: {
            type: Array,
            required: true,
        },
    },
    computed: {
        /** @returns {boolean} */
        hasInactiveMonths () {
            return this.activeMonthsMask.some(active => !active);
        },
        chartData () {
            return {
                labels: monthLabels,
                datasets: [{
                    label: 'Nominations',
                    data: this.byMonth,
                    borderColor: accent,
                    backgroundColor: 'rgba(79, 193, 166, 0.15)',
                    fill: true,
                    tension: 0.3,
                    pointRadius: 3,
                }],
            };
        },
        options () {
            return {
                interaction: { mode: 'index', intersect: false },
                plugins: { legend: { display: false } },
                scales: {
                    y: { beginAtZero: true, ticks: { precision: 0 } },
                },
            };
        },
        inactiveMonthsPlugin () {
            const mask = this.activeMonthsMask;

            return {
                id: 'inactiveMonths',
                beforeDatasetsDraw (chart) {
                    const { ctx, chartArea, scales } = chart;
                    const step = scales.x.getPixelForValue(1) - scales.x.getPixelForValue(0);

                    ctx.save();
                    ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';

                    mask.forEach((active, i) => {
                        if (active) return;

                        const center = scales.x.getPixelForValue(i);
                        const left = Math.max(center - step / 2, chartArea.left);
                        const right = Math.min(center + step / 2, chartArea.right);
                        ctx.fillRect(left, chartArea.top, right - left, chartArea.bottom - chartArea.top);
                    });

                    ctx.restore();
                },
            };
        },
    },
};
</script>

<style scoped>
.recap-line {
    height: 260px;
}
</style>
