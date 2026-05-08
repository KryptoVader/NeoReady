"""ResetReady v2 — Checklist Generator."""

from datetime import datetime
from pathlib import Path

DOWNLOAD_HINTS = {
    'Google Chrome': 'https://www.google.com/chrome/',
    'Discord': 'https://discord.com/download',
    'Steam': 'https://store.steampowered.com/about/',
    'Spotify': 'https://www.spotify.com/download/',
    'OBS Studio': 'https://obsproject.com/download',
    'ShareX': 'https://getsharex.com/',
    'WinRAR': 'https://www.win-rar.com/download.html',
    'qBittorrent': 'https://www.qbittorrent.org/download',
    'Docker Desktop': 'https://www.docker.com/products/docker-desktop/',
    'Git': 'https://git-scm.com/downloads',
    'Node.js': 'https://nodejs.org/',
    'Python': 'https://www.python.org/downloads/',
    'Visual Studio Code': 'https://code.visualstudio.com/',
    'Telegram': 'https://desktop.telegram.org/',
    'FxSound': 'https://www.fxsound.com/',
}


def generate_checklist(software, vscode_ext, pip_pkgs, npm_pkgs,
                       wifi, configs, env_vars, startup, selections=None):
    now = datetime.now().strftime('%B %d, %Y at %H:%M')
    lines = ["# NeoReady — Post-Reset Checklist", f"Generated on {now}\n", "---\n"]

    if software:
        lines.append("## Software to Reinstall\n")
        cats = _categorize(software)
        for cat, apps in cats.items():
            lines.append(f"### {cat}\n")
            for a in apps:
                n = a.get('Name','?'); v = a.get('Version','')
                lnk = _find_dl(n)
                lines.append(f"- [ ] **{n}** {v}" + (f" — [Download]({lnk})" if lnk else ""))
            lines.append("")

    if vscode_ext:
        lines.append("## VS Code Extensions\n")
        cmd = " && ".join([f"code --install-extension {e}" for e in vscode_ext])
        lines.append(f"```\n{cmd}\n```\n")
        for e in vscode_ext: lines.append(f"- [ ] `{e}`")
        lines.append("")

    if pip_pkgs:
        lines.append("## Python Packages\n")
        lines.append(f"```\npip install {' '.join(p.get('name','') for p in pip_pkgs if p.get('name'))}\n```\n")

    if npm_pkgs:
        lines.append("## NPM Global Packages\n")
        lines.append(f"```\nnpm install -g {' '.join(p.get('name','') for p in npm_pkgs if p.get('name'))}\n```\n")

    if wifi:
        lines.append("## WiFi Networks\n")
        for w in wifi: lines.append(f"- [ ] {w}")
        lines.append("")

    if selections:
        lines.append("## Configurations to Restore\n")
        for cat, items in selections.items():
            if items:
                lines.append(f"### {cat}\n")
                for i in items:
                    if isinstance(i, dict):
                        lines.append(f"- [ ] **{i.get('label','?')}** → `{i.get('path','')}`")
                    else:
                        lines.append(f"- [ ] **{i}**")
                lines.append("")
    elif configs:
        lines.append("## Configs to Restore\n")
        for k, v in configs.items(): lines.append(f"- [ ] **{k}** → `{v.get('path','')}`")
        lines.append("")

    if env_vars:
        paths = env_vars.get('UserPath', [])
        if paths:
            lines.append("## User PATH Entries\n")
            for p in paths: lines.append(f"- [ ] `{p}`")
            lines.append("")
        uv = env_vars.get('Vars', {})
        if uv:
            lines.append("## Environment Variables\n")
            for k, v in uv.items(): lines.append(f"- [ ] `{k}` = `{v}`")
            lines.append("")

    if startup:
        lines.append("## Startup Programs\n")
        for s in startup: lines.append(f"- [ ] **{s.get('Name','?')}** → `{s.get('Command','')}`")
        lines.append("")

    return "\n".join(lines)


def save_checklist(content, path):
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    Path(path).write_text(content, encoding='utf-8')


def _categorize(software):
    cats = {'Development':[],'Gaming':[],'Productivity':[],'System & Drivers':[],'Other':[]}
    for app in software:
        n = (app.get('Name') or '').lower()
        if any(k in n for k in ['python','node','java','visual studio','code','git','docker','sdk','cuda','dotnet','powershell']):
            cats['Development'].append(app)
        elif any(k in n for k in ['steam','epic','riot','xbox','game']):
            cats['Gaming'].append(app)
        elif any(k in n for k in ['office','obs','sharex','pdf','chrome','edge','firefox','telegram','discord','spotify','winrar','qbittorrent']):
            cats['Productivity'].append(app)
        elif any(k in n for k in ['nvidia','amd','realtek','lenovo','driver','redistributable','runtime','framework','microsoft visual c++']):
            cats['System & Drivers'].append(app)
        else:
            cats['Other'].append(app)
    return {k: v for k, v in cats.items() if v}


def _find_dl(name):
    nl = name.lower()
    for k, u in DOWNLOAD_HINTS.items():
        if k.lower() in nl: return u
    return None
