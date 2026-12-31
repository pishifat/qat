<template>
    <span>
        <button
            v-if="canGenerate"
            class="btn btn-primary"
            :class="{ 'btn-sm': small }"
            @click="$emit('generate', $event)"
        >
            {{ label }}
        </button>
        <a v-else-if="!loggedInUser" href="/api/login" class="btn btn-primary" :class="{ 'btn-sm': small }">
            Log in to generate
        </a>
    </span>
</template>

<script>
import { mapState } from 'vuex';

export default {
    name: 'GenerateButton',
    props: {
        canGenerate: Boolean,
        label: {
            type: String,
            default: 'Generate recap',
        },
        small: Boolean,
    },
    emits: ['generate'],
    computed: mapState([
        'loggedInUser',
    ]),
};
</script>
