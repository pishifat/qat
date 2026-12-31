<template>
    <div class="card card-body h-100 text-center">
        <h5>Mapper variety</h5>
        <div class="recap-share position-relative">
            <doughnut :data="chartData" :options="options" />
            <div class="recap-share-label">
                <div class="recap-share-value">
                    {{ percentage }}%
                </div>
            </div>
        </div>
        <div class="small text-secondary mt-2">
            {{ uniqueMappers }} different mappers across {{ totalNominations }} nominations
        </div>
    </div>
</template>

<script>
import { Doughnut } from 'vue-chartjs';
import { accent } from './chartSetup';

export default {
    name: 'RecapMapperShare',
    components: {
        Doughnut,
    },
    props: {
        uniqueMappers: {
            type: Number,
            required: true,
        },
        totalNominations: {
            type: Number,
            required: true,
        },
    },
    computed: {
        /** @returns {number} */
        percentage () {
            return Math.round(this.uniqueMappers / this.totalNominations * 100);
        },
        chartData () {
            return {
                labels: ['Unique mappers', 'Repeat mappers'],
                datasets: [{
                    data: [this.uniqueMappers, this.totalNominations - this.uniqueMappers],
                    backgroundColor: [accent, 'rgba(255, 255, 255, 0.1)'],
                    borderWidth: 0,
                }],
            };
        },
        options () {
            return {
                cutout: '75%',
                plugins: {
                    legend: { display: false },
                    tooltip: { enabled: false },
                },
            };
        },
    },
};
</script>

<style scoped>
.recap-share {
    height: 200px;
}

.recap-share-label {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    pointer-events: none;
}

.recap-share-value {
    font-size: 2rem;
    font-weight: 700;
    color: #4fc1a6;
}
</style>
