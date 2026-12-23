import { describe, expect, it } from 'bun:test';

import { TurnDeclarationsBuilder } from '../../support/builders/turn-declaration.builders';

const PLAYER = 'player-emberling';
const OPPONENT = 'opponent-aquafin';
const PLAYER_MOVE = 'ember-burst';
const OPPONENT_MOVE = 'aqua-burst';
const RESERVE = 'player-reserve';

describe('DuelmonTurnDeclarations', () => {
	it('accepts one valid declaration per group in both input orders', () => {
		const forward = TurnDeclarationsBuilder.receive(
			TurnDeclarationsBuilder.combat(),
			TurnDeclarationsBuilder.validDeclarations()
		);
		const reversed = TurnDeclarationsBuilder.receive(
			TurnDeclarationsBuilder.combat(),
			TurnDeclarationsBuilder.validDeclarations().toReversed()
		);

		expect(forward.isRight()).toBe(true);
		expect(reversed.isRight()).toBe(true);
		expect(
			forward
				.getRight()
				.declarations()
				.map(declaration => declaration.actor.id)
		).toEqual([PLAYER, OPPONENT]);
		expect(
			reversed
				.getRight()
				.declarations()
				.map(declaration => declaration.actor.id)
		).toEqual([PLAYER, OPPONENT]);
	});

	it('finds declarations by group and actor', () => {
		const declarations = TurnDeclarationsBuilder.receive(
			TurnDeclarationsBuilder.combat(),
			TurnDeclarationsBuilder.validDeclarations()
		).getRight();

		expect(declarations.declarationForGroup('player')?.actor.id).toBe(PLAYER);
		expect(declarations.declarationForGroup('opponent')?.actor.id).toBe(OPPONENT);
		expect(declarations.declarationForActor(PLAYER)?.moveId).toBe(PLAYER_MOVE);
		expect(declarations.declarationForActor(OPPONENT)?.moveId).toBe(OPPONENT_MOVE);
		expect(declarations.declarationForActor('missing-actor')).toBeUndefined();
	});

	it('orders the declarations by the combat, not by the input', () => {
		const declarations = TurnDeclarationsBuilder.receive(TurnDeclarationsBuilder.combat(), [
			TurnDeclarationsBuilder.declaration(OPPONENT, OPPONENT_MOVE, PLAYER),
			TurnDeclarationsBuilder.declaration(PLAYER, PLAYER_MOVE, OPPONENT),
		]).getRight();

		expect(declarations.declarations().map(declaration => declaration.actor.id)).toEqual([PLAYER, OPPONENT]);
	});

	it('follows the group order of the combat', () => {
		const declarations = TurnDeclarationsBuilder.receive(
			TurnDeclarationsBuilder.combatWithReversedGroups(),
			TurnDeclarationsBuilder.validDeclarations()
		).getRight();

		expect(declarations.declarations().map(declaration => declaration.actor.id)).toEqual([OPPONENT, PLAYER]);
	});

	it('rejects an absent declaration list', () => {
		const result = TurnDeclarationsBuilder.receive(TurnDeclarationsBuilder.combat(), undefined);

		TurnDeclarationsBuilder.expectRejected(result, { path: 'declarations', reason: 'invalid-input' });
		expect(result.getLeft()).toHaveLength(1);
	});

	it('rejects an empty declaration list', () => {
		const result = TurnDeclarationsBuilder.receive(TurnDeclarationsBuilder.combat(), []);

		TurnDeclarationsBuilder.expectRejected(result, { path: 'declarations', reason: 'invalid-input' });
		expect(
			result
				.getLeft()
				.some(
					error => error.message === 'A Duelmon turn requires exactly one declaration per group, received 0'
				)
		).toBe(true);
		expect(result.getLeft().some(error => error.message === 'Missing declaration for group "player"')).toBe(true);
		expect(result.getLeft().some(error => error.message === 'Missing declaration for group "opponent"')).toBe(true);
	});

	it('rejects a list with a single declaration', () => {
		const result = TurnDeclarationsBuilder.receive(TurnDeclarationsBuilder.combat(), [
			TurnDeclarationsBuilder.declaration(PLAYER, PLAYER_MOVE, OPPONENT),
		]);

		TurnDeclarationsBuilder.expectRejected(result, { path: 'declarations', reason: 'invalid-input' });
		expect(
			result
				.getLeft()
				.some(
					error => error.message === 'A Duelmon turn requires exactly one declaration per group, received 1'
				)
		).toBe(true);
		expect(result.getLeft().some(error => error.message === 'Missing declaration for group "opponent"')).toBe(true);
	});

	it('rejects an absent entry in the declaration list', () => {
		const result = TurnDeclarationsBuilder.receive(TurnDeclarationsBuilder.combat(), [
			TurnDeclarationsBuilder.declaration(PLAYER, PLAYER_MOVE, OPPONENT),
			undefined,
		]);

		TurnDeclarationsBuilder.expectRejected(result, { path: 'declarations.1.input', reason: 'invalid-input' });
		expect(result.getLeft().some(error => error.message === 'Missing declaration for group "opponent"')).toBe(true);
	});

	it('does not report a submitted declaration with an invalid shape as missing', () => {
		const result = TurnDeclarationsBuilder.receive(TurnDeclarationsBuilder.combat(), [
			{ actorId: PLAYER },
			TurnDeclarationsBuilder.declaration(OPPONENT, OPPONENT_MOVE, PLAYER),
		]);

		TurnDeclarationsBuilder.expectRejected(result, {
			path: 'declarations.0.input.moveId',
			reason: 'invalid-input',
		});
		expect(result.getLeft().some(error => error.message === 'Missing declaration for group "player"')).toBe(false);
	});

	it('rejects a declaration list that is not an array', () => {
		for (const input of [{ actorId: PLAYER }, 'declarations']) {
			const result = TurnDeclarationsBuilder.receive(TurnDeclarationsBuilder.combat(), input);

			TurnDeclarationsBuilder.expectRejected(result, { path: 'declarations', reason: 'invalid-input' });
			expect(result.getLeft()).toHaveLength(1);
			expect(result.getLeft()[0]?.message).toBe('A Duelmon turn requires one declaration per group');
		}
	});

	it('rejects a list with three declarations', () => {
		const result = TurnDeclarationsBuilder.receive(TurnDeclarationsBuilder.combat(), [
			TurnDeclarationsBuilder.declaration(PLAYER, PLAYER_MOVE, OPPONENT),
			TurnDeclarationsBuilder.declaration(OPPONENT, OPPONENT_MOVE, PLAYER),
			TurnDeclarationsBuilder.declaration(PLAYER, 'tackle', OPPONENT),
		]);

		TurnDeclarationsBuilder.expectRejected(result, { path: 'declarations', reason: 'invalid-input' });
		expect(
			result
				.getLeft()
				.some(
					error => error.message === 'A Duelmon turn requires exactly one declaration per group, received 3'
				)
		).toBe(true);
		TurnDeclarationsBuilder.expectRejected(result, {
			path: 'declarations.2.input.actorId',
			reason: 'invalid-input',
		});
	});

	it('aggregates failures from both declarations in one pass', () => {
		const result = TurnDeclarationsBuilder.receive(TurnDeclarationsBuilder.combat(), [
			TurnDeclarationsBuilder.declaration(PLAYER, 'missing-move', OPPONENT),
			TurnDeclarationsBuilder.declaration(OPPONENT, 'missing-move', PLAYER),
		]);

		TurnDeclarationsBuilder.expectRejected(result, {
			path: 'declarations.0.input.moveId',
			reason: 'invalid-input',
		});
		TurnDeclarationsBuilder.expectRejected(result, {
			path: 'declarations.1.input.moveId',
			reason: 'invalid-input',
		});
	});

	it('rejects a duplicated declaration for the same actor', () => {
		const result = TurnDeclarationsBuilder.receive(TurnDeclarationsBuilder.combat(), [
			TurnDeclarationsBuilder.declaration(PLAYER, PLAYER_MOVE, OPPONENT),
			TurnDeclarationsBuilder.declaration(PLAYER, PLAYER_MOVE, OPPONENT),
		]);

		TurnDeclarationsBuilder.expectRejected(result, {
			path: 'declarations.1.input.actorId',
			reason: 'invalid-input',
		});
		expect(result.getLeft().some(error => error.message.includes('Duplicate declaration for actor'))).toBe(true);
	});

	it('rejects an unknown actor', () => {
		const result = TurnDeclarationsBuilder.receive(TurnDeclarationsBuilder.combat(), [
			TurnDeclarationsBuilder.declaration('missing-actor', PLAYER_MOVE, OPPONENT),
			TurnDeclarationsBuilder.declaration(OPPONENT, OPPONENT_MOVE, PLAYER),
		]);

		TurnDeclarationsBuilder.expectRejected(result, {
			path: 'declarations.0.input.actorId',
			reason: 'invalid-input',
		});
	});

	it('rejects an inactive actor', () => {
		const result = TurnDeclarationsBuilder.receive(TurnDeclarationsBuilder.combatWithReserve(), [
			TurnDeclarationsBuilder.declaration(RESERVE, PLAYER_MOVE, OPPONENT),
			TurnDeclarationsBuilder.declaration(OPPONENT, OPPONENT_MOVE, PLAYER),
		]);

		TurnDeclarationsBuilder.expectRejected(result, { path: 'declarations.0.input.actorId', reason: 'rejected' });
	});

	it('rejects an unknown Move', () => {
		const result = TurnDeclarationsBuilder.receive(TurnDeclarationsBuilder.combat(), [
			TurnDeclarationsBuilder.declaration(PLAYER, 'missing-move', OPPONENT),
			TurnDeclarationsBuilder.declaration(OPPONENT, OPPONENT_MOVE, PLAYER),
		]);

		TurnDeclarationsBuilder.expectRejected(result, {
			path: 'declarations.0.input.moveId',
			reason: 'invalid-input',
		});
	});

	it('rejects a catalog Move the creature does not know', () => {
		const result = TurnDeclarationsBuilder.receive(TurnDeclarationsBuilder.combat(), [
			TurnDeclarationsBuilder.declaration(PLAYER, OPPONENT_MOVE, OPPONENT),
			TurnDeclarationsBuilder.declaration(OPPONENT, OPPONENT_MOVE, PLAYER),
		]);

		TurnDeclarationsBuilder.expectRejected(result, { path: 'declarations.0.input.moveId', reason: 'rejected' });
	});

	it('rejects fixed-damage, locked, and unsupported-target Moves at the turn boundary', () => {
		for (const moveId of [
			'dragonrage',
			'nightshade',
			'petaldance',
			'psywave',
			'rage',
			'seismictoss',
			'thrash',
		] as const) {
			const result = TurnDeclarationsBuilder.receive(
				TurnDeclarationsBuilder.combatWithKnownMoves(PLAYER, [moveId]),
				[
					TurnDeclarationsBuilder.declaration(PLAYER, moveId, OPPONENT),
					TurnDeclarationsBuilder.declaration(OPPONENT, OPPONENT_MOVE, PLAYER),
				]
			);

			TurnDeclarationsBuilder.expectRejected(result, {
				path: 'declarations.0.input.moveId',
				reason: 'rejected',
			});
			expect(
				result
					.getLeft()
					.some(
						error =>
							error.path === 'declarations.0.input.moveId' &&
							(error.message.includes('Phase 2 content set') || error.message.includes('targets'))
					)
			).toBe(true);
		}
	});

	it('rejects a self-targeting Move declared against the opponent before the move-support policy', () => {
		const result = TurnDeclarationsBuilder.receive(
			TurnDeclarationsBuilder.combatWithKnownMoves(PLAYER, ['swords-dance']),
			[
				TurnDeclarationsBuilder.declaration(PLAYER, 'swords-dance', OPPONENT),
				TurnDeclarationsBuilder.declaration(OPPONENT, OPPONENT_MOVE, PLAYER),
			]
		);

		TurnDeclarationsBuilder.expectRejected(result, {
			path: 'declarations.0.input.target.id',
			reason: 'invalid-target',
		});
		expect(
			result
				.getLeft()
				.some(
					error => error.message === `Target "${OPPONENT}" is not the combatant using a self-targeting Move`
				)
		).toBe(true);
	});

	it('accepts a self-targeting Move declared against the actor', () => {
		const result = TurnDeclarationsBuilder.receive(
			TurnDeclarationsBuilder.combatWithKnownMoves(PLAYER, ['swords-dance']),
			[
				TurnDeclarationsBuilder.declaration(PLAYER, 'swords-dance', PLAYER),
				TurnDeclarationsBuilder.declaration(OPPONENT, OPPONENT_MOVE, PLAYER),
			]
		);

		expect(result.isRight()).toBe(true);
	});

	it('rejects a Status Move at the turn boundary with the move-support policy', () => {
		const result = TurnDeclarationsBuilder.receive(TurnDeclarationsBuilder.combatWithKnownMoves(PLAYER, ['oath']), [
			TurnDeclarationsBuilder.declaration(PLAYER, 'oath', PLAYER),
			TurnDeclarationsBuilder.declaration(OPPONENT, OPPONENT_MOVE, PLAYER),
		]);

		TurnDeclarationsBuilder.expectRejected(result, { path: 'declarations.0.input.moveId', reason: 'rejected' });
		expect(
			result.getLeft().some(error => error.message === 'Move "oath" is a Status move, which is outside Phase 2')
		).toBe(true);
		expect(result.getLeft().some(error => error.message === 'Missing declaration for group "player"')).toBe(false);
	});

	it('accepts a positive priority Move at the turn boundary', () => {
		const result = TurnDeclarationsBuilder.receive(
			TurnDeclarationsBuilder.combatWithKnownMoves(PLAYER, ['quick-jab']),
			[
				TurnDeclarationsBuilder.declaration(PLAYER, 'quick-jab', OPPONENT),
				TurnDeclarationsBuilder.declaration(OPPONENT, OPPONENT_MOVE, PLAYER),
			]
		);

		expect(result.isRight()).toBe(true);
	});

	it('still accepts a supported Move added to the creature loadout', () => {
		const result = TurnDeclarationsBuilder.receive(
			TurnDeclarationsBuilder.combatWithKnownMoves(PLAYER, [PLAYER_MOVE]),
			TurnDeclarationsBuilder.validDeclarations()
		);

		expect(result.isRight()).toBe(true);
	});

	it('rejects a target from the actor group', () => {
		const result = TurnDeclarationsBuilder.receive(TurnDeclarationsBuilder.combat(), [
			TurnDeclarationsBuilder.declaration(PLAYER, PLAYER_MOVE, PLAYER),
			TurnDeclarationsBuilder.declaration(OPPONENT, OPPONENT_MOVE, PLAYER),
		]);

		TurnDeclarationsBuilder.expectRejected(result, {
			path: 'declarations.0.input.target.id',
			reason: 'invalid-target',
		});
	});

	it('rejects a target outside the combatant scope', () => {
		const result = TurnDeclarationsBuilder.receive(TurnDeclarationsBuilder.combat(), [
			{ actorId: PLAYER, moveId: PLAYER_MOVE, target: { id: 'opponent', scope: 'group' } },
			TurnDeclarationsBuilder.declaration(OPPONENT, OPPONENT_MOVE, PLAYER),
		]);

		TurnDeclarationsBuilder.expectRejected(result, {
			path: 'declarations.0.input.target.scope',
			reason: 'invalid-target',
		});
	});

	it('rejects a combat with more than two groups', () => {
		const result = TurnDeclarationsBuilder.receive(TurnDeclarationsBuilder.combatWithThirdGroup(), [
			TurnDeclarationsBuilder.declaration(PLAYER, PLAYER_MOVE, OPPONENT),
			TurnDeclarationsBuilder.declaration(OPPONENT, OPPONENT_MOVE, PLAYER),
		]);

		TurnDeclarationsBuilder.expectRejected(result, { path: 'combat.groups', reason: 'incompatible-contract' });
	});

	it('rejects a combat with a single group', () => {
		const result = TurnDeclarationsBuilder.receive(TurnDeclarationsBuilder.combatWithSingleGroup(), [
			TurnDeclarationsBuilder.declaration(PLAYER, PLAYER_MOVE, OPPONENT),
		]);

		TurnDeclarationsBuilder.expectRejected(result, { path: 'combat.groups', reason: 'incompatible-contract' });
		expect(
			result.getLeft().some(error => error.message === 'A Duelmon turn requires exactly two groups, received 1')
		).toBe(true);
	});

	it('rejects a group with no active combatant', () => {
		const result = TurnDeclarationsBuilder.receive(
			TurnDeclarationsBuilder.combatWithNoActiveCombatants(),
			TurnDeclarationsBuilder.validDeclarations()
		);

		TurnDeclarationsBuilder.expectRejected(result, {
			path: 'combat.groups.0.attributes.activeCombatantIds',
			reason: 'incompatible-contract',
		});
		expect(
			result
				.getLeft()
				.some(
					error =>
						error.message ===
						'A Duelmon turn group "player" requires exactly one active combatant, received 0'
				)
		).toBe(true);
	});

	it('rejects a combat with two active combatants in a group', () => {
		const result = TurnDeclarationsBuilder.receive(TurnDeclarationsBuilder.combatWithTwoActiveCombatants(), [
			TurnDeclarationsBuilder.declaration(PLAYER, PLAYER_MOVE, OPPONENT),
			TurnDeclarationsBuilder.declaration(OPPONENT, OPPONENT_MOVE, PLAYER),
		]);

		TurnDeclarationsBuilder.expectRejected(result, {
			path: 'combat.groups.0.attributes.activeCombatantIds',
			reason: 'incompatible-contract',
		});
	});

	it('does not change the combat or resolve anything when both declarations are valid', () => {
		const combatSnapshot = TurnDeclarationsBuilder.combat();
		const before = combatSnapshot.toPrimitives();
		const result = TurnDeclarationsBuilder.receive(combatSnapshot, TurnDeclarationsBuilder.validDeclarations());

		expect(result.isRight()).toBe(true);
		expect(combatSnapshot.toPrimitives()).toEqual(before);
	});

	it('does not change the combat when a declaration is rejected', () => {
		const combatSnapshot = TurnDeclarationsBuilder.combat();
		const before = combatSnapshot.toPrimitives();
		const result = TurnDeclarationsBuilder.receive(combatSnapshot, [
			TurnDeclarationsBuilder.declaration(PLAYER, PLAYER_MOVE, OPPONENT),
		]);

		expect(result.isLeft()).toBe(true);
		expect(combatSnapshot.toPrimitives()).toEqual(before);
	});
});
