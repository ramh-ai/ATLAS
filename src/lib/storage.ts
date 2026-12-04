import crypto from "crypto";
import fs from "fs/promises";
import path from "path";
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
  CreateBucketCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

const LOCAL_STORAGE_DIR = path.resolve(process.cwd(), ".local-storage");

function isS3Mode(): boolean {
  return process.env.STORAGE_MODE === "s3";
}

function getSigningSecret(): string {
  return process.env.FILE_SIGNING_SECRET || "pui-r6-file-signing-secret-2026";
}

function getS3Client(usePublicEndpoint = false): S3Client {
  const endpoint = usePublicEndpoint
    ? process.env.S3_PUBLIC_ENDPOINT || process.env.S3_ENDPOINT || "http://127.0.0.1:9000"
    : process.env.S3_ENDPOINT || "http://127.0.0.1:9000";

  return new S3Client({
    region: process.env.S3_REGION || "us-east-1",
    endpoint,
    forcePathStyle: true,
    credentials: {
      accessKeyId: process.env.S3_ACCESS_KEY || "minioadmin",
      secretAccessKey: process.env.S3_SECRET_KEY || "minioadmin_secret",
    },
  });
}

async function ensureBucketExists(client: S3Client, bucket: string) {
  try {
    await client.send(new HeadBucketCommand({ Bucket: bucket }));
  } catch {
    await client.send(new CreateBucketCommand({ Bucket: bucket }));
  }
}

export async function uploadBuffer(
  key: string,
  buffer: Buffer,
  contentType = "application/pdf"
): Promise<string> {
  if (isS3Mode()) {
    const client = getS3Client(false);
    const bucket = process.env.S3_BUCKET || "pui-r6-files";
    await ensureBucketExists(client, bucket);
    await client.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        Body: buffer,
        ContentType: contentType,
      })
    );
    return key;
  }

  const targetPath = path.resolve(LOCAL_STORAGE_DIR, key);
  await fs.mkdir(path.dirname(targetPath), { recursive: true });
  await fs.writeFile(targetPath, buffer);
  return key;
}

export async function readStoredBuffer(key: string): Promise<Buffer> {
  if (isS3Mode()) {
    const client = getS3Client(false);
    const bucket = process.env.S3_BUCKET || "pui-r6-files";
    const resp = await client.send(
      new GetObjectCommand({
        Bucket: bucket,
        Key: key,
      })
    );
    const bytes = await resp.Body?.transformToByteArray();
    if (!bytes) throw new Error("Empty S3 object");
    return Buffer.from(bytes);
  }

  const targetPath = path.resolve(LOCAL_STORAGE_DIR, key);
  return fs.readFile(targetPath);
}

export function signLocalDownloadParams(
  key: string,
  downloadName: string,
  expiresInSeconds = 300
): string {
  const expires = Math.floor(Date.now() / 1000) + expiresInSeconds;
  const payload = `${key}|${downloadName}|${expires}`;
  const sig = crypto
    .createHmac("sha256", getSigningSecret())
    .update(payload)
    .digest("hex");

  const params = new URLSearchParams({
    key,
    name: downloadName,
    expires: String(expires),
    sig,
  });
  return `/api/files/download?${params.toString()}`;
}

export function verifyLocalDownloadParams(
  key: string,
  downloadName: string,
  expiresStr: string,
  sig: string
): boolean {
  const expires = Number(expiresStr);
  if (!Number.isFinite(expires) || expires < Math.floor(Date.now() / 1000)) {
    return false;
  }
  const payload = `${key}|${downloadName}|${expires}`;
  const expected = crypto
    .createHmac("sha256", getSigningSecret())
    .update(payload)
    .digest("hex");
  try {
    return crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
  } catch {
    return false;
  }
}

export async function getSignedDownloadUrl(
  key: string,
  downloadName: string,
  expiresInSeconds = 300
): Promise<string> {
  if (isS3Mode()) {
    const client = getS3Client(true);
    const bucket = process.env.S3_BUCKET || "pui-r6-files";
    const command = new GetObjectCommand({
      Bucket: bucket,
      Key: key,
      ResponseContentDisposition: `inline; filename="${downloadName}"`,
    });
    return getSignedUrl(client, command, { expiresIn: expiresInSeconds });
  }

  return signLocalDownloadParams(key, downloadName, expiresInSeconds);
}
