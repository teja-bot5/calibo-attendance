# Data flow diagrams

## Level 0 (context)

```mermaid
flowchart LR
    A[Admin] -- "batches, people, holidays, rules, corrections" --> S((Calibo<br/>Attendance<br/>System))
    S -- "dashboards, reports, requests" --> A
    T[Trainer] -- "roll call, leave decisions, correction requests" --> S
    S -- "rosters, history, notifications" --> T
    L[Learner] -- "leave requests" --> S
    S -- "attendance %, calendar, leave status" --> L
    C[Scheduler] -- "11:00 IST check" --> S
    S -- "reset links" --> M[Email server]
```

## Level 1

```mermaid
flowchart TB
    A[Admin]
    T[Trainer]
    L[Learner]
    C[Scheduler]

    P1((1.0<br/>Authenticate))
    P2((2.0<br/>Manage batches<br/>and people))
    P3((3.0<br/>Calendar<br/>working days))
    P4((4.0<br/>Mark<br/>attendance))
    P5((5.0<br/>Leave<br/>workflow))
    P6((6.0<br/>Calculate %<br/>and reports))
    P7((7.0<br/>Notify))

    D1[(Users, learners, trainers)]
    D2[(Batches, links, schedules)]
    D3[(Holidays)]
    D4[(Attendance + audit log)]
    D5[(Leave applications + history)]
    D6[(Notifications)]
    D7[(Settings, reset tokens, requests)]

    A & T & L -- credentials --> P1
    P1 <--> D1
    P1 <--> D7
    A -- "create / edit / transfer" --> P2
    P2 <--> D1
    P2 <--> D2
    A -- "holidays, extra days" --> P3
    P3 <--> D3
    P3 <-- schedules --> D2
    T -- "roll call" --> P4
    A -- "corrections + reason" --> P4
    P3 -- "is it a class day?" --> P4
    P4 <--> D4
    L -- "apply / cancel" --> P5
    T & A -- "approve / reject / revoke" --> P5
    P5 <--> D5
    P5 -- "On leave days" --> D4
    D4 --> P6
    D5 --> P6
    P3 --> P6
    P6 -- "%, reports, Excel/CSV" --> A & T & L
    C -- "unmarked check" --> P7
    P4 & P5 --> P7
    P7 --> D6
    D6 --> A & T & L
```

### The % rule (process 6.0)

`attendance % = (Present + Late) ÷ (Present + Late + Absent)`

Approved leave, holidays and unmarked days are left out. Half-day leave doesn't change the day's mark. The calculation lives in one place, `backend/app/services/attendance_calc.py`, so every screen and every download gives the same number.
