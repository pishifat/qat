<template>
    <div class="text-start">
        <div class="d-flex align-items-baseline justify-content-between">
            <h5>Generation queue</h5>
            <span v-if="lastUpdated" class="small text-secondary">
                updated {{ toRelativeDate(lastUpdated) }}
            </span>
        </div>

        <div v-if="!queue" class="small text-secondary">
            Loading...
        </div>

        <template v-else>
            <div class="small text-secondary mb-2">
                <template v-if="isActive">
                    {{ queue.processingCount }} generating, {{ queue.queuedCount }} waiting
                </template>
                <template v-else>
                    The queue is empty.
                </template>
            </div>

            <div v-if="queue.own.length" class="card card-body bg-blue-gray border-0 p-2 mb-3">
                <recap-queue-row
                    v-for="entry in queue.own"
                    :key="entry.id"
                    :entry="entry"
                >
                    <span v-if="entry.status === 'processing'" class="badge bg-success">
                        <span class="spinner-border spinner-border-sm me-1 recap-queue-spinner" />processing
                    </span>
                    <span v-else class="badge bg-secondary text-dark">#{{ entry.position }} in queue</span>
                </recap-queue-row>
                <div class="small text-secondary px-2 mt-1">
                    You're in the queue! You can leave this page, your recap will keep generating.
                </div>
            </div>

            <!-- NAT only -->
            <div v-if="queue.queued && isActive" class="d-flex flex-column gap-1 mb-3">
                <recap-queue-row
                    v-for="entry in queue.processing"
                    :key="entry.id"
                    :entry="entry"
                >
                    <span class="badge bg-success">
                        <span class="spinner-border spinner-border-sm me-1 recap-queue-spinner" />processing
                    </span>
                </recap-queue-row>
                <recap-queue-row
                    v-for="entry in queue.queued"
                    :key="entry.id"
                    :entry="entry"
                >
                    <span class="badge bg-secondary text-dark">#{{ entry.position }}</span>
                </recap-queue-row>
                <div v-if="queue.queuedCount > queue.queued.length" class="small text-secondary">
                    and {{ queue.queuedCount - queue.queued.length }} more...
                </div>
            </div>

            <template v-if="queue.recent && queue.recent.length">
                <h6 class="text-secondary">
                    Recently generated
                </h6>
                <div class="d-flex flex-column gap-1">
                    <recap-queue-row
                        v-for="entry in queue.recent"
                        :key="entry.id"
                        :entry="entry"
                    >
                        <span class="small text-secondary">{{ toRelativeDate(entry.completedAt) }}</span>
                    </recap-queue-row>
                </div>
            </template>
        </template>
    </div>
</template>

<script>
import { isBnRecapSeason } from '../../filters';
import RecapQueueRow from './RecapQueueRow.vue';

const ACTIVE_POLL_INTERVAL = 3000;
const IDLE_POLL_INTERVAL = 15000;

export default {
    name: 'RecapQueue',
    components: {
        RecapQueueRow,
    },
    emits: ['update'],
    data () {
        return {
            queue: null,
            lastUpdated: null,
            pollTimeout: null,
            loadId: 0,
        };
    },
    computed: {
        /** @returns {boolean} */
        isActive () {
            return Boolean(this.queue && (this.queue.processingCount || this.queue.queuedCount));
        },
    },
    created () {
        this.load();
        document.addEventListener('visibilitychange', this.onVisibilityChange);
    },
    unmounted () {
        this.loadId++;
        clearTimeout(this.pollTimeout);
        document.removeEventListener('visibilitychange', this.onVisibilityChange);
    },
    methods: {
        async load () {
            clearTimeout(this.pollTimeout);

            const loadId = ++this.loadId;
            const res = await this.$http.executeGet('/bnRecap/queue');

            // unmounted or replaced by a newer load
            if (loadId !== this.loadId) return;

            if (this.$http.isValid(res)) {
                this.queue = res;
                this.lastUpdated = new Date();
                this.$emit('update', res);
            }

            this.schedulePoll();
        },
        schedulePoll () {
            if (!isBnRecapSeason() || document.visibilityState !== 'visible') return;

            this.pollTimeout = setTimeout(this.load, this.isActive ? ACTIVE_POLL_INTERVAL : IDLE_POLL_INTERVAL);
        },
        onVisibilityChange () {
            if (document.visibilityState === 'visible') {
                this.load();
            } else {
                clearTimeout(this.pollTimeout);
            }
        },
    },
};
</script>

<style scoped>
.recap-queue-spinner {
    width: 0.6rem;
    height: 0.6rem;
    border-width: 0.12em;
}
</style>
