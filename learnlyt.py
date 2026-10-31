"""
================================================================================
LearnLyt – Knowledge Retention Tool
================================================================================
A beginner-friendly, menu-driven console application designed to help learners
record, organize, review, and retain knowledge effectively using Python fundamentals.

Architecture Flow:
  User -> Menu Controller -> Core Operations -> Storage Layer & Output Display
================================================================================
"""

import os
import sys
import json
import time
from datetime import datetime, timedelta

# ==============================================================================
# TERMINAL COMPATIBILITY & CONFIGURATION
# ==============================================================================
DATA_FILE = "learnlyt_data.json"
REPORT_FILE = "learnlyt_report.txt"
DATE_FORMAT = "%Y-%m-%d %H:%M"

# Ensure UTF-8 output encoding on Windows consoles
if hasattr(sys.stdout, "reconfigure"):
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass

if hasattr(sys.stderr, "reconfigure"):
    try:
        sys.stderr.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass

# Enable ANSI color sequences on Windows 10/11
if os.name == "nt":
    os.system("")

# ==============================================================================
# ANSI STYLING & INTERACTIVE VISUAL HELPERS
# ==============================================================================
class Style:
    """ANSI color codes for vibrant terminal presentation."""
    RESET = "\033[0m"
    BOLD = "\033[1m"
    DIM = "\033[2m"
    UNDERLINE = "\033[4m"

    # Foreground Colors
    CYAN = "\033[96m"
    BLUE = "\033[94m"
    GREEN = "\033[92m"
    YELLOW = "\033[93m"
    RED = "\033[91m"
    MAGENTA = "\033[95m"
    WHITE = "\033[97m"
    GRAY = "\033[90m"


def fast_type(text, delay=0.004, end="\n"):
    """
    Simulates a snappy, smooth typing animation.
    Fast enough to never slow the user down, but creates an interactive feel.
    """
    for char in text:
        sys.stdout.write(char)
        sys.stdout.flush()
        time.sleep(delay)
    sys.stdout.write(end)
    sys.stdout.flush()


def animated_spinner(message="Processing...", duration=0.25):
    """
    Displays a micro-animation spinner during file I/O or calculations.
    Uses universally compatible characters to prevent encoding crashes.
    """
    frames = ["|", "/", "-", "\\"]
    end_time = time.time() + duration
    idx = 0
    while time.time() < end_time:
        frame = frames[idx % len(frames)]
        sys.stdout.write(f"\r{Style.CYAN}[{frame}]{Style.RESET} {Style.BOLD}{message}{Style.RESET}")
        sys.stdout.flush()
        time.sleep(0.06)
        idx += 1
    # Clear spinner line
    sys.stdout.write("\r" + " " * (len(message) + 10) + "\r")
    sys.stdout.flush()


def render_progress_bar(percentage, width=20):
    """Generates an ASCII-safe text progress bar: [========..] 80.0%."""
    percentage = max(0.0, min(100.0, percentage))
    filled_len = int(round(width * percentage / 100))
    bar = "=" * filled_len + "." * (width - filled_len)
    return f"[{bar}] {percentage:.1f}%"


def clear_screen():
    """Clears the terminal screen for a clean, app-like navigation experience."""
    os.system("cls" if os.name == "nt" else "clear")


def pause():
    """Pauses execution cleanly until the user presses Enter."""
    print(f"\n{Style.GRAY}Press Enter to return to menu...{Style.RESET}", end="")
    try:
        input()
    except (KeyboardInterrupt, EOFError):
        pass


def badge_difficulty(difficulty):
    """Returns a styled difficulty badge."""
    diff = str(difficulty).capitalize()
    if diff == "Easy":
        return f"{Style.GREEN}[Easy]{Style.RESET}"
    elif diff == "Medium":
        return f"{Style.YELLOW}[Medium]{Style.RESET}"
    elif diff == "Hard":
        return f"{Style.RED}[Hard]{Style.RESET}"
    return f"{Style.GRAY}[{diff}]{Style.RESET}"


def badge_status(status):
    """Returns a styled learning status badge."""
    st = str(status).capitalize()
    if st == "Mastered":
        return f"{Style.GREEN}[* Mastered]{Style.RESET}"
    elif st == "Learning":
        return f"{Style.CYAN}[> Learning]{Style.RESET}"
    elif st == "New":
        return f"{Style.MAGENTA}[+ New]{Style.RESET}"
    return f"{Style.GRAY}[{st}]{Style.RESET}"


