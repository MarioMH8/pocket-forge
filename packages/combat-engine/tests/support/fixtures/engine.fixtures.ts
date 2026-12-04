import type { AttributeValues } from '@pocket-forge/attribute/domain';
import type { Combat, CombatPrimitives } from '@pocket-forge/combat/domain';
import { Combat as CombatEntity } from '@pocket-forge/combat/domain';
import type { CombatActionBindingSetPrimitives, CombatEvent, CombatRule } from '@pocket-forge/combat-engine/domain';
import { CombatActionBindingSet, CombatEngine, CombatSetup } from '@pocket-forge/combat-engine/domain';

import type { FakeActionResolver } from '../doubles/engine.fakes';
import { FakeActionCatalog } from '../doubles/engine.fakes';

class EngineFakes {
	static actionBindings(overrides?: Partial<CombatActionBindingSetPrimitives>): CombatActionBindingSet {
		return CombatActionBindingSet.create(
			{
				bindings: [{ actionId: 'tackle', config: {}, moveId: 'move-1' }],
				...overrides,
			},
			new FakeActionCatalog()
		).getRight();
	}
}

class EngineFixture {
	static engineWith(rules: readonly CombatRule[], resolver: FakeActionResolver): CombatEngine {
		return new CombatEngine(
			CombatSetup.create({ actionBindings: EngineFakes.actionBindings(), actions: resolver, rules })
		);
	}

	static event(sequence: number, type = 'tackle'): CombatEvent {
		return { payload: {}, sequence, type };
	}

	static withAttributes(combat: Combat, attributes: AttributeValues): Combat {
		return CombatEntity.fromPrimitives({ ...combat.toPrimitives(), attributes });
	}

	static withId(combat: Combat, id: string): Combat {
		return CombatEntity.fromPrimitives({ ...combat.toPrimitives(), id });
	}

	static withStatus(combat: Combat, status: CombatPrimitives['status']): Combat {
		return CombatEntity.fromPrimitives({ ...combat.toPrimitives(), status });
	}
}

export { EngineFakes, EngineFixture };
