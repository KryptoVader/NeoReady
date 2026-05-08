"""NeoReset — High-Performance System Scanner.
"""
import subprocess
import json
import os
import sys
import winreg
import ctypes
import threading
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime


# ── Helpers ──────────────────────────────────────────────────────────

def _ps(cmd, timeout=60):
    """Run PowerShell only when absolutely necessary."""
    try:
        r = subprocess.run(
            ['powershell', '-NoProfile', '-NoLogo', '-Command', cmd],
            capture_output=True, text=True, timeout=timeout,
            creationflags=0x08000000
        )
        return r.stdout.strip()
    except Exception:
        return ""


def _folder_size_fast(path):
    """Calculate folder size + file count using pure Python os.scandir.
    
    ~10x faster than spawning a PowerShell process per folder.
    """
    total_size = 0
    file_count = 0
    try:
        for entry in os.scandir(path):
            try:
                if entry.is_file(follow_symlinks=False):
                    total_size += entry.stat(follow_symlinks=False).st_size
                    file_count += 1
                elif entry.is_dir(follow_symlinks=False):
                    sz, cnt = _folder_size_fast(entry.path)
                    total_size += sz
                    file_count += cnt
            except (PermissionError, OSError):
                continue
    except (PermissionError, OSError):
        pass
    return total_size, file_count


def _folder_size_mb(path):
    """Return (size_mb, file_count) for a folder."""
    sz, cnt = _folder_size_fast(str(path))
    return round(sz / (1024 * 1024), 2), cnt


# ── System Info ──────────────────────────────────────────────────────

def system_info():
    """Get system information. Uses one PowerShell call (fast enough)."""
    cmd = """
$os=Get-CimInstance Win32_OperatingSystem; $cpu=Get-CimInstance Win32_Processor; $disk=Get-PSDrive C
[PSCustomObject]@{OSName=$os.Caption;OSBuild=$os.BuildNumber;
TotalRAM=[math]::Round($os.TotalVisibleMemorySize/1MB,2);FreeRAM=[math]::Round($os.FreePhysicalMemory/1MB,2);
CPU=$cpu.Name;DiskUsed=[math]::Round($disk.Used/1GB,2);DiskFree=[math]::Round($disk.Free/1GB,2);
DiskTotal=[math]::Round(($disk.Used+$disk.Free)/1GB,2);User=$env:USERNAME;PC=$env:COMPUTERNAME}|ConvertTo-Json"""
    try:
        return json.loads(_ps(cmd))
    except Exception:
        return {}


# ── Software (native winreg — no PowerShell) ─────────────────────────

def software():
    """Scan installed software using Python's winreg module.
    
    Reads the same 3 registry paths as before but natively — no subprocess.
    """
    apps = {}
    reg_paths = [
        (winreg.HKEY_LOCAL_MACHINE, r"Software\Microsoft\Windows\CurrentVersion\Uninstall"),
        (winreg.HKEY_LOCAL_MACHINE, r"Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall"),
        (winreg.HKEY_CURRENT_USER, r"Software\Microsoft\Windows\CurrentVersion\Uninstall"),
    ]

    for hive, path in reg_paths:
        try:
            key = winreg.OpenKey(hive, path, access=winreg.KEY_READ | winreg.KEY_WOW64_64KEY)
            for i in range(winreg.QueryInfoKey(key)[0]):
                try:
                    subkey_name = winreg.EnumKey(key, i)
                    subkey = winreg.OpenKey(key, subkey_name)

                    def _val(name):
                        try:
                            return winreg.QueryValueEx(subkey, name)[0]
                        except (FileNotFoundError, OSError):
                            return None

                    name = _val("DisplayName")
                    if not name:
                        continue

                    # Deduplicate by name
                    if name not in apps:
                        size_kb = _val("EstimatedSize")
                        try:
                            size_mb = round(int(size_kb) / 1024, 1) if size_kb else 0
                        except (ValueError, TypeError):
                            size_mb = 0
                        apps[name] = {
                            "Name": name,
                            "Version": _val("DisplayVersion") or "",
                            "Publisher": _val("Publisher") or "",
                            "Size": size_mb,
                            "InstallDate": _val("InstallDate") or "",
                        }
                    winreg.CloseKey(subkey)
                except (OSError, PermissionError):
                    continue
            winreg.CloseKey(key)
        except (OSError, PermissionError):
            continue

    return sorted(apps.values(), key=lambda x: x["Name"].lower())


