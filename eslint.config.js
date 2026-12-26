import hexadrop from '@hexadrop/eslint-config';

/**
 * tests/support is package-internal: no package or plugin may import another one's support code.
 * The TypeScript rule is used because flat config replaces `no-restricted-imports` options, and the
 * Combat and Combat Engine boundary blocks below must keep applying to their own tests/support.
 *
 * @type {{ group: [string, ...string[]]; message: string }[]}
 */
const testsSupportImportPatterns = [
	{
		group: ['@pocket-forge/*/tests/*', '@pocket-forge/*/tests/**'],
		message: 'tests/support is package-internal; promote pure data to mother/ instead.',
	},
];

export default hexadrop(
	{
		rules: {
			'import/no-unresolved': [
				'error',
				{
					ignore: ['@pocket-forge/*', 'bun:test', 'astro:content'],
				},
			],
			'unicorn/name-replacements': [
				'error',
				{
					allowList: {
						application: true,
						Application: true,
						env: true,
						Environment: true,
						props: true,
						Props: true,
						repository: true,
						Repository: true,
					},
				},
			],
		},
		typescript: ['tsconfig.json', 'apps/docs/tsconfig.json'],
	},
	{
		files: ['**/mock/**/index.ts', '**/mother/**/index.ts'],
		rules: {
			'import/prefer-default-export': 'off',
		},
	},
	{
		// Flat config replaces rule options, so the base selectors are kept alongside the builder guard.
		files: ['**/tests/**/*.test.ts'],
		rules: {
			'no-restricted-syntax': [
				'error',
				'DebuggerStatement',
				'LabeledStatement',
				'WithStatement',
				'TSEnumDeclaration[const=true]',
				'TSExportAssignment',
				{
					message: 'Move reusable builders to tests/support/builders.',
					selector: 'ClassDeclaration[id.name=/Fixture$/], ClassDeclaration[id.name=/Builder$/]',
				},
			],
		},
	},
	{
		files: ['**/tests/support/**/*.ts'],
		rules: {
			'typescript/no-restricted-imports': ['error', { patterns: testsSupportImportPatterns }],
		},
	},
	{
		// Flat config replaces rule options, so the package-internal pattern is repeated here.
		files: ['**/tests/support/builders/**/*.ts', '**/tests/support/helpers/**/*.ts'],
		rules: {
			'typescript/no-restricted-imports': [
				'error',
				{
					patterns: [
						...testsSupportImportPatterns,
						{ group: ['bun:test'], message: 'Assertions belong in tests/support/assertions.' },
					],
				},
			],
		},
	},
	{
		files: ['**/*.md/**/*'],
		rules: {
			'import/no-unresolved': 'off',
		},
	},
	{
		files: ['packages/species/mother/domain/species.mother.ts'],
		rules: {
			'typescript/no-non-null-assertion': 'off',
		},
	},
	{
		files: ['packages/combat/**/*.ts'],
		rules: {
			'no-restricted-imports': [
				'error',
				{
					patterns: [
						{
							group: ['@pocket-forge/combat-engine', '@pocket-forge/combat-engine/*'],
							message:
								'Combat state cannot depend on the Combat Engine. The engine depends on combat, never the reverse.',
						},
						{
							group: ['@pocket-forge/duelmon', '@pocket-forge/duelmon/*'],
							message:
								'The neutral Combat core cannot depend on Duelmon implementations. Move this logic into plugins/duelmon.',
						},
					],
				},
			],
		},
	},
	{
		files: ['packages/combat-engine/**/*.ts'],
		rules: {
			'no-restricted-imports': [
				'error',
				{
					patterns: [
						{
							group: ['@pocket-forge/duelmon', '@pocket-forge/duelmon/*'],
							message:
								'The neutral Combat Engine cannot depend on Duelmon implementations. Move this logic into plugins/duelmon.',
						},
					],
				},
			],
		},
	},
	{
		files: ['apps/docs/src/content.config.ts'],
		rules: {
			'import/prefer-default-export': 'off',
		},
	},
	{
		files: ['apps/docs/scripts/*'],
		rules: {
			'no-cond-assign': 'off',
			'no-console': 'off',
		},
	}
);
