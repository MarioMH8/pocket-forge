import { Combat as CombatEntity } from '@pocket-forge/combat/domain';
import { DuelmonMove, UseMoveAction } from '@pocket-forge/duelmon/domain';
import RandomPocket from '@pocket-forge/rng/domain';
import { describe, expect, it } from 'bun:test';

import { UseMoveBuilder } from '../../../support/builders/action.builders';
import DuelmonCombatBuilder from '../../../support/builders/duelmon-combat.builders';
import CombatAccessors from '../../../support/helpers/combat.accessors';

const PLUGIN = DuelmonCombatBuilder.plugin();
const ATTACKER_ID = 'combatant-a';
const TARGET_ID = 'combatant-b';

describe('UseMoveAction', () => {
	it('deals damage, emits an event, and advances the RandomPocket', () => {
		const combat = DuelmonCombatBuilder.useMoveCombat();
		const before = combat.toPrimitives();
		const [randomFactor, expectedRandomPocket] = combat.randomPocket.nextInt(217, 255);
		const result = PLUGIN.resolve({
			actionBindings: DuelmonCombatBuilder.useMoveBindings(),
			combat,
			input: {
				actorId: ATTACKER_ID,
				moveId: 'ember-burst',
				target: { id: TARGET_ID, scope: 'combatant' },
			},
		});

		expect(randomFactor).toBe(240);
		expect(result.isRight()).toBe(true);

		const transition = result.getRight();

		expect(CombatAccessors.combatantHp(transition.combat, TARGET_ID)).toBe(31);
		expect(CombatAccessors.movePpCurrent(transition.combat, ATTACKER_ID, 'ember-burst')).toBe(24);
		expect(transition.events).toEqual([
			{
				payload: {
					actionId: UseMoveAction.ID,
					attackerId: ATTACKER_ID,
					damage: 69,
					effectiveness: 2,
					moveId: 'ember-burst',
					targetId: TARGET_ID,
				},
				sequence: 1,
				type: 'move-used',
			},
		]);
		expect(transition.combat.randomPocket.toPrimitives()).toEqual(expectedRandomPocket.toPrimitives());
		expect(transition.combat.randomPocket.toPrimitives()).not.toEqual(combat.randomPocket.toPrimitives());
		expect(combat.toPrimitives()).toEqual(before);
	});

	it('resolves a Status Move that only changes stages without damage', () => {
		const combat = DuelmonCombatBuilder.useMoveCombat({}, { attackerMoves: ['swords-dance'] });
		const before = combat.toPrimitives();
		const result = PLUGIN.resolve({
			actionBindings: DuelmonCombatBuilder.useMoveBindings(['swords-dance']),
			combat,
			input: {
				actorId: ATTACKER_ID,
				moveId: 'swords-dance',
				target: { id: ATTACKER_ID, scope: 'combatant' },
			},
		});

		expect(result.isRight()).toBe(true);

		const transition = result.getRight();

		expect(transition.events.map(event => event.type)).toEqual(['move-used', 'attribute-modified']);
		expect(CombatAccessors.movePpCurrent(transition.combat, ATTACKER_ID, 'swords-dance')).toBe(29);
		expect(CombatAccessors.combatantHp(transition.combat, ATTACKER_ID)).toBe(100);
		expect(transition.combat.randomPocket.toPrimitives()).toEqual(combat.randomPocket.toPrimitives());
		expect(combat.toPrimitives()).toEqual(before);
	});

	it('resolves a Status Move against the opponent without damage', () => {
		const combat = DuelmonCombatBuilder.useMoveCombat({}, { attackerMoves: ['growl'] });
		const result = PLUGIN.resolve({
			actionBindings: DuelmonCombatBuilder.useMoveBindings(['growl']),
			combat,
			input: {
				actorId: ATTACKER_ID,
				moveId: 'growl',
				target: { id: TARGET_ID, scope: 'combatant' },
			},
		});

		expect(result.isRight()).toBe(true);

		const transition = result.getRight();

		expect(transition.events[0]?.payload).toMatchObject({
			damage: 0,
			effectiveness: 1,
			moveId: 'growl',
			targetId: TARGET_ID,
		});
		expect(CombatAccessors.combatantHp(transition.combat, TARGET_ID)).toBe(100);
		expect(CombatAccessors.movePpCurrent(transition.combat, ATTACKER_ID, 'growl')).toBe(39);
	});

	it('draws only accuracy for a missable Status Move that hits', () => {
		const combat = DuelmonCombatBuilder.useMoveCombat({}, { attackerMoves: ['screech'] });
		const [hit, afterAccuracy] = combat.randomPocket.chance(0.85);
		const result = PLUGIN.resolve({
			actionBindings: DuelmonCombatBuilder.useMoveBindings(['screech']),
			combat,
			input: {
				actorId: ATTACKER_ID,
				moveId: 'screech',
				target: { id: TARGET_ID, scope: 'combatant' },
			},
		});

		expect(hit).toBe(true);
		expect(result.isRight()).toBe(true);

		const transition = result.getRight();

		expect(transition.events[0]?.type).toBe('move-used');
		expect(transition.combat.randomPocket.toPrimitives()).toEqual(afterAccuracy.toPrimitives());
	});

	it('emits a miss for a missable Status Move without damage', () => {
		const combat = DuelmonCombatBuilder.useMoveCombat(
			{ randomPocket: RandomPocket.create(4).toPrimitives() },
			{ attackerMoves: ['screech'] }
		);
		const [hit, afterAccuracy] = combat.randomPocket.chance(0.85);
		const result = PLUGIN.resolve({
			actionBindings: DuelmonCombatBuilder.useMoveBindings(['screech']),
			combat,
			input: {
				actorId: ATTACKER_ID,
				moveId: 'screech',
				target: { id: TARGET_ID, scope: 'combatant' },
			},
		});

		expect(hit).toBe(false);
		expect(result.isRight()).toBe(true);

		const transition = result.getRight();

		expect(transition.events[0]?.type).toBe('move-missed');
		expect(CombatAccessors.combatantHp(transition.combat, TARGET_ID)).toBe(100);
		expect(CombatAccessors.movePpCurrent(transition.combat, ATTACKER_ID, 'screech')).toBe(39);
		expect(transition.combat.randomPocket.toPrimitives()).toEqual(afterAccuracy.toPrimitives());
	});

	it('applies a self Status Move stage change to the user and emits one event', () => {
		const combat = DuelmonCombatBuilder.useMoveCombat({}, { attackerMoves: ['swords-dance'] });
		const result = PLUGIN.resolve({
			actionBindings: DuelmonCombatBuilder.useMoveBindings(['swords-dance']),
			combat,
			input: {
				actorId: ATTACKER_ID,
				moveId: 'swords-dance',
				target: { id: ATTACKER_ID, scope: 'combatant' },
			},
		});

		expect(result.isRight()).toBe(true);

		const transition = result.getRight();

		expect(CombatAccessors.combatant(transition.combat, ATTACKER_ID).attackStage).toBe(2);
		expect(CombatAccessors.combatant(transition.combat, TARGET_ID).attackStage).toBe(0);
		expect(transition.events).toEqual([
			{
				payload: {
					actionId: UseMoveAction.ID,
					attackerId: ATTACKER_ID,
					damage: 0,
					effectiveness: 1,
					moveId: 'swords-dance',
					targetId: ATTACKER_ID,
				},
				sequence: 1,
				type: 'move-used',
			},
			{
				payload: {
					actionId: UseMoveAction.ID,
					after: 2,
					attributeKey: 'attackStage',
					before: 0,
					operation: 'set',
					scope: 'combatant',
					targetId: ATTACKER_ID,
				},
				sequence: 2,
				type: 'attribute-modified',
			},
		]);
	});

	it('applies a foe Status Move stage change to the target', () => {
		const combat = DuelmonCombatBuilder.useMoveCombat({}, { attackerMoves: ['growl'] });
		const result = PLUGIN.resolve({
			actionBindings: DuelmonCombatBuilder.useMoveBindings(['growl']),
			combat,
			input: {
				actorId: ATTACKER_ID,
				moveId: 'growl',
				target: { id: TARGET_ID, scope: 'combatant' },
			},
		});

		expect(result.isRight()).toBe(true);

		const transition = result.getRight();

		expect(CombatAccessors.combatant(transition.combat, TARGET_ID).attackStage).toBe(-1);
		expect(CombatAccessors.combatant(transition.combat, ATTACKER_ID).attackStage).toBe(0);
		expect(transition.events[1]?.payload).toMatchObject({
			after: -1,
			attributeKey: 'attackStage',
			before: 0,
			scope: 'combatant',
			targetId: TARGET_ID,
		});
	});

	it('fails a Normal Status Move against a Ghost target without consuming randomness', () => {
		const base = DuelmonCombatBuilder.useMoveCombat({}, { attackerMoves: ['growl'] });
		const primitives = base.toPrimitives();
		const groups = primitives.groups.map(group => ({
			...group,
			combatants: group.combatants.map(combatant =>
				combatant.id === TARGET_ID
					? { ...combatant, creature: DuelmonCombatBuilder.creature('wisp', ['tackle']) }
					: combatant
			),
		}));
		const ghostCombat = CombatEntity.fromPrimitives({ ...primitives, groups });
		const result = PLUGIN.resolve({
			actionBindings: DuelmonCombatBuilder.useMoveBindings(['growl']),
			combat: ghostCombat,
			input: {
				actorId: ATTACKER_ID,
				moveId: 'growl',
				target: { id: TARGET_ID, scope: 'combatant' },
			},
		});

		expect(result.isRight()).toBe(true);

		const transition = result.getRight();

		expect(transition.events[0]?.payload).toMatchObject({ damage: 0, effectiveness: 0 });
		expect(CombatAccessors.combatant(transition.combat, TARGET_ID).attackStage).toBe(0);
		expect(CombatAccessors.movePpCurrent(transition.combat, ATTACKER_ID, 'growl')).toBe(39);
		expect(transition.combat.randomPocket.toPrimitives()).toEqual(ghostCombat.randomPocket.toPrimitives());
	});

	it('emits no stage event when the stage is already saturated', () => {
		const combat = DuelmonCombatBuilder.withCombatantAttributes(
			DuelmonCombatBuilder.useMoveCombat({}, { attackerMoves: ['swords-dance'] }),
			ATTACKER_ID,
			{ attackStage: 6 }
		);
		const result = PLUGIN.resolve({
			actionBindings: DuelmonCombatBuilder.useMoveBindings(['swords-dance']),
			combat,
			input: {
				actorId: ATTACKER_ID,
				moveId: 'swords-dance',
				target: { id: ATTACKER_ID, scope: 'combatant' },
			},
		});

		expect(result.isRight()).toBe(true);

		const transition = result.getRight();

		expect(transition.events).toHaveLength(1);
		expect(transition.events[0]?.type).toBe('move-used');
		expect(CombatAccessors.combatant(transition.combat, ATTACKER_ID).attackStage).toBe(6);
	});

	it('keeps the successor combat serializable after a stage change', () => {
		const combat = DuelmonCombatBuilder.useMoveCombat({}, { attackerMoves: ['swords-dance'] });
		const result = PLUGIN.resolve({
			actionBindings: DuelmonCombatBuilder.useMoveBindings(['swords-dance']),
			combat,
			input: {
				actorId: ATTACKER_ID,
				moveId: 'swords-dance',
				target: { id: ATTACKER_ID, scope: 'combatant' },
			},
		});

		expect(result.isRight()).toBe(true);

		const primitives = result.getRight().combat.toPrimitives();
		const restored = structuredClone(primitives);

		expect(restored).toEqual(primitives);
		expect(
			restored.groups.flatMap(group => group.combatants).find(combatant => combatant.id === ATTACKER_ID)
				?.attributes['attackStage']
		).toBe(2);
	});

	it('does not apply a primary status or a secondary effect with a stage change', () => {
		const combat = DuelmonCombatBuilder.useMoveCombat({}, { attackerMoves: ['growl'] });
		const result = PLUGIN.resolve({
			actionBindings: DuelmonCombatBuilder.useMoveBindings(['growl']),
			combat,
			input: {
				actorId: ATTACKER_ID,
				moveId: 'growl',
				target: { id: TARGET_ID, scope: 'combatant' },
			},
		});

		expect(result.isRight()).toBe(true);

		const target = CombatAccessors.combatant(result.getRight().combat, TARGET_ID);

		expect(target.status).toBe('none');
		expect(target.sleepTurns).toBe(0);
		expect(target.toxicCounter).toBe(0);
	});

	it('raises physical damage with a positive attack stage', () => {
		const remainingHp = (combat: ReturnType<typeof DuelmonCombatBuilder.useMoveCombat>): number => {
			const result = PLUGIN.resolve({
				actionBindings: DuelmonCombatBuilder.useMoveBindings(['tackle']),
				combat,
				input: {
					actorId: ATTACKER_ID,
					moveId: 'tackle',
					target: { id: TARGET_ID, scope: 'combatant' },
				},
			});

			if (result.isLeft()) {
				throw new Error('Expected the tackle to resolve');
			}

			return CombatAccessors.hpOf(result.getRight().combat, TARGET_ID);
		};

		const plain = remainingHp(DuelmonCombatBuilder.useMoveCombat());
		const boosted = remainingHp(
			DuelmonCombatBuilder.withCombatantAttributes(DuelmonCombatBuilder.useMoveCombat(), ATTACKER_ID, {
				attackStage: 2,
			})
		);

		expect(boosted).toBeLessThan(plain);
	});

	it('lowers physical damage with a positive defense stage', () => {
		const remainingHp = (combat: ReturnType<typeof DuelmonCombatBuilder.useMoveCombat>): number => {
			const result = PLUGIN.resolve({
				actionBindings: DuelmonCombatBuilder.useMoveBindings(['tackle']),
				combat,
				input: {
					actorId: ATTACKER_ID,
					moveId: 'tackle',
					target: { id: TARGET_ID, scope: 'combatant' },
				},
			});

			if (result.isLeft()) {
				throw new Error('Expected the tackle to resolve');
			}

			return CombatAccessors.hpOf(result.getRight().combat, TARGET_ID);
		};

		const plain = remainingHp(DuelmonCombatBuilder.useMoveCombat());
		const defended = remainingHp(
			DuelmonCombatBuilder.withCombatantAttributes(DuelmonCombatBuilder.useMoveCombat(), TARGET_ID, {
				defenseStage: 2,
			})
		);

		expect(defended).toBeGreaterThan(plain);
	});

	it('raises special damage with a positive special stage', () => {
		const remainingHp = (combat: ReturnType<typeof DuelmonCombatBuilder.useMoveCombat>): number => {
			const result = PLUGIN.resolve({
				actionBindings: DuelmonCombatBuilder.useMoveBindings(['ember-burst']),
				combat,
				input: {
					actorId: ATTACKER_ID,
					moveId: 'ember-burst',
					target: { id: TARGET_ID, scope: 'combatant' },
				},
			});

			if (result.isLeft()) {
				throw new Error('Expected the ember burst to resolve');
			}

			return CombatAccessors.hpOf(result.getRight().combat, TARGET_ID);
		};

		const plain = remainingHp(DuelmonCombatBuilder.useMoveCombat());
		const boosted = remainingHp(
			DuelmonCombatBuilder.withCombatantAttributes(DuelmonCombatBuilder.useMoveCombat(), ATTACKER_ID, {
				specialStage: 2,
			})
		);

		expect(boosted).toBeLessThan(plain);
	});

	it('applies accuracy stages to a missable Status Move', () => {
		const resolveScreech = (combat: ReturnType<typeof DuelmonCombatBuilder.useMoveCombat>) =>
			PLUGIN.resolve({
				actionBindings: DuelmonCombatBuilder.useMoveBindings(['screech']),
				combat,
				input: {
					actorId: ATTACKER_ID,
					moveId: 'screech',
					target: { id: TARGET_ID, scope: 'combatant' },
				},
			});

		const plain = resolveScreech(DuelmonCombatBuilder.useMoveCombat({}, { attackerMoves: ['screech'] }));
		const stagedCombat = DuelmonCombatBuilder.useMoveCombat({}, { attackerMoves: ['screech'] });
		const withAccuracy = DuelmonCombatBuilder.withCombatantAttributes(stagedCombat, ATTACKER_ID, {
			accuracyStage: -6,
		});
		const withEvasion = DuelmonCombatBuilder.withCombatantAttributes(withAccuracy, TARGET_ID, {
			evasionStage: 6,
		});
		const staged = resolveScreech(withEvasion);

		expect(plain.isLeft()).toBe(false);
		expect(staged.isLeft()).toBe(false);

		if (plain.isRight()) {
			expect(plain.getRight().events[0]?.type).toBe('move-used');
		}

		if (staged.isRight()) {
			expect(staged.getRight().events[0]?.type).toBe('move-missed');
		}
	});

	it('skips the accuracy draw for a full-accuracy move without alwaysHits', () => {
		const catalogMove = DuelmonCombatBuilder.catalog().findMove('shade');

		if (!catalogMove) {
			throw new Error('Missing catalog move "shade"');
		}

		const move = DuelmonMove.fromMove(catalogMove);
		const combat = DuelmonCombatBuilder.useMoveCombat({}, { attackerMoves: ['shade'] });
		const [, expectedRandomPocket] = combat.randomPocket.nextInt(217, 255);
		const result = PLUGIN.resolve({
			actionBindings: DuelmonCombatBuilder.useMoveBindings(['shade']),
			combat,
			input: {
				actorId: ATTACKER_ID,
				moveId: 'shade',
				target: { id: TARGET_ID, scope: 'combatant' },
			},
		});

		expect(move.accuracy).toBe(100);
		expect(move.alwaysHits).toBe(false);
		expect(result.isRight()).toBe(true);

		const transition = result.getRight();

		expect(transition.events[0]?.type).toBe('move-used');
		expect(transition.combat.randomPocket.toPrimitives()).toEqual(expectedRandomPocket.toPrimitives());
	});

	it('uses Attack and Defense for a Physical move', () => {
		const combat = DuelmonCombatBuilder.useMoveCombat();
		const [, expectedRandomPocket] = combat.randomPocket.nextInt(217, 255);
		const result = PLUGIN.resolve({
			actionBindings: DuelmonCombatBuilder.useMoveBindings(['tackle']),
			combat,
			input: {
				actorId: ATTACKER_ID,
				moveId: 'tackle',
				target: { id: TARGET_ID, scope: 'combatant' },
			},
		});

		expect(result.isRight()).toBe(true);

		const transition = result.getRight();

		expect(CombatAccessors.combatantHp(transition.combat, TARGET_ID)).toBe(84);
		expect(transition.events[0]?.payload).toMatchObject({ damage: 16, effectiveness: 1 });
		expect(transition.combat.randomPocket.toPrimitives()).toEqual(expectedRandomPocket.toPrimitives());
	});

	it('saturates target HP at zero', () => {
		const combat = UseMoveBuilder.combatWith(
			UseMoveBuilder.stats({ level: 100 }),
			'sprout',
			UseMoveBuilder.stats({ hp: 10 })
		);
		const result = PLUGIN.resolve({
			actionBindings: DuelmonCombatBuilder.useMoveBindings(),
			combat,
			input: {
				actorId: ATTACKER_ID,
				moveId: 'ember-burst',
				target: { id: TARGET_ID, scope: 'combatant' },
			},
		});

		expect(result.isRight()).toBe(true);
		expect(CombatAccessors.combatantHp(result.getRight().combat, TARGET_ID)).toBe(0);
	});

	it('emits a miss event and leaves HP unchanged when accuracy fails', () => {
		const combat = DuelmonCombatBuilder.useMoveCombat();
		const before = combat.toPrimitives();
		const [hit, expectedRandomPocket] = combat.randomPocket.chance(0.01);
		const result = PLUGIN.resolve({
			actionBindings: DuelmonCombatBuilder.useMoveBindings(['gamble']),
			combat,
			input: {
				actorId: ATTACKER_ID,
				moveId: 'gamble',
				target: { id: TARGET_ID, scope: 'combatant' },
			},
		});

		expect(hit).toBe(false);
		expect(result.isRight()).toBe(true);

		const transition = result.getRight();

		expect(CombatAccessors.combatantHp(transition.combat, TARGET_ID)).toBe(100);
		expect(CombatAccessors.movePpCurrent(transition.combat, ATTACKER_ID, 'gamble')).toBe(4);
		expect(transition.events).toEqual([
			{
				payload: {
					actionId: UseMoveAction.ID,
					attackerId: ATTACKER_ID,
					moveId: 'gamble',
					targetId: TARGET_ID,
				},
				sequence: 1,
				type: 'move-missed',
			},
		]);
		expect(transition.combat.randomPocket.toPrimitives()).toEqual(expectedRandomPocket.toPrimitives());
		expect(combat.toPrimitives()).toEqual(before);
	});

	it('deals no damage to an immune target without consuming randomness', () => {
		const combat = UseMoveBuilder.combatWith(
			UseMoveBuilder.stats(),
			'wisp',
			UseMoveBuilder.stats({ attack: 90, defense: 100, hp: 100, special: 90 })
		);
		const result = PLUGIN.resolve({
			actionBindings: DuelmonCombatBuilder.useMoveBindings(['tackle']),
			combat,
			input: {
				actorId: ATTACKER_ID,
				moveId: 'tackle',
				target: { id: TARGET_ID, scope: 'combatant' },
			},
		});

		expect(result.isRight()).toBe(true);

		const transition = result.getRight();

		expect(CombatAccessors.combatantHp(transition.combat, TARGET_ID)).toBe(100);
		expect(CombatAccessors.movePpCurrent(transition.combat, ATTACKER_ID, 'tackle')).toBe(34);
		expect(transition.events).toEqual([
			{
				payload: {
					actionId: UseMoveAction.ID,
					attackerId: ATTACKER_ID,
					damage: 0,
					effectiveness: 0,
					moveId: 'tackle',
					targetId: TARGET_ID,
				},
				sequence: 1,
				type: 'move-used',
			},
		]);
		expect(transition.combat.randomPocket.toPrimitives()).toEqual(combat.randomPocket.toPrimitives());
	});

	it('rejects a Move with zero uses without changing the combat', () => {
		const combat = DuelmonCombatBuilder.withMovePpCurrent(
			DuelmonCombatBuilder.useMoveCombat(),
			ATTACKER_ID,
			'ember-burst',
			0
		);
		const before = combat.toPrimitives();
		const result = PLUGIN.resolve({
			actionBindings: DuelmonCombatBuilder.useMoveBindings(),
			combat,
			input: {
				actorId: ATTACKER_ID,
				moveId: 'ember-burst',
				target: { id: TARGET_ID, scope: 'combatant' },
			},
		});

		expect(result.isLeft()).toBe(true);

		if (result.isRight()) {
			return;
		}

		expect(CombatAccessors.failureIds(result.getLeft())).toEqual([
			'rejected at input.moveId: Move "ember-burst" has no uses left',
		]);
		expect(combat.toPrimitives()).toEqual(before);
	});

	it('reports an unknown move id as structured invalid input', () => {
		const combat = DuelmonCombatBuilder.useMoveCombat();
		const result = PLUGIN.resolve({
			actionBindings: DuelmonCombatBuilder.useMoveBindings(['missing-move']),
			combat,
			input: {
				actorId: ATTACKER_ID,
				moveId: 'missing-move',
				target: { id: TARGET_ID, scope: 'combatant' },
			},
		});

		expect(result.isLeft()).toBe(true);
		expect(result.getLeft()[0]?.reason).toBe('invalid-input');
		expect(result.getLeft()[0]?.path).toBe('input.moveId');
	});

	it('accepts a damaging move with zero power', () => {
		const combat = DuelmonCombatBuilder.useMoveCombat();
		const result = PLUGIN.resolve({
			actionBindings: DuelmonCombatBuilder.useMoveBindings(['low-sweep']),
			combat,
			input: {
				actorId: ATTACKER_ID,
				moveId: 'low-sweep',
				target: { id: TARGET_ID, scope: 'combatant' },
			},
		});

		expect(result.isRight()).toBe(true);

		const transition = result.getRight();

		expect(CombatAccessors.combatantHp(transition.combat, TARGET_ID)).toBe(99);
		expect(transition.events[0]?.type).toBe('move-used');
	});

	it('rejects a Status move the actor knows', () => {
		const combat = DuelmonCombatBuilder.useMoveCombat({}, { attackerMoves: ['oath'] });
		const before = combat.toPrimitives();
		const result = PLUGIN.resolve({
			actionBindings: DuelmonCombatBuilder.useMoveBindings(['oath']),
			combat,
			input: {
				actorId: ATTACKER_ID,
				moveId: 'oath',
				target: { id: ATTACKER_ID, scope: 'combatant' },
			},
		});

		expect(result.isLeft()).toBe(true);
		expect(result.getLeft()[0]?.reason).toBe('rejected');
		expect(result.getLeft()[0]?.path).toBe('input.moveId');
		expect(combat.toPrimitives()).toEqual(before);
	});

	it('rejects a group target', () => {
		const combat = DuelmonCombatBuilder.useMoveCombat();
		const result = PLUGIN.resolve({
			actionBindings: DuelmonCombatBuilder.useMoveBindings(),
			combat,
			input: {
				actorId: ATTACKER_ID,
				moveId: 'ember-burst',
				target: { id: 'group-b', scope: 'group' },
			},
		});

		expect(result.isLeft()).toBe(true);
		expect(result.getLeft()[0]?.reason).toBe('invalid-target');
		expect(result.getLeft()[0]?.path).toBe('input.target.scope');
	});

	describe('declaration validation', () => {
		it('accepts a declaration from an active actor that knows the move', () => {
			const combat = DuelmonCombatBuilder.useMoveCombat();
			const result = PLUGIN.resolve({
				actionBindings: DuelmonCombatBuilder.useMoveBindings(),
				combat,
				input: {
					actorId: ATTACKER_ID,
					moveId: 'ember-burst',
					target: { id: TARGET_ID, scope: 'combatant' },
				},
			});

			expect(result.isRight()).toBe(true);
		});

		it('rejects an unknown actor', () => {
			const combat = DuelmonCombatBuilder.useMoveCombat();
			const before = combat.toPrimitives();
			const result = PLUGIN.resolve({
				actionBindings: DuelmonCombatBuilder.useMoveBindings(),
				combat,
				input: {
					actorId: 'missing-actor',
					moveId: 'ember-burst',
					target: { id: TARGET_ID, scope: 'combatant' },
				},
			});

			expect(result.isLeft()).toBe(true);
			expect(result.getLeft()[0]?.reason).toBe('invalid-input');
			expect(result.getLeft()[0]?.path).toBe('input.actorId');
			expect(combat.toPrimitives()).toEqual(before);
		});

		it('rejects an actor that is not active in its group', () => {
			const combat = DuelmonCombatBuilder.useMoveCombat({}, { attackerActive: false });
			const before = combat.toPrimitives();
			const result = PLUGIN.resolve({
				actionBindings: DuelmonCombatBuilder.useMoveBindings(),
				combat,
				input: {
					actorId: ATTACKER_ID,
					moveId: 'ember-burst',
					target: { id: TARGET_ID, scope: 'combatant' },
				},
			});

			expect(result.isLeft()).toBe(true);
			expect(result.getLeft()[0]?.reason).toBe('rejected');
			expect(result.getLeft()[0]?.path).toBe('input.actorId');
			expect(combat.toPrimitives()).toEqual(before);
		});

		it('rejects a catalog move that the actor creature does not know', () => {
			const combat = DuelmonCombatBuilder.useMoveCombat();
			const before = combat.toPrimitives();
			const result = PLUGIN.resolve({
				actionBindings: DuelmonCombatBuilder.useMoveBindings(['aqua-burst']),
				combat,
				input: {
					actorId: ATTACKER_ID,
					moveId: 'aqua-burst',
					target: { id: TARGET_ID, scope: 'combatant' },
				},
			});

			expect(result.isLeft()).toBe(true);
			expect(result.getLeft()[0]?.reason).toBe('rejected');
			expect(result.getLeft()[0]?.path).toBe('input.moveId');
			expect(combat.toPrimitives()).toEqual(before);
		});

		it('rejects an unknown Status move before the category check', () => {
			const combat = DuelmonCombatBuilder.useMoveCombat();
			const result = PLUGIN.resolve({
				actionBindings: DuelmonCombatBuilder.useMoveBindings(['oath']),
				combat,
				input: {
					actorId: ATTACKER_ID,
					moveId: 'oath',
					target: { id: TARGET_ID, scope: 'combatant' },
				},
			});

			expect(result.isLeft()).toBe(true);
			expect(result.getLeft()[0]?.reason).toBe('rejected');
			expect(result.getLeft()[0]?.path).toBe('input.moveId');
			expect(result.getLeft()[0]?.message).toContain('does not know');
		});

		it('rejects the actor itself as target', () => {
			const combat = DuelmonCombatBuilder.useMoveCombat();
			const before = combat.toPrimitives();
			const result = PLUGIN.resolve({
				actionBindings: DuelmonCombatBuilder.useMoveBindings(),
				combat,
				input: {
					actorId: ATTACKER_ID,
					moveId: 'ember-burst',
					target: { id: ATTACKER_ID, scope: 'combatant' },
				},
			});

			expect(result.isLeft()).toBe(true);
			expect(result.getLeft()[0]?.reason).toBe('invalid-target');
			expect(result.getLeft()[0]?.path).toBe('input.target.id');
			expect(combat.toPrimitives()).toEqual(before);
		});

		it('rejects an inactive target of the opposing group', () => {
			const combat = DuelmonCombatBuilder.useMoveCombat({}, { targetActive: false });
			const before = combat.toPrimitives();
			const result = PLUGIN.resolve({
				actionBindings: DuelmonCombatBuilder.useMoveBindings(),
				combat,
				input: {
					actorId: ATTACKER_ID,
					moveId: 'ember-burst',
					target: { id: TARGET_ID, scope: 'combatant' },
				},
			});

			expect(result.isLeft()).toBe(true);
			expect(result.getLeft()[0]?.reason).toBe('invalid-target');
			expect(result.getLeft()[0]?.path).toBe('input.target.id');
			expect(combat.toPrimitives()).toEqual(before);
		});
	});

	describe('rejection guarantees', () => {
		it('rejects an absent declaration without resolving, consuming randomness, or emitting events', () => {
			const combat = DuelmonCombatBuilder.useMoveCombat();
			const before = combat.toPrimitives();
			const randomPocket = combat.randomPocket.toPrimitives();
			const actionBindings = DuelmonCombatBuilder.useMoveBindings();

			// A binding exists for the actor's first Move, so a default fallback would resolve instead of rejecting.
			expect(actionBindings.find('ember-burst')).toBeDefined();

			const result = PLUGIN.resolve({
				actionBindings,
				combat,
				input: {
					actorId: ATTACKER_ID,
					target: { id: TARGET_ID, scope: 'combatant' },
				},
			});

			// A rejection carries no transition, so it emits no events.
			expect(result.isLeft()).toBe(true);
			expect(result.getLeft()).toHaveLength(1);
			expect(result.getLeft()[0]?.reason).toBe('invalid-input');
			expect(result.getLeft()[0]?.path).toBe('input.moveId');
			expect(combat.toPrimitives()).toEqual(before);
			expect(combat.randomPocket.toPrimitives()).toEqual(randomPocket);
		});

		it('rejects an invalid declaration without resolving, consuming randomness, or emitting events', () => {
			const combat = DuelmonCombatBuilder.useMoveCombat();
			const before = combat.toPrimitives();
			const randomPocket = combat.randomPocket.toPrimitives();
			const result = PLUGIN.resolve({
				actionBindings: DuelmonCombatBuilder.useMoveBindings(['missing-move']),
				combat,
				input: {
					actorId: ATTACKER_ID,
					moveId: 'missing-move',
					target: { id: TARGET_ID, scope: 'combatant' },
				},
			});

			// A rejection carries no transition, so it emits no events.
			expect(result.isLeft()).toBe(true);
			expect(result.getLeft()).toHaveLength(1);
			expect(result.getLeft()[0]?.reason).toBe('invalid-input');
			expect(result.getLeft()[0]?.path).toBe('input.moveId');
			expect(combat.toPrimitives()).toEqual(before);
			expect(combat.randomPocket.toPrimitives()).toEqual(randomPocket);
		});
	});
});
