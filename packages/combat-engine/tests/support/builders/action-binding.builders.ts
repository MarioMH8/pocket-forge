import type { CombatActionBindingSetPrimitives } from '@pocket-forge/combat-engine/domain';
import { CombatActionBindingSet } from '@pocket-forge/combat-engine/domain';

import { TestActionResolver } from '../doubles/action.fakes';

class ResolverBuilder {
	static actionBindings(overrides?: Partial<CombatActionBindingSetPrimitives>): CombatActionBindingSet {
		const primitives: CombatActionBindingSetPrimitives = {
			bindings: [{ actionId: 'tackle', config: {}, moveId: 'move-1' }],
			...overrides,
		};

		return CombatActionBindingSet.create(primitives, new TestActionResolver().actions).getRight();
	}
}

class BindingSetBuilder {
	static primitives(overrides?: Partial<CombatActionBindingSetPrimitives>): CombatActionBindingSetPrimitives {
		return {
			bindings: [{ actionId: 'tackle', config: { power: 40 }, moveId: 'move-1' }],
			...overrides,
		};
	}
}

export { BindingSetBuilder, ResolverBuilder };
