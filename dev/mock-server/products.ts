// Product fixtures. Shapes follow the controller views of the real backend
// (console-backend/internal/superphenix-controller/internal/models/view): one Resource envelope
// (id = local id, eid = effective id = k8s object name, productName, codeAZ, gitops) wrapping the
// k8s object(s) of the product. The `Product*` types come from the app so drift is caught by `make mock-check`.
import type {
  Product, ProductBaaS, ProductDisk, ProductEIP, ProductInstance, ProductKaaS, ProductLoadBalancer,
  ProductSecurityGroup, ProductSSH, ProductSubnet, ProductVPC,
} from '../../src/app/03_products/00_shared/models/product.model.ts';
import type { PeeringInput, PeeringLink, VPCPeering } from '../../src/app/03_products/00_shared/models/network/vpc/vpc.model.ts';
import type { ObjectMeta } from '../../src/app/03_products/00_shared/models/common.model.ts';

const ORG = 'spx-acme';
const PROJECT = 'spx-web';
const NOW = Date.now();
const ago = (hours: number) => new Date(NOW - hours * 3_600_000).toISOString();
const ready = () => [{ type: 'Ready', status: 'True', reason: 'Succeeded', lastUpdateTime: new Date(NOW - 3_600_000) }];

/** Envelope fields shared by every product (backend `view.Resource`). */
function base(id: string, name: string, az: string, typeId = true): Product {
  return {
    id, eid: `${id}-${az}`.replace(/^/, ''), productName: name, codeAZ: az, gitops: 'false',
    // Absent on products that exist in k8s but not in the database; the UI then shows a "not synchronized" banner.
    productTypeId: typeId ? `type-${id}` : undefined,
  };
}

/** k8s metadata with the labels the platform stamps on every object. */
function meta(name: string, localId: string, extra: Record<string, string> = {}): ObjectMeta {
  return {
    name: `${name}`,
    namespace: PROJECT,
    creationTimestamp: ago(48),
    labels: {
      'superphenix.net/organizationID': ORG,
      'superphenix.net/projectID': PROJECT,
      'superphenix.net/resourceLocalID': localId,
      'superphenix.net/resourceName': name,
      ...extra,
    },
    ownerReferences: [],
  };
}

const eidOf = (p: Product, name: string) => ({ ...p, eid: name });

// --- Instances -------------------------------------------------------------------------------------------

const WEB_SSH = { sshPublicKey: { source: { secret: { secretName: 'laptop-key' } } } };
const webMeta = meta('web-1', 'ins-web-1');
const webInstance: ProductInstance = {
  ...eidOf(base('ins-web-1', 'web-1', 'par1'), 'web-1'),
  vm: {
    kind: 'VirtualMachine', apiVersion: 'kubevirt.io/v1', metadata: webMeta,
    spec: {
      runStrategy: 'Always',
      preference: { name: 'ubuntu' },
      template: {
        metadata: { ...webMeta },
        spec: {
          architecture: 'amd64', hostname: 'web-1', accessCredentials: [WEB_SSH],
          domain: {
            cpu: { cores: 2, sockets: 1, threads: 1 }, memory: { guest: '4Gi' } as never,
            resources: { requests: { memory: '4Gi' }, limits: {} },
            devices: { disks: [{ name: 'root', disk: { bus: 'virtio' } }], interfaces: [{ name: 'default' }] },
          },
          volumes: [{ name: 'root', persistentVolumeClaim: { claimName: 'web-1-root' } }],
          networks: [{ name: 'default', multus: { networkName: `${PROJECT}/subnet-web`, default: true } }],
        },
      },
    },
    status: { created: true, ready: true, printableStatus: 'Running' },
  },
  vmi: {
    kind: 'VirtualMachineInstance', apiVersion: 'kubevirt.io/v1', metadata: meta('web-1', 'ins-web-1'),
    spec: {
      architecture: 'amd64', hostname: 'web-1', accessCredentials: [WEB_SSH],
      domain: {
        cpu: { cores: 2, sockets: 1, threads: 1 }, memory: { guest: '4Gi' } as never,
        machine: { type: 'q35' },
        resources: { requests: { memory: '4Gi' }, limits: {} },
        devices: {
          disks: [{ name: 'root', disk: { bus: 'virtio' } }],
          interfaces: [{ name: 'default', model: 'virtio', macAddress: '02:00:00:aa:bb:01' }],
        },
      },
      volumes: [{ name: 'root', persistentVolumeClaim: { claimName: 'web-1-root' } }],
      networks: [{ name: 'default', multus: { networkName: `${PROJECT}/subnet-web`, default: true } }],
    },
    status: {
      nodeName: 'worker-par1-03', phase: 'Running',
      conditions: [{ type: 'Ready', status: 'True' }, { type: 'AgentConnected', status: 'True' }],
      phaseTransitionTimestamps: [{ phase: 'Running', phaseTransitionTimestamp: new Date(NOW - 7_200_000) }],
      interfaces: [{ name: 'default', mac: '02:00:00:aa:bb:01', ipAddresses: ['10.10.0.5'], linkState: 'up' }],
      volumeStatus: [{ name: 'root', target: 'vda', size: 21474836480 }],
      currentCPUTopology: { cores: 2, sockets: 1, threads: 1 },
      memory: { guestCurrent: '4Gi', guest: '4Gi' },
    },
  },
};