# ── Files & Projects (parallel scanning) ─────────────────────────────

def _categorize(name):
    n = name.lower()
    if any(k in n for k in ['steam', 'epic', 'riot', 'hoyo', 'xbox', 'game', 'save']):
        return 'Gaming'
    if any(k in n for k in ['code', 'project', 'api', 'app', 'dsa', 'data', 'vue', 'nest',
                             'java', 'android', 'keil', 'tds', 'hms', 'assignment', 'web',
                             'test', 'python', 'react', 'next', 'flask', 'django']):
        return 'Development'
    if any(k in n for k in ['obs', 'obsidian', 'template', 'prompt', 'notes', 'docs']):
        return 'Productivity'
    return 'Other'


def _scan_one_folder(path, category=None):
    """Scan a single folder and return its info dict."""
    p = Path(path)
    if not p.exists() or not p.is_dir():
        return None
    sz_mb, cnt = _folder_size_mb(p)
    cat = category or _categorize(p.name)
    return dict(name=p.name, path=str(p), size_mb=sz_mb, files=cnt, category=cat)


def files_and_projects():
    """Scan user folders and root project folders IN PARALLEL."""
    home = Path.home()
    tasks = []

    # User folders
    for name in ['Desktop', 'Documents', 'Downloads', 'Pictures', 'Videos', 'Music']:
        p = home / name
        if p.exists():
            tasks.append((str(p), 'User Folder'))

    # Root project folders
    skip = {'Windows', 'PerfLogs', 'Program Files', 'Program Files (x86)', 'Users',
            'ProgramData', 'inetpub', '$Recycle.Bin', 'System Volume Information',
            'Recovery', 'msys64', 'Intel', 'AMD'}
    try:
        for d in Path('C:/').iterdir():
            if d.is_dir() and d.name not in skip and not d.name.startswith('$'):
                tasks.append((str(d), None))
    except Exception:
        pass

    results = []
    with ThreadPoolExecutor(max_workers=8) as executor:
        futures = {executor.submit(_scan_one_folder, path, cat): path
                   for path, cat in tasks}
        for future in as_completed(futures):
            try:
                r = future.result()
                if r:
                    results.append(r)
            except Exception:
                continue

    return sorted(results, key=lambda x: x['size_mb'], reverse=True)


# ── File Browser (lazy loading for tree view) ─────────────────────────

def browse_directory(path):
    """Return immediate children of a directory for the file tree.
    
    Returns list of dicts with name, path, is_dir, size (for files), 
    and has_children (for dirs). Does NOT recurse — that's done on expand.
    """
    children = []
    try:
        p = Path(path)
        for entry in sorted(os.scandir(str(p)), key=lambda e: (not e.is_dir(), e.name.lower())):
            try:
                is_dir = entry.is_dir(follow_symlinks=False)
                child = {
                    "name": entry.name,
                    "path": entry.path.replace("\\", "/"),
                    "is_dir": is_dir,
                }
                if is_dir:
                    # Check if it has children (for expand arrow)
                    try:
                        has_children = any(True for _ in os.scandir(entry.path))
                    except (PermissionError, OSError):
                        has_children = False
                    child["has_children"] = has_children
                else:
                    try:
                        child["size"] = entry.stat(follow_symlinks=False).st_size
                    except OSError:
                        child["size"] = 0
                children.append(child)
            except (PermissionError, OSError):
                continue
    except (PermissionError, OSError):
        pass
    return children


