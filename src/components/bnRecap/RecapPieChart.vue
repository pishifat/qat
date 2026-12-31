<template>
    <div class="card card-body h-100">
        <h5>{{ title }}</h5>
        <div class="recap-pie">
            <doughnut :data="chartData" :options="options" />
        </div>
        <div v-if="footnote" class="small text-secondary mt-2">
            {{ footnote }}
        </div>
    </div>
</template>

<script>
import { Doughnut } from 'vue-chartjs';
import { palette } from './chartSetup';

const MAX_SLICES = 8;

export default {
    name: 'RecapPieChart',
    components: {
        Doughnut,
    },
    props: {
        title: {
            type: String,
            required: true,
        },
        counts: {
            type: Object,
            required: true,
        },
        footnote: {
            type: String,
            default: '',
        },
    },
    computed: {
        chartData () {
            const entries = Object.entries(this.counts).sort((a, b) => b[1] - a[1]);
            const top = entries.slice(0, MAX_SLICES);
            const rest = entries.slice(MAX_SLICES).reduce((sum, [, count]) => sum + count, 0);

            if (rest) top.push(['Other', rest]);

            return {
                labels: top.map(([label]) => label),
                datasets: [{
                    data: top.map(([, count]) => count),
                    backgroundColor: top.map((_, i) => palette[i % palette.length]),
                    borderWidth: 0,
                }],
            };
        },
        options () {
            return {
                cutout: '55%',
                plugins: {
                    legend: {
                        position: 'right',
                        labels: { boxWidth: 12 },
                    },
                },
            };
        },
    },
};
</script>

<style scoped>
.recap-pie {
    height: 220px;
}
</style>
