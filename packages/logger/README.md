# @abinest/logger

Shared Pino logger configuration for abinest: structured JSON in production, pretty output in development, secret redaction and correlation fields.

## Install

```sh
pnpm add @abinest/logger
```

The `@abinest` scope is served by GitHub Packages and needs a token. See [Packages](https://abinest.github.io/docs/reference/packages).

## Usage

```ts
import { createLogger } from "@abinest/logger";
```

It also exports `createPinoOptions`, the default redaction paths (`DEFAULT_REDACT_PATHS`) and the log field names `LOG_FIELD_USER_ID` and `LOG_FIELD_TRACE_ID`.

## License

Apache-2.0
