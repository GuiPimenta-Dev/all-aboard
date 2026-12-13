import { createReadStream } from 'node:fs';
import { copyFile, mkdir, stat, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import {
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import type { StoragePort } from '@onboarded/domain';

/** Arquivos numa pasta local (padrão: projeto pessoal, uma máquina só). Servidos pela API em /media. */
export class LocalStorage implements StoragePort {
  constructor(
    private readonly root: string,
    private readonly publicBase: string,
  ) {}

  private path(key: string) {
    const p = resolve(this.root, key);
    if (!p.startsWith(resolve(this.root))) throw new Error('chave inválida');
    return p;
  }

  async put(key: string, filePath: string): Promise<void> {
    const to = this.path(key);
    await mkdir(dirname(to), { recursive: true });
    await copyFile(filePath, to);
  }

  async getFile(key: string): Promise<string> {
    return this.path(key);
  }

  async url(key: string): Promise<string> {
    return `${this.publicBase}/media/${key}`;
  }

  async exists(key: string): Promise<boolean> {
    return (await stat(this.path(key)).catch(() => null))?.isFile() ?? false;
  }
}

/** S3 ou compatível (MinIO no Compose, decisão 62). */
export class S3Storage implements StoragePort {
  private readonly s3: S3Client;
  constructor(
    private readonly bucket: string,
    private readonly cacheDir: string,
    opts: {
      endpoint?: string;
      region?: string;
      accessKeyId?: string;
      secretAccessKey?: string;
      publicBase?: string;
    },
    private readonly publicBase = opts.publicBase,
  ) {
    this.s3 = new S3Client({
      region: opts.region ?? 'us-east-1',
      endpoint: opts.endpoint,
      forcePathStyle: Boolean(opts.endpoint),
      credentials:
        opts.accessKeyId && opts.secretAccessKey
          ? { accessKeyId: opts.accessKeyId, secretAccessKey: opts.secretAccessKey }
          : undefined,
    });
  }

  async put(key: string, filePath: string, contentType: string): Promise<void> {
    await this.s3.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: createReadStream(filePath),
        ContentType: contentType,
      }),
    );
  }

  async getFile(key: string): Promise<string> {
    const local = join(this.cacheDir, key);
    if ((await stat(local).catch(() => null))?.isFile()) return local;
    const res = await this.s3.send(new GetObjectCommand({ Bucket: this.bucket, Key: key }));
    await mkdir(dirname(local), { recursive: true });
    await writeFile(local, Buffer.from(await res.Body!.transformToByteArray()));
    return local;
  }

  async url(key: string): Promise<string> {
    return this.publicBase ? `${this.publicBase}/media/${key}` : `s3://${this.bucket}/${key}`;
  }

  async exists(key: string): Promise<boolean> {
    try {
      await this.s3.send(new HeadObjectCommand({ Bucket: this.bucket, Key: key }));
      return true;
    } catch {
      return false;
    }
  }
}
