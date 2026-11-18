# @abinest/eslint-config

Shared ESLint flat config for abinest projects (TypeScript and Prettier).

## Install

```sh
pnpm add -D @abinest/eslint-config
```

The `@abinest` scope is served by GitHub Packages and needs a token. See [Packages](https://abinest.github.io/docs/reference/packages).

## Usage

Use it as the base of your `eslint.config.mjs`:

```js
import base from "@abinest/eslint-config";

export default [...base];
```

`eslint` and `prettier` are peer dependencies.

## License

Apache-2.0
