<template>
    <!-- 10 tiles, or 8 for years without drain data -->
    <div class="row row-cols-2 row-cols-md-3 g-3 mb-3" :class="tiles.length % 5 ? 'row-cols-lg-4' : 'row-cols-lg-5'">
        <div v-for="tile in tiles" :key="tile.label" class="col">
            <div class="card card-body h-100 text-center">
                <div class="recap-tile-value">
                    {{ tile.value }}
                </div>
                <div class="small text-secondary">
                    {{ tile.label }}
                </div>
                <div v-if="tile.sub" class="small text-secondary opacity-75">
                    {{ tile.sub }}
                </div>
            </div>
        </div>
    </div>
</template>

<script>
import { formatDuration } from './chartSetup';

function percent (part, total) {
    return total ? `${Math.round(part / total * 100)}% of nominations` : null;
}

export default {
    name: 'RecapStatTiles',
    props: {
        stats: {
            type: Object,
            required: true,
        },
    },
    computed: {
        /** @returns {Array<{ label: string, value: string|number, sub?: string }>} */
        tiles () {
            const s = this.stats;
            const tiles = [
                { label: 'nominations', value: s.totalNominations },
                { label: 'nominations per active month', value: s.avgPerActiveMonth.toFixed(1) },
                { label: 'unique mappers', value: s.uniqueMappers },
                { label: 'ranked in the year', value: s.rankedInYear, sub: percent(s.rankedInYear, s.totalNominations) },
                { label: 'nominations disqualified', value: s.nominationsDisqualified, sub: percent(s.nominationsDisqualified, s.totalNominations) },
                { label: 'nominations popped', value: s.nominationsPopped, sub: percent(s.nominationsPopped, s.totalNominations) },
                { label: 'disqualifications done', value: s.disqualificationsDone },
                { label: 'pops done', value: s.popsDone },
            ];

            if (s.features.srDrain) {
                tiles.push(
                    { label: 'combined drain nominated', value: formatDuration(s.totalDrainSec) },
                    { label: 'average combined drain per set', value: formatDuration(s.avgDrainSec) }
                );
            }

            return tiles;
        },
    },
};
</script>

<style scoped>
.recap-tile-value {
    font-size: 2rem;
    font-weight: 700;
    line-height: 1.2;
    color: #4fc1a6;
}
</style>
