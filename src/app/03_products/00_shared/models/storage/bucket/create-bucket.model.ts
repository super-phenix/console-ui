// The provisioner appends "-<uuid>" (37 chars) to the prefix; S3 names are capped at 63.
export const BUCKET_NAME_OVERRIDE_MAX_LENGTH = 26;
// S3 naming rules, without dots.
export const BUCKET_NAME_OVERRIDE_REGEX = /^[a-z0-9][a-z0-9-]*$/;

export interface BucketConfig {
  maxObjects?: number;
  maxSize?: string;
  policy?: string;
  lifecycle?: string;
}

export class CreateBucket {
  constructor(init: Partial<CreateBucket>) {
    Object.assign(this, init);
    // Used to remove the field present in form as cast in Typescript won't remove non existing field
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    delete (this as any).general['az'];
  }

  general!: {
    productName: string;
    storageClass: string;
    nameOverride?: string;
    config: BucketConfig;
  };
}

export interface UpdateBucket {
  general: {
    productName: string;
    config: BucketConfig;
  };
}