# ==============================================================================
# STORAGE LAYER (Separated for future switch to SQLite or TXT)
# ==============================================================================
def load_data(filepath=DATA_FILE):
    """
    Loads learning items from a JSON file.
    Creates an empty file automatically if it doesn't already exist.
    Handles corrupted JSON safely without crashing.
    """
    if not os.path.exists(filepath):
        try:
            with open(filepath, "w", encoding="utf-8") as f:
                json.dump([], f, indent=4)
            return []
        except IOError as e:
            print(f"{Style.RED}Storage Error: Unable to create {filepath}: {e}{Style.RESET}")
            return []

    try:
        with open(filepath, "r", encoding="utf-8") as f:
            data = json.load(f)
            if isinstance(data, list):
                return data
            return []
    except json.JSONDecodeError:
        print(f"{Style.RED}Warning: {filepath} was invalid JSON. Initialized empty library.{Style.RESET}")
        return []
    except Exception as e:
        print(f"{Style.RED}Error loading storage: {e}{Style.RESET}")
        return []


def save_data(items, filepath=DATA_FILE, show_animation=True):
    """
    Saves the list of learning items into the JSON file.
    Optionally displays an animated spinner to simulate interactive writing.
    """
    if show_animation:
        animated_spinner("Saving knowledge base...", duration=0.20)
    try:
        with open(filepath, "w", encoding="utf-8") as f:
            json.dump(items, f, indent=4, ensure_ascii=False)
        return True
    except IOError as e:
        print(f"{Style.RED}Storage Error: Could not save data: {e}{Style.RESET}")
        return False


# ==============================================================================
# CORE OPERATIONS LAYER (Pure Business Logic)
# ==============================================================================
def get_next_id(items):
    """Calculates the next unique integer ID."""
    if not items:
        return 1
    existing_ids = [item.get("id", 0) for item in items if isinstance(item.get("id"), int)]
    return max(existing_ids, default=0) + 1


def create_item(items, title, content, category, difficulty):
    """
    Creates a new learning item record, assigns an ID and timestamps,
    appends it to the collection, and persists the database.
    """
    now_str = datetime.now().strftime(DATE_FORMAT)
    new_item = {
        "id": get_next_id(items),
        "title": title.strip(),
        "content": content.strip(),
        "category": category.strip().title(),
        "difficulty": difficulty.strip().capitalize(),
        "date_added": now_str,
        "last_reviewed": "Never",
        "review_count": 0,
        "status": "New"
    }
    items.append(new_item)
    save_data(items)
    return new_item


def find_item_by_id(items, item_id):
    """Finds and returns a specific item dictionary by its integer ID."""
    for item in items:
        if item.get("id") == item_id:
            return item
    return None


def update_item_details(items, item_id, title=None, content=None, category=None, difficulty=None, status=None):
    """
    Modifies specific properties of an existing item.
    Only non-empty/non-None arguments replace current values.
    """
    item = find_item_by_id(items, item_id)
    if not item:
        return None

    if title is not None and title.strip():
        item["title"] = title.strip()
    if content is not None and content.strip():
        item["content"] = content.strip()
    if category is not None and category.strip():
        item["category"] = category.strip().title()
    if difficulty is not None and difficulty.strip():
        item["difficulty"] = difficulty.strip().capitalize()
    if status is not None and status.strip():
        item["status"] = status.strip().capitalize()

    save_data(items)
    return item


def delete_item_by_id(items, item_id):
    """Removes an item matching item_id and updates persistent storage."""
    item = find_item_by_id(items, item_id)
    if item:
        items.remove(item)
        save_data(items)
        return True
    return False


def record_review(items, item_id, new_status=None):
    """
    Logs a study session:
      - Increments review count
      - Updates last_reviewed timestamp
      - Advances status (New -> Learning -> Mastered) or applies user selection
    """
    item = find_item_by_id(items, item_id)
    if not item:
        return None

    now_str = datetime.now().strftime(DATE_FORMAT)
    item["last_reviewed"] = now_str
    item["review_count"] = item.get("review_count", 0) + 1

    if new_status:
        item["status"] = new_status
    else:
        # Automatic progression rule
        if item["status"] == "New":
            item["status"] = "Learning"
        elif item["status"] == "Learning" and item["review_count"] >= 4:
            item["status"] = "Mastered"

    save_data(items)
    return item


def search_items(items, query):
    """Searches case-insensitively in title, content notes, and category."""
    q = query.strip().lower()
    if not q:
        return []
    return [
        it for it in items
        if q in it.get("title", "").lower()
        or q in it.get("content", "").lower()
        or q in it.get("category", "").lower()
    ]


def filter_items(items, category=None, difficulty=None, status=None):
    """Filters items by category, difficulty, or status."""
    filtered = items
    if category and category.lower() != "all":
        filtered = [it for it in filtered if it.get("category", "").lower() == category.lower()]
    if difficulty and difficulty.lower() != "all":
        filtered = [it for it in filtered if it.get("difficulty", "").lower() == difficulty.lower()]
    if status and status.lower() != "all":
        filtered = [it for it in filtered if it.get("status", "").lower() == status.lower()]
    return filtered


