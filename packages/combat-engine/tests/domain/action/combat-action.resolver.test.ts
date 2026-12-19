import { CombatMother } from '@pocket-forge/combat/mother/domain';
import { describe, expect, it } from 'bun:test';

import { ResolverBuilder } from '../../support/builders/action-binding.builders';
import { TestActionResolver } from '../../support/doubles/action.fakes';

const RESOLVER = new TestActionResolver();

describe('CombatActionResolver', () => {
	describe('resolve', () => {
		it('returns a transition with ordered serializable events', () => {
			const combat = CombatMother.create();

			const result = RESOLVER.resolve({
				actionBindings: ResolverBuilder.actionBindings(),
				combat,
				input: 'resolve',
			});

			expect(result.isRight()).toBe(true);

			const transition = result.getRight();
			expect(transition.combat).not.toBe(combat);
			expect(transition.combat.id).toBe(combat.id);
			expect(transition.events).toHaveLength(1);
			expect(transition.events[0]?.type).toBe('action-resolved');
		});

		it('replays deterministically from the same combat snapshot', () => {
			const combat = CombatMother.create();
			const context = { actionBindings: ResolverBuilder.actionBindings(), combat, input: 'resolve' };

			const first = RESOLVER.resolve(context).getRight();
			const second = RESOLVER.resolve(context).getRight();

			expect(first.events).toEqual(second.events);
			expect(first.combat.randomPocket.toPrimitives()).toEqual(second.combat.randomPocket.toPrimitives());
			expect(first.combat.randomPocket.state).not.toBe(combat.randomPocket.state);
		});

		it('rejects invalid input without producing a successor', () => {
			const combat = CombatMother.create();
			const before = combat.toPrimitives();

			const result = RESOLVER.resolve({
				actionBindings: ResolverBuilder.actionBindings(),
				combat,
				input: 'unsupported',
			});

			expect(result.isLeft()).toBe(true);
			expect(result.getLeft()[0]?.reason).toBe('invalid-input');
			expect(combat.toPrimitives()).toEqual(before);
		});

		it('rejects a missing binding without producing a successor', () => {
			const combat = CombatMother.create();
			const before = combat.toPrimitives();

			const result = RESOLVER.resolve({
				actionBindings: ResolverBuilder.actionBindings({ bindings: [] }),
				combat,
				input: 'resolve',
			});

			expect(result.isLeft()).toBe(true);
			expect(result.getLeft()[0]?.reason).toBe('invalid-action');
			expect(combat.toPrimitives()).toEqual(before);
		});
	});
});
