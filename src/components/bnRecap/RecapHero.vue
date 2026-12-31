<template>
    <section class="card recap-hero mb-3">
        <div class="recap-hero-cover" :style="{ backgroundImage: `url(${coverUrl})` }" />
        <div class="recap-hero-content card-body d-flex flex-column flex-sm-row align-items-center">
            <a :href="`https://osu.ppy.sh/users/${user.osuId}`" target="_blank" class="flex-shrink-0">
                <img :src="`https://a.ppy.sh/${user.osuId}`" class="recap-hero-avatar" :alt="user.username">
            </a>
            <div class="ms-sm-4 mt-3 mt-sm-0 text-center text-sm-start">
                <h1 class="mb-1">
                    {{ user.username }}
                </h1>
                <div v-if="stats" class="d-flex flex-wrap gap-2 align-items-center justify-content-center justify-content-sm-start">
                    <span v-if="stats.roles.bn" class="badge bg-bn recap-hero-badge">
                        BN<mode-display :modes="roleModes.bn" />
                    </span>
                    <span v-if="stats.roles.nat" class="badge bg-nat recap-hero-badge">
                        NAT<mode-display :modes="roleModes.nat" />
                    </span>
                    <span class="small">
                        active for {{ activeMonthsText }} in {{ year }}
                    </span>
                </div>
            </div>
        </div>
    </section>
</template>

<script>
import ModeDisplay from '../ModeDisplay.vue';

export default {
    name: 'RecapHero',
    components: {
        ModeDisplay,
    },
    props: {
        user: {
            type: Object,
            required: true,
        },
        year: {
            type: Number,
            required: true,
        },
        stats: {
            type: Object,
            default: null,
        },
    },
    computed: {
        /** @returns {string} */
        coverUrl () {
            return this.user.cover || `https://a.ppy.sh/${this.user.osuId}`;
        },
        /** Older recaps only have the combined modes */
        roleModes () {
            return this.stats.roleModes || { bn: this.stats.modes, nat: this.stats.modes };
        },
        /** @returns {string} */
        activeMonthsText () {
            const months = Math.round(this.stats.activeDays / 30.44);

            if (months >= 12) return 'the whole year';
            if (months < 1) return `${this.stats.activeDays} days`;

            return `${months} month${months === 1 ? '' : 's'}`;
        },
    },
};
</script>

<style scoped>
.recap-hero {
    position: relative;
    overflow: hidden;
    min-height: 200px;
}

.recap-hero-cover {
    position: absolute;
    inset: 0;
    background-size: cover;
    background-position: center;
    filter: brightness(0.4);
}

.recap-hero-content {
    position: relative;
    min-height: 200px;
}

.recap-hero-badge {
    display: inline-flex;
    align-items: center;
    gap: 0.35em;
}

.recap-hero-badge :deep(span) {
    display: inline-flex;
    gap: 0.25em;
}

.recap-hero-badge :deep(i) {
    margin-bottom: 0 !important;
}

.recap-hero-avatar {
    width: 120px;
    height: 120px;
    border-radius: 20%;
    box-shadow: 0 2px 12px rgba(0, 0, 0, 0.5);
}
</style>