const dbInstance: ProductInstance = {
  ...eidOf(base('ins-db-1', 'db-1', 'fra1'), 'db-1'),
  // A stopped VM has no VMI: the backend only attaches one when it exists.
  vm: {
    kind: 'VirtualMachine', apiVersion: 'kubevirt.io/v1', metadata: meta('db-1', 'ins-db-1'),
    spec: {
      runStrategy: 'Halted',
      preference: { name: 'ubuntu' },
      template: {
        metadata: meta('db-1', 'ins-db-1'),
        spec: {
          architecture: 'amd64', hostname: 'db-1', accessCredentials: [],
          domain: {
            cpu: { cores: 4, sockets: 1, threads: 1 }, memory: { guest: '16Gi' } as never,
            resources: { requests: { memory: '16Gi' }, limits: {} },
            devices: { disks: [{ name: 'root', disk: { bus: 'virtio' } }], interfaces: [{ name: 'default' }] },
          },
          volumes: [{ name: 'root', persistentVolumeClaim: { claimName: 'db-1-data' } }],
          networks: [{ name: 'default', multus: { networkName: `${PROJECT}/subnet-db`, default: true } }],
        },
      },
    },
    status: { created: true, ready: false, printableStatus: 'Stopped' },
  },
};

// --- Disks -----------------------------------------------------------------------------------------------

function disk(id: string, name: string, az: string, size: string, mountedBy: string, storageClass = 'ssd'): ProductDisk {
  const m = meta(name, id);
  return {
    ...eidOf(base(id, name, az), name),
    disk: {
      kind: 'DataVolume', apiVersion: 'cdi.kubevirt.io/v1beta1', metadata: m,
      spec: {
        source: { blank: {} },
        storage: { accessModes: ['ReadWriteMany'], volumeMode: 'Block', resources: { requests: { storage: size }, limits: {} } },
      },
      status: { claimName: name, phase: 'Succeeded', progress: '100.0%', conditions: ready() },
    },
    pvc: {
      kind: 'PersistentVolumeClaim', apiVersion: 'v1', metadata: m,
      spec: {
        accessModes: ['ReadWriteMany'], volumeMode: 'Block', volumeName: `pvc-${id}`, storageClassName: storageClass,
        resources: { requests: { storage: size }, limits: {} }, dataSource: { apiVersion: '', kind: '', name: '' },
      },
      status: { phase: 'Bound', accessModes: ['ReadWriteMany'], capacity: { storage: size } },
    },
    mountStatus: { isMounted: mountedBy !== '', by: mountedBy },
  };
}

// --- Backups (BaaS) --------------------------------------------------------------------------------------

const backup = (name: string, hours: number, phase = 'Completed') => ({
  metadata: meta(name, `baas-${name}`),
  spec: { labelSelector: { matchLabels: { 'superphenix.net/resourceLocalID': 'ins-web-1' } }, ttl: '720h0m0s' },
  status: {
    phase, failureReason: '', warnings: 0, errors: 0,
    progress: { totalItems: 42, itemsBackedUp: phase === 'Completed' ? 42 : 17 },
    completionTimestamp: ago(hours),
  },
});

const standaloneBackup: ProductBaaS = {
  ...eidOf(base('baas-1', 'web-1-before-upgrade', 'par1'), 'web-1-before-upgrade'),
  backup: {
    metadata: meta('web-1-before-upgrade', 'baas-1', { 'superphenix.net/backupType': 'Standalone' }),
    backup: backup('web-1-before-upgrade', 30), standalone: true, orphan: false,
  },
};

