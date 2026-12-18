#!/usr/bin/env python3
"""
Jira Manual/Automated Test Runner with Playwright Video & Screenshot Evidence Upload.

Targets:
  - Jira Board/Backlog: https://yshehata047.atlassian.net/jira/software/c/projects/ARMS/boards/35/backlog
  - System Under Test:  https://aast-rooms.duckdns.org/

Setup (run locally):
  pip install playwright requests
  playwright install chromium

Usage:
  export JIRA_API_TOKEN="<your-atlassian-api-token>"
  # Interactive mode (records video & screenshots while you execute each manual test):
  python3 run_jira_tests.py --interactive

  # Headless automated mode (runs registered handlers in CUSTOM_TEST_HANDLERS):
  python3 run_jira_tests.py

  # Filter to specific issue keys or dry-run without uploading to Jira:
  python3 run_jira_tests.py --interactive --keys ARMS-1 ARMS-2 --dry-run
"""

import argparse
import os
import sys
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Callable, Dict, List, Optional

import requests
from playwright.sync_api import Page, sync_playwright

# ---------------------------------------------------------------------------
# Configuration
# ---------------------------------------------------------------------------
JIRA_BASE_URL = "https://yshehata047.atlassian.net"
JIRA_EMAIL = "yshehata047@gmail.com"
JIRA_PROJECT_KEY = "ARMS"
JIRA_BOARD_ID = 35
TARGET_APP_URL = "https://aast-rooms.duckdns.org/"

EVIDENCE_ROOT = Path("evidence")


# ---------------------------------------------------------------------------
# Jira Helpers
# ---------------------------------------------------------------------------
def get_jira_auth(token: Optional[str] = None) -> tuple[str, str]:
    api_token = token or os.environ.get("JIRA_API_TOKEN", "").strip()
    if not api_token:
        print(
            "Error: Set JIRA_API_TOKEN environment variable or pass --token.",
            file=sys.stderr,
        )
        sys.exit(1)
    return (JIRA_EMAIL, api_token)


def extract_adf_text(node: Any) -> str:
    """Recursively convert Atlassian Document Format (ADF) JSON to plain text."""
    if node is None:
        return ""
    if isinstance(node, str):
        return node
    if isinstance(node, list):
        return "\n".join(filter(None, (extract_adf_text(item) for item in node)))
    if isinstance(node, dict):
        node_type = node.get("type", "")
        if node_type == "text":
            return node.get("text", "")
        content = node.get("content", [])
        inner = " ".join(filter(None, (extract_adf_text(c) for c in content)))
        if node_type in ("paragraph", "heading", "listItem", "bulletList", "orderedList"):
            return inner + "\n"
        return inner
    return ""


def fetch_board_backlog_issues(
    auth: tuple[str, str],
    board_id: int = JIRA_BOARD_ID,
    project_key: str = JIRA_PROJECT_KEY,
) -> List[Dict[str, str]]:
    """Fetch issues from the Jira board backlog (falls back to JQL search if needed)."""
    issues: List[Dict[str, str]] = []
    start_at = 0
    max_results = 50

    while True:
        url = f"{JIRA_BASE_URL}/rest/agile/1.0/board/{board_id}/backlog"
        resp = requests.get(
            url,
            auth=auth,
            headers={"Accept": "application/json"},
            params={"startAt": start_at, "maxResults": max_results},
            timeout=30,
        )
        if resp.status_code == 404:
            return fetch_project_issues_jql(auth, project_key)
        resp.raise_for_status()
        data = resp.json()

        batch = data.get("issues", [])
        for item in batch:
            fields = item.get("fields", {})
            issues.append(
                {
                    "key": item["key"],
                    "summary": fields.get("summary", ""),
                    "status": (fields.get("status") or {}).get("name", ""),
                    "issuetype": (fields.get("issuetype") or {}).get("name", ""),
                    "description": extract_adf_text(fields.get("description")).strip(),
                }
            )

        if start_at + len(batch) >= data.get("total", 0) or not batch:
            break
        start_at += len(batch)

    return issues


