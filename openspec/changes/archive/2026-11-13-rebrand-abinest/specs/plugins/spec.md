# Spec Delta

## RENAMED Requirements

- FROM: `### Requirement: Abitrack watch only rebuilds dist`
- TO: `### Requirement: Abinest watch only rebuilds dist`

## MODIFIED Requirements

### Requirement: Abinest watch only rebuilds dist
The plugin bundler command `abinest watch` MUST bundle `src/index.ts` to ESM `dist/index.js` using the same rules as `build` and MUST rebuild that file when the plugin source changes. It MUST NOT signal the API host or write files outside that plugin root.

#### Scenario: Source save emits dist
- **WHEN** `abinest watch` is running in a valid plugin root and `src/index.ts` changes
- **THEN** `dist/index.js` is rewritten and the process stays in watch mode

#### Scenario: Watch does not notify the host
- **WHEN** `abinest watch` rebuilds `dist/index.js`
- **THEN** it does not write files outside that plugin root
