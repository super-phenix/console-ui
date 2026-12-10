import { Validators } from '@angular/forms';
import { CpuValue, MemoryValue } from '../../compute/instance/instance';
import { Product } from '../../product.model';

export const REPLICAS_MIN = 1;
export const REPLICAS_MAX = 999999;
export const REPLICAS_VALIDATORS = [
  Validators.required,
  Validators.pattern(/^\d+$/),
  Validators.min(REPLICAS_MIN),
  Validators.max(REPLICAS_MAX),
];

export const DATASTORE_STORAGE_MAX = 999999;
export const datastoreStorageValidators = (min: number) => [
  Validators.required,
  Validators.pattern(/^\d+$/),
  Validators.min(min),
  Validators.max(DATASTORE_STORAGE_MAX),
];

export const controlPlaneNetworkPolicies = ['default', 'none'] as const;
export type ControlPlaneNetworkPolicies = (typeof controlPlaneNetworkPolicies)[number];

export const workersNetworkPolicies = ['default', 'strict', 'none'] as const;
export type WorkersNetworkPolicies = (typeof workersNetworkPolicies)[number];

export class CreateKaaS {
  constructor(init: Partial<CreateKaaS>) {
    Object.assign(this, init);
    // Used to remove the field present in form as cast in Typescript won't remove non existing field
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    delete (this as any).general['az'];
  }

  general!: {
    productName: string;
    labels?: string[];
  };
  spec!: {
    kubeVersion: string;
    cpNetPol: ControlPlaneNetworkPolicies;
    workersNetPol: WorkersNetworkPolicies;
    groups: CreateKaasNodes[];
    postInstallChart?: KaasPostInstallChart;
    kaasEssentials?: CreateKaaSEssentials;
    controlPlane?: CreateKaasControlPlane;
  };
}

export class UpdateKaaSProduct extends Product {
  spec?: {
    kubeVersion: string;
    cpNetPol: ControlPlaneNetworkPolicies;
    workersNetPol: WorkersNetworkPolicies;
    groups: CreateKaasNodes[];
    postInstallChart?: KaasPostInstallChart;
    kaasEssentials?: CreateKaaSEssentials;
    controlPlane?: CreateKaasControlPlane;
  };
  chart?: KaaSChartStatus;
}

export interface KaaSChartInfo {
  repoURL: string;
  chart?: string;
  path?: string;
  targetRevision: string;
}

export interface KaaSChartStatus {
  current: KaaSChartInfo;
  // Absent when the cluster's kube version is no longer supported
  target?: KaaSChartInfo;
  outdated: boolean;
}

export class UpdateKaaS {
  general!: {
    productName: string;
    labels?: string[];
  };
  spec!: {
    kubeVersion: string;
    cpNetPol: ControlPlaneNetworkPolicies;
    workersNetPol: WorkersNetworkPolicies;
    groups: CreateKaasNodes[];
    postInstallChart?: KaasPostInstallChart;
    kaasEssentials?: CreateKaaSEssentials;
    controlPlane?: CreateKaasControlPlane;
  };
}

export interface CreateKaasControlPlane {
  dataStore: CreateKaasDataStore;
}

export interface CreateKaasDataStore {
  dedicated: boolean;
  storageClassName?: string;
  storage?: number; // GiB
}

export interface CreateKaasNodes {
  name: string;
  nodeRole?: string;
  replicas: number;
  cpu: CpuValue;
  memory: MemoryValue;
  bootDiskSize: number;
  storageClass: string;
  subnets: CreateKaasNetwork[];
  /** GPU class given to each worker of the group: 0 or 1 entry. */
  gpu?: { device: string }[];
  /** vhost multiqueue on the workers' virtio network interfaces. Off when omitted. */
  networkInterfaceMultiqueue?: boolean;
}

export interface CreateKaasNetwork {
  order: number;
  id: string; //subnet local ID
}

export interface CreateKaaSEssentials {
  corednsValues: string;
  ciliumValues: string;
  metricsServerValues: string;
}

export interface KaasPostInstallChart {
  chartName?: string;
  chartVersion?: string;
  namespace?: string;
  repoUrl?: string;
  revision?: number;
  values?: string;
}