def get_folder_size(path):
    """Get folder size in MB — called on-demand from the file tree."""
    sz_mb, cnt = _folder_size_mb(path)
    return {"size_mb": sz_mb, "files": cnt}


def browse_directory_sized(path):
    """Return children of a directory with folder sizes for the visualizer.

    Files already have sizes from os.scandir. Directory sizes are computed
    in parallel across 8 threads for fast results.
    """
    children = browse_directory(path)
    dirs = [c for c in children if c.get('is_dir')]

    def _compute_size(child):
        try:
            sz, cnt = _folder_size_fast(child['path'])
            child['size'] = sz
            child['file_count'] = cnt
        except Exception:
            child['size'] = 0
            child['file_count'] = 0

    if (dirs):
        try:
            with ThreadPoolExecutor(max_workers=4) as executor:
                list(executor.map(_compute_size, dirs))
        except (RuntimeError, threading.ThreadError):
            pass

    for c in children:
        if not c.get('is_dir'):
            c['file_count'] = 1
    return children


# ── Size Cache ─────────────────────────────────────────────────────────
# Keeps computed sizes in memory so revisiting a folder is instant.
# Key: normalized path string  →  Value: list of children-with-sizes
_size_cache: dict = {}
_CACHE_MAX_ENTRIES = 120   # max folders cached before evicting oldest


def _cache_put(path: str, data: list) -> None:
    global _size_cache
    if len(_size_cache) >= _CACHE_MAX_ENTRIES:
        # Evict the oldest entry (dict preserves insertion order in Python 3.7+)
        oldest_key = next(iter(_size_cache))
        del _size_cache[oldest_key]
    _size_cache[path] = data


def _cache_key(path: str) -> str:
    return path.replace("\\", "/").rstrip("/").lower()


def browse_directory_fast(path: str) -> list:
    """Return directory children IMMEDIATELY — no size computation.

    This is phase-1 of the two-phase loading strategy.  The caller should
    render the listing right away and then call browse_directory_sized_cached
    asynchronously to fill in the sizes.
    """
    return browse_directory(path)


def browse_directory_sized_cached(path: str) -> list:
    """browse_directory_sized with an in-memory LRU-style cache.

    • Cache hit  → returns instantly (no disk I/O).
    • Cache miss → computes sizes (may take a few seconds for large dirs),
                   stores result, then returns.
    """
    key = _cache_key(path)
    if key in _size_cache:
        return _size_cache[key]
    result = browse_directory_sized(path)
    _cache_put(key, result)
    return result


def prefetch_directory_sizes(paths: list) -> None:
    """Pre-warm the cache for *paths* in the background.

    Called after navigating into a folder so that entering any of its
    visible subdirectories feels instant next time.  Skips paths that
    are already cached.
    """
    uncached = [p for p in paths if _cache_key(p) not in _size_cache]
    if not uncached:
        return
    # Use a single worker for background tasks to avoid disk thrashing and keep active UI fast
    try:
        with ThreadPoolExecutor(max_workers=1) as executor:
            list(executor.map(browse_directory_sized_cached, uncached))
    except (RuntimeError, threading.ThreadError):
        # Gracefully handle interpreter shutdown or thread limits
        pass


def invalidate_size_cache(path: str | None = None) -> None:
    """Drop one entry (or the whole cache) — useful after file operations."""
    if path is None:
        _size_cache.clear()
    else:
        _size_cache.pop(_cache_key(path), None)


def get_path_metadata(path):
    """Return filesystem metadata for the context bar."""
    p = Path(path)
    try:
        stat = p.stat()
        return {
            'name': p.name or str(p),
            'path': str(p).replace('\\', '/'),
            'created': datetime.fromtimestamp(stat.st_ctime).strftime('%Y-%m-%d %H:%M'),
            'modified': datetime.fromtimestamp(stat.st_mtime).strftime('%Y-%m-%d %H:%M'),
            'is_dir': p.is_dir(),
        }
    except Exception:
        return {
            'name': p.name or str(p),
            'path': str(p).replace('\\', '/'),
            'created': '',
            'modified': '',
            'is_dir': False,
        }


