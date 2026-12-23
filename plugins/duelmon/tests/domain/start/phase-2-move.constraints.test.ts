import { Phase2MoveConstraints } from '@pocket-forge/duelmon/domain';
import { describe, expect, it } from 'bun:test';

import { MoveBuilder } from '../../support/builders/catalog.builders';

describe('Phase2MoveConstraints', () => {
	it('supports damaging moves that always hit with no effects', () => {
		expect(Phase2MoveConstraints.unsupportedReason(MoveBuilder.move())).toBeUndefined();
		expect(Phase2MoveConstraints.unsupportedReason(MoveBuilder.catalogMove('tackle'))).toBeUndefined();
		expect(Phase2MoveConstraints.unsupportedReason(MoveBuilder.catalogMove('ember-burst'))).toBeUndefined();
	});

	it('rejects Status moves', () => {
		expect(Phase2MoveConstraints.unsupportedReason(MoveBuilder.move({ category: 'Status', power: 0 }))).toContain(
			'Status move'
		);
		expect(Phase2MoveConstraints.unsupportedReason(MoveBuilder.catalogMove('oath'))).toContain('Status move');
	});

	it('supports Status moves whose only effect is a stat-stage change', () => {
		for (const moveId of ['growl', 'swords-dance', 'agility', 'sand-attack', 'screech', 'double-team'] as const) {
			expect(Phase2MoveConstraints.unsupportedReason(MoveBuilder.catalogMove(moveId))).toBeUndefined();
		}

		expect(
			Phase2MoveConstraints.unsupportedReason(
				MoveBuilder.move({ boosts: [{ stages: 1, stat: 'atk' }], category: 'Status', power: 0 })
			)
		).toBeUndefined();
	});

	it('rejects a Status Move that also applies a status or a secondary effect', () => {
		expect(
			Phase2MoveConstraints.unsupportedReason(
				MoveBuilder.move({
					boosts: [{ stages: 1, stat: 'atk' }],
					category: 'Status',
					power: 0,
					status: 'brn',
				})
			)
		).toContain('Status move');
		expect(
			Phase2MoveConstraints.unsupportedReason(
				MoveBuilder.move({
					boosts: [{ stages: 1, stat: 'atk' }],
					category: 'Status',
					power: 0,
					secondary: { chance: 10, status: 'brn' },
				})
			)
		).toContain('Status move');
	});

	it('rejects moves without base power', () => {
		expect(Phase2MoveConstraints.unsupportedReason(MoveBuilder.move({ power: 0 }))).toContain('base power');
	});

	it('supports moves that can miss from the content set', () => {
		expect(
			Phase2MoveConstraints.unsupportedReason(MoveBuilder.move({ accuracy: 90, alwaysHits: false }))
		).toBeUndefined();
		expect(Phase2MoveConstraints.unsupportedReason(MoveBuilder.catalogMove('ember-spark'))).toBeUndefined();
	});

	it('rejects a move that can miss outside the content set', () => {
		expect(Phase2MoveConstraints.unsupportedReason(MoveBuilder.catalogMove('gamble'))).toContain('content set');
	});

	it('supports positive priority moves in the content set', () => {
		expect(Phase2MoveConstraints.unsupportedReason(MoveBuilder.move({ priority: 1 }))).toBeUndefined();
		expect(Phase2MoveConstraints.unsupportedReason(MoveBuilder.catalogMove('quick-jab'))).toBeUndefined();
	});

	it('rejects primary and volatile status effects', () => {
		expect(Phase2MoveConstraints.unsupportedReason(MoveBuilder.move({ status: 'brn' }))).toContain(
			'primary status'
		);
		expect(Phase2MoveConstraints.unsupportedReason(MoveBuilder.move({ volatileStatus: 'confusion' }))).toContain(
			'volatile status'
		);
	});

	it('rejects secondary effects', () => {
		expect(
			Phase2MoveConstraints.unsupportedReason(MoveBuilder.move({ secondary: { chance: 10, status: 'brn' } }))
		).toContain('secondary effect');
		expect(Phase2MoveConstraints.unsupportedReason(MoveBuilder.catalogMove('flare'))).toContain('secondary effect');
	});

	it('rejects stat-stage changes', () => {
		expect(
			Phase2MoveConstraints.unsupportedReason(MoveBuilder.move({ boosts: [{ stages: 1, stat: 'atk' }] }))
		).toContain('stat stages');
	});

	it('rejects drain and recoil', () => {
		expect(Phase2MoveConstraints.unsupportedReason(MoveBuilder.move({ drain: [1, 2] }))).toContain('drains');
		expect(Phase2MoveConstraints.unsupportedReason(MoveBuilder.move({ recoil: [33, 100] }))).toContain('recoils');
	});

	it('rejects multi-hit moves and high critical-hit ratios', () => {
		expect(Phase2MoveConstraints.unsupportedReason(MoveBuilder.move({ multihit: [2, 5] }))).toContain(
			'multiple times'
		);
		expect(Phase2MoveConstraints.unsupportedReason(MoveBuilder.move({ critRatio: 2 }))).toContain('critical-hit');
		expect(Phase2MoveConstraints.unsupportedReason(MoveBuilder.move({ critRatio: 1 }))).toBeUndefined();
	});

	it('rejects moves with turn or self-KO flags', () => {
		for (const flag of ['charge', 'mustrecharge', 'noreturn', 'recharge'] as const) {
			expect(
				Phase2MoveConstraints.unsupportedReason(MoveBuilder.move({ flags: [{ name: flag, value: 1 }] }))
			).toContain(flag);
		}
	});

	it('rejects moves outside the Phase 2 content set even when their shape is supported', () => {
		for (const moveId of [
			'dragonrage',
			'nightshade',
			'petaldance',
			'psywave',
			'rage',
			'seismictoss',
			'thrash',
		] as const) {
			expect(Phase2MoveConstraints.unsupportedReason(MoveBuilder.catalogMove(moveId))).toBeDefined();
		}
	});

	it('rejects moves that do not target a single opponent', () => {
		expect(Phase2MoveConstraints.unsupportedReason(MoveBuilder.move({ target: 'self' }))).toContain(
			'targets "self"'
		);
		expect(Phase2MoveConstraints.unsupportedReason(MoveBuilder.catalogMove('self-bash'))).toContain(
			'targets "self"'
		);
	});

	it('allows moves with benign flags', () => {
		expect(
			Phase2MoveConstraints.unsupportedReason(
				MoveBuilder.move({
					flags: [
						{ name: 'contact', value: 1 },
						{ name: 'protect', value: 1 },
					],
				})
			)
		).toBeUndefined();
	});
});
