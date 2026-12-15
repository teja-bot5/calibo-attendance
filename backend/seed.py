"""Fill the database with realistic demo data (BRD: 'demonstrate all three roles with realistic sample data').

    python seed.py            # create tables (if missing) and seed, only if the DB is empty
    python seed.py --reset    # DROP everything and reseed (never run against production data!)

Dates are relative to today, so the demo always looks "live": batches started ~2 months ago,
attendance is filled up to yesterday, today is left unmarked so you can demo marking it.

Logins (all passwords: Calibo@123)
    admin    admin@calibo.demo
    trainer  ravi.trainer@calibo.demo   (DIET Path-1 B1, DIET Path-2 B1)
    trainer  anita.trainer@calibo.demo  (DIET Path-2 B2)
    trainer  kiran.trainer@calibo.demo  (AI Academy B1; second trainer on DIET Path-2 B2)
    learner  priya@calibo.demo          (DIET Path-2 B1)  — has pending + approved leave
"""
import random
import sys
from datetime import date, timedelta

from sqlalchemy import select

from app.core.security import hash_password
from app.db import Base, SessionLocal, engine
from app.models import (
    Attendance,
    AttendanceStatus,
    Batch,
    BatchSchedule,
    BatchStatus,
    DayKind,
    Holiday,
    Learner,
    LearnerBatch,
    LeaveHalf,
    LeaveType,
    Role,
    SessionType,
    Trainer,
    TrainerBatch,
    User,
)
from app.schemas.sessions import SessionCreate
from app.services import leave_service, session_service
from app.services.calendar import academy_today, working_dates
from app.services.settings_service import get_rules

PASSWORD = "Calibo@123"
rng = random.Random(42)

FIRST = ["Priya", "Rahul", "Sneha", "David", "John", "Aarav", "Divya", "Karthik", "Lakshmi", "Manoj", "Navya",
         "Harsha", "Sai", "Pavan", "Keerthi", "Vamsi", "Bhavana", "Teja", "Swathi", "Rohit", "Ananya", "Gowtham",
         "Meghana", "Nikhil", "Sravya", "Arjun", "Haritha", "Charan", "Deepika", "Varun", "Mounika", "Akhil",
         "Pooja", "Sandeep", "Ramya", "Vinay"]
LAST = ["Reddy", "Sharma", "Naidu", "Kumar", "Varma", "Rao", "Chowdary", "Iyer", "Pillai", "Gupta", "Shetty",
        "Menon", "Prasad", "Murthy", "Patel", "Das"]