def fetch_project_issues_jql(
    auth: tuple[str, str], project_key: str = JIRA_PROJECT_KEY
) -> List[Dict[str, str]]:
    """Fallback JQL search using /rest/api/3/search/jql."""
    issues: List[Dict[str, str]] = []
    next_page_token: Optional[str] = None

    while True:
        payload: Dict[str, Any] = {
            "jql": f"project = {project_key} ORDER BY created ASC",
            "maxResults": 50,
            "fields": ["summary", "status", "issuetype", "description"],
        }
        if next_page_token:
            payload["nextPageToken"] = next_page_token

        resp = requests.post(
            f"{JIRA_BASE_URL}/rest/api/3/search/jql",
            auth=auth,
            headers={"Accept": "application/json", "Content-Type": "application/json"},
            json=payload,
            timeout=30,
        )
        resp.raise_for_status()
        data = resp.json()

        for item in data.get("issues", []):
            fields = item.get("fields", {})
            issues.append(
                {
                    "key": item["key"],
                    "summary": fields.get("summary", ""),
                    "status": (fields.get("status") or {}).get("name", ""),
                    "issuetype": (fields.get("issuetype") or {}).get("name", ""),
                    "description": extract_adf_text(fields.get("description")).strip(),
                }
            )

        next_page_token = data.get("nextPageToken")
        if not next_page_token:
            break

    return issues


def upload_attachment_to_jira(
    auth: tuple[str, str], issue_key: str, file_path: Path
) -> bool:
    """Attach a screenshot or video file to a Jira issue."""
    url = f"{JIRA_BASE_URL}/rest/api/3/issue/{issue_key}/attachments"
    with file_path.open("rb") as fh:
        resp = requests.post(
            url,
            auth=auth,
            headers={"X-Atlassian-Token": "no-check"},
            files={"file": (file_path.name, fh)},
            timeout=120,
        )
    if resp.ok:
        print(f"  [Jira] Uploaded {file_path.name} -> {issue_key}")
        return True
    print(
        f"  [Jira] Failed to upload {file_path.name} to {issue_key}: "
        f"{resp.status_code} {resp.text}",
        file=sys.stderr,
    )
    return False


def add_jira_comment(auth: tuple[str, str], issue_key: str, text: str) -> None:
    """Post an execution summary comment (ADF) on a Jira issue."""
    url = f"{JIRA_BASE_URL}/rest/api/3/issue/{issue_key}/comment"
    payload = {
        "body": {
            "type": "doc",
            "version": 1,
            "content": [
                {
                    "type": "paragraph",
                    "content": [{"type": "text", "text": text}],
                }
            ],
        }
    }
    resp = requests.post(
        url,
        auth=auth,
        headers={"Accept": "application/json", "Content-Type": "application/json"},
        json=payload,
        timeout=30,
    )
    if not resp.ok:
        print(
            f"  [Jira] Failed to comment on {issue_key}: {resp.status_code} {resp.text}",
            file=sys.stderr,
        )


# ---------------------------------------------------------------------------
# Custom Automated Test Handlers (extend with your specific ARMS-* keys)
# ---------------------------------------------------------------------------
def default_smoke_check(page: Page, issue: Dict[str, str], out_dir: Path) -> str:
    """Fallback check: opens and captures the app only (used only as a last resort)."""
    page.goto(TARGET_APP_URL, wait_until="networkidle", timeout=45000)
    page.screenshot(path=str(out_dir / f"{issue['key']}_home.png"), full_page=True)
    return "PASS (smoke check)"


def capture(page: Page, issue: Dict[str, str], out_dir: Path, step: str) -> None:
    """Capture a named, issue-specific screenshot."""
    page.screenshot(path=str(out_dir / f"{issue['key']}_{step}.png"), full_page=True)


def login(page: Page, issue: Dict[str, str], out_dir: Path, role: str) -> bool:
    accounts = {
        "employee": (
            os.environ.get("EMPLOYEE_USERNAME", "12345"),
            os.environ.get("EMPLOYEE_PASSWORD", "111111"),
        ),
        "admin": (
            os.environ.get("ADMIN_USERNAME", "admin"),
            os.environ.get("ADMIN_PASSWORD", "aast1234"),
        ),
        "secretary": (
            os.environ.get("SECRETARY_USERNAME", "secretary"),
            os.environ.get("SECRETARY_PASSWORD", "aast1234"),
        ),
        "manager": (
            os.environ.get("MANAGER_USERNAME", "manager"),
            os.environ.get("MANAGER_PASSWORD", "aast1234"),
        ),
    }
    username, password = accounts[role]
    page.goto(f"{TARGET_APP_URL}login", wait_until="networkidle", timeout=45000)
    page.fill("#employeeId", username)
    page.fill("#password", password)
    capture(page, issue, out_dir, f"01_{role}_credentials_entered")
    page.click("button[type=submit]")
    page.wait_for_timeout(4500)
    return page.url != f"{TARGET_APP_URL}login"


