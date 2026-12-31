<template>
    <div class="card card-body h-100">
        <h5>Mappers nominated</h5>
        <data-table :headers="['', 'mapper', 'nominations']" class="mb-0">
            <tr v-for="(mapper, i) in visibleMappers" :key="mapper.osuId || mapper.username">
                <td class="text-secondary">
                    {{ i + 1 }}
                </td>
                <td>
                    <a v-if="mapper.osuId" :href="`https://osu.ppy.sh/users/${mapper.osuId}`" target="_blank">
                        <img
                            :src="`https://a.ppy.sh/${mapper.osuId}`"
                            class="recap-mapper-avatar me-2"
                            :alt="mapper.username"
                            loading="lazy"
                        >{{ mapper.username }}
                    </a>
                    <span v-else>{{ mapper.username }}</span>
                </td>
                <td>
                    {{ mapper.count }}
                </td>
            </tr>
        </data-table>
        <button
            v-if="mappers.length > collapsedCount"
            class="btn btn-sm btn-link mt-1"
            @click="expanded = !expanded"
        >
            {{ expanded ? 'Show less' : `Show all ${mappers.length}` }}
        </button>
    </div>
</template>

<script>
import DataTable from '../DataTable.vue';

export default {
    name: 'RecapMapperTable',
    components: {
        DataTable,
    },
    props: {
        mappers: {
            type: Array,
            required: true,
        },
    },
    data () {
        return {
            expanded: false,
            collapsedCount: 15,
        };
    },
    computed: {
        /** @returns {Array} */
        visibleMappers () {
            return this.expanded ? this.mappers : this.mappers.slice(0, this.collapsedCount);
        },
    },
};
</script>

<style scoped>
.recap-mapper-avatar {
    width: 24px;
    height: 24px;
    border-radius: 20%;
}
</style>
