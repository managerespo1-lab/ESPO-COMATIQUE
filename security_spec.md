# Security Specification — ESPO COMATIQUE

## 1. Data Invariants
- Every `/users/{userId}`, `/users/{userId}/serveOrders/{orderId}`, and `/users/{userId}/collaborators/{deviceId}` document belongs exclusively to the authenticated merchant (`request.auth.uid == userId` and `request.auth.token.email_verified == true`).
- `uid` in all payloads must match `userId` and `request.auth.uid`, and remain immutable on update.
- `createdAt` must equal `request.time` on creation and remain immutable on updates.
- `updatedAt` must equal `request.time` on both creation and updates.
- `serveOrders.destination` is restricted to `['facturier', 'livreur']`, `serveOrders.status` to `['pending', 'claimed', 'prepared', 'delivered']`, and `serveOrders.items` is bounded to `<= 50` map entries.
- Once a `serveOrder` reaches terminal state `'delivered'`, subsequent edits are rejected.
- `collaborators.role` is restricted to `['chargeur', 'livreur', 'facturier', 'polyvalent']` and `collaborators.permissions` is bounded (`<= 12`) and constrained to known permission strings; no secret access codes or hashes are stored in Firestore.
- All strings have explicit `.size()` bounds matching `firebase-blueprint.json`.
- No unauthenticated access or cross-user reads/list scraping are permitted (`allow list: if false;` on `/users`; `allow list` on subcollections enforces `isOwner(userId) && existing().uid == request.auth.uid`).
- `/test/connection` allows read-only connectivity verification without exposing user PII.

## 2. Adversarial Payloads ("Dirty Dozen")
1. Unauthenticated read on `/users/{uid}` -> `PERMISSION_DENIED`
2. Cross-user read or list on `/users/{otherUid}/collaborators` or `/serveOrders` -> `PERMISSION_DENIED`
3. Collection `list` scraping on `/users` -> `PERMISSION_DENIED`
4. Create with `email_verified: false` -> `PERMISSION_DENIED`
5. Create `collaborator` with `uid` mismatching `request.auth.uid` -> `PERMISSION_DENIED`
6. Create with extra shadow field (`codeHash: "abc"` or `isAdmin: true`) -> `PERMISSION_DENIED`
7. Create `collaborator` with unauthorized permission string (`"delete_shop"`) -> `PERMISSION_DENIED`
8. Create `serveOrder` with `items.size() > 50` or invalid `status` (`"hacked"`) -> `PERMISSION_DENIED`
9. Create with spoofed client `createdAt` (`!= request.time`) -> `PERMISSION_DENIED`
10. Update attempting to mutate `uid` or `createdAt` -> `PERMISSION_DENIED`
11. Update on a `serveOrder` already in terminal state `'delivered'` -> `PERMISSION_DENIED`
12. Path ID poisoning (`deviceId` > 128 chars or containing invalid symbols) -> `PERMISSION_DENIED`
