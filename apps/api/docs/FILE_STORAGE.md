# File storage (MinIO)

> How attachments flow end-to-end. The API never streams file bytes.

## Why MinIO

- **S3-compatible** API, so the AWS SDK works unchanged.
- Self-hostable, no cloud lock-in. Can be swapped for AWS S3, GCS (via interop), or R2 later by flipping `MINIO_ENDPOINT`.
- Cheap, horizontally scalable, proven in production.

We use `@aws-sdk/client-s3` (not the `minio` SDK) so we stay portable.

## Upload flow

```
Client                 API (NestJS)            MinIO
  │                      │                       │
  │  1. POST /presign ──►│                       │
  │     {filename,       │ validate size/type    │
  │      contentType}    │ create Attachment     │
  │                      │ (status=PENDING)      │
  │                      │                       │
  │                      │  2. getSignedUrl ────►│
  │◄──── uploadUrl ──────│                       │
  │                      │                       │
  │  3. PUT uploadUrl (direct, bypasses API) ────►│
  │                      │                       │
  │  4. POST /confirm ──►│                       │
  │     {attachmentId}   │ update status=UPLOADED│
  │                      │ enqueue processing    │
  │◄──── attachment ─────│                       │
```

1. **Presign** — client posts metadata; server validates MIME and size, creates a pending DB row, returns a short-lived PUT URL (default 15 minutes).
2. **Upload** — client PUTs bytes directly to MinIO. Never through the API.
3. **Confirm** — client notifies the API the upload is done. API flips status to `UPLOADED` and enqueues a processing job.
4. **Process** (async) — worker downloads from MinIO, generates thumbnails/compresses, writes variants back, updates `Attachment.variants` and status to `PROCESSED`.

## Download flow

```
Client ──► GET /attachments/:id/url ──► API
                                         │ authorize
                                         │ getSignedUrl
                                     ◄───│ (TTL 15m)
Client ──► GET signed-url ──────────────► MinIO
```

- API authorizes the request (ticket ownership or staff role), then returns a pre-signed GET URL with a short TTL.
- Client fetches the bytes directly from MinIO.
- No public bucket URLs for private content.

## Validation rules

Enforced at presign time:

- **MIME allowlist:** `image/jpeg`, `image/png`, `image/webp`, `application/pdf`, `application/msword`, `application/vnd.openxmlformats-officedocument.wordprocessingml.document`.
- **Max size:** 25 MB.
- **Content-Type** must match what was presigned — MinIO validates this on upload because the signature binds the `Content-Type` header.

## Object keys

Pattern: `tenant/<userId>/<YYYY-MM-DD>/<uuid>.<ext>`

Rationale:
- Partitioning by tenant and date keeps bucket listings tractable.
- UUID filename prevents collision and leaks no information.
- Extension preserved for convenience when inspecting storage.

## Variants

Processed variants are stored with derived keys:
- Thumbnail: `<original-key>-thumb.webp`
- Compressed: `<original-key>-compressed.webp`

The `Attachment.variants` JSON column records which variants exist and their sizes.

## Security

- Pre-signed URLs are short-lived (15 minutes) — even if leaked, the window is small.
- Keys are opaque UUIDs — no guessing.
- The bucket is **private** by default. Public access is only for assets explicitly marked public (none, for this service).
- Server-side encryption at rest is configured on MinIO (SSE-S3). See MinIO docs for cluster setup.
- Malware scanning (optional, high-risk deployments): scan uploaded files via ClamAV in the processing worker before marking `PROCESSED`. Quarantine on failure.

## Lifecycle

Bucket lifecycle rules:
- Attachments marked `FAILED` or left `PENDING` for > 24 h: deleted.
- Intermediate processing artifacts: deleted after 7 days.
- User-facing attachments: retained for the life of the parent Ticket (hard-deleted on ticket hard-delete; soft-deleted ticket keeps attachments).

## Failure handling

- Client fails mid-upload → DB row stays `PENDING`; the lifecycle rule above cleans it up.
- Client confirms but the object doesn't actually exist (bad actor) → the processing worker's HEAD check fails; mark `FAILED`.
- MinIO down on presign → return 503 to the client; they can retry. Don't hide the failure.

## Testing

- Use a local MinIO container in CI.
- Test the full round-trip: presign, upload (via a real HTTP PUT), confirm, verify object exists.
- Test that a presigned URL cannot be used after TTL.
- Test that a different `Content-Type` at upload time is rejected.

## Migrating to AWS S3 later

1. Point `MINIO_ENDPOINT` at `https://s3.<region>.amazonaws.com`.
2. Flip `MINIO_USE_PATH_STYLE=false` (S3 uses virtual-hosted style).
3. Use IAM role credentials instead of access key / secret (remove `credentials` config so the SDK picks them up).
4. Provision a bucket with the same name (or rename `MINIO_BUCKET`).

No code changes required.