def get_items_due_for_revision(items, threshold_days=3):
    """
    Returns items requiring review based on spaced repetition:
      1. Items never reviewed yet.
      2. Items reviewed threshold_days or more ago.
      3. Items in active 'Learning' status that were not reviewed today.
    """
    now = datetime.now()
    due_items = []

    for item in items:
        last_rev = item.get("last_reviewed")
        if not last_rev or last_rev == "Never":
            copy_item = dict(item)
            copy_item["due_reason"] = "Never reviewed (Urgent Practice)"
            due_items.append(copy_item)
            continue

        try:
            last_date = datetime.strptime(last_rev, DATE_FORMAT)
            days_since = (now - last_date).days
            if days_since >= threshold_days:
                copy_item = dict(item)
                copy_item["due_reason"] = f"Reviewed {days_since} day(s) ago (Spaced Review Due)"
                due_items.append(copy_item)
            elif item.get("status") in ["New", "Learning"] and days_since >= 1:
                copy_item = dict(item)
                copy_item["due_reason"] = "Active concept daily retention"
                due_items.append(copy_item)
        except ValueError:
            copy_item = dict(item)
            copy_item["due_reason"] = "Scheduled revision"
            due_items.append(copy_item)

    return due_items


def compute_statistics(items):
    """Calculates comprehensive summary statistics across all knowledge entities."""
    total = len(items)
    if total == 0:
        return {
            "total": 0,
            "status_counts": {"New": 0, "Learning": 0, "Mastered": 0},
            "difficulty_counts": {"Easy": 0, "Medium": 0, "Hard": 0},
            "category_counts": {},
            "total_reviews": 0,
            "due_count": 0,
            "mastery_rate": 0.0,
            "recently_added": []
        }

    status_counts = {"New": 0, "Learning": 0, "Mastered": 0}
    difficulty_counts = {"Easy": 0, "Medium": 0, "Hard": 0}
    category_counts = {}
    total_reviews = 0

    for item in items:
        st = item.get("status", "New").capitalize()
        status_counts[st] = status_counts.get(st, 0) + 1

        diff = item.get("difficulty", "Medium").capitalize()
        difficulty_counts[diff] = difficulty_counts.get(diff, 0) + 1

        cat = item.get("category", "General").capitalize()
        category_counts[cat] = category_counts.get(cat, 0) + 1

        total_reviews += item.get("review_count", 0)

    mastery_rate = (status_counts.get("Mastered", 0) / total) * 100
    due_items = get_items_due_for_revision(items)
    sorted_recent = sorted(items, key=lambda x: x.get("date_added", ""), reverse=True)

    return {
        "total": total,
        "status_counts": status_counts,
        "difficulty_counts": difficulty_counts,
        "category_counts": category_counts,
        "total_reviews": total_reviews,
        "due_count": len(due_items),
        "mastery_rate": mastery_rate,
        "recently_added": sorted_recent[:5]
    }


def export_report_to_text(items, output_filepath=REPORT_FILE):
    """Generates an aligned audit report and saves it to a plain text file."""
    stats = compute_statistics(items)
    now_str = datetime.now().strftime(DATE_FORMAT)

    lines = [
        "=======================================================================",
        "                 LEARNLYT KNOWLEDGE RETENTION AUDIT REPORT            ",
        "=======================================================================",
        f"Generated On   : {now_str}",
        f"Storage Target : {DATA_FILE}",
        f"Total Entities : {stats['total']}",
        f"Total Reviews  : {stats['total_reviews']}",
        f"Mastery Rate   : {stats['mastery_rate']:.1f}%",
        f"Items Due Soon : {stats['due_count']}",
        "-----------------------------------------------------------------------",
        "STATUS BREAKDOWN:",
    ]
    for st, count in stats["status_counts"].items():
        pct = (count / stats["total"] * 100) if stats["total"] > 0 else 0
        lines.append(f"  * {st:<10}: {count:>3} items ({pct:.1f}%)")

    lines.append("-----------------------------------------------------------------------")
    lines.append("DIFFICULTY BREAKDOWN:")
    for diff, count in stats["difficulty_counts"].items():
        lines.append(f"  * {diff:<10}: {count:>3} items")

    lines.append("-----------------------------------------------------------------------")
    lines.append("CATEGORIES & COUNTS:")
    for cat, count in sorted(stats["category_counts"].items()):
        lines.append(f"  * {cat:<18}: {count:>3} items")

    lines.append("-----------------------------------------------------------------------")
    lines.append("RECENTLY ADDED CONCEPTS:")
    for item in stats["recently_added"]:
        lines.append(f"  [{item.get('id'):02d}] {item.get('title')} ({item.get('category')}) - Added {item.get('date_added')}")

    lines.append("=======================================================================")
    lines.append("End of LearnLyt Report - Spaced repetition produces mastery!")
    lines.append("=======================================================================\n")

    report_content = "\n".join(lines)
    try:
        with open(output_filepath, "w", encoding="utf-8") as f:
            f.write(report_content)
        return output_filepath, True
    except IOError as e:
        return str(e), False


