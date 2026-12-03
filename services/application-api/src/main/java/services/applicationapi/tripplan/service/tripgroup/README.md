# Trip groups and invitations

`TripGroupService` creates a trip group for the authenticated user. `TripGroupServiceImpl` validates and trims its name and optional description, normalizes an optional JPEG or PNG picture, and saves the group, an `ADMIN` membership for its creator, and the picture in one database transaction. A failed validation or write leaves no partial group. Members can list their groups and read one group by ID. Chat and a shared planner are not implemented.

Names are required, at most 100 characters, and cannot contain control characters. Descriptions are optional and at most 1,000 characters; line breaks and tabs are allowed. `TripGroupProperties` bounds upload bytes, decoded pixels, and output dimensions. Images are detected from their contents, re-encoded as JPEG without metadata, and stored in `trip_plan_group_pictures` rather than loaded with every group row.

Group detail and picture reads check membership first. A user who is not a member gets the same `404` response as an unknown group; an absent picture also returns `404`. The application JWT supplies the user ID; request data never selects an owner or initial role. Responses use `Cache-Control: no-store`.

An admin can update the group name and description and keep, replace, or remove its photo through `TripGroupService.update`. The service locks the group, checks the caller's `ADMIN` membership, validates the same text and image constraints used at creation, and commits all changes together. A regular member receives `403`; an unknown group or nonmember receives `404`. No new table is needed.

`TripGroupInviteService` handles one-use invitation links. Only an `ADMIN` can create, list, or revoke invites. Creation generates a cryptographically random 32-byte token, returns it once, and persists only its SHA-256 hash. The token is never logged or returned by later list requests. `TripGroupProperties` sets its lifetime and the maximum number of concurrently active invites per group. The service locks the group before counting or changing invites, and locks an invitation before acceptance or revocation, so concurrent requests cannot exceed the active limit or use a link twice. A successful acceptance inserts a `MEMBER` row and marks the invitation used in one transaction. Existing members can open a valid invite without consuming it. Expired, used, revoked, or unknown tokens receive the same generic `404`. The authenticated account is always taken from the JWT.

The invite preview reports whether the group has a photo. An invitee can request its JPEG using the active token before joining; this path does not grant general member access to the group picture endpoint. An unavailable token or missing photo gets a generic `404`.

## Invitations by username (SCRUM-79)

`TripGroupDirectInviteService` lets an admin invite a user by their profile username. It works next to the link invitations above and does not change them.

1. While the admin types, `suggest` returns up to 8 users whose username starts with the text (at least 2 characters, ignoring case). Group members are left out, and users with a waiting invitation are marked `invited`. `_` is matched literally. Users without a username cannot be found.
2. `invite` finds the user by exact username, ignoring case. It refuses the admin themself, current members, a user who already has a waiting invitation, and a group with 20 waiting invitations. It saves a `PENDING` row in `trip_plan_group_direct_invites` (Flyway V34) and, in the same transaction, publishes an inbox notification through `NotificationInboxWriter`: category `TRIP`, source `trip_group_invites`, event ID `invite:<id>`, target `trip_group_invite` with `invitationId`. If either write fails, neither is kept.
3. The invited user accepts or declines. Accepting inserts a `MEMBER` row and marks the invitation `ACCEPTED`; if they already joined through a link, it is simply marked accepted. Only the invited user can see or answer an invitation; for anyone else it does not exist (`404`).
4. An admin can cancel a waiting invitation (`CANCELLED`). After 7 days a waiting invitation is shown as `EXPIRED` and cannot be accepted. After a decline, cancellation or expiry the user can be invited again and gets a new notification.

A unique index allows one `PENDING` row per group and user. Sending locks the group and then the invitation; accepting reads the invitation, then locks the group and the invitation in that order, so concurrent requests cannot deadlock or create two members. Inbox notifications cannot be removed, so a notification of a cancelled invitation stays; the app then explains that the invitation is no longer available.

`TripGroupDirectInviteProperties` (`app.trip-group-direct-invites`): `GROUP_DIRECT_INVITE_TTL` (default `P7D`, at most 30 days), `GROUP_DIRECT_INVITE_MAX_WAITING` (20), `GROUP_DIRECT_INVITE_MAX_SUGGESTIONS` (8).
