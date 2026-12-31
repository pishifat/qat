<template>
    <div>
        <announcements />
        <template v-if="loggedInUser && loggedInUser.isNatLeader"> <!-- TEMP: bn recap -->
        <router-link v-if="loggedInUser" to="/bnrecap" class="card card-body recap-banner mb-2 d-flex flex-row align-items-center text-decoration-none">
            <i class="fas fa-chart-line recap-banner-icon me-3 me-sm-4" />
            <div class="flex-grow-1">
                <h4 class="mb-1">
                    BN Recap {{ recapYear }}
                </h4>
                <div class="small">
                    Look back at a year of nominations: your top mappers, nomination partners, busiest days, and more.
                </div>
            </div>
            <i class="fas fa-angle-right fa-lg ms-3" />
        </router-link>
        </template> <!-- TEMP: bn recap -->
        <section class="card card-body">
            <h4 class="mx-auto mb-3">
                Current Beatmap Nominators
            </h4>
            <transition-group
                appear
                name="route-transition"
                mode="out-in"
                tag="div"
                class="row align-items-start gx-0"
            >
                <div v-for="usersByMode in sorted" :key="usersByMode._id" class="col-6 col-md-3">
                    <table class="table table-sm table-dark table-hover">
                        <thead>
                            <td v-if="usersByMode._id != 'none'">
                                {{ formatMode(usersByMode._id) }}
                            </td>
                            <td v-else>
                                Structural NAT (see <a href="https://osu.ppy.sh/wiki/People/Nomination_Assessment_Team#structural">wiki</a>)
                            </td>
                        </thead>
                        <tbody>
                            <tr v-for="user in usersByMode.users" :key="user.id">
                                <user-card :user="user" />
                            </tr>
                        </tbody>
                    </table>
                </div>
            </transition-group>
        </section>

        <a
            id="mgsite"
            class="btn btn-sm btn-primary"
            href="https://mappersguild.com/"
            target="_blank"
            style="
                position: fixed;
                z-index: 1060;
                bottom: 20px;
                right: 20px;"
        >
            visit Mappers' Guild
        </a>

        <user-info />

        <toast-messages />
    </div>
</template>

<script>
import { mapState } from 'vuex';
import enums from 'shared/enums';
import evaluations from '../mixins/evaluations';
import usersHomeModule from '../store/usersHome';
import ToastMessages from '../components/ToastMessages.vue';
import Announcements from '../components/home/Announcements.vue';
import UserCard from '../components/home/UserCard.vue';
import UserInfo from '../components/home/UserInfo.vue';

export default {
    name: 'Index',
    components: {
        ToastMessages,
        Announcements,
        UserCard,
        UserInfo,
    },
    mixins: [ evaluations ],
    data () {
        return {
            recapYear: enums.BnRecap.MAX_YEAR,
        };
    },
    computed: {
        ...mapState([
            'allUsersByMode',
            'loggedInUser',
        ]),
        ...mapState('usersHome', [
            'users',
        ]),
        sorted () {
            const sortOrder = ['osu', 'taiko', 'catch', 'mania', 'none'];
            const sorted = [...this.allUsersByMode];

            return sorted.sort(function(a, b) {
                return sortOrder.indexOf(a._id) - sortOrder.indexOf(b._id);
            });
        },
    },
    beforeCreate () {
        if (!this.$store.hasModule('usersHome')) {
            this.$store.registerModule('usersHome', usersHomeModule);
        }
    },
    async created () {
        if (this.allUsersByMode.length) return;

        const data = await this.$http.executeGet('/relevantInfo');

        if (!data.error) {
            // set home users
            this.$store.commit('setHomeData', data.allUsersByMode);

            // set actual users for modal state purposes
            const users = data.allUsersByMode.reduce((acc, curr) => {
                return [...acc, ...curr.users];
            }, []);

            this.$store.commit('usersHome/setUsers', users);

            // set selected user if query param is present
            const id = this.$route.query.id;

            if (id) {
                let i = this.users.findIndex(u => u.id == id);

                if (i >= 0) {
                    this.$store.commit('usersHome/setSelectedUserId', id);
                    $('#userInfo').modal('show');
                }
            }
        }
    },
};
</script>

<style scoped>
.recap-banner {
    color: inherit;
    background-color: #225d5a;
    transition: background-color 120ms linear;
}

.recap-banner:hover {
    color: inherit;
    background-color: #296e6b;
}

.recap-banner-icon {
    font-size: 2.5rem;
    color: #27b6b3;
}
</style>
