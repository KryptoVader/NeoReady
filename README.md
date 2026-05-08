# NeoReset 
### The Ultimate High-Fidelity System Preparation Suite

**NeoReset** is a utility designed to make Windows system resets effortless and organized. It bridges the gap between a raw OS reinstall and a fully restored workstation by automating the "boring" parts of migration.

![Dashboard Preview](./screenshots/NeoReset_Dashboard.png)

## Interface Preview

| Dashboard | File Explorer |
| :---: | :---: |
| ![Dashboard](./screenshots/NeoReset_Dashboard.png) | ![Files](./screenshots/NeoReset_Files.png) |

| App Selection | Configuration | Checklist Editor |
| :---: | :---: | :---: |
| ![Apps](./screenshots/NeoReset_Apps.png) | ![Config](./screenshots/NeoReset_Config.png) | ![Checklist](./screenshots/NeoReset_Checklist.png) |


---

## Key Features

- **Intelligent Dashboard**: Replaces vague "readiness scores" with a precise manifest of your selected software, files, and configurations.
- **Dynamic Pill Navigation**: A fluid, elastic navigation dock featuring spring physics and a glassmorphic aesthetic native to high-end desktop experiences.
- **Recursive File Explorer**: Granular control over all local drives. Select specific folders or individual files for deep-system preservation.
- **Live Guide Editor**: A built-in Markdown editor to customize your restoration instructions. Your edits are saved and exported directly to your backup.
- **Auto-Restorer**: Automatically generates a `Restore_Apps.ps1` script on your backup drive. One-click re-installation of your software using **WinGet**.
- **Driver Snapshot**: Instantly archives your current system drivers and versions so you never have to hunt for specialized drivers again.
- **Persistence Engine**: Your progress is saved in real-time. Close the app, restart your PC, and pick up exactly where you left off.

---

## Technology Stack

- **Frontend**: [React](https://react.dev/) + [Vite](https://vitejs.dev/) for high-performance rendering.
- **UI/UX**: [TailwindCSS](https://tailwindcss.com/), [Framer Motion](https://www.framer.com/motion/), and [Lucide Icons](https://lucide.dev/).
- **Backend**: [Python 3.11](https://www.python.org/) with [pywebview](https://pywebview.flowrl.com/) for the system bridge.
- **Native Logic**: Pure Python WinReg, OS scanning, and multi-threaded file operations for maximum speed.

---

## Getting Started

### Development
1. **Frontend Setup**:
   ```bash
   cd frontend
   npm install
   npm run dev
   ```
2. **Backend Setup**:
   ```bash
   pip install -r requirements.txt
   python resetready.py
   ```

### Building the Executable
To bundle NeoReset into a standalone `.exe`:
```bash
pyinstaller --noconsole --onefile --icon=favicon.ico --add-data "frontend/dist;frontend/dist" --name NeoReset resetready.py
```

---

## Usage Guide
1. **Scan**: Let NeoReset map your entire system environment.
2. **Customize**: Hand-pick the apps, files, and settings you can't live without.
3. **Refine**: Use the **Guide** tab to add your personal notes or instructions.
4. **Migrate**: Select your external drive and watch the real-time progress as your "Lifeboat" is prepared.
5. **Restore**: After your Windows reset, run the `Restore_Apps.ps1` from your backup folder.

---

## License
Distributed under the MIT License. See `LICENSE` for more information.

