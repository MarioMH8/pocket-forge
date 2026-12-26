import { ModifyAttributeConfig } from '@pocket-forge/duelmon/domain';
import { describe, expect, it } from 'bun:test';

import { ActionCatalogBuilder } from '../../support/builders/action.builders';

describe('duelmon combat catalog', () => {
	it('accepts authored bindings that match the catalog', () => {
		expect(ActionCatalogBuilder.create([ActionCatalogBuilder.binding()]).isRight()).toBe(true);
	});

	it('rejects a binding with an unknown action id', () => {
		const result = ActionCatalogBuilder.create([ActionCatalogBuilder.binding({ actionId: 'unknown' })]);

		expect(result.isLeft()).toBe(true);
		expect(result.getLeft()[0]?.reason).toBe('unknown-action');
	});

	it('rejects a config that misses a required value', () => {
		const result = ActionCatalogBuilder.create([
			ActionCatalogBuilder.binding({
				config: { [ModifyAttributeConfig.KEYS.attributeKey]: 'power' },
			}),
		]);

		expect(result.isLeft()).toBe(true);
		expect(result.getLeft()[0]?.reason).toBe('invalid-config');
	});

	it('rejects a duplicated action binding', () => {
		const result = ActionCatalogBuilder.create([ActionCatalogBuilder.binding(), ActionCatalogBuilder.binding()]);

		expect(result.isLeft()).toBe(true);
		expect(result.getLeft()[0]?.reason).toBe('duplicate-action-binding');
	});
});
