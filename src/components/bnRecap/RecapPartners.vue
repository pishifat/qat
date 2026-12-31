<template>
    <div class="card card-body h-100">
        <h5>Top nomination partners</h5>
        <div v-if="!partners.length" class="text-secondary small">
            No co-nominators found.
        </div>
        <div v-else class="d-flex flex-column gap-2">
            <a
                v-for="(partner, i) in partners"
                :key="partner.osuId"
                :href="`https://osu.ppy.sh/users/${partner.osuId}`"
                target="_blank"
                class="recap-partner d-flex align-items-center"
                :class="{ 'recap-partner-top': i === 0 }"
            >
                <span class="recap-partner-rank text-secondary small">
                    {{ i + 1 }}
                </span>
                <span class="recap-partner-avatar-wrapper">
                    <i v-if="i === 0" class="fas fa-crown recap-partner-crown" />
                    <img :src="`https://a.ppy.sh/${partner.osuId}`" class="recap-partner-avatar" :alt="partner.username">
                </span>
                <b class="ms-2 text-truncate">{{ partner.username || partner.osuId }}</b>
                <span class="ms-auto ps-2 small text-secondary text-nowrap">
                    {{ partner.count }} {{ partner.count === 1 ? 'set' : 'sets' }}
                </span>
            </a>
        </div>
    </div>
</template>

<script>
export default {
    name: 'RecapPartners',
    props: {
        partners: {
            type: Array,
            required: true,
        },
    },
};
</script>

<style scoped>
.recap-partner {
    color: inherit;
    text-decoration: none;
}

.recap-partner:hover b {
    text-decoration: underline;
}

.recap-partner-rank {
    width: 1.5rem;
    flex-shrink: 0;
}

.recap-partner-avatar-wrapper {
    position: relative;
    flex-shrink: 0;
}

.recap-partner-avatar {
    width: 32px;
    height: 32px;
    border-radius: 20%;
}

.recap-partner-top {
    margin-top: 0.75rem;
    font-size: 1.15rem;
}

.recap-partner-top .recap-partner-avatar {
    width: 48px;
    height: 48px;
}

.recap-partner-crown {
    position: absolute;
    top: -0.6rem;
    left: -0.6rem;
    transform: rotate(-35deg);
    color: #f1c40f;
    font-size: 1rem;
    filter: drop-shadow(0 1px 2px rgba(0, 0, 0, 0.6));
}
</style>
