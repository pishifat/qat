<template>
    <router-link
        :to="`/bnrecap/${entry.year}/${entry.user.osuId}`"
        class="recap-queue-row bg-blue-gray d-flex align-items-center"
    >
        <img :src="`https://a.ppy.sh/${entry.user.osuId}`" class="recap-queue-avatar me-2" :alt="entry.user.username">
        <b class="text-truncate">{{ entry.user.username }}</b>
        <span class="ms-2 small text-secondary">{{ entry.year }}</span>
        <span class="ms-auto ps-2 text-nowrap">
            <slot />
        </span>
    </router-link>
</template>

<script>
export default {
    name: 'RecapQueueRow',
    props: {
        entry: {
            type: Object,
            required: true,
        },
    },
};
</script>

<style scoped>
.recap-queue-row {
    color: inherit;
    text-decoration: none;
    padding: 0.25rem 0.5rem;
    border-radius: 6px;
}

.recap-queue-row:hover b {
    text-decoration: underline;
}

.recap-queue-avatar {
    width: 28px;
    height: 28px;
    border-radius: 20%;
}
</style>