# ==============================================================================
# OUTPUT & PRESENTATION LAYER (Clean, Aligned, Card & Table Display)
# ==============================================================================
def print_header(title, subtitle=None):
    """Renders a visually striking section header."""
    print(f"\n{Style.CYAN}{'=' * 72}{Style.RESET}")
    print(f"{Style.BOLD}{Style.WHITE}  {title.upper()}{Style.RESET}")
    if subtitle:
        print(f"{Style.GRAY}  {subtitle}{Style.RESET}")
    print(f"{Style.CYAN}{'=' * 72}{Style.RESET}\n")


def display_item_card(item, show_details=True):
    """
    Renders an individual learning item as a crisp, well-structured visual card.
    Uses universal ASCII box framing for 100% terminal compatibility.
    """
    item_id = item.get("id", 0)
    title = item.get("title", "Untitled")
    category = item.get("category", "General")
    difficulty = badge_difficulty(item.get("difficulty", "Medium"))
    status = badge_status(item.get("status", "New"))
    added = item.get("date_added", "N/A")
    reviewed = item.get("last_reviewed", "Never")
    count = item.get("review_count", 0)
    content = item.get("content", "").strip()

    width = 72
    print(f"{Style.CYAN}+-- [ID: {item_id:02d}] {'-' * (width - 15)}+{Style.RESET}")
    print(f"{Style.CYAN}|{Style.RESET} {Style.BOLD}{Style.WHITE}{title:<68}{Style.RESET} {Style.CYAN}|{Style.RESET}")
    print(f"{Style.CYAN}|{Style.RESET} {Style.GRAY}Category:{Style.RESET} {category:<14} {Style.GRAY}Diff:{Style.RESET} {difficulty:<22} {Style.GRAY}Status:{Style.RESET} {status:<20} {Style.CYAN}|{Style.RESET}")
    print(f"{Style.CYAN}|{Style.RESET} {Style.GRAY}Added:{Style.RESET} {added:<17} {Style.GRAY}Reviewed:{Style.RESET} {reviewed:<16} {Style.GRAY}Count:{Style.RESET} {count:<6} {Style.CYAN}|{Style.RESET}")

    if show_details and content:
        print(f"{Style.CYAN}+{'-' * (width - 2)}+{Style.RESET}")
        words = content.split()
        current_line = []
        current_len = 0
        for word in words:
            if current_len + len(word) + 1 > 66:
                line_str = " ".join(current_line)
                print(f"{Style.CYAN}|{Style.RESET}   {Style.YELLOW}{line_str:<66}{Style.RESET} {Style.CYAN}|{Style.RESET}")
                current_line = [word]
                current_len = len(word)
            else:
                current_line.append(word)
                current_len += len(word) + 1
        if current_line:
            line_str = " ".join(current_line)
            print(f"{Style.CYAN}|{Style.RESET}   {Style.YELLOW}{line_str:<66}{Style.RESET} {Style.CYAN}|{Style.RESET}")

    print(f"{Style.CYAN}+{'-' * (width - 2)}+{Style.RESET}")


def display_items_table(items, title="LEARNING ITEMS"):
    """Displays a compact, aligned tabular index of items."""
    if not items:
        print(f"{Style.YELLOW}No learning items found matching criteria.{Style.RESET}")
        return

    print_header(f"{title} ({len(items)} found)")
    print(f"{Style.BOLD}{'ID':<4} {'Title':<28} {'Category':<14} {'Difficulty':<10} {'Status':<12} {'Reviews':<7}{Style.RESET}")
    print(f"{Style.GRAY}{'-' * 78}{Style.RESET}")

    for it in items:
        item_id = f"{it.get('id', 0):02d}"
        raw_title = it.get('title', '')
        title_str = (raw_title[:25] + "...") if len(raw_title) > 28 else raw_title
        cat = it.get('category', 'General')[:13]
        diff = it.get('difficulty', 'Medium')[:9]
        stat = it.get('status', 'New')[:11]
        revs = str(it.get('review_count', 0))

        if stat == "Mastered":
            color = Style.GREEN
        elif stat == "Learning":
            color = Style.CYAN
        else:
            color = Style.MAGENTA

        print(f"{color}{item_id:<4}{Style.RESET} {title_str:<28} {cat:<14} {diff:<10} {color}{stat:<12}{Style.RESET} {revs:<7}")
    print(f"{Style.GRAY}{'-' * 78}{Style.RESET}")


