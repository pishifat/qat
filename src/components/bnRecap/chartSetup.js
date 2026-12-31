import {
    Chart,
    ArcElement,
    BarElement,
    CategoryScale,
    Filler,
    Legend,
    LinearScale,
    LineElement,
    PointElement,
    Tooltip,
} from 'chart.js';

Chart.register(ArcElement, BarElement, CategoryScale, Filler, Legend, LinearScale, LineElement, PointElement, Tooltip);

Chart.defaults.color = '#ced4da';
Chart.defaults.borderColor = 'rgba(255, 255, 255, 0.08)';
Chart.defaults.font.family = '\'Baloo 2\', sans-serif';
Chart.defaults.maintainAspectRatio = false;

export const palette = [
    '#4fc1a6',
    '#6d44af',
    '#3688bf',
    '#f39c12',
    '#e83e8c',
    '#6ebf65',
    '#bc584d',
    '#ca75df',
    '#20c997',
    '#999999',
];

export const accent = palette[0];

export const monthLabels = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// same difficulty colour spectrum as osu-web
const SR_STOPS = [0.1, 1.25, 2, 2.5, 3.3, 4.2, 4.9, 5.8, 6.7, 7.7, 9];
const SR_COLORS = ['#4290fb', '#4fc0ff', '#4fffd5', '#7cff4f', '#f6f05c', '#ff8068', '#ff4e6f', '#c645b8', '#6563de', '#18158e', '#000000'].map(hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)));
const SR_GAMMA = 2.2;

export function starRatingColor (sr) {
    if (sr < SR_STOPS[0]) return '#aaaaaa';
    if (sr >= SR_STOPS[SR_STOPS.length - 1]) return '#000000';

    const i = SR_STOPS.findIndex(stop => sr < stop) - 1;
    const t = (sr - SR_STOPS[i]) / (SR_STOPS[i + 1] - SR_STOPS[i]);
    const [r, g, b] = SR_COLORS[i].map((from, channel) => {
        const a = Math.pow(from, SR_GAMMA);
        const z = Math.pow(SR_COLORS[i + 1][channel], SR_GAMMA);

        return Math.round(Math.pow(a + t * (z - a), 1 / SR_GAMMA));
    });

    return `rgb(${r}, ${g}, ${b})`;
}

export function formatDuration (seconds) {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);

    if (hours) return `${hours}h ${minutes}m`;

    return `${minutes}m ${Math.round(seconds % 60)}s`;
}
