import { AttributeDefinitionMother } from '@pocket-forge/attribute/mother/domain';
import type { CombatActionDescriptor } from '@pocket-forge/combat-engine/domain';
import { CombatActionBindingSet } from '@pocket-forge/combat-engine/domain';
import { describe, expect, it } from 'bun:test';

import { BindingSetBuilder } from '../../support/builders/action-binding.builders';
import { TestActionCatalog } from '../../support/doubles/action.fakes';

const POWER = AttributeDefinitionMother.number({
	constraints: { max: 100, min: 0 },
	defaultValue: 10,
	key: 'power',
});

const BANNER = AttributeDefinitionMother.string({
	constraints: { maxLength: 20, minLength: 1 },
	defaultValue: 'red',
	key: 'banner',
	required: true,
});

const TACKLE: CombatActionDescriptor = {
	configDefinitions: [POWER, BANNER],
	id: 'tackle',
};

const CATALOG = new TestActionCatalog([TACKLE]);

describe('CombatActionBindingSet', () => {
	describe('create', () => {
		it('accepts valid bindings', () => {
			const result = CombatActionBindingSet.create(BindingSetBuilder.primitives(), CATALOG);

			expect(result.isRight()).toBe(true);

			const set = result.getRight();
			expect(set.bindings).toHaveLength(1);
			expect(set.bindings[0]?.moveId).toBe('move-1');
			expect(set.bindings[0]?.actionId).toBe('tackle');
			expect(set.bindings[0]?.config.toPrimitives()).toEqual({ banner: 'red', power: 40 });
		});

		it('rejects duplicate move bindings', () => {
			const result = CombatActionBindingSet.create(
				BindingSetBuilder.primitives({
					bindings: [
						{ actionId: 'tackle', config: { power: 40 }, moveId: 'move-1' },
						{ actionId: 'tackle', config: { power: 50 }, moveId: 'move-1' },
					],
				}),
				CATALOG
			);

			expect(result.isLeft()).toBe(true);
			expect(result.getLeft()[0]?.reason).toBe('duplicate-action-binding');
		});

		it('rejects unknown actions', () => {
			const result = CombatActionBindingSet.create(
				BindingSetBuilder.primitives({ bindings: [{ actionId: 'missing', config: {}, moveId: 'move-1' }] }),
				CATALOG
			);

			expect(result.isLeft()).toBe(true);
			expect(result.getLeft()[0]?.reason).toBe('unknown-action');
		});

		it('rejects invalid configuration', () => {
			const result = CombatActionBindingSet.create(
				BindingSetBuilder.primitives({
					bindings: [{ actionId: 'tackle', config: { power: 500 }, moveId: 'move-1' }],
				}),
				CATALOG
			);

			expect(result.isLeft()).toBe(true);
			expect(result.getLeft()[0]?.reason).toBe('invalid-config');
		});

		it('rejects empty move ids', () => {
			const result = CombatActionBindingSet.create(
				BindingSetBuilder.primitives({ bindings: [{ actionId: 'tackle', config: {}, moveId: '' }] }),
				CATALOG
			);

			expect(result.isLeft()).toBe(true);
			expect(result.getLeft()[0]?.reason).toBe('invalid-move-id');
		});

		it('rejects empty action ids', () => {
			const result = CombatActionBindingSet.create(
				BindingSetBuilder.primitives({ bindings: [{ actionId: '', config: {}, moveId: 'move-1' }] }),
				CATALOG
			);

			expect(result.isLeft()).toBe(true);
			expect(result.getLeft()[0]?.reason).toBe('invalid-action-id');
		});
	});

	describe('fromPrimitives', () => {
		it('hydrates without validating', () => {
			const source = BindingSetBuilder.primitives();
			const set = CombatActionBindingSet.fromPrimitives(source);

			expect(set.toPrimitives()).toEqual(source);
		});
	});

	describe('find', () => {
		it('finds a binding by move id', () => {
			const set = CombatActionBindingSet.create(BindingSetBuilder.primitives(), CATALOG).getRight();

			expect(set.find('move-1')?.actionId).toBe('tackle');
			expect(set.find('missing')).toBeUndefined();
		});
	});
});
