<template>
    <div>
        <div class="d-flex flex-wrap align-items-center gap-2 my-2">
            <select v-model="year" class="form-select w-auto" :disabled="loading">
                <option v-for="y in years" :key="y" :value="y">
                    {{ y }}
                </option>
            </select>
            <button class="btn btn-sm btn-primary" :disabled="loading" @click="load()">
                {{ loading ? 'Loading...' : 'Load stats' }}
            </button>
        </div>

        <template v-if="stats">
            <table class="table table-sm table-dark table-hover">
                <thead>
                    <tr>
                        <th scope="col" />
                        <th v-for="col in columns" :key="col.key" scope="col" class="text-center">
                            {{ col.label }}
                        </th>
                    </tr>
                </thead>
                <tbody>
                    <tr v-for="row in rows" :key="row.key">
                        <td>
                            {{ row.label }}
                        </td>
                        <td v-for="col in columns" :key="col.key" class="text-center" :class="col.key === 'total' ? 'fw-bold' : ''">
                            <a
                                v-if="stats[col.key][row.key].length"
                                href="#"
                                @click.prevent="toggleSelected(col.key, row.key)"
                            >
                                {{ stats[col.key][row.key].length }}
                            </a>
                            <span v-else class="text-secondary">0</span>
                        </td>
                    </tr>
                </tbody>
            </table>

            <div v-if="selectedList">
                <h6>
                    {{ selectedLabel }}
                    <a href="#" class="small ms-1" @click.prevent="selected = null">(hide)</a>
                </h6>
                <ul class="small">
                    <li v-for="(entry, i) in selectedList" :key="i">
                        {{ toStandardDate(entry.date) }}:
                        <user-link :osu-id="entry.osuId" :username="entry.username" />
                        <span v-if="entry.mode" class="text-secondary">({{ formatMode(entry.mode) }})</span>
                    </li>
                </ul>
            </div>

            <p class="small text-secondary mb-0">
                Click on a number to see the list of users.
                <br>
                Mentorship and app additions only include new BNs (new = mentorship + normal). Mentorship additions are passed applications whose feedback mentions "BN Mentorship".
            </p>
        </template>
    </div>
</template>

<script>
import UserLink from '../UserLink.vue';

export default {
    name: 'BnYearStats',
    components: {
        UserLink,
    },
    data() {
        const currentYear = new Date().getFullYear();
        const years = [];

        for (let y = currentYear; y >= 2018; y--) years.push(y);

        return {
            year: currentYear,
            years,
            stats: null,
            loadedYear: null,
            loading: false,
            selected: null,
            columns: [
                { key: 'total', label: 'Total' },
                { key: 'osu', label: 'osu!' },
                { key: 'taiko', label: 'osu!taiko' },
                { key: 'catch', label: 'osu!catch' },
                { key: 'mania', label: 'osu!mania' },
            ],
            rows: [
                { key: 'added', label: 'Joined BN' },
                { key: 'removed', label: 'Left BN' },
                { key: 'new', label: 'Joined BN (first time)' },
                { key: 'mentorship', label: 'Joined via BN Mentorship' },
                { key: 'normal', label: 'Joined via application' },
                { key: 'toNat', label: 'Joined NAT' },
                { key: 'fromNat', label: 'Left NAT' },
            ],
        };
    },
    computed: {
        selectedList() {
            if (!this.selected || !this.stats) return null;

            return this.stats[this.selected.mode][this.selected.category];
        },
        selectedLabel() {
            if (!this.selected) return '';

            const row = this.rows.find(r => r.key === this.selected.category);
            const col = this.columns.find(c => c.key === this.selected.mode);

            return `${row.label}, ${col.label} (${this.loadedYear})`;
        },
    },
    watch: {
        year() {
            if (this.stats) this.load();
        },
    },
    methods: {
        toggleSelected(mode, category) {
            if (this.selected && this.selected.mode === mode && this.selected.category === category) {
                this.selected = null;
            } else {
                this.selected = { mode, category };
            }
        },
        async load() {
            this.loading = true;

            const data = await this.$http.executeGet('/users/findBnYearStats?year=' + this.year);

            if (this.$http.isValid(data)) {
                this.stats = data.stats;
                this.loadedYear = data.year;
                this.selected = null;
            }

            this.loading = false;
        },
    },
};
</script>
