"""ResetReady v2 — Desktop App Launcher (pywebview)."""
import ctypes
import ctypes.wintypes
try:
    ctypes.windll.shell32.SetCurrentProcessExplicitAppUserModelID('neoreset.suite.v2')
except Exception:
    pass

import webview
import json
import os
import sys
import shutil
import threading
import subprocess
import concurrent.futures
from pathlib import Path
from datetime import datetime
from concurrent.futures import ThreadPoolExecutor

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import scanner_core
from checklist import generate_checklist, save_checklist


_drive_type_cache = {}

def get_drive_type(path):
    drive_letter = Path(path).anchor.replace('\\', '').replace('/', '').upper()
    if not drive_letter:
        return 'UNKNOWN'
    
    if drive_letter in _drive_type_cache:
        return _drive_type_cache[drive_letter]

    try:
        # Faster than Get-PhysicalDisk in many cases
        result = subprocess.run(
            ['powershell', '-Command',
             f'Get-Disk | Where-Object {{ (Get-Partition -DiskNumber $_.Number).DriveLetter -contains "{drive_letter[0]}" }} | Select-Object -ExpandProperty Number'],
            capture_output=True, text=True, creationflags=0x08000000
        )
        disk_num = result.stdout.strip()
        if disk_num:
            res2 = subprocess.run(
                ['powershell', '-Command',
                 f'Get-PhysicalDisk | Where-Object DeviceId -eq {disk_num} | Select-Object -ExpandProperty MediaType'],
                capture_output=True, text=True, creationflags=0x08000000
            )
            media_type = res2.stdout.strip()
            res = 'SSD' if 'SSD' in media_type else 'HDD' if 'HDD' in media_type else 'UNKNOWN'
            _drive_type_cache[drive_letter] = res
            return res
    except Exception:
        pass
    
    _drive_type_cache[drive_letter] = 'UNKNOWN'
    return 'UNKNOWN'


def get_copy_config(src_path, dst_path):
    src_type = get_drive_type(src_path)
    dst_type = get_drive_type(dst_path)

    # If either drive is HDD or unknown, use safe HDD strategy
    is_hdd = src_type in ('HDD', 'UNKNOWN') or dst_type in ('HDD', 'UNKNOWN')

    if is_hdd:
        return {
            'small_workers': 1,
            'medium_workers': 2,
            'large_workers': 1,
            'dir_mt': 1,
            'batch_size': 100,
            'sort_by_dir': True,
        }
    else:
        return {
            'small_workers': 24,
            'medium_workers': 16,
            'large_workers': 4,
            'dir_mt': 16,
            'batch_size': 50,
            'sort_by_dir': False,
        }


def safe_size(p):
    try:
        return p.stat().st_size
    except Exception:
        return 0


def windows_copy(src, dst, progress_queue):
    kernel32 = ctypes.windll.kernel32

    @ctypes.WINFUNCTYPE(
        ctypes.wintypes.DWORD,
        ctypes.wintypes.LARGE_INTEGER, ctypes.wintypes.LARGE_INTEGER,
        ctypes.wintypes.LARGE_INTEGER, ctypes.wintypes.LARGE_INTEGER,
        ctypes.wintypes.DWORD, ctypes.wintypes.DWORD,
        ctypes.wintypes.HANDLE, ctypes.wintypes.HANDLE,
        ctypes.c_void_p
    )
    def _callback(total_size, total_transferred, stream_size,
                  stream_transferred, stream_num, callback_reason,
                  src_handle, dst_handle, data):
        if total_size > 0:
            pct = int((total_transferred / total_size) * 100)
            progress_queue.put(('progress', f"{Path(str(src)).name} ({pct}%)"))
        return 0  # PROGRESS_CONTINUE

    result = kernel32.CopyFileExW(
        ctypes.c_wchar_p(str(src)),
        ctypes.c_wchar_p(str(dst)),
        _callback,
        None,
        ctypes.byref(ctypes.c_int(0)),
        0
    )
    return result != 0


