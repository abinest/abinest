---
"@abinest/contracts": minor
"@abinest/api": minor
"@abinest/panel": minor
---

Failed sign-ins, registrations and password changes are limited. The limits are on after the upgrade, with their defaults.

- Admins change them under Settings > Security > Sign-in protection. They are fields of the `security` settings group and apply without a restart:
  - `maxFailedLogins` (3 to 10, default 5): failed sign-ins for one account from one IP address before a block.
  - `lockoutMinutes` (5 to 30, default 15): how long that block and the password change block last.
  - `maxFailedLoginsPerIp` (20 to 1000, default 50): failed sign-ins per IP address per hour.
  - `maxRegistrationsPerIp` (1 to 1000, default 5): new accounts per IP address per hour.
  - `maxFailedPasswordChanges` (3 to 10, default 5): wrong current passwords before a block.
- Two limits are fixed at 100 per hour: failed sign-ins for one account from all addresses together, and failed password changes by one user.
- `POST /api/v1/auth/login`, `POST /api/v1/auth/register` and `POST /api/v1/auth/password/change` answer `429` with `RATE_LIMITED` and a `Retry-After` header in seconds. A blocked sign-in is refused even with the correct password.
- At most two passwords are hashed at once and twenty more wait for up to five seconds. A request beyond that also gets `429`.
- The IP limits count the address that one trusted proxy reports. Without a reverse proxy a client can forge it, and behind two proxies or Swarm's ingress network many people share one address.
- The counters are kept in Redis when `REDIS_URL` is set, and in the API's memory otherwise.