const scheduledBackup: ProductBaaS = {
  ...eidOf(base('baas-2', 'db-nightly', 'fra1'), 'db-nightly'),
  backup: {
    metadata: meta('db-nightly', 'baas-2', { 'superphenix.net/backupType': 'Schedule' }),
    schedule: {
      metadata: meta('db-nightly', 'baas-2'),
      spec: {
        schedule: '0 2 * * *', paused: false, ttl: '168h0m0s',
        labelSelector: { matchLabels: { 'superphenix.net/resourceLocalID': 'ins-db-1' } },
      },
      status: { phase: 'Enabled', lastBackup: ago(10) },
      backups: [backup('db-nightly-20261209', 34), backup('db-nightly-20261210', 10)],
    },
    standalone: false, orphan: false,
  },
};

// --- Network ---------------------------------------------------------------------------------------------

const vpc = (id: string, name: string, az: string, subnets: string[], peers: PeeringInput[] = []): ProductVPC => ({
  ...eidOf(base(id, name, az), name),
  vpc: {
    kind: 'Vpc', apiVersion: 'kubeovn.io/v1', metadata: meta(name, id),
    spec: {
      staticRoutes: subnets.map(routeTable => ({
        policy: 'policyDst', cidr: '0.0.0.0/0', nextHopIP: '10.10.0.2', routeTable, autoGenerated: true,
      })),
      peerings: peers.map(input => savedPeering(name, input)),
    },
    status: { conditions: ready(), subnets },
  },
});

// --- Peerings: simplified version of what superphenix-controller does

const ipv6Image = (ip: string) => {
  const [c, d] = ip.split('.').slice(2).map(Number);
  return `fd00:169:254::${(c * 256 + d).toString(16)}`;
};

/** Link of a peering, always dual-stack: the IPv6 addresses are the image of the IPv4 ones */
const link = (localIPv4: string, nextHopIPv4: string): PeeringLink => {
  const [ip, prefix] = localIPv4.split('/');
  const localIPv6 = `${ipv6Image(ip)}/${96 + Number(prefix)}`;
  return { localIPv4, localIPv6, nextHopIPv4, nextHopIPv6: ipv6Image(nextHopIPv4) };
};

/** /30 picked for a pair of VPCs: a mere checksum here, but the same one on both sides */
const automaticRange = (a: string, b: string) =>
  `169.254.${100 + ([...(a + b)].reduce((sum, c) => sum + c.charCodeAt(0), 0) % 60)}.0/30`;

/** Peering as the controller shows it once saved, completed by refreshPeerings */
export function savedPeering(self: string, input: PeeringInput): VPCPeering {
  const { reciprocal, ...config } = input;
  const saved = { ...config, status: 'Unknown' as const };
  if (input.localConnectIP && input.remoteConnectIP) {
    return { ...saved, link: link(input.localConnectIP, input.remoteConnectIP) };
  }
  const [start] = (input.range ?? automaticRange(self, input.vpc)).split('/');
  const host = (n: number) => start.replace(/\d+$/, d => String(Number(d) + n));
  // The VPC with the lowest ID takes the first address
  const [local, remote] = self < input.vpc ? [1, 2] : [2, 1];
  return { ...saved, link: link(`${host(local)}/30`, host(remote)) };
}

/** Computes what depends on the peers from what both sides declare now, to call after any change of the VPCs */
export function refreshPeerings(vpcs: ProductVPC[]) {
  for (const self of vpcs) {
    for (const ours of self.vpc?.spec.peerings ?? []) {
      if (ours.type === 'external') continue; // never looked up
      const peer = vpcs.find(x => x.eid === ours.vpc);
      ours.localId = peer?.id;
      const theirs = peer?.vpc?.spec.peerings?.find(p => p.vpc === self.eid);
      const expected = `${ours.link.nextHopIPv4}/${ours.link.localIPv4.split('/')[1]}`;
      const matches = theirs?.link.localIPv4 === expected && ours.link.localIPv4.startsWith(`${theirs.link.nextHopIPv4}/`);
      ours.status = !peer ? 'PeerNotFound' : !theirs ? 'Pending' : matches ? 'Established' : 'Mismatch';
    }
  }
}

