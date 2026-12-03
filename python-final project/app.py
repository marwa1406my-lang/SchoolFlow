"""
SchoolFlow independent Python application.
Runs in the terminal and stores its own data in schoolflow_data.json.
It does not connect to index.html, localStorage, or database.sql.
Python 3.9+; no third-party packages required.
"""
from __future__ import annotations

import json
from dataclasses import asdict, dataclass
from datetime import date, datetime
from pathlib import Path
from typing import Optional
from uuid import uuid4

DATA_FILE = Path(__file__).with_name("schoolflow_data.json")
SUBJECTS = [
    "Mathematics", "Physics", "Chemistry", "Biology",
    "Arabic", "English", "Digital Technology", "Other"
]


@dataclass
class Task:
    id: str
    title: str
    subject: str
    due_date: str
    priority: str = "medium"
    task_type: str = "assignment"
    notes: str = ""
    completed: bool = False


@dataclass
class StudySession:
    id: str
    title: str
    subject: str
    study_date: str
    start_time: str
    end_time: str


class SchoolFlow:
    """Core task and study-session manager with JSON persistence."""

    def __init__(self, path: Path = DATA_FILE):
        self.path = path
        self.tasks: list[Task] = []
        self.sessions: list[StudySession] = []
        self.load()

    def load(self) -> None:
        if not self.path.exists():
            self.save()
            return
        try:
            data = json.loads(self.path.read_text(encoding="utf-8"))
            self.tasks = [Task(**item) for item in data.get("tasks", [])]
            self.sessions = [StudySession(**item) for item in data.get("sessions", [])]
        except (json.JSONDecodeError, TypeError, KeyError) as exc:
            raise RuntimeError(f"Could not read data file {self.path}: {exc}") from exc

    def save(self) -> None:
        payload = {
            "tasks": [asdict(item) for item in self.tasks],
            "sessions": [asdict(item) for item in self.sessions],
        }
        self.path.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")

    @staticmethod
    def _valid_date(value: str) -> bool:
        try:
            date.fromisoformat(value)
            return True
        except ValueError:
            return False

    @staticmethod
    def _valid_time(value: str) -> bool:
        try:
            datetime.strptime(value, "%H:%M")
            return True
        except ValueError:
            return False

    def add_task(self, title: str, subject: str, due_date: str,
                 priority: str = "medium", task_type: str = "assignment",
                 notes: str = "") -> Task:
        title = title.strip()
        if not title:
            raise ValueError("Task title cannot be empty.")
        if not self._valid_date(due_date):
            raise ValueError("Due date must use YYYY-MM-DD.")
        if priority not in {"low", "medium", "high"}:
            raise ValueError("Priority must be low, medium, or high.")
        task = Task(str(uuid4()), title, subject, due_date, priority, task_type, notes.strip())
        self.tasks.append(task)
        self.save()
        return task

    def edit_task(self, task_id: str, **changes) -> Task:
        task = self._find(self.tasks, task_id)
        allowed = {"title", "subject", "due_date", "priority", "task_type", "notes"}
        for key, value in changes.items():
            if key not in allowed:
                raise ValueError(f"Field cannot be edited: {key}")
            if key == "title" and not str(value).strip():
                raise ValueError("Task title cannot be empty.")
            if key == "due_date" and not self._valid_date(value):
                raise ValueError("Due date must use YYYY-MM-DD.")
            if key == "priority" and value not in {"low", "medium", "high"}:
                raise ValueError("Priority must be low, medium, or high.")
            setattr(task, key, value.strip() if isinstance(value, str) else value)
        self.save()
        return task

    def toggle_task(self, task_id: str) -> Task:
        task = self._find(self.tasks, task_id)
        task.completed = not task.completed
        self.save()
        return task

    def delete_task(self, task_id: str) -> None:
        self.tasks = [item for item in self.tasks if item.id != task_id]
        self.save()

    def add_session(self, title: str, subject: str, study_date: str,
                    start_time: str, end_time: str) -> StudySession:
        if not title.strip():
            raise ValueError("Session title cannot be empty.")
        if not self._valid_date(study_date):
            raise ValueError("Study date must use YYYY-MM-DD.")
        if not self._valid_time(start_time) or not self._valid_time(end_time):
            raise ValueError("Times must use 24-hour HH:MM format.")
        if end_time <= start_time:
            raise ValueError("End time must be after start time.")
        session = StudySession(str(uuid4()), title.strip(), subject, study_date, start_time, end_time)
        self.sessions.append(session)
        self.save()
        return session

    def edit_session(self, session_id: str, **changes) -> StudySession:
        session = self._find(self.sessions, session_id)
        allowed = {"title", "subject", "study_date", "start_time", "end_time"}
        candidate = asdict(session)
        candidate.update({k: v for k, v in changes.items() if k in allowed})
        if set(changes) - allowed:
            raise ValueError("Unsupported session field.")
        if not candidate["title"].strip():
            raise ValueError("Session title cannot be empty.")
        if not self._valid_date(candidate["study_date"]):
            raise ValueError("Study date must use YYYY-MM-DD.")
        if not self._valid_time(candidate["start_time"]) or not self._valid_time(candidate["end_time"]):
            raise ValueError("Times must use 24-hour HH:MM format.")
        if candidate["end_time"] <= candidate["start_time"]:
            raise ValueError("End time must be after start time.")
        for key, value in candidate.items():
            if key != "id":
                setattr(session, key, value.strip() if isinstance(value, str) else value)
        self.save()
        return session

    def delete_session(self, session_id: str) -> None:
        self.sessions = [item for item in self.sessions if item.id != session_id]
        self.save()

    @staticmethod
    def _find(items, item_id):
        for item in items:
            if item.id == item_id:
                return item
        raise ValueError("Record not found.")

    def prioritized_tasks(self) -> list[Task]:
        today = date.today()
        weights = {"low": 1, "medium": 2, "high": 3}
        def score(task):
            days = (date.fromisoformat(task.due_date) - today).days
            urgency = 100 if days < 0 else max(0, 14 - days)
            return (task.completed, -(weights[task.priority] * 10 + urgency), task.due_date)
        return sorted(self.tasks, key=score)

    def summary(self) -> dict:
        total = len(self.tasks)
        done = sum(task.completed for task in self.tasks)
        today = date.today()
        upcoming = sum(
            not task.completed and 0 <= (date.fromisoformat(task.due_date) - today).days <= 3
            for task in self.tasks
        )
        overdue = sum(not task.completed and date.fromisoformat(task.due_date) < today for task in self.tasks)
        return {"total": total, "completed": done, "pending": total - done,
                "upcoming_3_days": upcoming, "overdue": overdue,
                "completion_percent": round(done / total * 100) if total else 0}


