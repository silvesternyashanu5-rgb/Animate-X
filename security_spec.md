# Animate X Security Specification

## 1. Data Invariants
1. A `UserProfile` document at `/users/{userId}` can only be read, created, or updated by `request.auth.uid == userId` with a verified email (`request.auth.token.email_verified == true`), and `uid` must remain immutable.
2. An `AnimationProject` document at `/users/{userId}/projects/{projectId}` can only exist under a valid parent `UserProfile` (`exists(/databases/$(database)/documents/users/$(userId))`), and its `ownerId` must equal `userId` and `request.auth.uid` forever.
3. No unauthenticated or cross-user reads (`get` or `list`) are allowed on `/users/{userId}` or `/users/{userId}/projects/{projectId}` (PII isolation).
4. Project numeric bounds are enforced (`width` in `64..3840`, `height` in `64..3840`, `fps` in `1..60`, `frameCount` in `1..5000`), and `palette` is strictly bounded to `<= 32` hex string items.
5. `createdAt` and `updatedAt` are strictly validated against `request.time`.

## 2. Dirty Dozen Adversarial Payloads (Must Return PERMISSION_DENIED)
1. Unauthenticated read of `/users/u1`
2. Unauthenticated write to `/users/u1/projects/p1`
3. Cross-user `get` of `/users/u2` while authenticated as `u1`
4. Cross-user `list` of `/users/u2/projects` while authenticated as `u1`
5. Unverified email user (`email_verified: false`) attempting to create `/users/u1`
6. Path poisoning: creating `/users/u1/projects/invalid$id!`
7. Shadow field injection on create: `{ ...validProject, isAdmin: true }`
8. Identity spoofing on create: `ownerId: "u2"` inside `/users/u1/projects/p1`
9. Immutable field tampering on update: changing `createdAt` or `ownerId`
10. Boundary overflow: `fps: 120` or `width: 99999`
11. Resource exhaustion: `thumbnailDataUrl` > `260000` bytes or `palette` > `32` items
12. Fake timestamp injection: `updatedAt` set to past/future client timestamp != `request.time`