def get_drives():
    """List available drives."""
    import shutil
    drives = []
    for letter in 'CDEFGHIJKLMNOPQRSTUVWXYZ':
        p = Path(f'{letter}:/')
        if p.exists():
            try:
                t, u, f = shutil.disk_usage(str(p))
                drives.append({
                    'letter': f'{letter}:',
                    'path': str(p),
                    'total_gb': round(t / (1024**3), 2),
                    'free_gb': round(f / (1024**3), 2),
                })
            except Exception:
                pass
    return drives


# ── Configs ────────────────────────────────────────────────────────────

CONFIG_CATEGORIES = {
    "Browser": {
        "icon": "🌐",
        "items": {
            "Chrome Bookmarks": "AppData/Local/Google/Chrome/User Data/Default/Bookmarks",
            "Chrome Login Data": "AppData/Local/Google/Chrome/User Data/Default/Login Data",
            "Chrome Extensions": "AppData/Local/Google/Chrome/User Data/Default/Extensions",
            "Edge Bookmarks": "AppData/Local/Microsoft/Edge/User Data/Default/Bookmarks",
            "Firefox Profile": "AppData/Roaming/Mozilla/Firefox/Profiles",
            "Brave Data": "AppData/Local/BraveSoftware/Brave-Browser/User Data/Default",
        }
    },
    "IDE & Dev Tools": {
        "icon": "💻",
        "items": {
            "VS Code Settings": "AppData/Roaming/Code/User/settings.json",
            "VS Code Keybindings": "AppData/Roaming/Code/User/keybindings.json",
            "VS Code Snippets": "AppData/Roaming/Code/User/snippets",
            "JetBrains Settings": "AppData/Roaming/JetBrains",
            "Android Studio": "AppData/Roaming/Google/AndroidStudio",
            "Postman Data": "AppData/Roaming/Postman",
            "Docker Config": ".docker",
            "Git Config": ".gitconfig",
            "SSH Keys": ".ssh",
            "npm Config": ".npmrc",
            "pip Config": "AppData/Roaming/pip/pip.ini",
        }
    },
    "Communication": {
        "icon": "💬",
        "items": {
            "Discord": "AppData/Roaming/discord",
            "Telegram": "AppData/Roaming/Telegram Desktop",
            "WhatsApp": "AppData/Local/Packages/5319275A.WhatsAppDesktop_cv1g1gvanyjgm/LocalState",
            "Slack": "AppData/Roaming/Slack",
            "Teams": "AppData/Roaming/Microsoft/Teams",
            "Zoom": "AppData/Roaming/Zoom",
        }
    },
    "Gaming": {
        "icon": "🎮",
        "items": {
            "Steam UserData": "C:/Program Files (x86)/Steam/userdata",
            "Epic Games Config": "AppData/Local/EpicGamesLauncher/Saved/Config",
            "Minecraft Saves": "AppData/Roaming/.minecraft/saves",
            "Riot Games": "AppData/Local/Riot Games",
            "Ubisoft Connect": "AppData/Local/Ubisoft Game Launcher",
        }
    },
    "System & Utils": {
        "icon": "🔧",
        "items": {
            "Windows Terminal": "AppData/Local/Packages/Microsoft.WindowsTerminal_8wekyb3d8bbwe/LocalState/settings.json",
            "PowerToys": "AppData/Local/Microsoft/PowerToys",
            "Notepad++": "AppData/Roaming/Notepad++",
            "Custom Fonts": "AppData/Local/Microsoft/Windows/Fonts",
            "PowerShell Profile": "Documents/PowerShell/Microsoft.PowerShell_profile.ps1",
            "Hosts File": None,  # Special handling in get_config_categories
        }
    },
    "Media & Productivity": {
        "icon": "🎨",
        "items": {
            "OBS Studio": "AppData/Roaming/obs-studio",
            "VLC Player": "AppData/Roaming/vlc",
            "Spotify / Spicetify": "AppData/Roaming/spicetify",
            "Obsidian Vault": None,  # Special handling in get_config_categories
            "Adobe Preferences": "AppData/Roaming/Adobe",
            "FxSound": "AppData/Roaming/FxSound",
            "qBittorrent": "AppData/Roaming/qBittorrent",
        }
    },
}


