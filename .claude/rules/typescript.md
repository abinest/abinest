---
paths:
  - "**/*.ts"
  - "**/*.tsx"
  - "**/*.vue"
---

# TypeScript & Imports

## Types
- No `any` (warns). Model unknown data with `unknown` + narrowing or a Zod schema.
- Use **inline type imports**: `import { type Foo } from "./foo"` (not a separate `import type` line).
- Prefer `const`; use `object-shorthand`; use `===` (`eqeqeq: smart`).

## Async
- Never leave a floating promise (lint = error). `await` it, or explicitly `void` it (e.g. `void bootstrap()`).
- Do not pass an `async` function where a sync callback is expected.

## Imports ordering
Ordered groups with a blank line between each: builtin → external → internal → parent → sibling → index → type.
Alphabetized, no duplicates, imports first, newline after the import block.

```typescript
import { randomBytes } from "node:crypto";

import { Injectable } from "@nestjs/common";

import { PrismaService } from "../prisma/prisma.service";

import { type LoginDto } from "./dto/login.dto";
```

## Logging
- No `console.log` (only `console.warn`/`console.error` are allowed by lint). Prefer the framework logger.
- Prefix unused-but-required vars/args with `_` to satisfy the linter.
