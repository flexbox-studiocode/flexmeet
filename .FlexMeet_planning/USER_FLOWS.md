# FlexBox Attendance — User Flows

This document describes the primary MVP journeys for Member and Admin using the revised PostgreSQL + VPS + Coolify architecture.

## 1. Role entry and authentication

```mermaid
flowchart TD
    A[Open FlexBox Attendance] --> B{Authenticated?}
    B -->|No| C[Login or Activate Account]
    C --> D[Better Auth]
    B -->|Yes| E[Load Auth User and Member Profile]
    D --> E
    E --> F{Account Active?}
    F -->|No| G[Show Account Inactive / Contact Admin]
    F -->|Yes| H{Role}
    H -->|Member| I[Member Dashboard]
    H -->|Admin| J[Admin Dashboard]
```

Public self-registration is disabled. New member accounts can only be provisioned by an authenticated admin through a trusted server-side operation. The browser never connects directly to PostgreSQL.

## 2. Admin creates a member

```mermaid
flowchart TD
    A[Admin Dashboard] --> B[Member Management]
    B --> C[Create Member]
    C --> D[Enter Name, Email, Optional Member Code]
    D --> E[Server Verifies Admin and Unique Email]
    E --> F[Provision Better Auth Identity]
    F --> G[Create Member Profile in PostgreSQL]
    G --> H[Send One-Time Activation / Password Setup Link]
    H --> I[Member Verifies Email and Sets Password]
    I --> J[Member Account Active]
```

Account provisioning must be transactionally consistent where possible. Because the authentication library and application profile may be separate logical writes, implement a retryable provisioning state or compensating cleanup. Do not leave a login identity without a usable profile, or a profile without a corresponding authentication identity. Activation links must be hashed, expire, be single-use and never be logged.

## 3. Admin creates a one-time meeting

```mermaid
flowchart TD
    A[Admin Dashboard] --> B[Meeting Management]
    B --> C[Create Meeting]
    C --> D[Enter Title, Description, Date and Times]
    D --> E[Configure Check-in Window and Late Threshold]
    E --> F[Set Counts for Streak]
    F --> G[Snapshot Active Members]
    G --> H[Review Participant List]
    H --> I[Save as Scheduled]
```

## 4. Admin creates a recurring meeting

```mermaid
flowchart TD
    A[Meeting Management] --> B[Create Recurring Series]
    B --> C[Choose Weekly or Monthly Rule]
    C --> D[Set Start Date, Time, Duration and Optional End]
    D --> E[Preview Occurrences]
    E --> F{Admin Confirms?}
    F -->|No| C
    F -->|Yes| G[Generate Individual Meeting Records]
    G --> H[Snapshot Participants per Occurrence]
    H --> I[Upcoming Meetings List]
```

Each occurrence has its own attendance session, QR and token. Changing the series should affect future scheduled occurrences only.

## 5. Admin opens and controls attendance

```mermaid
flowchart TD
    A[Open Meeting Detail] --> B[Start Attendance Session]
    B --> C[Validate Meeting and Check-in Window]
    C --> D[Generate Static QR Credential]
    D --> E[Display QR and Live Attendance Count]
    E --> F{Need Backup Token?}
    F -->|Yes| G[Generate 8-digit Token]
    F -->|No| H[Continue Monitoring]
    G --> H
    H --> I{Close Time Reached or Admin Closes?}
    I -->|No| H
    I -->|Yes| J[Close Session and Finalize Outcomes]
```

Admin can revoke/regenerate a QR or token if exposed. Raw QR/token values are shown only when created and must not appear in server logs or the database in plaintext.

## 6. Member checks in using QR

```mermaid
flowchart TD
    A[Member Dashboard] --> B[Scan QR]
    B --> C[Grant Camera Permission if Needed]
    C --> D[Scan Static Session QR]
    D --> E[Send Credential to Next.js Server]
    E --> F[Verify Better Auth Session]
    F --> G{Valid Session, Member and Credential?}
    G -->|No| H[Show Specific Error]
    G -->|Yes| I{Already Checked In?}
    I -->|Yes| J[Show Already Checked In]
    I -->|No| K[Create Attendance Record in PostgreSQL Transaction]
    K --> L[Determine Present or Late]
    L --> M[Recalculate Streak]
    M --> N[Show Success and Updated Streak]
```

The server derives the member ID from the authenticated session. It must not trust a member ID submitted by the client.

## 7. Member checks in using backup token

```mermaid
flowchart TD
    A[Member Dashboard] --> B[Input Token]
    B --> C[Enter Meeting Token]
    C --> D[Send Token to Next.js Server]
    D --> E[Verify Better Auth Session and Rate Limit]
    E --> F{Token Valid, Unexpired and Session Open?}
    F -->|No| G[Show Error and Apply Attempt Limit]
    F -->|Yes| H{Already Checked In?}
    H -->|Yes| I[Show Already Checked In]
    H -->|No| J[Create Attendance Record]
    J --> K[Determine Present or Late]
    K --> L[Recalculate Streak]
    L --> M[Show Success]
```