def display_summary_dashboard(stats):
    """Renders the visual progress report and analytics dashboard."""
    print_header("KNOWLEDGE RETENTION ANALYTICS DASHBOARD", "Holistic study metrics & status")

    total = stats["total"]
    mastery_pct = stats["mastery_rate"]
    prog_bar = render_progress_bar(mastery_pct, width=22)

    print(f"  {Style.BOLD}Mastery Health Score:{Style.RESET}   {Style.GREEN}{prog_bar}{Style.RESET}")
    print(f"  {Style.BOLD}Total Concepts Stored:{Style.RESET}  {Style.CYAN}{total}{Style.RESET}")
    print(f"  {Style.BOLD}Cumulative Reviews:{Style.RESET}     {Style.MAGENTA}{stats['total_reviews']}{Style.RESET}")
    print(f"  {Style.BOLD}Items Due for Revision:{Style.RESET} {Style.RED if stats['due_count'] > 0 else Style.GREEN}{stats['due_count']}{Style.RESET}")

    # Status distribution
    print(f"\n  {Style.BOLD}Status Breakdown:{Style.RESET}")
    for st in ["New", "Learning", "Mastered"]:
        count = stats["status_counts"].get(st, 0)
        pct = (count / total * 100) if total > 0 else 0
        bar = render_progress_bar(pct, width=14)
        badge = badge_status(st)
        print(f"    {badge:<24} : {count:>3} items {Style.GRAY}{bar}{Style.RESET}")

    # Difficulty distribution
    print(f"\n  {Style.BOLD}Difficulty Distribution:{Style.RESET}")
    for diff in ["Easy", "Medium", "Hard"]:
        count = stats["difficulty_counts"].get(diff, 0)
        badge = badge_difficulty(diff)
        print(f"    {badge:<24} : {count:>3} items")

    # Categories
    print(f"\n  {Style.BOLD}Top Categories:{Style.RESET}")
    if stats["category_counts"]:
        for cat, count in sorted(stats["category_counts"].items(), key=lambda x: x[1], reverse=True)[:6]:
            print(f"    {Style.WHITE}* {cat:<16}{Style.RESET} : {count:>3} items")
    else:
        print(f"    {Style.GRAY}No categories yet.{Style.RESET}")

    # Recently Added
    if stats["recently_added"]:
        print(f"\n  {Style.BOLD}Recently Added Concepts:{Style.RESET}")
        for item in stats["recently_added"][:3]:
            print(f"    {Style.CYAN}#{item.get('id'):02d}{Style.RESET} {Style.BOLD}{item.get('title')}{Style.RESET} [{item.get('category')}] - {Style.GRAY}{item.get('date_added')}{Style.RESET}")


# ==============================================================================
# INPUT VALIDATION HELPERS (Defensive Programming)
# ==============================================================================
def prompt_non_empty(prompt_text, default=None):
    """Prompts the user for a non-empty string with optional default."""
    while True:
        try:
            if default is not None:
                display_prompt = f"{prompt_text} [{Style.GRAY}{default}{Style.RESET}]: "
            else:
                display_prompt = f"{prompt_text}: "

            user_val = input(display_prompt).strip()
            if not user_val and default is not None:
                return default
            if user_val:
                return user_val
            print(f"{Style.RED}Input cannot be empty. Please enter a value.{Style.RESET}")
        except (KeyboardInterrupt, EOFError):
            print(f"\n{Style.YELLOW}Input cancelled.{Style.RESET}")
            return None


def prompt_choice(prompt_text, options, default=None):
    """Forces user to select from a valid list of options with case insensitivity."""
    options_lower = [opt.lower() for opt in options]
    opts_str = "/".join(options)
    while True:
        try:
            if default:
                display_prompt = f"{prompt_text} ({opts_str}) [{Style.GRAY}{default}{Style.RESET}]: "
            else:
                display_prompt = f"{prompt_text} ({opts_str}): "

            val = input(display_prompt).strip()
            if not val and default:
                return default
            if val.lower() in options_lower:
                match_index = options_lower.index(val.lower())
                return options[match_index]
            print(f"{Style.RED}Invalid option. Please choose one of: {opts_str}{Style.RESET}")
        except (KeyboardInterrupt, EOFError):
            print(f"\n{Style.YELLOW}Input cancelled.{Style.RESET}")
            return None


def prompt_int(prompt_text, min_val=None, max_val=None):
    """Safely parses an integer input with range bounds."""
    while True:
        try:
            val_str = input(f"{prompt_text}: ").strip()
            val = int(val_str)
            if min_val is not None and val < min_val:
                print(f"{Style.RED}Value must be at least {min_val}.{Style.RESET}")
                continue
            if max_val is not None and val > max_val:
                print(f"{Style.RED}Value cannot exceed {max_val}.{Style.RESET}")
                continue
            return val
        except ValueError:
            print(f"{Style.RED}Invalid number. Please enter digits only.{Style.RESET}")
        except (KeyboardInterrupt, EOFError):
            print(f"\n{Style.YELLOW}Input cancelled.{Style.RESET}")
            return None