def get_detected_app_configs():
    """Dynamically find AppData folders for installed software."""
    apps = software()
    home = Path.home()
    appdata_local = home / "AppData/Local"
    appdata_roaming = home / "AppData/Roaming"
    
    detected = []
    # Get all folder names in AppData
    folders = set()
    try:
        if appdata_local.exists():
            folders.update(d.name.lower() for d in appdata_local.iterdir() if d.is_dir())
        if appdata_roaming.exists():
            folders.update(d.name.lower() for d in appdata_roaming.iterdir() if d.is_dir())
    except Exception:
        pass

    for app in apps:
        name = app["Name"].lower()
        # Simple heuristic: if the app name (or first word) matches a folder in AppData
        first_word = name.split()[0]
        if first_word in folders and len(first_word) > 3:
            # Check which AppData has it
            local_path = appdata_local / first_word
            roaming_path = appdata_roaming / first_word
            
            p = None
            if roaming_path.exists(): p = roaming_path
            elif local_path.exists(): p = local_path
            
            if p:
                detected.append({
                    "label": f"{app['Name']} Data",
                    "path": str(p),
                    "exists": True,
                    "is_dir": True
                })
    
    return detected


def get_config_categories():
    """Return config categories with detection status for the wizard."""
    home = Path.home()
    result = {}

    # 1. Hardcoded high-value categories
    for category, data in CONFIG_CATEGORIES.items():
        cat_items = []
        for label, rel_path in data["items"].items():
            if label == "Hosts File":
                full_path = Path("C:/Windows/System32/drivers/etc/hosts")
            elif label == "Obsidian Vault":
                full_path = Path("C:/Obsidian")
            elif rel_path:
                full_path = Path(rel_path) if ":" in rel_path else home / rel_path
            else:
                continue

            exists = full_path.exists()
            cat_items.append({
                "label": label,
                "path": str(full_path),
                "exists": exists,
                "is_dir": full_path.is_dir() if exists else False,
            })

        found_count = sum(1 for i in cat_items if i["exists"])
        if found_count > 0 or category == "System & Utils":
            result[category] = {
                "icon": data["icon"],
                "items": cat_items,
                "found": found_count,
                "total": len(cat_items),
            }

    # 2. Dynamic detection category
    detected_apps = get_detected_app_configs()
    # Filter out ones already in hardcoded list to avoid duplicates
    existing_paths = set()
    for cat in result.values():
        for item in cat["items"]:
            existing_paths.add(item["path"].lower())
            
    filtered_detected = [d for d in detected_apps if d["path"].lower() not in existing_paths]
    
    if filtered_detected:
        result["Detected Apps"] = {
            "icon": "🔍",
            "items": filtered_detected,
            "found": len(filtered_detected),
            "total": len(filtered_detected),
        }

    return result