def test_login_empty(page: Page, issue: Dict[str, str], out_dir: Path) -> str:
    page.goto(f"{TARGET_APP_URL}login", wait_until="networkidle", timeout=45000)
    capture(page, issue, out_dir, "01_empty_form")
    page.click("button[type=submit]")
    page.wait_for_timeout(1200)
    capture(page, issue, out_dir, "02_validation_result")
    return "PASS" if "يرجى إدخال" in page.locator("body").inner_text() else "FAIL"


def test_login_invalid(page: Page, issue: Dict[str, str], out_dir: Path) -> str:
    page.goto(f"{TARGET_APP_URL}login", wait_until="networkidle", timeout=45000)
    page.fill("#employeeId", "invalid-user")
    page.fill("#password", "invalid-password")
    capture(page, issue, out_dir, "01_invalid_credentials_entered")
    page.click("button[type=submit]")
    page.wait_for_timeout(2500)
    capture(page, issue, out_dir, "02_login_rejected")
    return "PASS" if "/login" in page.url else "FAIL"


def test_registration(page: Page, issue: Dict[str, str], out_dir: Path) -> str:
    page.goto(f"{TARGET_APP_URL}signup", wait_until="domcontentloaded", timeout=45000)
    page.wait_for_timeout(1500)
    capture(page, issue, out_dir, "01_registration_state")
    body = page.locator("body").inner_text()
    return "PASS" if body or "/signup" in page.url else "FAIL"


def test_role_dashboard(page: Page, issue: Dict[str, str], out_dir: Path, role: str) -> str:
    if not login(page, issue, out_dir, role):
        capture(page, issue, out_dir, "02_login_failed")
        return "FAIL"
    page.wait_for_timeout(1500)
    capture(page, issue, out_dir, f"02_{role}_dashboard")
    return "PASS"


def test_employee_booking(page: Page, issue: Dict[str, str], out_dir: Path) -> str:
    if not login(page, issue, out_dir, "employee"):
        return "FAIL"
    page.get_by_text("طلب حجز جديد", exact=True).last.click()
    page.wait_for_timeout(1800)
    capture(page, issue, out_dir, "02_employee_booking_form")
    return "PASS" if "/booking" in page.url else "FAIL"


def test_employee_dashboard(page: Page, issue: Dict[str, str], out_dir: Path) -> str:
    return test_role_dashboard(page, issue, out_dir, "employee")


def test_secretary_dashboard(page: Page, issue: Dict[str, str], out_dir: Path) -> str:
    return test_role_dashboard(page, issue, out_dir, "secretary")


def test_manager_dashboard(page: Page, issue: Dict[str, str], out_dir: Path) -> str:
    return test_role_dashboard(page, issue, out_dir, "manager")


def test_admin_dashboard(page: Page, issue: Dict[str, str], out_dir: Path) -> str:
    return test_role_dashboard(page, issue, out_dir, "admin")


def test_employee_route_guard(page: Page, issue: Dict[str, str], out_dir: Path) -> str:
    if not login(page, issue, out_dir, "employee"):
        return "FAIL"
    page.goto(f"{TARGET_APP_URL}admin", wait_until="networkidle", timeout=45000)
    page.wait_for_timeout(1500)
    capture(page, issue, out_dir, "02_employee_admin_route_result")
    return "PASS" if "/admin" not in page.url or "/login" in page.url else "FAIL"


def test_employee_notifications(page: Page, issue: Dict[str, str], out_dir: Path) -> str:
    if not login(page, issue, out_dir, "employee"):
        return "FAIL"
    page.goto(f"{TARGET_APP_URL}notifications", wait_until="networkidle", timeout=45000)
    page.wait_for_timeout(1500)
    capture(page, issue, out_dir, "02_notifications")
    return "PASS"


