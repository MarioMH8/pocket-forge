import { describe, expect, it } from 'bun:test';

import { TurnDeclarationFixture } from '../support/fixtures/turn-declaration.fixtures';

const PLAYER = 'player-emberling';
const OPPONENT = 'opponent-aquafin';
const PLAYER_MOVE = 'ember-burst';
const OPPONENT_MOVE = 'aqua-burst';
const RESERVE_PLAYER = 'player-reserve';
const RESERVE_OPPONENT = 'opponent-reserve';

describe('Phase 1 turn declaration product scenarios', () => {
	it('accepts a declaration from the active combatant against the active opponent', () => {
		const combat = TurnDeclarationFixture.startCombat();
		const before = combat.toPrimitives();
		const result = TurnDeclarationFixture.declare(
			combat,
			TurnDeclarationFixture.declaration(PLAYER, PLAYER_MOVE, OPPONENT)
		);

		expect(result.isRight()).toBe(true);
		expect(combat.toPrimitives()).toEqual(before);
	});

	it('rejects an unknown actor and keeps the combat intact', () => {
		const combat = TurnDeclarationFixture.startCombat();
		const before = combat.toPrimitives();
		const result = TurnDeclarationFixture.declare(
			combat,
			TurnDeclarationFixture.declaration('missing-actor', PLAYER_MOVE, OPPONENT)
		);

		TurnDeclarationFixture.expectRejected(result, { path: 'input.actorId', reason: 'invalid-input' });
		expect(combat.toPrimitives()).toEqual(before);
	});

	it('rejects an inactive actor and keeps the combat intact', () => {
		const combat = TurnDeclarationFixture.resolverCombatWithReserves();
		const before = combat.toPrimitives();
		const result = TurnDeclarationFixture.declare(
			combat,
			TurnDeclarationFixture.declaration(RESERVE_PLAYER, PLAYER_MOVE, OPPONENT)
		);

		TurnDeclarationFixture.expectRejected(result, { path: 'input.actorId', reason: 'rejected' });
		expect(combat.toPrimitives()).toEqual(before);
	});

	it('rejects an unknown Move and keeps the combat intact', () => {
		const combat = TurnDeclarationFixture.startCombat();
		const before = combat.toPrimitives();
		// The binding exists so the declaration reaches catalog validation instead of failing at binding lookup.
		const result = TurnDeclarationFixture.declare(
			combat,
			TurnDeclarationFixture.declaration(PLAYER, 'missing-move', OPPONENT),
			TurnDeclarationFixture.bindings([PLAYER_MOVE, 'missing-move'])
		);

		TurnDeclarationFixture.expectRejected(result, { path: 'input.moveId', reason: 'invalid-input' });
		expect(combat.toPrimitives()).toEqual(before);
	});

	it('rejects a catalog Move the creature does not know and keeps the combat intact', () => {
		const combat = TurnDeclarationFixture.startCombat();
		const before = combat.toPrimitives();
		const result = TurnDeclarationFixture.declare(
			combat,
			TurnDeclarationFixture.declaration(PLAYER, OPPONENT_MOVE, OPPONENT),
			TurnDeclarationFixture.bindings([OPPONENT_MOVE])
		);

		TurnDeclarationFixture.expectRejected(result, { path: 'input.moveId', reason: 'rejected' });
		expect(combat.toPrimitives()).toEqual(before);
	});

	it('rejects the actor itself as target and keeps the combat intact', () => {
		const combat = TurnDeclarationFixture.startCombat();
		const before = combat.toPrimitives();
		const result = TurnDeclarationFixture.declare(
			combat,
			TurnDeclarationFixture.declaration(PLAYER, PLAYER_MOVE, PLAYER)
		);

		TurnDeclarationFixture.expectRejected(result, { path: 'input.target.id', reason: 'invalid-target' });
		expect(combat.toPrimitives()).toEqual(before);
	});

	it('rejects an inactive opposing target and keeps the combat intact', () => {
		const combat = TurnDeclarationFixture.resolverCombatWithReserves();
		const before = combat.toPrimitives();
		const result = TurnDeclarationFixture.declare(
			combat,
			TurnDeclarationFixture.declaration(PLAYER, PLAYER_MOVE, RESERVE_OPPONENT)
		);

		TurnDeclarationFixture.expectRejected(result, { path: 'input.target.id', reason: 'invalid-target' });
		expect(combat.toPrimitives()).toEqual(before);
	});

	it('rejects an absent declaration and keeps the combat intact', () => {
		const combat = TurnDeclarationFixture.startCombat();
		const before = combat.toPrimitives();
		const result = TurnDeclarationFixture.declare(combat, {
			actorId: PLAYER,
			target: { id: OPPONENT, scope: 'combatant' },
		});

		TurnDeclarationFixture.expectRejected(result, { path: 'input.moveId', reason: 'invalid-input' });
		expect(combat.toPrimitives()).toEqual(before);
	});

	it('accepts a declaration from each active combatant without resolving the turn', () => {
		const combat = TurnDeclarationFixture.startCombat();
		const before = combat.toPrimitives();
		/*
		 * The plugin validates each declaration independently against the same unchanged combat. The
		 * turn set and turn service are separate contracts; this test only proves the plugin boundary
		 * applies no transition.
		 */
		const player = TurnDeclarationFixture.declare(
			combat,
			TurnDeclarationFixture.declaration(PLAYER, PLAYER_MOVE, OPPONENT)
		);
		const opponent = TurnDeclarationFixture.declare(
			combat,
			TurnDeclarationFixture.declaration(OPPONENT, OPPONENT_MOVE, PLAYER)
		);

		expect(player.isRight()).toBe(true);
		expect(opponent.isRight()).toBe(true);
		expect(combat.toPrimitives()).toEqual(before);
	});
});
