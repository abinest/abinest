import { isIP } from "node:net";

/** IPv6 counts by /64, the smallest block a client is normally given. */
export function normalizeClientAddress(ip: string | undefined): string {
  const address = ip?.split("%")[0] ?? "";
  const version = isIP(address);
  // `req.ip` can be any X-Forwarded-For text, which must not become a key of its own.
  if (version === 0) {
    return "unknown";
  }
  if (version === 4) {
    return address;
  }

  const groups = ipv6Groups(address);
  const mapped = groups.slice(0, 5).every((group) => group === 0) && groups[5] === 0xffff;
  if (mapped) {
    return [groups[6] >> 8, groups[6] & 0xff, groups[7] >> 8, groups[7] & 0xff].join(".");
  }
  return `${groups
    .slice(0, 4)
    .map((group) => group.toString(16))
    .join(":")}::/64`;
}

function ipv6Groups(address: string): number[] {
  // The URL parser returns the canonical form: hex groups only, with at most one "::".
  const canonical = new URL(`http://[${address}]`).hostname.slice(1, -1);
  const [head, tail = []] = canonical.split("::").map((part) => (part ? part.split(":") : []));
  const gap = Array<string>(8 - head.length - tail.length).fill("0");
  return [...head, ...gap, ...tail].map((group) => Number.parseInt(group, 16));
}
