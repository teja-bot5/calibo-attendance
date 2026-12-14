# ER diagram

Generated from the SQLAlchemy models in `backend/app/models`. GitHub renders the diagram below.

```mermaid
erDiagram
    USERS ||--o| LEARNERS : "is a"
    USERS ||--o| TRAINERS : "is a"
    LEARNERS ||--o{ LEARNER_BATCHES : "belongs to (over time)"
    BATCHES ||--o{ LEARNER_BATCHES : has
    TRAINERS ||--o{ TRAINER_BATCHES : teaches
    BATCHES ||--o{ TRAINER_BATCHES : "taught by"
    BATCHES ||--o{ BATCH_SCHEDULES : "class weekdays"
    BATCHES ||--o{ HOLIDAYS : "batch-only days"
    LEARNERS ||--o{ ATTENDANCE : "marked in"
    BATCHES ||--o{ ATTENDANCE : "per day"
    LEAVE_APPLICATIONS |o--o{ ATTENDANCE : "sets On leave"
    ATTENDANCE |o--o{ ATTENDANCE_AUDIT_LOGS : "every change"
    LEARNERS ||--o{ LEAVE_APPLICATIONS : applies
    BATCHES ||--o{ LEAVE_APPLICATIONS : "for batch"
    LEAVE_APPLICATIONS ||--o{ LEAVE_APPROVALS : history
    USERS ||--o{ NOTIFICATIONS : receives
    USERS ||--o{ PASSWORD_RESET_TOKENS : "reset links"
    USERS ||--o{ ADMIN_REQUESTS : raises

    USERS {
        int id PK
        string email UK
        string username UK
        string password_hash
        enum role "ADMIN | TRAINER | LEARNER"
        string full_name
        string mobile
        bool is_active
        bool must_change_password
        datetime last_login_at
    }
    LEARNERS {
        int id PK
        int user_id FK,UK
        string learner_code UK "LRN-0001"
        date joining_date
    }
    TRAINERS {
        int id PK
        int user_id FK,UK
        string trainer_code UK "TRN-001"
    }
    BATCHES {
        int id PK
        string code UK "BAT-001"
        string name UK
        string course_name
        date start_date
        date end_date
        string class_start_time
        enum status "ACTIVE | COMPLETED | INACTIVE"
    }
    LEARNER_BATCHES {
        int id PK
        int learner_id FK
        int batch_id FK
        date start_date
        date end_date "null = current; one current batch per learner"
    }
    TRAINER_BATCHES {
        int id PK
        int trainer_id FK
        int batch_id FK
        bool is_primary
    }
    BATCH_SCHEDULES {
        int id PK
        int batch_id FK
        string weekdays
        date effective_from
    }
    HOLIDAYS {
        int id PK
        date date
        string name
        int batch_id FK "null = whole academy"
        enum kind "OFF | EXTRA_CLASS"
    }
    ATTENDANCE {
        int id PK
        int learner_id FK
        int batch_id FK
        date date "unique per learner + batch + date"
        enum status "PRESENT | LATE | ABSENT | ON_LEAVE"
        int leave_id FK
        int marked_by FK
        int updated_by FK
    }
    ATTENDANCE_AUDIT_LOGS {
        int id PK
        int attendance_id FK
        int learner_id FK
        int batch_id FK
        date date
        enum old_status
        enum new_status
        enum source "TRAINER_EDIT | ADMIN_CORRECTION | LEAVE_SYNC"
        string reason
        int changed_by FK
    }
    LEAVE_APPLICATIONS {
        int id PK
        int learner_id FK
        int batch_id FK
        enum leave_type "FULL_DAY | HALF_DAY"
        date from_date
        date to_date
        text reason
        string document_url
        enum status "PENDING | APPROVED | REJECTED | CANCELLED | REVOKED"
        int decided_by FK
        int revoked_by FK
    }
    LEAVE_APPROVALS {
        int id PK
        int leave_id FK
        enum action "SUBMITTED | APPROVED | REJECTED | CANCELLED | REVOKED"
        int actor_id FK
        string remarks
    }
    NOTIFICATIONS {
        int id PK
        int user_id FK
        string kind
        string dedupe_key UK
        string title
        text body
        bool is_read
    }
    PASSWORD_RESET_TOKENS {
        int id PK
        int user_id FK
        string token_hash UK
        datetime expires_at
        datetime used_at
    }
    ADMIN_REQUESTS {
        int id PK
        enum type "PASSWORD_RESET | OLD_DAY_MARK"
        enum status "PENDING | RESOLVED | DISMISSED"
        int requested_by FK
        int target_user_id FK
        int batch_id FK
        date target_date
        int resolved_by FK
    }
    APP_SETTINGS {
        string key PK
        string value
        int updated_by FK
    }
```

## Rules the database enforces

| Rule | How |
|---|---|
| One attendance row per learner, batch and day | Unique constraint `uq_attendance_learner_batch_date` |
| A learner has only one current batch | Partial unique index on `learner_batches` where `end_date` is null |
| A trainer is assigned to a batch once | Unique constraint `uq_trainer_batch` |
| One schedule per batch per start date | Unique constraint `uq_schedule_batch_from` |
| One holiday per date (academy-wide) and per date per batch | Partial unique indexes on `holidays` |
| A notification is never sent twice | Unique `dedupe_key` |
| Reset links can't be read from the database | Only a SHA-256 hash of the token is stored |