function subnet(id: string, name: string, az: string, vpcName: string, cidr: string, withNatGw: boolean): ProductSubnet {
  const [net] = cidr.split('/');
  const prefix = net.split('.').slice(0, 3).join('.');
  return {
    ...eidOf(base(id, name, az), name),
    subnet: {
      kind: 'Subnet', apiVersion: 'kubeovn.io/v1', metadata: meta(name, id), isShared: false,
      spec: {
        default: false, vpc: vpcName, protocol: 'IPv4', namespaces: [PROJECT], cidrBlock: cidr, gateway: `${prefix}.1`,
        excludeIps: [`${prefix}.1`], gatewayType: 'distributed', gatewayNode: '', natOutgoing: false, private: false,
        dhcpV4Options: null, dhcpV6Options: null,
      },
      status: {
        conditions: ready(), v4availableIPs: 250, v4availableIPrange: `${prefix}.4-${prefix}.254`, v4usingIPs: 3,
        v4usingIPrange: `${prefix}.2-${prefix}.4`, v6availableIPs: 0, v6availableIPrange: '', v6usingIPs: 0,
        v6usingIPrange: '', activateGateway: '', natOutgoingPolicyRules: [],
      },
    },
    natGateway: withNatGw ? {
      kind: 'VpcNatGateway', apiVersion: 'kubeovn.io/v1', metadata: meta(name, id),
      spec: { vpc: vpcName, subnet: name, externalSubnets: ['ext-public'], lanIp: `${prefix}.2`, qosPolicy: '' },
      status: { qosPolicy: [], externalSubnets: ['ext-public'] },
    } : undefined,
  };
}

const eip: ProductEIP = {
  ...eidOf(base('eip-1', 'web-public-ip', 'par1'), 'web-public-ip'),
  eip: {
    kind: 'IptablesEIP', apiVersion: 'kubeovn.io/v1', metadata: meta('web-public-ip', 'eip-1'),
    spec: { v4ip: true, v6ip: '', macAddress: '02:00:00:cc:dd:01', natGwDp: 'subnet-web', qosPolicy: '', externalSubnet: 'ext-public' },
    status: { ready: true, ip: '203.0.113.10', redo: '', nat: 'fip', qosPolicy: '', conditions: ready() },
  },
  fip: {
    kind: 'IptablesFIPRule', apiVersion: 'kubeovn.io/v1', metadata: meta('web-public-ip-fip', 'eip-1'),
    spec: { eip: 'web-public-ip', internalIp: '10.10.0.5' },
    status: { ready: true, v4ip: '203.0.113.10', v6ip: '', natGwDp: 'subnet-web', redo: '', internalIp: '10.10.0.5', conditions: ready() },
  },
  snat: [],
  dnat: [{
    kind: 'IptablesDnatRule', apiVersion: 'kubeovn.io/v1', metadata: meta('web-public-ip-dnat-443', 'eip-1'),
    spec: { eip: 'web-public-ip', externalPort: '443', protocol: 'tcp', internalIp: '10.10.0.5', internalPort: '8443' },
    status: {
      ready: true, v4ip: '203.0.113.10', v6ip: '', natGwDp: 'subnet-web', redo: '', protocol: 'tcp',
      internalIp: '10.10.0.5', internalPort: '8443', externalPort: '443', conditions: ready(),
    },
  }],
};

const loadBalancer: ProductLoadBalancer = {
  ...eidOf(base('lb-1', 'web-lb', 'par1'), 'web-lb'),
  loadBalancer: {
    kind: 'SwitchLBRule', apiVersion: 'kubeovn.io/v1', metadata: meta('web-lb', 'lb-1'),
    subnetEId: 'subnet-web', healthCheckIP: '10.10.0.250',
    spec: {
      vip: '10.10.0.100', namespace: PROJECT, selector: ['app:web'], endpoints: ['10.10.0.5'], sessionAffinity: 'None',
      ports: [{ name: 'http', port: 80, targetPort: 8080, protocol: 'TCP' }],
    },
    status: { conditions: ready(), ports: '80/TCP', service: `${PROJECT}/slr-web-lb` },
  },
};

const securityGroup: ProductSecurityGroup = {
  ...eidOf(base('sg-1', 'web-sg', 'par1'), 'web-sg'),
  securityGroup: {
    metadata: meta('web-sg', 'sg-1'),
    description: 'Allow HTTP(S) from anywhere',
    subnetEIds: ['subnet-web'],
    spec: {
      podSelector: {},
      policyTypes: ['Ingress', 'Egress'],
      ingress: [{
        ports: [{ port: 80, endPort: 80, protocol: 'TCP' }, { port: 443, endPort: 443, protocol: 'TCP' }],
        from: [{ ipBlock: { cidr: '0.0.0.0/0' } }],
      }],
      egress: [{ allowAll: true }],
    },
  },
};

// --- KaaS ------------------------------------------------------------------------------------------------