QR and token share the same final validation and record-writing logic. The same backup token may be used by different eligible members, but one member can only check in once for the meeting.

## 8. Member submits a permission request

```mermaid
flowchart TD
    A[Member Opens Izin and Riwayat] --> B[Select Meeting]
    B --> C[Enter Required Reason]
    C --> D[Add Optional Description and Photo]
    D --> E[Send to Next.js Server]
    E --> F[Validate Identity, Eligibility and File]
    F --> G[Save Photo to Private Persistent Volume]
    G --> H[Create Pending Request in PostgreSQL]
    H --> I[Show Pending Status]
    I --> J[Wait for Admin Decision]
```

Evidence is not stored in a public/static directory. The database stores only a relative file path. Later viewing goes through an authenticated server route that checks ownership or Admin role before streaming the file.

## 9. Admin reviews permission

```mermaid
flowchart TD
    A[Admin Dashboard] --> B[Permission Approval Queue]
    B --> C[Open Request]
    C --> D[Server Authorizes Admin and Streams Evidence]
    D --> E[Review Reason and Evidence]
    E --> F{Decision}
    F -->|Approve| G[Set Request Approved]
    F -->|Reject| H[Set Request Rejected]
    G --> I[Set Attendance Outcome to Excused]
    H --> J[If Session Closed and No Check-in, Set Absent]
    I --> K[Record Reviewer, Time and Audit Log]
    J --> K
    K --> L[Recalculate Streak]
    L --> M[Member Sees Decision]
```

A pending request is not attendance. If the member performs a valid check-in before a decision is made, the check-in becomes the actual attendance event and the pending request is withdrawn/resolved with an audit trail.

## 10. Session closure and final attendance

| Situation at session close | Final attendance outcome |
|---|---|
| Successful check-in before late threshold | `present` |
| Successful check-in after late threshold | `late` |
| Permission approved | `excused` |
| Permission still pending | `pending_review` |
| No check-in and no permission | `absent` |
| Permission rejected and no check-in | `absent` |
| Meeting cancelled | No attendance outcome; excluded |
| Meeting excluded from streak | Attendance is still recorded, but does not affect streak |

A member removed from the participant roster before the meeting is not assigned an absence outcome for that meeting.

## 11. Streak flow

```mermaid
flowchart TD
    A[Attendance Outcome Changes] --> B{Meeting Counts for Streak?}
    B -->|No| C[Do Not Change Streak]
    B -->|Yes| D{Meeting Cancelled?}
    D -->|Yes| C
    D -->|No| E{Outcome}
    E -->|Present or Late| F[Increment Consecutive Count]
    E -->|Excused, Absent or Pending Review| G[Reset Current Streak to Zero]
    F --> H[Update Longest Streak if Needed]
    G --> I[Persist Current Streak]
    H --> I
    I --> J[Show Updated Streak to Member]
```

For a valid check-in during an open session, update the streak immediately. When an attendance outcome changes later, recalculate the affected member's chronological streak sequence from the authoritative PostgreSQL records. Cancelled and excluded meetings are omitted from the sequence entirely.

## 12. Coolify deployment and scheduled jobs

```mermaid
flowchart TD
    A[Git Push to Main] --> B[Coolify Build from Dockerfile]
    B --> C[Deploy Next.js Container]
    C --> D[Health Check]
    D --> E[Serve App via HTTPS Domain]
    C --> F[Connect via Private Network]
    F --> G[(PostgreSQL Container)]
    C --> H[(Persistent Evidence Volume)]
    I[Coolify Scheduled Task] --> J[Run Internal Job Command]
    J --> G
```

Release flow:
1. Review and commit Drizzle migrations.
2. Back up production PostgreSQL before a risky migration.
3. Apply migrations with the migration/owner credential using a controlled release command.
4. Deploy the compatible app image through Coolify.
5. Verify application health, database connection, SMTP delivery, file upload/read, and scheduled-task execution.
6. Confirm the upload directory is still mounted after redeployment.

The scheduled job should execute inside the app container, not through a publicly exposed unauthenticated cron route. Commands must be idempotent and use a PostgreSQL lock or equivalent mechanism to avoid concurrent finalization.

## 13. Important UI states and errors

### QR / token errors
- Camera permission denied.
- QR cannot be read.
- Session not open yet.
- Session closed or expired.
- QR/token revoked.
- Invalid token; attempt limit reached.
- Member is not on the participant list.
- Member already checked in.
- Member account suspended.
- Approved permission already exists.
- Network error; allow safe retry without creating duplicate attendance.

### Permission states
- Pending.
- Approved.
- Rejected.
- Withdrawn.

### Attendance states
- Present.
- Late.
- Pending Review.
- Excused.
- Absent.

Permission workflow states and attendance states must be displayed and stored separately.