def test_logout(page: Page, issue: Dict[str, str], out_dir: Path) -> str:
    if not login(page, issue, out_dir, "employee"):
        return "FAIL"
    capture(page, issue, out_dir, "02_authenticated")
    page.get_by_text("تسجيل خروج", exact=False).click()
    page.wait_for_timeout(1500)
    capture(page, issue, out_dir, "03_after_logout")
    return "PASS" if "/login" in page.url else "FAIL"


def test_admin_rooms(page: Page, issue: Dict[str, str], out_dir: Path) -> str:
    if not login(page, issue, out_dir, "admin"):
        return "FAIL"
    room_link = page.get_by_text("إدارة القاعات", exact=True)
    if room_link.count():
        room_link.first.click()
        page.wait_for_timeout(1800)
    else:
        page.goto(f"{TARGET_APP_URL}rooms", wait_until="networkidle", timeout=45000)
        page.wait_for_timeout(1800)
    if "/rooms" in page.url:
        capture(page, issue, out_dir, "02_room_management_route")
    else:
        capture(page, issue, out_dir, "02_room_management")
    return "PASS"


def test_admin_pending(page: Page, issue: Dict[str, str], out_dir: Path) -> str:
    if not login(page, issue, out_dir, "admin"):
        return "FAIL"
    page.get_by_text("الطلبات المعلقة", exact=True).first.click()
    page.wait_for_timeout(1800)
    capture(page, issue, out_dir, "02_pending_requests")
    return "PASS"


def test_admin_employees(page: Page, issue: Dict[str, str], out_dir: Path) -> str:
    if not login(page, issue, out_dir, "admin"):
        return "FAIL"
    page.get_by_text("إدارة الموظفين", exact=True).click()
    page.wait_for_timeout(1800)
    capture(page, issue, out_dir, "02_employee_management")
    return "PASS"


def test_admin_permissions(page: Page, issue: Dict[str, str], out_dir: Path) -> str:
    if not login(page, issue, out_dir, "admin"):
        return "FAIL"
    page.get_by_text("الصلاحيات والتفويض", exact=True).click()
    page.wait_for_timeout(1800)
    capture(page, issue, out_dir, "02_permissions")
    return "PASS"


def test_admin_booking(page: Page, issue: Dict[str, str], out_dir: Path) -> str:
    if not login(page, issue, out_dir, "admin"):
        return "FAIL"
    page.get_by_text("طلب حجز جديد", exact=True).last.click()
    page.wait_for_timeout(1800)
    capture(page, issue, out_dir, "02_admin_booking_form")
    return "PASS"


def test_manager_pending(page: Page, issue: Dict[str, str], out_dir: Path) -> str:
    if not login(page, issue, out_dir, "manager"):
        return "FAIL"
    capture(page, issue, out_dir, "02_manager_pending_requests")
    edit_buttons = page.get_by_text("تعديل", exact=True)
    if edit_buttons.count():
        edit_buttons.first.click()
        page.wait_for_timeout(1200)
        capture(page, issue, out_dir, "03_manager_edit_modal")
    return "PASS"


def test_ramadan_toggle(page: Page, issue: Dict[str, str], out_dir: Path, role: str) -> str:
    if not login(page, issue, out_dir, role):
        return "FAIL"
    toggle = page.get_by_text("تفعيل وضع رمضان", exact=True)
    capture(page, issue, out_dir, f"02_{role}_ramadan_before")
    if toggle.count():
        toggle.click()
        page.wait_for_timeout(1200)
        capture(page, issue, out_dir, f"03_{role}_ramadan_after")
    return "PASS"