class Api:
    """Python API exposed to JavaScript via pywebview."""

    def __init__(self):
        self._scan_data = {}
        self._window = None

    def set_window(self, window):
        self._window = window

    # ── Scanning ────────────────────────────────────────────

    def scan_step(self, key):
        funcs = {
            'system_info': scanner_core.system_info,
            'software': scanner_core.software,
            'files': scanner_core.files_and_projects,
            'configs': scanner_core.configs,
            'wifi': scanner_core.wifi,
            'vscode': scanner_core.vscode_extensions,
            'pip': scanner_core.pip_packages,
            'npm': scanner_core.npm_packages,
            'env': scanner_core.env_vars,
            'startup': scanner_core.startup_programs,
            'config_categories': scanner_core.get_config_categories,
        }
        fn = funcs.get(key)
        if fn:
            result = fn()
            self._scan_data[key] = result
            return result
        return None

    def scan_all(self):
        """Run all scans in parallel — returns everything at once."""
        self._scan_data = scanner_core.scan_all()
        return self._scan_data

    # ── File Browser ────────────────────────────────────────

    def browse_directory(self, path):
        """Get children of a directory for the file tree (no sizes)."""
        return scanner_core.browse_directory(path)

    def browse_directory_fast(self, path):
        """Phase-1: return listing INSTANTLY with no size computation.

        Call this first so the UI can render immediately, then call
        browse_directory_sized in the background for enriched data.
        """
        return scanner_core.browse_directory_fast(path)

    def get_folder_size(self, path):
        """Get folder size on demand."""
        return scanner_core.get_folder_size(path)

    def browse_directory_sized(self, path):
        """Phase-2: get children WITH sizes (uses cache — instant on revisit).

        First call for a path computes sizes; subsequent calls return the
        cached result immediately.
        """
        return scanner_core.browse_directory_sized_cached(path)

    def prefetch_sizes(self, paths):
        """Warm the size cache for *paths* in the background.

        Call after rendering a folder so drilling into subdirectories feels
        instant. Fire-and-forget — always returns True immediately.
        """
        threading.Thread(
            target=scanner_core.prefetch_directory_sizes,
            args=(paths,),
            daemon=True,
        ).start()
        return True

    def invalidate_size_cache(self, path=None):
        """Drop cached sizes (after a file operation, rename, delete, etc.)."""
        scanner_core.invalidate_size_cache(path)
        return True

    def get_path_metadata(self, path):
        """Get filesystem metadata for context bar."""
        return scanner_core.get_path_metadata(path)

    # ── Selection Persistence ──────────────────────────────────────────

    def _selections_path(self):
        """Always save next to the running script/exe, never relative to CWD."""
        base = Path(sys.executable if getattr(sys, 'frozen', False) else os.path.abspath(__file__))
        return base.parent / "last_selections.json"

    def save_selections(self, selections):
        path = self._selections_path()
        try:
            with open(path, 'w') as f:
                json.dump(selections, f)
            return True
        except Exception:
            return False

    def load_selections(self):
        path = self._selections_path()
        if path.exists():
            try:
                with open(path, 'r') as f:
                    return json.load(f)
            except Exception:
                return None
        return None

    def open_folder_dialog(self):
        """Open native folder picker dialog."""
        if self._window:
            result = self._window.create_file_dialog(
                webview.FOLDER_DIALOG,
                allow_multiple=False
            )
            if result and len(result) > 0:
                return str(result[0])
        return None

    # ── Config Wizard ───────────────────────────────────────

    def get_config_categories(self):
        return scanner_core.get_config_categories()

    # ── Checklist ───────────────────────────────────────────

    def generate_checklist_md(self, data, selections=None):
        try:
            return generate_checklist(
                data.get('software') or [],
                data.get('vscode') or [],
                data.get('pip') or [],
                data.get('npm') or [],
                data.get('wifi') or [],
                data.get('configs') or {},
                data.get('env') or {},
                data.get('startup') or [],
                selections=selections,
            )
        except Exception as e:
            print(f"[NeoReset] Checklist generation error: {e}")
            return f"# Error generating checklist\n\n{e}"

    def _get_backup_dir(self, drive_letter):
        drive = drive_letter or 'H:'
        # Use a class-level variable to keep the same folder for a single migration session
        if not hasattr(self, '_current_backup_dir'):
            ts = datetime.now().strftime('%Y%m%d_%H%M')
            self._current_backup_dir = Path(f"{drive}\\NeoReset_Backup_{ts}")
            print(f"[NeoReset] Target backup directory: {self._current_backup_dir}")
        return self._current_backup_dir

    def export_checklist(self, content, drive_letter=None):
        dest = self._get_backup_dir(drive_letter)
        dest.mkdir(parents=True, exist_ok=True)
        path = dest / "ResetReady_Checklist.md"
        try:
            save_checklist(content, str(path))
            return f"Saved to {path}"
        except Exception as e:
            return f"Error: {e}"

    def export_restorer(self, apps, drive_letter=None):
        """Generates a PowerShell script to auto-reinstall apps using WinGet."""
        dest = self._get_backup_dir(drive_letter)
        dest.mkdir(parents=True, exist_ok=True)
        path = dest / "Restore_Apps.ps1"
        
        script = "# ResetReady Auto-Restoration Script\n"
        script += "# This script uses WinGet to reinstall your selected applications.\n\n"
        script += "Write-Host 'Starting ResetReady Auto-Restoration...' -ForegroundColor Cyan\n\n"
        
        for app in apps:
            # We try a simple winget search/install by name
            script += f"Write-Host 'Installing {app}...' -ForegroundColor Yellow\n"
            script += f"winget install --name '{app}' --silent --accept-package-agreements --accept-source-agreements\n\n"
        
        script += "Write-Host 'Restoration Complete!' -ForegroundColor Green\n"
        script += "Pause\n"
        
        try:
            with open(path, 'w', encoding='utf-8') as f:
                f.write(script)
            return f"Restorer saved to {path}"
        except Exception as e:
            return f"Error: {e}"

    def export_drivers(self, drive_letter=None):
        """Saves a snapshot of system drivers."""
        dest = self._get_backup_dir(drive_letter)
        dest.mkdir(parents=True, exist_ok=True)
        path = dest / "Drivers_Snapshot.txt"
        
        # Run a quick driver query
        cmd = "driverquery /fo table /nh"
        try:
            res = subprocess.run(['cmd', '/c', cmd], capture_output=True, text=True, creationflags=0x08000000)
            with open(path, 'w', encoding='utf-8') as f:
                f.write("System Driver Snapshot (Created by ResetReady)\n")
                f.write("=============================================\n\n")
                f.write(res.stdout)
            return f"Drivers saved to {path}"
        except Exception as e:
            return f"Error: {e}"

    # ── Drives ──────────────────────────────────────────────

    def get_drives(self):
        return scanner_core.get_drives()

    # ── Backup ──────────────────────────────────────────────
    
    def run_backup(self, items, drive_letter=None, guide_md=None, selected_apps=None):
        dest = self._get_backup_dir(drive_letter).resolve()
        dest.mkdir(parents=True, exist_ok=True)

        # Manifest writing removed per user request

        # Normalize all paths: forward slashes, handle drive roots carefully.
        # IMPORTANT: "C:" and "C:/" must both become "C:/" (with trailing slash).
        # Path("C:").resolve() on Windows returns the CWD, NOT the drive root.
        # Path("C:/").resolve() correctly returns C:\
        def normalize(p):
            p = p.replace('\\', '/')
            # Drive root: "C:", "C:/", "C://" → "C:/"
            if len(p) >= 2 and p[1] == ':' and (len(p) == 2 or all(c == '/' for c in p[2:])):
                return p[:2] + '/'
            return p.rstrip('/')

        # is_descendant: True if `path` is strictly inside `ancestor`
        def is_descendant(path, ancestor):
            # ancestor may end with '/' (drive root like "C:/")
            prefix = ancestor if ancestor.endswith('/') else ancestor + '/'
            return path.startswith(prefix) and path != ancestor

        import re as _re
        _drive_root_re = _re.compile(r'^[A-Za-z]:[\\/]*$')

        # Map normalized path to metadata
        path_to_meta = {}
        for item in items:
            p = normalize(item['path'])
            # If multiple items map to the same path, prefer the one with more metadata
            if p not in path_to_meta or item.get('type') == 'config':
                path_to_meta[p] = item

        raw_paths_all = sorted(path_to_meta.keys())
        raw_paths = []
        _blocked_roots = []
        for _p in raw_paths_all:
            if _drive_root_re.match(_p):
                _blocked_roots.append(_p)
                print(f"[NeoReset] SAFETY: Skipping drive-root path {_p!r} — select individual folders instead.")
            else:
                raw_paths.append(_p)

        # Deduplicate: keep only topmost selected paths
        deduped_paths = []
        for p in raw_paths:
            if not any(is_descendant(p, parent) for parent in deduped_paths):
                deduped_paths.append(p)
        
        # Final items to copy (path + metadata)
        deduped_items = [path_to_meta[p] for p in deduped_paths]
        total = len(deduped_items)
        print(f"[NeoReset] Starting migration: {total} items (deduped from {len(raw_paths)})")
        print(f"[NeoReset] Destination: {dest}")
        for _br in _blocked_roots:
            print(f"[NeoReset] SAFETY: Blocked drive-root path: {_br!r}")

        if total == 0:
            if self._window:
                self._window.evaluate_js("window.onBackupComplete(0, 0)")
            return True

        def _safe_js_progress(pct, name):
            """Send progress to UI safely.

            Robocopy output contains tabs, newlines, backslashes — any of which
            break a raw JS string literal.  Use json.dumps() which produces a
            properly escaped JSON string that is also valid JS.
            """
            try:
                safe_name = json.dumps(str(name).strip()[:120])
                self._window.evaluate_js(
                    f"window.onBackupProgress({int(pct)}, {safe_name})"
                )
            except Exception:
                pass

        def log_debug(msg):
            # Console only - no more files in destination
            print(f"[Debug] {msg}")

        def do_copy():
            # 1. Background Exports (these are slow, so we do them here)
            log_debug("Starting background metadata exports...")
            try:
                if guide_md:
                    self.export_checklist(guide_md, drive_letter)
                if selected_apps:
                    self.export_restorer(selected_apps, drive_letter)
                self.export_drivers(drive_letter)
            except Exception as e:
                log_debug(f"Metadata export warning: {e}")

            ok = fail = 0
            cfg = get_copy_config(deduped_items[0]['path'] if deduped_items else str(dest), str(dest))
            
            dirs_to_copy = []
            files_to_copy = []
            
            for item in deduped_items:
                src = Path(item['path']).resolve()
                if src.is_dir():
                    dirs_to_copy.append(item)
                elif src.is_file():
                    files_to_copy.append(item)
                else:
                    fail += 1
                    print(f"[NeoReset] Skipped (not found): {item['path']}")

            # Sort strategy based on drive type
            if cfg['sort_by_dir']:
                files_to_copy.sort(key=lambda x: (str(Path(x['path']).parent), Path(x['path']).name))
            else:
                files_to_copy.sort(key=lambda x: safe_size(Path(x['path'])), reverse=True)

            # Split into tiers by size
            small_files  = [f for f in files_to_copy if safe_size(Path(f['path'])) < 10 * 1024 * 1024]
            medium_files = [f for f in files_to_copy if 10 * 1024 * 1024 <= safe_size(Path(f['path'])) < 500 * 1024 * 1024]
            large_files  = [f for f in files_to_copy if safe_size(Path(f['path'])) >= 500 * 1024 * 1024]

            # Chunk small files into batches
            small_batches = [
                small_files[i:i + cfg['batch_size']]
                for i in range(0, len(small_files), cfg['batch_size'])
            ]

            import time
            import queue

            progress_queue = queue.Queue()
            current_pct = [0]  # list so reporter thread can read latest value

            total_items = len(small_batches) + len(medium_files) + len(large_files) + len(dirs_to_copy)
            processed_items = 0

            def reporter():
                last_update = time.time()
                while True:
                    try:
                        msg = progress_queue.get(timeout=0.5)
                        if msg is None:
                            break
                        _, name = msg
                        now = time.time()
                        if now - last_update > 0.05:
                            _safe_js_progress(current_pct[0], name)
                            last_update = now
                    except queue.Empty:
                        continue

            reporter_thread = threading.Thread(target=reporter, daemon=True)
            reporter_thread.start()

            def get_target(src, item):
                try:
                    drive = src.drive.replace(':', '') or 'ROOT'
                    rel = Path(drive) / src.relative_to(src.anchor)
                except ValueError:
                    rel = Path(src.name)
                
                subdir = "Files"
                if item.get('type') == 'config':
                    subdir = "Configs"
                    if item.get('category'):
                        subdir = f"Configs/{item['category']}"
                
                return dest / subdir / rel

            def copy_batch(batch):
                results = []
                for item in batch:
                    src = Path(item['path']).resolve()
                    try:
                        target = get_target(src, item)
                        log_debug(f"Copying (Batch): {src} -> {target}")
                        target.parent.mkdir(parents=True, exist_ok=True)
                        shutil.copy2(src, target)
                        results.append((True, src.name))
                    except Exception as e:
                        log_debug(f"FAILED (Batch): {src} -> {e}")
                        results.append((False, str(e)))
                return results

            def copy_medium(item):
                src = Path(item['path']).resolve()
                try:
                    target = get_target(src, item)
                    target.parent.mkdir(parents=True, exist_ok=True)
                    success = windows_copy(src, target, progress_queue)
                    return success, src.name
                except Exception as e:
                    log_debug(f"[Medium FAILED] {src} -> {e}")
                    return False, str(e)

            def copy_large(item):
                src = Path(item['path']).resolve()
                try:
                    target = get_target(src, item)
                    target.parent.mkdir(parents=True, exist_ok=True)
                    success = windows_copy(src, target, progress_queue)
                    return success, src.name
                except Exception as e:
                    log_debug(f"[Large FAILED] {src} -> {e}")
                    return False, str(e)

            def copy_dir(item):
                nonlocal processed_items
                src = Path(item['path']).resolve()
                try:
                    target = get_target(src, item)
                    log_debug(f"Robocopying: {src} -> {target}")
                    target.mkdir(parents=True, exist_ok=True)

                    # Exclude the backup directory itself if it's inside the source
                    exclude_args = []
                    if str(dest).lower().startswith(str(src).lower()):
                        exclude_args = ['/XD', str(dest)]

                    process = subprocess.Popen(
                        ['robocopy', str(src), str(target), '/E'] + exclude_args + [
                         f'/MT:{cfg["dir_mt"]}', '/R:0', '/W:0',
                         '/NJH', '/NJS', '/NP'],
                        stdout=subprocess.PIPE,
                        stderr=subprocess.STDOUT,
                        text=True,
                        creationflags=0x08000000
                    )

                    # Each dir's "share" of the total 0-100% range
                    pct_per_item = max(1, 95 // max(1, total_items))
                    # Snapshot progress before this dir starts so we can
                    # increment it in real-time as robocopy copies files.
                    pct_at_start = current_pct[0]
                    files_seen = 0

                    for line in process.stdout:
                        line = line.strip()
                        if not line:
                            continue
                        progress_queue.put(('progress', line))
                        # Robocopy prints one line per copied file.
                        # Use each line to advance the bar a tiny bit so it
                        # visually moves rather than sitting frozen at 0%.
                        files_seen += 1
                        intra = min(files_seen, pct_per_item - 1)
                        new_pct = pct_at_start + intra
                        if new_pct > current_pct[0]:
                            current_pct[0] = new_pct

                    process.wait()
                    return process.returncode < 8, src.name
                except Exception as e:
                    return False, str(e)

            # Max workers is the highest tier worker count
            max_workers = max(
                cfg['small_workers'],
                cfg['medium_workers'],
                cfg['large_workers']
            )

            with concurrent.futures.ThreadPoolExecutor(max_workers=max_workers) as executor:
                all_futures = {}

                for batch in small_batches:
                    all_futures[executor.submit(copy_batch, batch)] = ('batch', batch)

                for src in medium_files:
                    all_futures[executor.submit(copy_medium, src)] = ('medium', src)

                for src in large_files:
                    all_futures[executor.submit(copy_large, src)] = ('large', src)

                for src in dirs_to_copy:
                    all_futures[executor.submit(copy_dir, src)] = ('dir', src)

                for future in concurrent.futures.as_completed(all_futures):
                    processed_items += 1
                    kind, _ = all_futures[future]
                    result = future.result()

                    if kind == 'batch':
                        for success, name in result:
                            if success:
                                ok += 1
                            else:
                                fail += 1
                    else:
                        success, name = result
                        if success:
                            ok += 1
                        else:
                            fail += 1
                    
                    # Update progress based on completed items
                    if total_items > 0:
                        new_pct = int((processed_items / total_items) * 100)
                        # Only update if it moves forward
                        if new_pct > current_pct[0]:
                            current_pct[0] = new_pct
                    
                    _safe_js_progress(current_pct[0], name)

            progress_queue.put(None)
            reporter_thread.join()

            # Reset for next migration session
            if hasattr(self, '_current_backup_dir'):
                delattr(self, '_current_backup_dir')

            print(f"[NeoReset] Migration Complete. OK={ok}, Failed={fail}")
            if self._window:
                self._window.evaluate_js(f"window.onBackupComplete({ok}, {fail})")

        threading.Thread(target=do_copy, daemon=True).start()
        return True


def main():
    api = Api()
    app_dir = os.path.dirname(os.path.abspath(__file__))
    html_path = os.path.join(app_dir, 'frontend', 'dist', 'index.html')
    window = webview.create_window(
        'NeoReset',
        url=html_path,
        js_api=api,
        width=1400,
        height=900,
        min_size=(1000, 650),
        background_color='#000000',
        text_select=True,
    )
    api.set_window(window)
    webview.start(debug=False, icon='favicon.ico')


if __name__ == '__main__':
    main()