import {
  APP_NAME_CLUSTER_LABEL_VALUE,
  APP_NAME_LABEL_KEY,
  GENERATED_LABEL_KEY,
  WORKLOAD_CLASS_KAAS_DATASTORE_VALUE,
  WORKLOAD_CLASS_LABEL_KEY,
} from '@shared/models/consts';
import { isClusterManagedDisk } from './cluster-utils';

describe('isClusterManagedDisk', () => {
  const cases: { name: string; labels?: Record<string, string>; want: boolean }[] = [
    { name: 'no labels', labels: undefined, want: false },
    { name: 'user disk', labels: { [GENERATED_LABEL_KEY]: 'false' }, want: false },
    { name: 'KaaS disk', labels: { [APP_NAME_LABEL_KEY]: APP_NAME_CLUSTER_LABEL_VALUE }, want: true },
    { name: 'KaaS datastore', labels: { [WORKLOAD_CLASS_LABEL_KEY]: WORKLOAD_CLASS_KAAS_DATASTORE_VALUE }, want: true },
    { name: 'database disk', labels: { [GENERATED_LABEL_KEY]: 'true' }, want: true },
  ];

  cases.forEach(({ name, labels, want }) => {
    it(name, () => expect(isClusterManagedDisk(labels)).toBe(want));
  });
});
