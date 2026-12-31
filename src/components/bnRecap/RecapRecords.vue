<template>
    <section class="mb-3">
        <div class="row g-3">
            <div v-for="item in items" :key="item.label" class="col-md-6 col-xl-4">
                <div class="card h-100 recap-record">
                    <div
                        v-if="item.record"
                        class="recap-record-cover"
                        :style="{ backgroundImage: `url(https://assets.ppy.sh/beatmaps/${item.record.beatmapsetId}/covers/card@2x.jpg)` }"
                    />
                    <div v-else-if="item.beatmapsetIds" class="recap-record-split">
                        <div v-for="id in item.beatmapsetIds" :key="id" class="recap-record-slice">
                            <div
                                class="recap-record-slice-image"
                                :style="{ backgroundImage: `url(https://assets.ppy.sh/beatmaps/${id}/covers/card.jpg)` }"
                            />
                        </div>
                    </div>
                    <div class="card-body recap-record-content">
                        <div class="small text-uppercase text-secondary recap-record-label">
                            {{ item.label }}
                        </div>
                        <template v-if="item.record">
                            <a :href="`https://osu.ppy.sh/beatmapsets/${item.record.beatmapsetId}`" target="_blank" class="d-block fw-bold text-truncate">
                                {{ item.record.artistTitle }}
                            </a>
                            <div class="small text-secondary">
                                mapped by
                                <a v-if="item.record.creatorId" :href="`https://osu.ppy.sh/users/${item.record.creatorId}`" target="_blank">{{ item.record.creatorName }}</a>
                                <template v-else>{{ item.record.creatorName }}</template>
                                · {{ formatDay(item.record.timestamp) }}
                            </div>
                            <div v-if="item.detail" class="small">
                                {{ item.detail }}
                            </div>
                        </template>
                        <template v-else>
                            <div class="fw-bold">
                                {{ item.value }}
                            </div>
                            <div class="small text-secondary">
                                {{ item.detail }}
                            </div>
                        </template>
                    </div>
                </div>
            </div>
        </div>
    </section>
</template>

<script>
import moment from 'moment';
import { formatDuration } from './chartSetup';

export default {
    name: 'RecapRecords',
    props: {
        records: {
            type: Object,
            required: true,
        },
    },
    computed: {
        /** @returns {Array} */
        items () {
            const r = this.records;
            const items = [
                { label: 'First nomination', record: r.first },
                { label: 'Last nomination', record: r.last },
            ];

            if (r.highestSr) {
                items.push({ label: 'Highest star rating', record: r.highestSr, detail: `${r.highestSr.value.toFixed(2)}★` });
            }

            if (r.longest) {
                items.push({ label: 'Most combined drain', record: r.longest, detail: formatDuration(r.longest.value) });
            }

            if (r.busiestDay) {
                items.push({
                    label: 'Busiest day',
                    value: this.formatDay(r.busiestDay.date),
                    detail: `${r.busiestDay.count} nominations`,
                    beatmapsetIds: r.busiestDay.beatmapsetIds,
                });
            }

            if (r.busiestWeek) {
                items.push({
                    label: 'Busiest week',
                    value: `Week of ${this.formatDay(r.busiestWeek.date)}`,
                    detail: `${r.busiestWeek.count} nominations`,
                    beatmapsetIds: r.busiestWeek.beatmapsetIds,
                });
            }

            return items;
        },
    },
    methods: {
        formatDay (date) {
            return moment.utc(date).format('MMMM D');
        },
    },
};
</script>

<style scoped>
.recap-record {
    position: relative;
    overflow: hidden;
}

.recap-record-cover {
    position: absolute;
    inset: 0;
    background-size: cover;
    background-position: center;
    filter: brightness(0.25);
}

/* wider than the card to hide the slanted outer edges */
.recap-record-split {
    position: absolute;
    inset: 0 -2rem;
    display: flex;
    filter: brightness(0.25);
}

.recap-record-slice {
    position: relative;
    flex: 1;
    overflow: hidden;
    transform: skewX(-15deg);
}

/* undo the skew, and overflow to fill the slanted slice */
.recap-record-slice-image {
    position: absolute;
    inset: 0 -2rem;
    background-size: cover;
    background-position: center;
    transform: skewX(15deg);
}

.recap-record-content {
    position: relative;
}

.recap-record-label {
    letter-spacing: 0.08em;
}
</style>