# ==============================================================================
# MENU ACTION CONTROLLERS
# ==============================================================================
def action_add_item(items):
    """Handles adding a new learning entity."""
    print_header("ADD NEW LEARNING ITEM", "Store a definition, formula, rule, or concept")

    title = prompt_non_empty("Enter Title / Concept Name")
    if not title:
        return

    content = prompt_non_empty("Enter Notes / Definition / Formula")
    if not content:
        return

    category = prompt_non_empty("Enter Category (e.g., Python, Maths, Science, History)", default="General")
    if not category:
        return

    difficulty = prompt_choice("Select Difficulty", ["Easy", "Medium", "Hard"], default="Medium")
    if not difficulty:
        return

    new_item = create_item(items, title, content, category, difficulty)
    print(f"\n{Style.GREEN}* Concept successfully recorded and saved!{Style.RESET}")
    display_item_card(new_item)
    pause()


def action_view_all_items(items):
    """Shows all items with option to inspect detailed cards."""
    if not items:
        print_header("VIEW ALL ITEMS")
        print(f"{Style.YELLOW}Your knowledge base is empty! Start by choosing Option 1.{Style.RESET}")
        pause()
        return

    display_items_table(items, title="ALL LEARNING CONCEPTS")
    print(f"\n{Style.CYAN}Options:{Style.RESET} [V] View Detailed Card | [ENTER] Return to Menu")
    choice = input("Your choice: ").strip().lower()

    if choice == "v":
        target_id = prompt_int("Enter Item ID to inspect")
        if target_id is not None:
            item = find_item_by_id(items, target_id)
            if item:
                print()
                display_item_card(item)
            else:
                print(f"{Style.RED}Item #{target_id} not found.{Style.RESET}")
            pause()


def action_search_items(items):
    """Searches knowledge base across title, notes, and category."""
    print_header("SEARCH KNOWLEDGE BASE", "Search keywords across titles, notes, and categories")

    query = prompt_non_empty("Enter search keyword or topic")
    if not query:
        return

    animated_spinner(f"Searching for '{query}'...", duration=0.2)
    matches = search_items(items, query)

    if not matches:
        print(f"\n{Style.YELLOW}No concepts matched '{query}'. Try another search query.{Style.RESET}")
    else:
        print(f"\n{Style.GREEN}Found {len(matches)} matching concept(s):{Style.RESET}\n")
        for item in matches:
            display_item_card(item)

    pause()


def action_filter_items(items):
    """Filters records by Category, Difficulty, or Status."""
    print_header("FILTER LEARNING ITEMS", "Narrow down items by criteria")

    categories = sorted(list(set(it.get("category", "General") for it in items)))
    cat_options = ["All"] + categories

    print(f"{Style.BOLD}Existing Categories:{Style.RESET} " + ", ".join(cat_options))
    selected_cat = prompt_choice("Choose Category", cat_options, default="All")
    if not selected_cat:
        return

    selected_diff = prompt_choice("Filter Difficulty", ["All", "Easy", "Medium", "Hard"], default="All")
    if not selected_diff:
        return

    selected_status = prompt_choice("Filter Status", ["All", "New", "Learning", "Mastered"], default="All")
    if not selected_status:
        return

    results = filter_items(items, category=selected_cat, difficulty=selected_diff, status=selected_status)

    print()
    display_items_table(results, title=f"FILTER RESULTS ({selected_cat} | {selected_diff} | {selected_status})")
    pause()


def action_update_item(items):
    """Updates notes, category, difficulty, or status for an existing item."""
    print_header("UPDATE LEARNING ITEM", "Modify an existing item's contents or metadata")

    target_id = prompt_int("Enter Item ID to update")
    if target_id is None:
        return

    item = find_item_by_id(items, target_id)
    if not item:
        print(f"{Style.RED}Error: Item #{target_id} does not exist.{Style.RESET}")
        pause()
        return

    print(f"\n{Style.YELLOW}Current values for Item #{target_id}:{Style.RESET}")
    display_item_card(item)

    print(f"\n{Style.GRAY}(Press Enter without typing to keep the current value){Style.RESET}\n")

    new_title = input(f"New Title [{item.get('title')}]: ").strip()
    new_content = input(f"New Notes [{item.get('content')}]: ").strip()
    new_cat = input(f"New Category [{item.get('category')}]: ").strip()

    diff_input = input(f"New Difficulty (Easy/Medium/Hard) [{item.get('difficulty')}]: ").strip()
    new_diff = diff_input if diff_input.capitalize() in ["Easy", "Medium", "Hard"] else None

    stat_input = input(f"New Status (New/Learning/Mastered) [{item.get('status')}]: ").strip()
    new_stat = stat_input if stat_input.capitalize() in ["New", "Learning", "Mastered"] else None

    updated = update_item_details(
        items,
        target_id,
        title=new_title or None,
        content=new_content or None,
        category=new_cat or None,
        difficulty=new_diff,
        status=new_stat
    )

    if updated:
        print(f"\n{Style.GREEN}* Item #{target_id} successfully updated and saved!{Style.RESET}")
        display_item_card(updated)
    else:
        print(f"{Style.RED}Update failed.{Style.RESET}")

    pause()


