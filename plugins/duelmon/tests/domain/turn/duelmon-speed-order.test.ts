import { Combat as CombatEntity, Combatant as CombatantEntity } from '@pocket-forge/combat/domain';
import { DuelmonCombatant as DuelmonCombatantEntity, DuelmonSpeedOrder } from '@pocket-forge/duelmon/domain';
import { describe, expect, it } from 'bun:test';

import DuelmonCombatBuilder from '../../support/builders/duelmon-combat.builders';
import { SpeedOrderBuilder } from '../../support/builders/view.builders';

const PLAYER_ID = 'player-emberling';
const OPPONENT_ID = 'opponent-aquafin';

describe('DuelmonSpeedOrder', () => {
	it('reads Speed from the combatant battle attributes', () => {
		const combat = DuelmonCombatBuilder.speedOrderCombat();

		expect(SpeedOrderBuilder.combatant(combat, PLAYER_ID).speed).toBe(70);
		expect(SpeedOrderBuilder.combatant(combat, OPPONENT_ID).speed).toBe(48);
	});

	it('puts the faster combatant first regardless of the input order', () => {
		const combat = DuelmonCombatBuilder.speedOrderCombat();
		const player = SpeedOrderBuilder.combatant(combat, PLAYER_ID);
		const opponent = SpeedOrderBuilder.combatant(combat, OPPONENT_ID);

		expect(SpeedOrderBuilder.orderOf(combat, [opponent, player])).toEqual([PLAYER_ID, OPPONENT_ID]);
		expect(SpeedOrderBuilder.orderOf(combat, [player, opponent])).toEqual([PLAYER_ID, OPPONENT_ID]);
	});

	it('puts the faster opponent first when the player is slower', () => {
		const combat = DuelmonCombatBuilder.speedOrderCombat({ opponent: { speed: 80 } });

		expect(SpeedOrderBuilder.orderOf(combat)).toEqual([OPPONENT_ID, PLAYER_ID]);
	});

	it('breaks equal speeds by the combatant position in the combat', () => {
		const combat = DuelmonCombatBuilder.speedOrderCombat({ opponent: { speed: 70 } });
		const player = SpeedOrderBuilder.combatant(combat, PLAYER_ID);
		const opponent = SpeedOrderBuilder.combatant(combat, OPPONENT_ID);

		expect(SpeedOrderBuilder.orderOf(combat, [player, opponent])).toEqual([PLAYER_ID, OPPONENT_ID]);
		expect(SpeedOrderBuilder.orderOf(combat, [opponent, player])).toEqual([PLAYER_ID, OPPONENT_ID]);
	});

	it('follows the group order for equal speeds', () => {
		const combat = DuelmonCombatBuilder.speedOrderCombat({ opponent: { speed: 70 }, playerFirst: false });
		const player = SpeedOrderBuilder.combatant(combat, PLAYER_ID);
		const opponent = SpeedOrderBuilder.combatant(combat, OPPONENT_ID);

		expect(SpeedOrderBuilder.orderOf(combat, [player, opponent])).toEqual([OPPONENT_ID, PLAYER_ID]);
		expect(SpeedOrderBuilder.orderOf(combat, [opponent, player])).toEqual([OPPONENT_ID, PLAYER_ID]);
	});

	it('ignores speed stages and compares the battle speed attribute', () => {
		const staged = DuelmonCombatBuilder.speedOrderCombat({
			opponent: { attributes: { speedStage: -6 }, speed: 60 },
			player: { attributes: { speedStage: 6 }, speed: 50 },
		});

		expect(SpeedOrderBuilder.orderOf(staged)).toEqual([OPPONENT_ID, PLAYER_ID]);
	});

	it('ignores paralysis and compares the battle speed attribute', () => {
		const paralyzed = DuelmonCombatBuilder.speedOrderCombat({
			player: { attributes: { status: 'paralysis' } },
		});

		expect(SpeedOrderBuilder.orderOf(paralyzed)).toEqual([PLAYER_ID, OPPONENT_ID]);
	});

	it('uses the documented tie order even when a combatant is paralyzed', () => {
		const combat = DuelmonCombatBuilder.speedOrderCombat({
			opponent: { speed: 70 },
			player: { attributes: { status: 'paralysis' } },
		});

		expect(SpeedOrderBuilder.orderOf(combat)).toEqual([PLAYER_ID, OPPONENT_ID]);
	});

	it('compares both directions and identifies the same combatant', () => {
		const combat = DuelmonCombatBuilder.speedOrderCombat();
		const player = SpeedOrderBuilder.combatant(combat, PLAYER_ID);
		const opponent = SpeedOrderBuilder.combatant(combat, OPPONENT_ID);
		const order = DuelmonSpeedOrder.fromCombat(combat);

		expect(order.compare(player, opponent)).toBeLessThan(0);
		expect(order.compare(opponent, player)).toBeGreaterThan(0);
		expect(order.compare(player, player)).toBe(0);
	});

	it('is reproducible from the same starting point without mutating the state', () => {
		const primitives = DuelmonCombatBuilder.speedOrderCombat({ opponent: { speed: 70 } }).toPrimitives();
		const first = CombatEntity.fromPrimitives(structuredClone(primitives));
		const second = CombatEntity.fromPrimitives(structuredClone(primitives));
		const before = first.toPrimitives();
		const input = SpeedOrderBuilder.activeCombatants(first);
		const inputIds = SpeedOrderBuilder.ids(input);
		const expected = SpeedOrderBuilder.orderOf(first, input);

		expect(expected).toEqual([PLAYER_ID, OPPONENT_ID]);
		expect(SpeedOrderBuilder.orderOf(second)).toEqual(expected);
		expect(SpeedOrderBuilder.orderOf(first, input.toReversed())).toEqual(expected);
		expect(SpeedOrderBuilder.ids(input)).toEqual(inputIds);
		expect(first.toPrimitives()).toEqual(before);
	});

	it('rejects a combatant from another combat', () => {
		const combat = DuelmonCombatBuilder.speedOrderCombat();
		const intruder = DuelmonCombatantEntity.fromCombatant(
			CombatantEntity.fromPrimitives(
				DuelmonCombatBuilder.combatant('intruder', 'player', 'emberling', {
					attack: 57,
					defense: 48,
					hp: 99,
					level: 50,
					maxHp: 99,
					special: 65,
					speed: 70,
				})
			)
		);

		expect(() =>
			DuelmonSpeedOrder.fromCombat(combat).sort([SpeedOrderBuilder.combatant(combat, PLAYER_ID), intruder])
		).toThrow('does not belong to the combat');
	});
});