def main(reset: bool) -> None:
    if reset:
        Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    db = SessionLocal()
    if db.scalar(select(User.id).limit(1)):
        print("Database already has data. Use --reset to wipe and reseed.")
        return

    pw = hash_password(PASSWORD)  # hash once; bcrypt is deliberately slow
    today = academy_today()

    def user(email, name, role, mobile=None):
        u = User(email=email, username=email.split("@")[0], password_hash=pw, role=role, full_name=name,
                 mobile=mobile, must_change_password=False)
        db.add(u)
        db.flush()
        return u

    user("admin@calibo.demo", "Academy Admin", Role.ADMIN, "9000000001")

    trainers = {}
    for i, (key, name) in enumerate([("ravi", "Ravi Shankar"), ("anita", "Anita Desai"), ("kiran", "Kiran Kumar")], 1):
        u = user(f"{key}.trainer@calibo.demo", name, Role.TRAINER, f"98480000{i:02d}")
        t = Trainer(user_id=u.id, trainer_code=f"TRN-{i:03d}")
        db.add(t)
        db.flush()
        trainers[key] = t

    start = today - timedelta(days=63)
    batch_defs = [
        ("DIET Path-1 Batch-1", "Full Stack Development", "ravi", 8),
        ("DIET Path-2 Batch-1", "Data Engineering & Analytics", "ravi", 10),
        ("DIET Path-2 Batch-2", "Data Engineering & Analytics", "anita", 9),
        ("AI Academy Batch-1", "Applied AI & GenAI", "kiran", 9),
    ]
    batches = []
    for i, (name, course, tkey, _) in enumerate(batch_defs, 1):
        b = Batch(code=f"BAT-{i:03d}", name=name, course_name=course, start_date=start + timedelta(days=7 * (i // 3)),
                  end_date=start + timedelta(days=150), status=BatchStatus.ACTIVE)
        db.add(b)
        db.flush()
        db.add(TrainerBatch(trainer_id=trainers[tkey].id, batch_id=b.id, is_primary=True))
        db.add(BatchSchedule(batch_id=b.id, weekdays="0,1,2,3,4,5", effective_from=b.start_date))
        batches.append(b)
    # Second trainer on one batch (any assigned trainer can mark).
    db.add(TrainerBatch(trainer_id=trainers["kiran"].id, batch_id=batches[2].id, is_primary=False))
    # AI Academy moved to Mon-Fri four weeks ago (schedule with an effective date).
    db.add(BatchSchedule(batch_id=batches[3].id, weekdays="0,1,2,3,4", effective_from=today - timedelta(days=28)))

    # Holidays: one academy-wide in the past, one upcoming.
    db.add(Holiday(date=today - timedelta(days=20), name="Academy Day Off"))
    db.add(Holiday(date=date(today.year, 12, 25), name="Christmas"))
    # A Sunday make-up class for DIET Path-2 Batch-1, two to three weeks ago.
    sunday = today - timedelta(days=14 + (today.weekday() + 1) % 7)
    db.add(Holiday(date=sunday, name="Make-up class", batch_id=batches[1].id, kind=DayKind.EXTRA_CLASS))
    db.flush()

    names = [f"{f} {rng.choice(LAST)}" for f in FIRST]
    rng.shuffle(names)
    names.remove(next(n for n in names if n.startswith("Priya")))
    names.insert(10, "Priya Reddy")  # index 10 -> lands in DIET Path-2 Batch-1; fixed demo login

    learner_users: list[tuple[User, Learner, Batch]] = []
    n = 0
    for b, (_, _, _, count) in zip(batches, batch_defs):
        for _ in range(count):
            full = names[n]
            n += 1
            email = "priya@calibo.demo" if full == "Priya Reddy" else f"{full.lower().replace(' ', '.')}@calibo.demo"
            u = user(email, full, Role.LEARNER, f"9{rng.randint(100000000, 999999999)}")
            lr = Learner(user_id=u.id, learner_code=f"LRN-{n:04d}", joining_date=b.start_date)
            db.add(lr)
            db.flush()
            db.add(LearnerBatch(learner_id=lr.id, batch_id=b.id, start_date=b.start_date))
            learner_users.append((u, lr, b))
    db.commit()

    # One transfer, to show history: learner #3 moved from batch 1 to batch 2 three weeks ago.
    u, lr, b_old = learner_users[2]
    move = today - timedelta(days=21)
    link = db.scalar(select(LearnerBatch).where(LearnerBatch.learner_id == lr.id))
    link.end_date = move - timedelta(days=1)
    db.add(LearnerBatch(learner_id=lr.id, batch_id=batches[1].id, start_date=move))
    db.commit()

    # Attendance up to yesterday. Each learner has a personal "reliability" so % varies nicely.
    rules = get_rules(db)
    trainer_user_for = {b.id: db.get(User, trainers[t].user_id) for b, (_, _, t, _) in zip(batches, batch_defs)}
    for u, lr, _ in learner_users:
        reliability = rng.uniform(0.72, 0.98)
        for link in db.scalars(select(LearnerBatch).where(LearnerBatch.learner_id == lr.id)):
            b = db.get(Batch, link.batch_id)
            end = min(today - timedelta(days=1), link.end_date or today)
            for d in sorted(working_dates(db, b, link.start_date, end)):
                r = rng.random()
                status = (AttendanceStatus.PRESENT if r < reliability - 0.06
                          else AttendanceStatus.LATE if r < reliability else AttendanceStatus.ABSENT)
                db.add(Attendance(learner_id=lr.id, batch_id=b.id, date=d, status=status,
                                  marked_by=trainer_user_for[b.id].id))
    db.commit()

    # Leaves through the real service, so approval writes On Leave into attendance like in production.
    rules_lenient = rules.__class__(**{**rules.__dict__, "past_leave_days_allowed": 365})
    admin = db.scalar(select(User).where(User.role == Role.ADMIN))

    def leave(idx, offset_from, days, reason, decide=None, remarks=None, kind=LeaveType.FULL_DAY, half=None):
        u, lr, _ = learner_users[idx]
        db.refresh(u)
        f = today + timedelta(days=offset_from)
        b = db.get(Batch, db.scalar(select(LearnerBatch.batch_id).where(
            LearnerBatch.learner_id == lr.id, LearnerBatch.end_date.is_(None))))
        while f not in working_dates(db, b, f, f):  # don't start a leave on a Sunday/holiday
            f += timedelta(days=1)
        lv = leave_service.apply_leave(db, u, leave_type=kind, from_date=f, to_date=f + timedelta(days=days - 1),
                                       reason=reason, document_url=None, rules=rules_lenient, half=half)
        if decide is not None:
            batch_trainer = trainer_user_for[lv.batch_id]
            leave_service.decide_leave(db, batch_trainer if idx % 2 else admin, lv.id, approve=decide,
                                       remarks=remarks)

    leave(10, -12, 2, "Sister's wedding in Guntur", True, "Congrats! Enjoy.")       # Priya, past, approved
    leave(10, 4, 1, "Passport appointment at PSK Vijayawada")                       # Priya, upcoming, pending
    leave(11, -5, 1, "Fever, doctor advised rest", True, "Get well soon")
    leave(12, 2, 3, "Family function in Hyderabad")                                 # pending
    leave(13, -8, 1, "Bike servicing", False, "Please plan this on a weekend")       # rejected
    leave(20, 1, 1, "College exam (semester supply)")                               # pending
    leave(25, -3, 1, "Half day: bank KYC visit", True, None, LeaveType.HALF_DAY, LeaveHalf.FIRST_HALF)
    leave(30, 6, 2, "Hackathon at VIT-AP")                                          # pending
    seed_sessions(db, today, batches, trainer_user_for, admin)
    print(f"Seeded {len(learner_users)} learners in {len(batches)} batches. Password for everyone: {PASSWORD}")
    db.close()


TOPICS = {  # course → three classes: (title, topics)
    "Full Stack Development": [("Building forms in React", ["State and props", "Controlled inputs"]),
                               ("Your first REST API", ["FastAPI routes", "Pydantic models"]),
                               ("Joining tables in SQL", ["Inner and left joins", "Indexes"])],
    "Data Engineering & Analytics": [("Cleaning data with Pandas", ["groupby", "Merging data"]),
                                     ("Scheduling pipelines", ["Airflow DAGs", "Retries"]),
                                     ("Dashboards in Power BI", ["Visuals", "DAX basics"])],
    "Applied AI & GenAI": [("Prompting that works", ["Prompt patterns", "Few-shot examples"]),
                           ("Search by meaning", ["Embeddings", "Vector search"]),
                           ("Answering from your documents", ["RAG pipeline", "Evaluating answers"])],
}


def seed_sessions(db, today, batches, trainer_user_for, admin) -> None:
    """The coming week's posts: Mon/Wed/Fri classes with topics, Saturday revision per batch and a
    MasterClass for everyone, one office day for one batch, and one college-wide announcement."""
    week = [today + timedelta(days=i) for i in range(7)]

    def post(user, **kw):
        session_service.create_sessions(db, user, SessionCreate(**kw))

    for b in batches:
        days = set(working_dates(db, b, week[0], week[-1]))
        trainer = trainer_user_for[b.id]
        classes = [d for d in week if d.weekday() in (0, 2, 4) and d in days]
        for n, d in enumerate(classes):
            title, topics = TOPICS[b.course_name][n % 3]
            post(trainer, batch_ids=[b.id], type=SessionType.CLASS, date=d, start_time=b.class_start_time,
                 end_time="12:30", title=title, topics=topics)
        for d in (d for d in week if d.weekday() == 5 and d in days):
            post(trainer, batch_ids=[b.id], type=SessionType.REVISION, date=d, start_time="10:00", end_time="12:00",
                 title="Revision: this week's classes", topics=[t for t, _ in TOPICS[b.course_name]])
    college = batches[0].college
    saturday = next(d for d in week if d.weekday() == 5)
    post(admin, all_batches=True, college=college, type=SessionType.MASTERCLASS, date=saturday,
         start_time="14:00", end_time="16:30", title="MasterClass: Building with AI agents",
         topics=["Agents vs. chatbots", "Tool use", "Live demo"],
         details="Guest session for every batch in the main seminar hall. Bring your laptop.")
    office = next(d for d in week if d.weekday() == 3)
    post(admin, batch_ids=[batches[1].id], type=SessionType.OFFICE_DAY, date=office, start_time="09:30",
         end_time="17:30", title="Office day at the Calibo campus",
         details="Full day at the office: team stand-up, project walkthrough and lunch with the engineers.")
    post(admin, all_batches=True, college=college, type=SessionType.CLASS, date=week[1], start_time="15:00",
         end_time="15:45", title="Announcement: placement drive briefing",
         details="Short briefing for every batch on next month's placement drive: eligibility, dates and what to prepare.")


if __name__ == "__main__":
    main(reset="--reset" in sys.argv)
