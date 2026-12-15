---
name: bruno-collection
description: Keep the Bruno API collection in bruno/ in step with the API. Use when adding, changing, renaming or removing an API endpoint (route, method, path, request or response shape, auth requirement), or when editing files under bruno/. Does not cover how to write the endpoint itself (api-conventions).
---

# Bruno collection

The Bruno collection at the repository root (`bruno/`) is the source of truth for calling the API.

- When you add or change any endpoint (new route, method, path, request or response shape, auth requirement), add or update the matching `.bru` request in the same change. This is not optional.
- Mirror the API layout: one folder per feature (for example `bruno/auth/`), one `.bru` file per endpoint, named after the operation (`register.bru`, `login.bru`, `refresh.bru`).
- Use collection and environment variables for the base URL and tokens (`{{baseUrl}}`, `{{accessToken}}`); never hardcode hosts or secrets. Keep the example request body in sync with the Zod DTO.
- Deleting or renaming an endpoint means deleting or renaming its `.bru` file too.
