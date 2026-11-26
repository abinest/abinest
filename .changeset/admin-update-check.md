---
"@abinest/contracts": minor
"@abinest/api": minor
---

Admins see a banner in the panel when a newer stable abinest release is available. It links to the release notes, and each admin can dismiss it for that version. The API checks the GitHub releases of `abinest/abinest` only when an admin opens the panel, at most once a day, and sends no token or instance data. The new admin-only endpoint is `GET /system/update`, and the preferences document gains the admin-only `system.dismissedUpdateVersion` key.
