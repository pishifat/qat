<template>
    <div class="eval-period-markers" :class="{ 'at-bottom': atBottom }">
        <a
            v-for="evaluation in evaluations"
            :key="evaluation.id"
            :href="link(evaluation)"
            target="_blank"
            class="eval-period-marker"
            data-bs-toggle="tooltip"
            data-bs-placement="right"
            :title="label(evaluation)"
            :aria-label="label(evaluation)"
        >
            <i class="fas fa-clipboard-check" />
        </a>
    </div>
</template>

<script>
import { mapState } from 'vuex';

export default {
    name: 'EvalPeriodMarkers',
    props: {
        evaluations: {
            type: Array,
            required: true,
        },
        mongoId: {
            type: String,
            required: true,
        },
        showMode: {
            type: Boolean,
            default: false,
        },
        atBottom: {
            type: Boolean,
            default: false,
        },
    },
    data() {
        return {
            kinds: {
                application: 'application',
                bnEval: 'BN eval',
                natEval: 'NAT eval',
                resignation: 'resignation',
            },
        };
    },
    computed: {
        ...mapState(['loggedInUser']),
    },
    methods: {
        label(evaluation) {
            const label = `${this.kinds[evaluation.kind]} archived ${this.toMonthDayYear(evaluation.archivedAt)}`;

            if (this.showMode) return `${this.formatMode(evaluation.mode)} ${label}`;

            return label.charAt(0).toUpperCase() + label.slice(1);
        },
        link(evaluation) {
            if (this.loggedInUser?.isNat) return `/evalarchive?id=${evaluation.id}`;
            if (this.loggedInUser?.id == this.mongoId) return `/yourevals?id=${evaluation.id}`;

            return `/message?eval=${evaluation.id}`;
        },
    },
};
</script>

<style>
/* lets markers sit in the modal's empty side padding (2.5rem) without being clipped by the collapse */
.eval-period-wrapper {
    margin-left: -2.5rem;
    padding-left: 2.5rem;
}

/* one or two markers fit in that padding, so the table only shrinks from three on */
.eval-period-gutter {
    --eval-period-gutter: max(0rem, (var(--eval-period-markers) - 2) * 0.75rem);
    margin-left: var(--eval-period-gutter);
    width: calc(100% - var(--eval-period-gutter));
}

/* the line and its connector are drawn from the same cell edge, as borders get rounded differently and end up 1px off */
.eval-period-start > td,
.eval-period-end > td {
    position: relative;
}

.eval-period-start > td::before,
.eval-period-end > td::after {
    content: '';
    position: absolute;
    top: -1px;
    left: 0;
    right: 0;
    height: 2px;
    background: var(--bs-link-color);
    pointer-events: none;
}

.eval-period-end > td::after {
    top: calc(100% - 1px);
}

.eval-period-start > td:first-child::before,
.eval-period-end > td:first-child::after {
    left: -0.25rem;
}

.eval-period-markers {
    position: absolute;
    top: -0.75rem;
    right: calc(100% + 0.25rem);
    z-index: 2;
    display: flex;
}

.eval-period-markers.at-bottom {
    top: calc(100% - 0.75rem);
}

/* markers that share a line overlap, and the hovered one comes to the front */
.eval-period-marker + .eval-period-marker {
    margin-left: -0.75rem;
}

.eval-period-marker {
    position: relative;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 1.5rem;
    height: 1.5rem;
    border: 2px solid var(--bs-link-color);
    border-radius: 50%;
    background: hsl(170, 20%, 15%);
    font-size: 0.75rem;
    line-height: 1;
}

.eval-period-marker:hover,
.eval-period-marker:focus-visible {
    background: var(--bs-link-color);
    color: hsl(170, 20%, 15%);
    text-decoration: none;
    z-index: 1;
}
</style>
