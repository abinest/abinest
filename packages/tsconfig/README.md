# @abinest/tsconfig

Shared TypeScript configurations for abinest projects.

## Install

```sh
pnpm add -D @abinest/tsconfig
```

The `@abinest` scope is served by GitHub Packages and needs a token. See [Packages](https://abinest.github.io/docs/reference/packages).

## Usage

Extend one of the presets from your `tsconfig.json`:

```json
{ "extends": "@abinest/tsconfig/base.json" }
```

Available presets: `base.json`, `library.json`, `nest.json`, `vue.json` and `nuxt.json`.

## License

Apache-2.0
