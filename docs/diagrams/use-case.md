# Use case diagram

Three actors sign in; a scheduler (cron) calls one endpoint. Each actor only sees their own scope.

```mermaid
flowchart LR
    Admin([Admin])
    Trainer([Trainer])
    Learner([Learner])
    Cron([Scheduler<br/>11:00 IST])

    subgraph System["Calibo Attendance & Leave"]
        UC1(Sign in / sign out)
        UC2(Reset or change password)
        UC3(Manage batches and schedules)
        UC4(Manage trainers)
        UC5(Manage learners<br/>CSV import, transfer)
        UC6(Manage holidays and extra class days)
        UC7(Correct any attendance<br/>with a reason)
        UC8(Handle requests)
        UC9(Set rules)
        UC10(Take roll call)
        UC11(Edit roll call in the window)
        UC12(Ask admin to correct an old day)
        UC13(Approve / reject leave)
        UC14(Revoke approved leave)
        UC15(Apply for leave)
        UC16(Cancel pending leave)
        UC17(View own attendance and calendar)
        UC18(View reports, export Excel/CSV)
        UC19(View notifications)
        UC20(Check unmarked batches)
    end

    Admin --- UC1 & UC2 & UC3 & UC4 & UC5 & UC6 & UC7 & UC8 & UC9 & UC13 & UC14 & UC18 & UC19
    Trainer --- UC1 & UC2 & UC10 & UC11 & UC12 & UC13 & UC18 & UC19
    Learner --- UC1 & UC2 & UC15 & UC16 & UC17 & UC19
    Cron --- UC20
    UC20 -.notifies.-> UC19
    UC12 -.creates.-> UC8
    UC13 -.sets On leave.-> UC10
```

| Actor | Scope |
|---|---|
| Admin | Whole academy |
| Trainer | Only batches they are assigned to. Leave approval depends on `LEAVE_APPROVERS` |
| Learner | Only their own records |
| Scheduler | One endpoint, protected by the `X-Cron-Secret` header |
