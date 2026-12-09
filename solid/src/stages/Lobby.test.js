import {describe, expect, it} from 'vitest';
import {partnerPickAllowed, teamsFromPartners} from './Lobby.jsx';

const players = ['a', 'b', 'c', 'd'].map(id => ({id}));

describe('Lobby helpers', () => {
    it('lets players pick partners only for even tables of 4 or more', () => {
        expect([2, 3, 4, 5, 6].map(partnerPickAllowed)).toEqual([false, false, true, false, true]);
    });

    it('forms teams only from mutual partner requests', () => {
        expect(teamsFromPartners({a: 'c', c: 'a', b: 'd'}, players)).toEqual({a: 'A', c: 'A'});
        expect(teamsFromPartners({a: 'c', c: 'a', b: 'd', d: 'b'}, players)).toEqual({a: 'A', c: 'A', b: 'B', d: 'B'});
        expect(teamsFromPartners({}, players)).toEqual({});
    });
});
