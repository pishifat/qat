<template>
    <section class="card card-body mb-3">
        <h5>Nomination calendar</h5>
        <div class="recap-heatmap-scroll">
            <div class="recap-heatmap">
                <div
                    v-for="month in monthLabels"
                    :key="month.label"
                    class="recap-heatmap-month small text-secondary"
                    :style="{ gridRow: 1, gridColumn: `${month.column} / span 4` }"
                >
                    {{ month.label }}
                </div>
                <div
                    v-for="day in dayLabels"
                    :key="day.label"
                    class="recap-heatmap-day small text-secondary"
                    :style="{ gridRow: day.row, gridColumn: 1 }"
                >
                    {{ day.label }}
                </div>
                <div
                    v-for="cell in cells"
                    :key="cell.key"
                    class="recap-heatmap-cell"
                    :data-bs-toggle="cell.tooltip && 'tooltip'"
                    :title="cell.tooltip"
                    :style="{ backgroundColor: cellColor(cell.count), gridRow: cell.row, gridColumn: cell.column }"
                />
            </div>
        </div>
        <div class="d-flex align-items-center justify-content-end small text-secondary mt-2 gap-1">
            less
            <div v-for="level in [0, 1, 2, 3, 4]" :key="level" class="recap-heatmap-cell" :style="{ backgroundColor: levelColor(level) }" />
            more
        </div>
    </section>
</template>

<script>
import moment from 'moment';

const LEVEL_COLORS = [
    'rgba(255, 255, 255, 0.06)',
    'rgba(79, 193, 166, 0.3)',
    'rgba(79, 193, 166, 0.55)',
    'rgba(79, 193, 166, 0.8)',
    'rgba(79, 193, 166, 1)',
];

// grid row 1 holds month labels, grid column 1 holds day labels
const ROW_OFFSET = 2;
const COLUMN_OFFSET = 2;

export default {
    name: 'RecapHeatmap',
    props: {
        year: {
            type: Number,
            required: true,
        },
        heatmap: {
            type: Object,
            required: true,
        },
    },
    data () {
        return {
            dayLabels: [
                { label: 'Mon', row: ROW_OFFSET },
                { label: 'Wed', row: ROW_OFFSET + 2 },
                { label: 'Fri', row: ROW_OFFSET + 4 },
                { label: 'Sun', row: ROW_OFFSET + 6 },
            ],
        };
    },
    computed: {
        /** @returns {number} days between monday and jan 1 */
        offset () {
            return (moment.utc({ year: this.year, month: 0, day: 1 }).day() + 6) % 7;
        },
        /** @returns {number} */
        maxCount () {
            return Math.max(1, ...Object.values(this.heatmap));
        },
        /** @returns {Array} */
        cells () {
            const cells = [];
            const day = moment.utc({ year: this.year, month: 0, day: 1 });

            while (day.year() === this.year) {
                const index = day.dayOfYear() - 1 + this.offset;
                const key = day.format('YYYY-MM-DD');
                const count = this.heatmap[key] || 0;

                cells.push({
                    key,
                    count,
                    tooltip: count ? `${count} nomination${count === 1 ? '' : 's'} on ${day.format('ddd, MMMM D, YYYY')}` : null,
                    row: (index % 7) + ROW_OFFSET,
                    column: Math.floor(index / 7) + COLUMN_OFFSET,
                });

                day.add(1, 'day');
            }

            return cells;
        },
        /** @returns {Array} */
        monthLabels () {
            return moment.monthsShort().map((label, month) => {
                const index = moment.utc({ year: this.year, month, day: 1 }).dayOfYear() - 1 + this.offset;

                return { label, column: Math.floor(index / 7) + COLUMN_OFFSET };
            });
        },
    },
    methods: {
        levelColor (level) {
            return LEVEL_COLORS[level];
        },
        cellColor (count) {
            if (!count) return LEVEL_COLORS[0];

            return LEVEL_COLORS[Math.min(4, Math.ceil(count / this.maxCount * 4))];
        },
    },
};
</script>

<style scoped>
.recap-heatmap-scroll {
    overflow-x: auto;
    overflow-y: hidden;
}

.recap-heatmap {
    display: grid;
    grid-template-rows: auto;
    grid-template-columns: auto;
    grid-auto-rows: auto;
    grid-auto-columns: minmax(10px, 1fr);
    gap: 3px;
    min-width: max-content;
}

.recap-heatmap-month {
    line-height: 1;
    white-space: nowrap;
}

.recap-heatmap-day {
    font-size: 0.7rem;
    /* zero height so the text can't stretch rows taller than the cells */
    height: 0;
    line-height: 0;
    align-self: center;
    padding-right: 4px;
}

.recap-heatmap-cell {
    width: 12px;
    height: 12px;
    border-radius: 2px;
}

.recap-heatmap .recap-heatmap-cell {
    width: 100%;
    height: auto;
    aspect-ratio: 1;
}
</style>