def action_delete_item(items):
    """Removes an item after safety confirmation."""
    print_header("DELETE LEARNING ITEM", "Permanently delete an item")

    target_id = prompt_int("Enter Item ID to delete")
    if target_id is None:
        return

    item = find_item_by_id(items, target_id)
    if not item:
        print(f"{Style.RED}Error: Item #{target_id} was not found.{Style.RESET}")
        pause()
        return

    display_item_card(item, show_details=False)

    confirm = prompt_choice(f"{Style.RED}Permanently delete this concept?{Style.RESET}", ["Yes", "No"], default="No")
    if confirm == "Yes":
        success = delete_item_by_id(items, target_id)
        if success:
            print(f"\n{Style.GREEN}* Item #{target_id} permanently removed.{Style.RESET}")
        else:
            print(f"{Style.RED}Deletion could not be completed.{Style.RESET}")
    else:
        print(f"{Style.YELLOW}Deletion cancelled.{Style.RESET}")

    pause()


def action_mark_reviewed(items):
    """Marks an item as reviewed, updates timestamp, and increments review count."""
    print_header("MARK ITEM AS REVIEWED", "Reinforce memory and track retention")

    target_id = prompt_int("Enter Item ID you just reviewed")
    if target_id is None:
        return

    item = find_item_by_id(items, target_id)
    if not item:
        print(f"{Style.RED}Item #{target_id} was not found.{Style.RESET}")
        pause()
        return

    print(f"\nReviewing: {Style.BOLD}{item.get('title')}{Style.RESET}")
    print(f"Current reviews: {item.get('review_count')} | Last reviewed: {item.get('last_reviewed')}")

    elevate = prompt_choice("Update status?", ["Keep Current", "Learning", "Mastered"], default="Keep Current")
    status_override = None if elevate == "Keep Current" else elevate

    updated_item = record_review(items, target_id, new_status=status_override)
    if updated_item:
        print(f"\n{Style.GREEN}* Review session recorded successfully!{Style.RESET}")
        print(f"Total reviews: {Style.BOLD}{updated_item.get('review_count')}{Style.RESET} | Status: {badge_status(updated_item.get('status'))}")
    pause()


def action_show_due_revisions(items):
    """Lists items due for revision under spaced repetition rules."""
    print_header("ITEMS DUE FOR REVISION", "Spaced practice suggestions to beat the forgetting curve")

    due_items = get_items_due_for_revision(items, threshold_days=3)

    if not due_items:
        print(f"{Style.GREEN}* Excellent work! You have no concepts overdue for revision.{Style.RESET}")
        print(f"{Style.GRAY}Keep adding new knowledge or review existing items whenever you wish.{Style.RESET}")
        pause()
        return

    print(f"{Style.YELLOW}Found {len(due_items)} concept(s) recommended for review today:{Style.RESET}\n")
    for it in due_items:
        reason = it.get("due_reason", "Needs revision")
        print(f"{Style.RED}> Priority: {reason}{Style.RESET}")
        display_item_card(it)
        print()

    print(f"{Style.CYAN}Tip: Use Option 7 in the main menu to log when you complete a review.{Style.RESET}")
    pause()


def action_show_summary_report(items):
    """Displays the comprehensive statistics dashboard."""
    stats = compute_statistics(items)
    display_summary_dashboard(stats)
    pause()


def action_export_report(items):
    """Exports an audit text report to disk."""
    print_header("EXPORT SUMMARY REPORT TO FILE", f"Destination: {REPORT_FILE}")

    filepath, ok = export_report_to_text(items, REPORT_FILE)
    if ok:
        print(f"{Style.GREEN}* Retention report exported successfully!{Style.RESET}")
        print(f"{Style.BOLD}File path:{Style.RESET} {os.path.abspath(filepath)}")
        animated_spinner("Writing report to disk...", duration=0.25)
        print(f"{Style.GRAY}You can inspect, share, or print this text file anytime.{Style.RESET}")
    else:
        print(f"{Style.RED}Failed to export report: {filepath}{Style.RESET}")

    pause()


