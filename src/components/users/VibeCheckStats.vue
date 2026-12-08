<template>
    <div>
        <div class="d-flex flex-wrap align-items-center gap-2 my-2">
            <button v-if="!users" class="btn btn-sm btn-primary" @click="findVibeCheckStats($event)">
                Load vibes
            </button>
            <button v-else class="btn btn-sm btn-secondary" @click="natFilter = !natFilter">
                {{ natFilter ? 'Show all' : 'Show NAT only' }}
            </button>
        </div>

        <table v-if="users" class="table table-sm table-dark table-hover">
            <thead>
                <tr>
                    <th
                        v-for="col in columns"
                        :key="col.key"
                        scope="col"
                        :class="col.key === 'username' ? '' : 'text-center'"
                        style="cursor: pointer;"
                        @click="updateSort(col.key)"
                    >
                        {{ col.label }}
                        <i v-if="sortBy === col.key" :class="sortDesc ? 'fas fa-angle-down' : 'fas fa-angle-up'" />
                    </th>
                </tr>
            </thead>
            <tbody>
                <tr v-for="user in sortedUsers" :key="user.osuId">
                    <td>
                        <user-link
                            :osu-id="user.osuId"
                            :username="user.username"
                        />
                    </td>
                    <td class="text-center fw-bold" :class="accuracyClass(user)">
                        {{ user.total ? user.accuracy + '%' : 'n/a' }}
                    </td>
                    <td class="text-center">
                        {{ user.total }}
                    </td>
                    <td class="text-center text-success">
                        {{ user.correct }}
                    </td>
                    <td class="text-center text-danger">
                        {{ user.incorrect }}
                    </td>
                    <td class="text-center text-info">
                        {{ user.positiveVibes }}
                    </td>
                    <td class="text-center text-warning">
                        {{ user.negativeVibes }}
                    </td>
                </tr>
                <tr v-if="!sortedUsers.length">
                    <td :colspan="columns.length" class="text-center text-secondary">
                        No vibe checks found
                    </td>
                </tr>
            </tbody>
        </table>
    </div>
</template>

<script>
import UserLink from '../UserLink.vue';

export default {
    name: 'VibeCheckStats',
    components: {
        UserLink,
    },
    data() {
        return {
            users: null,
            natFilter: true,
            sortBy: 'accuracy',
            sortDesc: true,
            columns: [
                { key: 'username', label: 'User' },
                { key: 'accuracy', label: 'Accuracy' },
                { key: 'total', label: 'Vibes' },
                { key: 'correct', label: 'Accurate' },
                { key: 'incorrect', label: 'Inaccurate' },
                { key: 'positiveVibes', label: 'Positive' },
                { key: 'negativeVibes', label: 'Negative' },
            ],
        };
    },
    computed: {
        filteredUsers() {
            if (!this.users) return [];
            if (!this.natFilter) return this.users;

            return this.users.filter((u) => u.isNat);
        },
        sortedUsers() {
            const dir = this.sortDesc ? -1 : 1;

            return [...this.filteredUsers].sort((a, b) => {
                if (this.sortBy === 'username') {
                    return a.username.localeCompare(b.username) * dir;
                }

                const diff = (a[this.sortBy] - b[this.sortBy]) * dir;

                // break ties by sample size so larger samples come first
                return diff || b.total - a.total;
            });
        },
    },
    methods: {
        updateSort(key) {
            if (this.sortBy === key) {
                this.sortDesc = !this.sortDesc;
            } else {
                this.sortBy = key;
                this.sortDesc = key !== 'username';
            }
        },
        accuracyClass(user) {
            if (!user.total) return 'text-secondary';
            if (user.accuracy >= 66) return 'text-success';
            if (user.accuracy >= 33) return 'text-warning';

            return 'text-danger';
        },
        async findVibeCheckStats(e) {
            const users = await this.$http.executeGet('/users/findVibeCheckStats', e);

            if (this.$http.isValid(users)) {
                this.users = users.map(u => {
                    const total = u.correct + u.incorrect;

                    return {
                        ...u,
                        total,
                        accuracy: total ? u.accuracy : 0,
                    };
                });
            }
        },
    },
};
</script>
