const ipv4Regex =
  /^(25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.(25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.(25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.(25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)$/;
const ipv6Regex =
  /^(([0-9a-fA-F]{1,4}:){7,7}[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,7}:|([0-9a-fA-F]{1,4}:){1,6}:[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,5}(:[0-9a-fA-F]{1,4}){1,2}|([0-9a-fA-F]{1,4}:){1,4}(:[0-9a-fA-F]{1,4}){1,3}|([0-9a-fA-F]{1,4}:){1,3}(:[0-9a-fA-F]{1,4}){1,4}|([0-9a-fA-F]{1,4}:){1,2}(:[0-9a-fA-F]{1,4}){1,5}|[0-9a-fA-F]{1,4}:((:[0-9a-fA-F]{1,4}){1,6})|:((:[0-9a-fA-F]{1,4}){1,7}|:)|fe80:(:[0-9a-fA-F]{0,4}){0,4}%[0-9a-zA-Z]{1,}|::(ffff(:0{1,4}){0,1}:){0,1}((25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9])\.){3,3}(25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9])|([0-9a-fA-F]{1,4}:){1,4}:((25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9])\.){3,3}(25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9]))$/;
const macRegex = /^([0-9A-Fa-f]{2}:){5}([0-9A-Fa-f]{2})$/;

// Check if a string is a valid IEEE 802 MAC address
// Accepts colon notation only (e.g. 52:54:00:11:22:33)
export function IsValidMac(mac: string): boolean {
  return macRegex.test(mac);
}

// Generate a random unicast MAC address with standard QEMU/KVM prefix (52:54:00) by default
export function GenerateRandomMac(prefix = '52:54:00'): string {
  const cleanPrefix = prefix.replace(/-+/g, ':').toLowerCase();
  const prefixParts = cleanPrefix ? cleanPrefix.split(':').filter(Boolean) : [];
  const needed = 6 - prefixParts.length;
  const randomParts: string[] = [];
  for (let i = 0; i < needed; i++) {
    const byte = Math.floor(Math.random() * 256);
    if (prefixParts.length === 0 && i === 0) {
      // Ensure locally administered unicast (bit 0 is 0, bit 1 is 1)
      const unicastByte = (byte & 0xfe) | 0x02;
      randomParts.push(unicastByte.toString(16).padStart(2, '0'));
    } else {
      randomParts.push(byte.toString(16).padStart(2, '0'));
    }
  }
  return [...prefixParts, ...randomParts].join(':');
}

// Check if an ip is a valid IPv4 address
// Return true if it's valid, false otherwise
export function IsValidIPv4(ip: string): boolean {
  return ipv4Regex.test(ip);
}

// Check if an ip is a valid IP address (IPv4 or IPv6)
// Return true is it's valid, false otherwise
export function IsValidIp(ip: string): boolean {
  return ipv4Regex.test(ip) || ipv6Regex.test(ip);
}

// Return the entry of a (possibly comma-separated) CIDR matching the IP version
export function CidrForVersion(cidr: string, version: 4 | 6): string | undefined {
  return cidr
    .split(',')
    .map(c => c.trim())
    .find(c => (version === 4 ? c.includes('.') : c.includes(':')));
}

// Network address part of a CIDR (strip the /prefix), used as input placeholder
export function CidrNetworkAddress(cidr: string): string {
  return cidr.split('/')[0].trim();
}

// Check if a IP is contains by the CIDR range (can be a comma-separated list of ranges)
// Return true is it's inside, false otherwise
export function IsIPinRange(range: string, ip: string): boolean {
  if (!IsValidIp(ip)) {
    return false;
  }

  const ranges = range.split(',').map(r => r.trim());

  return ranges.some(r => {
    if (!r.includes('/')) {
      return false;
    }

    const [rangeIp, prefixStr] = r.split('/');
    const prefix = parseInt(prefixStr, 10);

    if (!IsValidIp(rangeIp)) {
      return false;
    }

    const isIpv4 = ip.includes('.');
    const isRangeIpv4 = rangeIp.includes('.');
    if (isIpv4 !== isRangeIpv4) {
      return false;
    }

    if (isIpv4) {
      const ipToUint32 = (addr: string) =>
        addr.split('.').reduce((acc, octet) => (acc << 8) + parseInt(octet, 10), 0) >>> 0;

      const ipInt = ipToUint32(ip);
      const rangeInt = ipToUint32(rangeIp);

      const mask = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;

      return (ipInt & mask) === (rangeInt & mask);
    } else {
      const ipv6ToBigInt = (addr: string) => {
        let fullAddr = addr;
        if (addr.includes('::')) {
          const parts = addr.split('::');
          const left = parts[0].split(':').filter(s => s !== '');
          const right = parts[1].split(':').filter(s => s !== '');
          const middle = Array(8 - (left.length + right.length)).fill('0');
          fullAddr = [...left, ...middle, ...right].join(':');
        }
        const parts = fullAddr.split(':');
        if (parts.length !== 8) {
          // Handle cases where :: was at the beginning or end and created empty strings
          const filtered = parts.filter(s => s !== '');
          while (filtered.length < 8) filtered.push('0');
          return filtered.reduce((acc, part) => (acc << 16n) + BigInt(parseInt(part, 16)), 0n);
        }
        return parts.reduce((acc, part) => (acc << 16n) + BigInt(parseInt(part || '0', 16)), 0n);
      };

      try {
        const ipInt = ipv6ToBigInt(ip);
        const rangeInt = ipv6ToBigInt(rangeIp);
        const mask = prefix === 0 ? 0n : ((1n << 128n) - 1n) ^ ((1n << BigInt(128 - prefix)) - 1n);

        return (ipInt & mask) === (rangeInt & mask);
      } catch {
        return false;
      }
    }
  });
}

export function CidrOverlaps(a: string, b: string): boolean {
  const parse = (cidr: string) => {
    const [ip, prefixStr, ...rest] = cidr.trim().split('/');
    if (rest.length > 0 || !ip || !/^\d{1,3}$/.test(prefixStr ?? '') || !IsValidIp(ip)) {
      return null;
    }
    const isIpv4 = IsValidIPv4(ip);
    if (ip.includes('.') && !isIpv4) {
      return null;
    }
    return parseInt(prefixStr, 10) <= (isIpv4 ? 32 : 128) ? ip : null;
  };

  const ipA = parse(a);
  const ipB = parse(b);
  if (!ipA || !ipB) {
    return false;
  }
  return IsIPinRange(a.trim(), ipB) || IsIPinRange(b.trim(), ipA);
}

export function OverlappedRanges<T extends { cidr: string }>(cidrs: string, ranges: readonly T[]): T[] {
  const entries = cidrs
    .split(',')
    .map(c => c.trim())
    .filter(c => c);
  return ranges.filter(r => entries.some(c => CidrOverlaps(c, r.cidr)));
}

// Generate a random address in the load balancer virtual IP range (198.18.0.0/16, SPX RFC008),
// skipping the network and broadcast-like .0 and .255 host bytes.
export function GenerateRandomVirtualIp(): string {
  const third = Math.floor(Math.random() * 256);
  const fourth = 1 + Math.floor(Math.random() * 254);
  return `198.18.${third}.${fourth}`;
}