def configs():
    """Legacy flat config scan (still used for quick overview)."""
    h = Path.home()
    checks = {
        'Git Config': h / '.gitconfig',
        'SSH Keys': h / '.ssh',
        'VS Code Settings': h / 'AppData/Roaming/Code/User/settings.json',
        'VS Code Keybindings': h / 'AppData/Roaming/Code/User/keybindings.json',
        'Chrome Bookmarks': h / 'AppData/Local/Google/Chrome/User Data/Default/Bookmarks',
        'Windows Terminal': h / 'AppData/Local/Packages/Microsoft.WindowsTerminal_8wekyb3d8bbwe/LocalState/settings.json',
        'Custom Fonts': h / 'AppData/Local/Microsoft/Windows/Fonts',
        'Spicetify': h / 'AppData/Roaming/spicetify',
        'OBS Studio': h / 'AppData/Roaming/obs-studio',
        'Discord': h / 'AppData/Roaming/discord',
        'Telegram': h / 'AppData/Roaming/Telegram Desktop',
        'FxSound': h / 'AppData/Roaming/FxSound',
        'qBittorrent': h / 'AppData/Roaming/qBittorrent',
        'Obsidian Vault': Path('C:/Obsidian'),
    }
    found = {}
    for label, path in checks.items():
        if path.exists():
            found[label] = {'path': str(path), 'is_dir': path.is_dir()}
    return found


# ── Network & Packages ─────────────────────────────────────────────────

def wifi():
    out = _ps("netsh wlan show profiles|Select-String 'All User Profile'|%{($_ -split ':',2)[1].Trim()}")
    return [p for p in out.splitlines() if p.strip()]


def vscode_extensions():
    try:
        r = subprocess.run(['code', '--list-extensions'], capture_output=True,
                           text=True, timeout=30, creationflags=0x08000000)
        return [e.strip() for e in r.stdout.splitlines() if e.strip()]
    except Exception:
        return []


def pip_packages():
    try:
        r = subprocess.run(['pip', 'list', '--format=json'], capture_output=True,
                           text=True, timeout=30, creationflags=0x08000000)
        return json.loads(r.stdout)
    except Exception:
        return []


def npm_packages():
    try:
        r = subprocess.run(['npm', 'list', '-g', '--depth=0', '--json'],
                           capture_output=True, text=True, timeout=30,
                           creationflags=0x08000000)
        return [{'name': k, 'version': v.get('version', '')}
                for k, v in json.loads(r.stdout).get('dependencies', {}).items()]
    except Exception:
        return []


def env_vars():
    cmd = """$p=[Environment]::GetEnvironmentVariable('PATH','User') -split ';'|?{$_}
$v=@{};[Environment]::GetEnvironmentVariables('User').GetEnumerator()|?{$_.Key -ne 'PATH'}|%{$v[$_.Key]=$_.Value}
[PSCustomObject]@{UserPath=$p;Vars=$v}|ConvertTo-Json -Depth 3"""
    try:
        return json.loads(_ps(cmd))
    except Exception:
        return {}


def startup_programs():
    cmd = "Get-CimInstance Win32_StartupCommand|Select Name,Command,Location|ConvertTo-Json -Depth 2"
    try:
        d = json.loads(_ps(cmd))
        return d if isinstance(d, list) else [d]
    except Exception:
        return []


# ── Parallel Full Scan ────────────────────────────────────────────────

def scan_all():
    """Run independent scans in parallel. Returns all results at once.
    
    Groups scans by dependency:
    - Fast scans (wifi, vscode, pip, npm, env, startup) run in parallel
    - system_info runs separately (single PS call)
    - software uses native winreg (fast)
    - files use parallel folder scanning internally
    """
    results = {}

    with ThreadPoolExecutor(max_workers=6) as executor:
        future_map = {
            executor.submit(system_info): 'system_info',
            executor.submit(software): 'software',
            executor.submit(wifi): 'wifi',
            executor.submit(vscode_extensions): 'vscode',
            executor.submit(pip_packages): 'pip',
            executor.submit(npm_packages): 'npm',
            executor.submit(env_vars): 'env',
            executor.submit(startup_programs): 'startup',
            executor.submit(configs): 'configs',
        }
        for future in as_completed(future_map):
            key = future_map[future]
            try:
                results[key] = future.result()
            except Exception:
                results[key] = [] if key in ('software', 'wifi', 'vscode',
                                              'pip', 'npm', 'startup') else {}

    # Files scan has its own internal parallelism
    results['files'] = files_and_projects()
    results['config_categories'] = get_config_categories()

    return results