# ==============================================================================
# MENU CONTROLLER & APPLICATION ENTRY POINT
# ==============================================================================
def display_banner():
    """Prints the animated, colorful ASCII banner."""
    banner = f"""{Style.CYAN}
  ==================================================================
   _                                _             _   
  | |    ___  __ _ _ __ _ __  _    | |   _   _  _| |_ 
  | |   / _ \\/ _` | '__| '_ \\| |   | |  | | | | | __|
  | |__|  __/ (_| | |  | | | | |___| |__| |_| | | |_ 
  |_____\\___|\\__,_|_|  |_| |_|_____|_____\\__, |  \\__|
                                         |___/        
  =================================================================={Style.RESET}"""
    print(banner)
    fast_type(f"   {Style.BOLD}{Style.WHITE}LearnLyt — Knowledge Retention & Smart Review System{Style.RESET}", delay=0.003)
    fast_type(f"   {Style.GRAY}Master what you learn * Spaced repetition * Zero data loss{Style.RESET}\\n", delay=0.002)


def main_menu():
    """
    Main controller loop that presents the menu, reads choices, and routes
    to the respective core operations.
    """
    items = load_data()

    while True:
        clear_screen()
        display_banner()

        # Quick stats line
        total_items = len(items)
        due_count = len(get_items_due_for_revision(items))
        due_alert = f"{Style.RED}({due_count} DUE){Style.RESET}" if due_count > 0 else f"{Style.GREEN}(All caught up!){Style.RESET}"

        print(f"{Style.BOLD}  DATABASE STATUS:{Style.RESET} {Style.CYAN}{total_items} concepts stored{Style.RESET} | Revision: {due_alert}")
        print(f"{Style.GRAY}  {'-' * 66}{Style.RESET}")

        print(f"  {Style.CYAN}[1]{Style.RESET}  {Style.BOLD}Add a new learning item{Style.RESET}")
        print(f"  {Style.CYAN}[2]{Style.RESET}  View all items (Table & Detailed Card)")
        print(f"  {Style.CYAN}[3]{Style.RESET}  Search items by keyword")
        print(f"  {Style.CYAN}[4]{Style.RESET}  Filter items by Category / Difficulty / Status")
        print(f"  {Style.CYAN}[5]{Style.RESET}  Update an item's notes or properties")
        print(f"  {Style.CYAN}[6]{Style.RESET}  Delete an item")
        print(f"  {Style.CYAN}[7]{Style.RESET}  {Style.GREEN}Mark an item as reviewed{Style.RESET} (Log study session)")
        print(f"  {Style.CYAN}[8]{Style.RESET}  {Style.YELLOW}Show items due for revision{Style.RESET} (Spaced Practice)")
        print(f"  {Style.CYAN}[9]{Style.RESET}  Show summary analytics dashboard")
        print(f"  {Style.CYAN}[10]{Style.RESET} Export summary report to a text file")
        print(f"  {Style.RED}[0]{Style.RESET}  Exit LearnLyt")
        print(f"{Style.GRAY}  {'-' * 66}{Style.RESET}")

        try:
            choice = input(f"{Style.BOLD}Enter your choice [0-10]: {Style.RESET}").strip()
        except (KeyboardInterrupt, EOFError):
            choice = "0"

        if choice == "1":
            action_add_item(items)
        elif choice == "2":
            action_view_all_items(items)
        elif choice == "3":
            action_search_items(items)
        elif choice == "4":
            action_filter_items(items)
        elif choice == "5":
            action_update_item(items)
        elif choice == "6":
            action_delete_item(items)
        elif choice == "7":
            action_mark_reviewed(items)
        elif choice == "8":
            action_show_due_revisions(items)
        elif choice == "9":
            action_show_summary_report(items)
        elif choice == "10":
            action_export_report(items)
        elif choice in ["0", "exit", "q", "quit"]:
            clear_screen()
            print(f"\n{Style.CYAN}{'=' * 64}{Style.RESET}")
            print(f" {Style.BOLD}{Style.GREEN}Thank you for learning with LearnLyt!{Style.RESET}")
            print(f" {Style.WHITE}All knowledge has been safely preserved in '{DATA_FILE}'.{Style.RESET}")
            print(f" {Style.YELLOW}Remember: Repetition is the foundation of mastery!{Style.RESET}")
            print(f"{Style.CYAN}{'=' * 64}{Style.RESET}\n")
            break
        else:
            print(f"{Style.RED}Invalid option '{choice}'. Please enter a number between 0 and 10.{Style.RESET}")
            time.sleep(1.0)


# ==============================================================================
# SCRIPT EXECUTION
# ==============================================================================
if __name__ == "__main__":
    try:
        main_menu()
    except Exception as e:
        print(f"\n{Style.RED}An unexpected error occurred: {e}{Style.RESET}")
        sys.exit(1)
