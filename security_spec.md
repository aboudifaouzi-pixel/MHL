# Security Specification & Payload Audit

## 1. Data Invariants
1. **Authentication Gate**: Only authenticated, email-verified users (`request.auth != null && request.auth.token.email_verified == true`) may read, list, create, update, or delete shared studio catalog documents.
2. **Workspace Scoping**: All `/works/{workId}` and `/works/{workId}/views/{viewId}` documents must belong to `workspaceId == 'laaroussi-studio'`. List queries must explicitly evaluate `resource.data.workspaceId == 'laaroussi-studio'`.
3. **Path ID Hardening**: All `{workId}` and `{viewId}` document IDs on single-document operations must satisfy `id is string && id.size() >= 1 && id.size() <= 128 && id.matches('^[a-zA-Z0-9_\\-]+$')`.
4. **Master Gate on Views Subcollection**: Every `/works/{workId}/views/{viewId}` write or read checks that the parent `/works/{workId}` document exists (`exists(...)`) and belongs to `'laaroussi-studio'`.
5. **Immutable Creator & Server Timestamps**: `createdAt` and `createdByUid` are immutable after creation. `createdAt == request.time` on create; `updatedAt == request.time` on create and update.
6. **Strict Schema & Size Limits**: Unknown shadow fields are blocked via `keys().hasAll(...) && keys().hasOnly(...)` on create and `affectedKeys().hasOnly(...)` on update. Every string has explicit `.size()` bounds.

## 2. Dirty Dozen Payloads (Must All Return PERMISSION_DENIED)
1. Unauthenticated read or write on `/works/{workId}`.
2. Unverified email user (`email_verified == false`) attempting to create or update `/works/{workId}`.
3. Creating `/works/bad$id` with invalid path characters (`$`, spaces, or >128 chars).
4. Creating `/works/{workId}` with `createdByUid` spoofed to another user's UID.
5. Creating `/works/{workId}` with a shadow field (`isAdmin: true`).
6. Creating `/works/{workId}` with `price: -50` or `price: "free"` (invalid type/range).
7. Creating `/works/{workId}` with `title` exceeding 160 chars or `imageUrl` exceeding 450,000 chars.
8. Creating `/works/{workId}` with client-forged `createdAt` not equal to `request.time`.
9. Updating `/works/{workId}` while mutating `createdAt`, `createdByUid`, or `workspaceId`.
10. Updating `/works/{workId}` with `updatedByUid` not equal to `request.auth.uid`.
11. Creating `/works/missing_parent/views/v1` when parent `/works/missing_parent` does not exist.
12. Executing `list` query on `/works` without matching `workspaceId == 'laaroussi-studio'`.
