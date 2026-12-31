import { DuelmonCombatInput, DuelmonTarget, DuelmonTurnDeclaration } from '@pocket-forge/duelmon/domain';
import { describe, expect, it } from 'bun:test';

import { CombatStartBuilder } from '../../support/builders/combat-start.builders';
import DuelmonCombatBuilder from '../../support/builders/duelmon-combat.builders';
import { TurnDeclarationBuilder } from '../../support/builders/turn-declaration.builders';
import CombatAccessors from '../../support/helpers/combat.accessors';

const ACTOR_ID = 'combatant-a';
const TARGET_ID = 'combatant-b';
const THIRD_ID = 'combatant-c';
const PLAYER = 'player-emberling';
const OPPONENT = 'opponent-aquafin';
const PLAYER_MOVE = 'ember-burst';
const OTHER_MOVE = 'tackle';

describe('DuelmonTurnDeclaration', () => {
	it('returns the validated actor, Move, target, and write path', () => {
		const result = TurnDeclarationBuilder.validate(DuelmonCombatBuilder.useMoveCombat());

		expect(result.isRight()).toBe(true);

		const declaration = result.getRight();

		expect(declaration.actor.id).toBe(ACTOR_ID);
		expect(declaration.move.id).toBe('ember-burst');
		expect(declaration.moveId).toBe('ember-burst');
		expect(declaration.target.id).toBe(TARGET_ID);
		expect(declaration.resolvedTarget.combatant?.id).toBe(TARGET_ID);
	});

	it('rejects a known Move with no uses left', () => {
		const combat = DuelmonCombatBuilder.withMovePpCurrent(CombatStartBuilder.started(), PLAYER, PLAYER_MOVE, 0);
		const before = combat.toPrimitives();
		const result = TurnDeclarationBuilder.validate(combat, PLAYER, PLAYER_MOVE, OPPONENT);

		expect(result.isLeft()).toBe(true);

		if (result.isRight()) {
			return;
		}

		expect(CombatAccessors.failureIds(result.getLeft())).toEqual([
			'rejected at input.moveId: Move "ember-burst" has no uses left',
		]);
		expect(combat.toPrimitives()).toEqual(before);
	});

	it('keeps the other known Moves declarable when one has no uses left', () => {
		const combat = DuelmonCombatBuilder.withMovePpCurrent(CombatStartBuilder.started(), PLAYER, PLAYER_MOVE, 0);
		const result = TurnDeclarationBuilder.validate(combat, PLAYER, OTHER_MOVE, OPPONENT);

		expect(result.isRight()).toBe(true);
	});

	it('rejects a target from the actor group', () => {
		const result = TurnDeclarationBuilder.validate(
			DuelmonCombatBuilder.useMoveCombat(),
			ACTOR_ID,
			'ember-burst',
			ACTOR_ID
		);

		expect(result.isLeft()).toBe(true);
		expect(result.getLeft()[0]?.reason).toBe('invalid-target');
		expect(result.getLeft()[0]?.path).toBe('input.target.id');
	});

	it('rejects an active target from a third group', () => {
		const result = TurnDeclarationBuilder.validate(
			TurnDeclarationBuilder.combatWithThirdGroup(),
			ACTOR_ID,
			'ember-burst',
			THIRD_ID
		);

		expect(result.isLeft()).toBe(true);
		expect(result.getLeft()[0]?.reason).toBe('invalid-target');
		expect(result.getLeft()[0]?.path).toBe('input.target.id');
	});

	it('rejects a non-combatant target scope', () => {
		const result = DuelmonTurnDeclaration.validate(
			DuelmonCombatBuilder.catalog(),
			DuelmonCombatBuilder.useMoveCombat(),
			DuelmonCombatInput.create(ACTOR_ID, 'ember-burst', DuelmonTarget.create('combat'))
		);

		expect(result.isLeft()).toBe(true);
		expect(result.getLeft()[0]?.reason).toBe('invalid-target');
		expect(result.getLeft()[0]?.path).toBe('input.target.scope');
	});
});
