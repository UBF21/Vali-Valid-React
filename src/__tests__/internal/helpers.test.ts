import { describe, it, expect } from 'vitest';
import { decrementInFlight, incrementInFlight, isStaleEpoch } from '../../internal/helpers';

describe('incrementInFlight/decrementInFlight', () => {
    it('increments from 0 to 1 and back to 0 removes the entry', () => {
        const map = new Map<string, number>();
        incrementInFlight(map, 'email');
        expect(map.get('email')).toBe(1);
        decrementInFlight(map, 'email');
        expect(map.has('email')).toBe(false);
    });

    it('two overlapping in-flight calls on the same key: decrementing once leaves the entry at 1, not removed', () => {
        const map = new Map<string, number>();
        incrementInFlight(map, 'email');
        incrementInFlight(map, 'email');
        decrementInFlight(map, 'email');
        expect(map.get('email')).toBe(1);
        decrementInFlight(map, 'email');
        expect(map.has('email')).toBe(false);
    });
});

describe('isStaleEpoch', () => {
    it('is stale when the global epoch moved on', () => {
        const epochRef = { current: 2 };
        const fieldEpochRef = new Map<string, number>();
        expect(isStaleEpoch(epochRef, fieldEpochRef, { field: 'email', epoch: 1, fieldEpoch: 0 })).toBe(true);
    });

    it('is stale when the per-field epoch moved on', () => {
        const epochRef = { current: 1 };
        const fieldEpochRef = new Map([['email', 1]]);
        expect(isStaleEpoch(epochRef, fieldEpochRef, { field: 'email', epoch: 1, fieldEpoch: 0 })).toBe(true);
    });

    it('is NOT stale when both epochs still match', () => {
        const epochRef = { current: 1 };
        const fieldEpochRef = new Map([['email', 0]]);
        expect(isStaleEpoch(epochRef, fieldEpochRef, { field: 'email', epoch: 1, fieldEpoch: 0 })).toBe(false);
    });
});
