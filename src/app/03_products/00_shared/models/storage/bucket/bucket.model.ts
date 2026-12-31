export interface BucketView {
  // S3 bucket name, empty until the provisioner generates it when nameOverride is set.
  name: string;
  // Custom name prefix: the bucket is named "<nameOverride>-<uuid>".
  nameOverride?: string;
  storageClass: string;
  phase?: string;
  endpoint?: string;
  maxObjects?: string;
  maxSize?: string;
  policy?: string;
  lifecycle?: string;
  creationTimestamp?: string;
}

export interface S3Config {
  storageClasses?: string[] | null;
  maxBucketSize: string;
  maxBucketObjects: number;
}

export interface BucketCredentials {
  endpoint: string;
  bucketName: string;
  region?: string;
  accessKeyId: string;
  secretAccessKey: string;
}