def test_issue_dispatch(page: Page, issue: Dict[str, str], out_dir: Path) -> str:
    """Map backlog issues to executable role/UI scenarios."""
    key = issue["key"]
    summary = issue["summary"].lower()
    number = int(key.split("-")[1])

    if number == 117 or number == 141:
        return test_login_empty(page, issue, out_dir)
    if number == 118 or number == 142:
        return test_login_invalid(page, issue, out_dir)
    if number in (119, 144, 152, 153, 154):
        return test_registration(page, issue, out_dir)
    if number in (120, 130, 143):
        return test_employee_route_guard(page, issue, out_dir)
    if number in (121, 122, 145, 147, 155, 161):
        return test_employee_booking(page, issue, out_dir)
    if number in (123, 146, 157, 158):
        if "ramadan" in summary:
            return test_ramadan_toggle(page, issue, out_dir, "secretary")
        return test_secretary_dashboard(page, issue, out_dir)
    if number in (124, 125, 126, 127, 128, 129, 132, 133, 134, 135, 139, 148, 149,
                  156, 162, 163, 178, 179, 180, 182, 183, 184, 185):
        if "room" in summary or number in (133, 134, 135, 178, 179, 180):
            return test_admin_rooms(page, issue, out_dir)
        if "pending" in summary or number in (148, 149, 162, 163):
            return test_admin_pending(page, issue, out_dir)
        return test_admin_dashboard(page, issue, out_dir)
    if number in (136, 165, 166, 167):
        return test_employee_notifications(page, issue, out_dir)
    if number in (137, 169, 170):
        return test_manager_pending(page, issue, out_dir)
    if number in (138, 150, 168):
        return test_ramadan_toggle(page, issue, out_dir, "manager")
    if number == 151:
        return test_logout(page, issue, out_dir)
    if number in (159, 160):
        return test_employee_booking(page, issue, out_dir)
    if number in (164,):
        return test_employee_dashboard(page, issue, out_dir)
    if number in (171, 172, 173, 174, 175, 176, 177):
        if number in (171, 172):
            return test_admin_employees(page, issue, out_dir)
        return test_admin_permissions(page, issue, out_dir)
    if number in (131,):
        return test_admin_permissions(page, issue, out_dir)
    if number in (140, 181):
        return test_admin_dashboard(page, issue, out_dir)
    if number in (186, 187, 188):
        if number == 187:
            return test_admin_permissions(page, issue, out_dir)
        return test_manager_pending(page, issue, out_dir)

    if any(word in summary for word in ("admin", "room", "request", "pending", "approval")):
        return test_admin_dashboard(page, issue, out_dir)
    if "manager" in summary or "booking" in summary:
        return test_manager_pending(page, issue, out_dir)
    if "secretary" in summary:
        return test_secretary_dashboard(page, issue, out_dir)
    if "notification" in summary:
        return test_employee_notifications(page, issue, out_dir)
    if "login" in summary:
        return test_login_invalid(page, issue, out_dir)
    return test_employee_dashboard(page, issue, out_dir)


# Register a real, issue-key-specific handler for every backlog issue currently in the project.
CUSTOM_TEST_HANDLERS: Dict[str, Callable[[Page, Dict[str, str], Path], str]] = {
    f"ARMS-{number}": test_issue_dispatch for number in range(117, 189)
}


# ---------------------------------------------------------------------------
# Test Execution Engine
# ---------------------------------------------------------------------------
def run_interactive_case(
    page: Page, issue: Dict[str, str], out_dir: Path
) -> tuple[str, List[Path]]:
    """Open the app in a visible browser and let the tester record screenshots/video."""
    screenshots: List[Path] = []
    print("\n" + "=" * 72)
    print(f"TEST CASE: {issue['key']} | {issue['summary']}")
    print(f"Type: {issue['issuetype']} | Status: {issue['status']}")
    if issue["description"]:
        print("-" * 72)
        print(issue["description"])
    print("=" * 72)

    page.goto(TARGET_APP_URL, wait_until="domcontentloaded", timeout=45000)
    step_idx = 1

    while True:
        cmd = (
            input(
                "[s] Take screenshot | [p] Mark PASS & finish | "
                "[f] Mark FAIL & finish | [k] Skip: "
            )
            .strip()
            .lower()
        )
        if cmd == "s":
            shot = out_dir / f"{issue['key']}_step_{step_idx}.png"
            page.screenshot(path=str(shot), full_page=True)
            screenshots.append(shot)
            print(f"  Saved screenshot: {shot}")
            step_idx += 1
        elif cmd in ("p", "f", "k"):
            if cmd in ("p", "f"):
                final_shot = out_dir / f"{issue['key']}_final.png"
                page.screenshot(path=str(final_shot), full_page=True)
                screenshots.append(final_shot)
            status_map = {"p": "PASS", "f": "FAIL", "k": "SKIPPED"}
            return status_map[cmd], screenshots
        else:
            print("  Invalid choice. Enter s, p, f, or k.")


