import ipaddr from 'ipaddr.js';

type Address = ipaddr.IPv4 | ipaddr.IPv6;
type Network = [Address, number];

const localRanges = new Set<string>(['private', 'uniqueLocal', 'loopback', 'linkLocal']);

export class TrustedProxies {
  readonly #networks: Network[];

  /** Accepts single addresses and CIDR ranges, separated by commas. */
  constructor(setting: string) {
    const entries = setting.split(',').map((entry) => entry.trim());
    this.#networks = entries.filter(Boolean).map(parseNetwork);
  }

  /**
   * Walks the forwarding chain from our side outwards and stops at the first
   * address that is not our own proxy. Anything further left was supplied by that
   * client and could be invented.
   */
  resolveClient(peer: string, forwardedFor: string | null): string {
    let client = ipaddr.process(peer);
    const hops = forwardedFor?.split(',').map((hop) => hop.trim()) ?? [];
    while (this.#includes(client)) {
      const previous = hops.pop();
      if (previous === undefined || !ipaddr.isValid(previous)) break;
      client = ipaddr.process(previous);
    }
    return client.toString();
  }

  /**
   * Recognises a proxy that is missing from the settings: a neighbour on a private
   * network that passes on somebody else's address. All visitors then look like one.
   */
  isMissingProxy(peer: string, forwardedFor: string | null): boolean {
    const address = ipaddr.process(peer);
    return forwardedFor !== null && localRanges.has(address.range()) && !this.#includes(address);
  }

  #includes(address: Address): boolean {
    return this.#networks.some(
      (network) => network[0].kind() === address.kind() && address.match(network)
    );
  }
}

function parseNetwork(entry: string): Network {
  if (entry.includes('/')) return ipaddr.parseCIDR(entry);
  const address = ipaddr.process(entry);
  return [address, address.kind() === 'ipv4' ? 32 : 128];
}

/** One IPv6 customer usually controls a whole /64, so those addresses share a limit. */
export function rateLimitKey(address: string): string {
  const parsed = ipaddr.process(address);
  if (parsed.kind() === 'ipv4') return parsed.toString();
  return `${ipaddr.IPv6.networkAddressFromCIDR(`${parsed.toString()}/64`).toString()}/64`;
}