const kaas: ProductKaaS = {
  ...eidOf(base('kaas-1', 'k8s-prod', 'par1'), 'k8s-prod'),
  outdated: false,
  cluster: {
    cluster: { metadata: meta('k8s-prod', 'kaas-1', { 'app.kubernetes.io/name': 'sfs-kaas' }) },
    machineDeployments: [{
      machineDeployment: {
        metadata: meta('k8s-prod-workers', 'kaas-1'),
        spec: {
          clusterName: 'k8s-prod', replicas: 3,
          template: { spec: { infrastructureRef: { name: 'k8s-prod-workers' }, version: 'v1.35.5' } },
        },
        status: { availableReplicas: 3, readyReplicas: 3, replicas: 3, upToDateReplicas: 3 },
      },
      machineTemplate: {
        metadata: meta('k8s-prod-workers', 'kaas-1'),
        dataVolumeTemplates: [{ registryUrl: 'docker://registry.example.org/os/talos:1.11', storageSize: '50Gi', volumeMode: 'Block' }],
        machineTemplate: {
          cpu: { cores: 4, sockets: 1, threads: 1 }, memory: { guest: '8Gi' }, preference: { name: 'ubuntu' },
        },
      },
    }],
  },
};

const ssh: ProductSSH = {
  ...eidOf(base('ssh-1', 'laptop-key', 'par1'), 'laptop-key'),
  ssh: {
    kind: 'Secret', apiVersion: 'v1', metadata: meta('laptop-key', 'ssh-1'),
    data: { key1: 'c3NoLWVkMjU1MTkgQUFBQUM6VGhpc0lzQU1vY2tLZXkgZGV2QG1vY2s=' }, type: 'Opaque',
  },
};

/** Seed data keyed by the product endpoint (`/instance`, `/disk`, ...). */
export function seedProducts(): Record<string, Product[]> {
  const vpcs: ProductVPC[] = [
    vpc('vpc-1', 'default-vpc', 'par1', ['subnet-web'], [
      { type: 'internal', vpc: 'shared-vpc' },
      { type: 'external', vpc: 'spx-3f0c2a52-6d1e-4c8b-9a57-0b1c2d3e4f50' },
    ]),
    vpc('vpc-2', 'prod-vpc', 'fra1', ['subnet-db']),
    vpc('vpc-3', 'shared-vpc', 'par1', [], [{ type: 'internal', vpc: 'default-vpc' }]),
    vpc('vpc-4', 'staging-vpc', 'par1', []),
    { ...vpc('vpc-5', 'gitops-vpc', 'par1', []), gitops: 'true' },
  ];
  refreshPeerings(vpcs);
  return {
    instance: [webInstance, dbInstance],
    disk: [
      disk('dsk-web-root', 'web-1-root', 'par1', '20Gi', 'web-1'),
      disk('dsk-web-data', 'web-1-data', 'par1', '100Gi', '', 'hdd'),
      disk('dsk-db-data', 'db-1-data', 'fra1', '200Gi', 'db-1'),
    ],
    baas: [standaloneBackup, scheduledBackup],
    vpc: vpcs,
    subnet: [
      subnet('sub-1', 'subnet-web', 'par1', 'default-vpc', '10.10.0.0/24', true),
      subnet('sub-2', 'subnet-db', 'fra1', 'prod-vpc', '10.20.0.0/24', false),
    ],
    eip: [eip],
    'load-balancer': [loadBalancer],
    'security-group': [securityGroup],
    kaas: [kaas],
    ssh: [ssh],
  };
}

/** Catalog endpoints used by the create/update forms (`/{az}/{project}/<name>`). */
export const CATALOG: Record<string, unknown> = {
  'vm-type': ['ubuntu', 'debian', 'windows', 'rhel'],
  'storage-class': ['ssd', 'hdd'],
  'gpu-class': [{ id: 'nvidia-a100', displayName: 'NVIDIA A100 40GB' }],
  'container-disks': [
    { id: 'virtio-win', name: 'VirtIO drivers (Windows)', description: 'Windows guest drivers', preferences: ['windows'] },
  ],
  'kube-versions': ['v1.35.5', 'v1.34.8', 'v1.33.11'],
  's3-config': { storageClasses: ['standard', 'archive'], maxBucketSize: '1Ti', maxBucketObjects: 1000000 },
};

export const VM_PREFERENCE = {
  name: 'ubuntu',
  cpu: { preferredCPUTopology: 'preferSockets' },
  devices: { preferredDiskBus: 'virtio', preferredInterfaceModel: 'virtio' },
  firmware: { preferredUseEfi: true },
  machine: { preferredMachineType: 'q35' },
};