def show_tasks(app: SchoolFlow) -> None:
    tasks = app.prioritized_tasks()
    if not tasks:
        print("\nNo tasks yet.")
        return
    print("\n--- Tasks (priority order) ---")
    for number, task in enumerate(tasks, 1):
        status = "DONE" if task.completed else "PENDING"
        print(f"{number}. [{status}] {task.title} | {task.subject} | due {task.due_date} | {task.priority} | id={task.id[:8]}")


def show_sessions(app: SchoolFlow) -> None:
    print("\n--- Study schedule ---")
    sessions = sorted(app.sessions, key=lambda item: (item.study_date, item.start_time))
    if not sessions:
        print("No study sessions yet.")
    for number, session in enumerate(sessions, 1):
        print(f"{number}. {session.study_date} {session.start_time}-{session.end_time} | {session.title} ({session.subject}) | id={session.id[:8]}")


def choose_task(app: SchoolFlow) -> Optional[Task]:
    show_tasks(app)
    if not app.tasks:
        return None
    short_id = input("Enter the task ID shown above: ").strip()
    return next((t for t in app.tasks if t.id.startswith(short_id)), None)


def main() -> None:
    app = SchoolFlow()
    print("\nWelcome to SchoolFlow — independent Python edition")
    while True:
        print("\n1. Dashboard summary\n2. List tasks\n3. Add task\n4. Edit task\n5. Mark task complete/incomplete\n6. Delete task")
        print("7. List study sessions\n8. Add study session\n9. Edit study session\n10. Delete study session\n0. Exit")
        choice = input("Choose an option: ").strip()
        try:
            if choice == "1":
                s = app.summary()
                print(f"\nTasks: {s['total']} | Completed: {s['completed']} | Pending: {s['pending']}")
                print(f"Upcoming in 3 days: {s['upcoming_3_days']} | Overdue: {s['overdue']} | Completion: {s['completion_percent']}%")
            elif choice == "2":
                show_tasks(app)
            elif choice == "3":
                title = input("Title: ")
                subject = input(f"Subject ({', '.join(SUBJECTS)}): ") or "Other"
                due = input("Due date YYYY-MM-DD: ")
                priority = input("Priority low/medium/high [medium]: ") or "medium"
                kind = input("Type [assignment]: ") or "assignment"
                notes = input("Notes: ")
                task = app.add_task(title, subject, due, priority, kind, notes)
                print(f"Added task: {task.title}")
            elif choice == "4":
                task = choose_task(app)
                if task:
                    print("Leave a field blank to keep its current value.")
                    changes = {}
                    for key, label in [("title", "Title"), ("subject", "Subject"), ("due_date", "Due date YYYY-MM-DD"), ("priority", "Priority low/medium/high"), ("notes", "Notes")]:
                        value = input(f"{label} [{getattr(task, key)}]: ").strip()
                        if value:
                            changes[key] = value
                    app.edit_task(task.id, **changes)
                    print("Task updated.")
            elif choice == "5":
                task = choose_task(app)
                if task:
                    app.toggle_task(task.id)
                    print("Task status changed.")
            elif choice == "6":
                task = choose_task(app)
                if task:
                    app.delete_task(task.id)
                    print("Task deleted.")
            elif choice == "7":
                show_sessions(app)
            elif choice == "8":
                title = input("Session title: ")
                subject = input("Subject: ")
                day = input("Date YYYY-MM-DD: ")
                start = input("Start HH:MM: ")
                end = input("End HH:MM: ")
                app.add_session(title, subject, day, start, end)
                print("Study session added.")
            elif choice == "9":
                show_sessions(app)
                short_id = input("Enter session ID shown above: ").strip()
                session = next((s for s in app.sessions if s.id.startswith(short_id)), None)
                if session:
                    print("Leave blank to keep current value.")
                    changes = {}
                    for key, label in [("title", "Title"), ("subject", "Subject"), ("study_date", "Date"), ("start_time", "Start"), ("end_time", "End")]:
                        value = input(f"{label} [{getattr(session, key)}]: ").strip()
                        if value:
                            changes[key] = value
                    app.edit_session(session.id, **changes)
                    print("Session updated.")
                else:
                    print("Session not found.")
            elif choice == "10":
                show_sessions(app)
                short_id = input("Enter session ID shown above: ").strip()
                session = next((s for s in app.sessions if s.id.startswith(short_id)), None)
                if session:
                    app.delete_session(session.id)
                    print("Session deleted.")
                else:
                    print("Session not found.")
            elif choice == "0":
                print("Your data has been saved. See you next time!")
                break
            else:
                print("Please choose a valid menu number.")
        except (ValueError, OSError) as error:
            print(f"Could not complete that action: {error}")


if __name__ == "__main__":
    main()