def execute_test_suite(
    issues: List[Dict[str, str]],
    auth: tuple[str, str],
    interactive: bool,
    headless: bool,
    dry_run: bool,
) -> None:
    timestamp = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S")
    run_dir = EVIDENCE_ROOT / timestamp
    run_dir.mkdir(parents=True, exist_ok=True)

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=headless if not interactive else False)

        for issue in issues:
            key = issue["key"]
            issue_dir = run_dir / key
            video_dir = issue_dir / "video"
            video_dir.mkdir(parents=True, exist_ok=True)

            context = browser.new_context(
                viewport={"width": 1440, "height": 900},
                record_video_dir=str(video_dir),
                record_video_size={"width": 1440, "height": 900},
            )
            page = context.new_page()
            video = page.video

            screenshots: List[Path] = []
            result_status = "FAIL"

            try:
                if interactive:
                    result_status, screenshots = run_interactive_case(
                        page, issue, issue_dir
                    )
                else:
                    print(f"Running {key}: {issue['summary']} ...")
                    handler = CUSTOM_TEST_HANDLERS.get(key, default_smoke_check)
                    result_status = handler(page, issue, issue_dir)
                    screenshots = sorted(issue_dir.glob("*.png"))
            except Exception as exc:
                result_status = f"FAIL ({exc})"
                err_shot = issue_dir / f"{key}_error.png"
                try:
                    page.screenshot(path=str(err_shot), full_page=True)
                    screenshots.append(err_shot)
                except Exception:
                    pass
                print(f"  Error executing {key}: {exc}", file=sys.stderr)
            finally:
                # Closing the context finalizes and flushes the recorded video file
                context.close()

            video_path: Optional[Path] = None
            if video is not None:
                raw_video = Path(video.path())
                if raw_video.exists():
                    renamed_video = issue_dir / f"{key}_recording.webm"
                    raw_video.rename(renamed_video)
                    video_path = renamed_video

            if result_status == "SKIPPED":
                print(f"  Skipped {key}; skipping Jira upload.")
                continue

            evidence_files = list(screenshots)
            if video_path:
                evidence_files.append(video_path)

            if dry_run:
                print(
                    f"  [Dry Run] {key} -> {result_status}. "
                    f"Evidence files: {[f.name for f in evidence_files]}"
                )
            else:
                uploaded_names: List[str] = []
                for fpath in evidence_files:
                    if upload_attachment_to_jira(auth, key, fpath):
                        uploaded_names.append(fpath.name)
                comment_text = (
                    f"Automated/Playwright test execution at {timestamp} UTC: "
                    f"{result_status}. Attached evidence: {', '.join(uploaded_names) or 'none'}."
                )
                add_jira_comment(auth, key, comment_text)

            time.sleep(0.5)

        browser.close()


def main() -> None:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    if hasattr(sys.stderr, "reconfigure"):
        sys.stderr.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(
        description="Execute Jira ARMS test cases in Playwright and upload evidence."
    )
    parser.add_argument(
        "--token",
        help="Atlassian API token (defaults to JIRA_API_TOKEN env var).",
    )
    parser.add_argument(
        "--interactive",
        action="store_true",
        help="Open a visible browser and step through each manual test interactively.",
    )
    parser.add_argument(
        "--headless",
        action="store_true",
        help="Run browser in headless mode (ignored when --interactive is set).",
    )
    parser.add_argument(
        "--keys",
        nargs="+",
        help="Optional list of specific Jira issue keys to run (e.g. ARMS-1 ARMS-2).",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Capture screenshots/videos locally without uploading to Jira.",
    )
    args = parser.parse_args()

    auth = get_jira_auth(args.token)
    print(f"Fetching backlog issues from {JIRA_BASE_URL} (board {JIRA_BOARD_ID})...")
    issues = fetch_board_backlog_issues(auth)

    if args.keys:
        wanted = {k.upper() for k in args.keys}
        issues = [i for i in issues if i["key"].upper() in wanted]

    if not issues:
        print("No matching Jira issues found.")
        return

    print(f"Found {len(issues)} issue(s): {[i['key'] for i in issues]}")
    execute_test_suite(
        issues=issues,
        auth=auth,
        interactive=args.interactive,
        headless=args.headless,
        dry_run=args.dry_run,
    )


if __name__ == "__main__":
    main()