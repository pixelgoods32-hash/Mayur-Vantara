import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

export const UPLOADS_DIR = path.resolve(process.cwd(), 'data', 'uploads');
export const MAX_PLAN_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB max decoded image

const ALLOWED_EXT_BY_MIME: Record<string, 'png' | 'jpg' | 'webp'> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
};

const MIME_BY_EXT: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
};

const SAFE_FILENAME_RE = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\.(png|jpg|webp)$/;

function ensureUploadsDir() {
  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  }
}

function resolveInsideUploads(filename: string): string | null {
  if (!SAFE_FILENAME_RE.test(filename)) return null;
  const resolved = path.resolve(UPLOADS_DIR, filename);
  if (!resolved.startsWith(UPLOADS_DIR + path.sep)) return null;
  return resolved;
}

function detectImageMimeFromMagicBytes(buf: Buffer): 'image/png' | 'image/jpeg' | 'image/webp' | null {
  if (buf.length < 12) return null;

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return 'image/png';
  }

  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return 'image/jpeg';
  }

  // WebP: RIFF....WEBP
  if (
    buf.toString('ascii', 0, 4) === 'RIFF' &&
    buf.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return 'image/webp';
  }

  return null;
}

export interface SavePlanImageResult {
  filename: string;
  publicUrl: string;
  mimeType: string;
  sizeBytes: number;
}

/**
 * Validates and saves a base64 data URL image (PNG/JPEG/WebP only, max 5 MB).
 * Rejects SVG/HTML/arbitrary payloads and checks binary magic bytes.
 */
export function savePlanImageDataUrl(dataUrl: string): SavePlanImageResult {
  const match = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl.trim());
  if (!match) {
    throw new Error('Only PNG, JPEG, or WebP images are supported (SVG and other formats are blocked).');
  }

  const declaredMime = match[1];
  const base64Payload = match[2];

  // Quick length guard before full decode
  const estimatedBytes = Math.floor((base64Payload.length * 3) / 4);
  if (estimatedBytes <= 0 || estimatedBytes > MAX_PLAN_IMAGE_BYTES + 16) {
    throw new Error('Image exceeds the 5 MB upload limit.');
  }

  const buffer = Buffer.from(base64Payload, 'base64');
  if (buffer.length === 0 || buffer.length > MAX_PLAN_IMAGE_BYTES) {
    throw new Error('Image exceeds the 5 MB upload limit.');
  }

  const detectedMime = detectImageMimeFromMagicBytes(buffer);
  if (!detectedMime || detectedMime !== declaredMime) {
    throw new Error('Image content does not match a valid PNG, JPEG, or WebP file.');
  }

  const ext = ALLOWED_EXT_BY_MIME[detectedMime];
  const filename = `${crypto.randomUUID()}.${ext}`;
  ensureUploadsDir();

  const targetPath = resolveInsideUploads(filename);
  if (!targetPath) {
    throw new Error('Failed to allocate safe upload destination.');
  }

  const tmpPath = `${targetPath}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  fs.writeFileSync(tmpPath, buffer, { mode: 0o600 });
  fs.renameSync(tmpPath, targetPath);

  return {
    filename,
    publicUrl: `/api/uploads/${filename}`,
    mimeType: detectedMime,
    sizeBytes: buffer.length,
  };
}

export function resolveUploadedPlanImage(filename: string): { filePath: string; contentType: string } | null {
  const resolved = resolveInsideUploads(filename);
  if (!resolved) return null;
  if (!fs.existsSync(resolved)) return null;
  const ext = path.extname(resolved).toLowerCase();
  const contentType = MIME_BY_EXT[ext];
  if (!contentType) return null;
  return { filePath: resolved, contentType };
}

export function deleteUploadedPlanImageByUrl(publicUrl?: string | null): void {
  if (!publicUrl || !publicUrl.startsWith('/api/uploads/')) return;
  const filename = publicUrl.slice('/api/uploads/'.length);
  const resolved = resolveInsideUploads(filename);
  if (!resolved) return;
  try {
    if (fs.existsSync(resolved)) {
      fs.unlinkSync(resolved);
    }
  } catch {
    // Non-fatal cleanup error
  }
}
