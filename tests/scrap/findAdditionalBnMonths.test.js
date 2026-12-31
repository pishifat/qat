'use strict';

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const moment = require('moment');
const Aiess = require('../../models/aiess');
const { findAdditionalBnMonths, checkTenureOverlap, getModesFromHistory } = require('../../helpers/scrap');

function monthsAgo(months) {
    return moment().subtract(months, 'months').toDate();
}

function historyEntry(date, group, kind, mode = 'osu') {
    return { date, group, kind, mode };
}

describe('checkTenureOverlap exclusiveEnd', () => {
    it('does not treat leaving BN at NAT join as overlap', () => {
        const leftAt = new Date('2024-06-01T12:00:00Z');
        const bnHistory = [
            historyEntry(new Date('2023-01-01T12:00:00Z'), 'bn', 'joined'),
            historyEntry(leftAt, 'bn', 'left'),
        ];

        assert.equal(checkTenureOverlap(bnHistory, leftAt, new Date('2024-06-30T12:00:00Z'), true), false);
        assert.equal(checkTenureOverlap(bnHistory, leftAt, new Date('2024-06-30T12:00:00Z'), false), true);
    });

    it('treats still-active BN tenure as overlap', () => {
        const bnHistory = [
            historyEntry(new Date('2023-01-01T12:00:00Z'), 'bn', 'joined'),
        ];
        const monthStart = new Date('2024-06-01T12:00:00Z');
        const monthEnd = new Date('2024-06-30T12:00:00Z');

        assert.equal(checkTenureOverlap(bnHistory, monthStart, monthEnd, true), true);
    });
});

describe('getModesFromHistory', () => {
    const start = new Date('2025-01-01T00:00:00Z');
    const end = new Date('2026-01-01T00:00:00Z');
    const joinedOsu = historyEntry(new Date('2020-01-01T00:00:00Z'), 'bn', 'joined', 'osu');
    const joinedTaiko = historyEntry(new Date('2022-01-01T00:00:00Z'), 'bn', 'joined', 'taiko');

    it('includes every mode held at the same time', () => {
        assert.deepEqual(getModesFromHistory([joinedOsu, joinedTaiko], start, end), ['osu', 'taiko']);
    });

    it('excludes a mode left before the range while another is still held', () => {
        const leftOsu = historyEntry(new Date('2023-01-01T00:00:00Z'), 'bn', 'left', 'osu');

        assert.deepEqual(getModesFromHistory([joinedOsu, joinedTaiko, leftOsu], start, end), ['taiko']);
    });
});

describe('findAdditionalBnMonths', () => {
    let originalDistinct;

    before(() => {
        originalDistinct = Aiess.distinct;
        Aiess.distinct = async () => [1, 2, 3];
    });

    after(() => {
        Aiess.distinct = originalDistinct;
    });

    it('does not count NAT months that overlap BN tenure', async () => {
        const user = {
            osuId: 1,
            natDuration: 90,
            history: [
                historyEntry(monthsAgo(6), 'bn', 'joined'),
                historyEntry(monthsAgo(3), 'nat', 'joined'),
            ],
        };

        assert.equal(await findAdditionalBnMonths(user), 0);
    });

    it('still counts NAT-only months after leaving BN', async () => {
        const transfer = monthsAgo(3);
        const user = {
            osuId: 1,
            natDuration: 90,
            history: [
                historyEntry(monthsAgo(6), 'bn', 'joined'),
                historyEntry(transfer, 'bn', 'left'),
                historyEntry(transfer, 'nat', 'joined'),
            ],
        };

        const months = await findAdditionalBnMonths(user);
        assert.ok(months >= 3, `expected at least 3 NAT-only months, got ${months}`);
    });

    it('does not count NAT months while BN in another mode', async () => {
        const user = {
            osuId: 1,
            natDuration: 90,
            history: [
                historyEntry(monthsAgo(6), 'bn', 'joined', 'taiko'),
                historyEntry(monthsAgo(3), 'nat', 'joined', 'osu'),
            ],
        };

        assert.equal(await findAdditionalBnMonths(user), 0);
    });

    it('counts NAT months from before overlapping BN tenure', async () => {
        const user = {
            osuId: 1,
            natDuration: 180,
            history: [
                historyEntry(monthsAgo(6), 'nat', 'joined'),
                historyEntry(monthsAgo(2), 'bn', 'joined'),
            ],
        };

        const months = await findAdditionalBnMonths(user);
        assert.ok(months >= 3 && months <= 5, `expected ~4 NAT-only months, got ${months}`);
    });
});
