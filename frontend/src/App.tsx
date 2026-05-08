import React, { useEffect, useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Command, HardDrive, Layout,
  Settings2, ShieldCheck,
  Search, CheckCircle2,
  Folder, PlayCircle, Loader2, FileText,
  Monitor, Package, Edit3,
  RefreshCcw, Cpu, MemoryStick,
  ArrowRight, CircleCheck,
} from 'lucide-react';
import './index.css';
import FilesView from './components/FilesView';

// --- Types ---

declare global {
  interface Window {
    pywebview?: any;
    onBackupProgress?: (progress: number, currentFile: string) => void;
    onBackupComplete?: (ok: number, fail: number) => void;
  }
}

// --- Shared Helpers ---

const getAppColor = (name: string): string => {
  const colors = [
    '212, 113, 78',
    '90, 140, 230',
    '150, 90, 210',
    '200, 160, 60',
    '60, 180, 150',
    '220, 80, 100',
    '80, 180, 100',
  ];
  const idx = (name.charCodeAt(0) + (name.charCodeAt(1) || 0)) % colors.length;
  return colors[idx];
};

const Checkbox = ({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) => (
  <motion.button
    onClick={(e) => { e.stopPropagation(); onChange(!checked); }}
    animate={{ scale: checked ? [1, 1.2, 1] : 1 }}
    transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
    style={{
      width: 17, height: 17,
      borderRadius: 5,
      border: `1.5px solid ${checked ? 'var(--accent)' : 'rgba(255,255,255,0.15)'}`,
      background: checked ? 'var(--accent)' : 'transparent',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      flexShrink: 0, cursor: 'pointer',
      transition: 'background 0.2s ease, border-color 0.2s ease', padding: 0,
    }}
  >
    {checked && (
      <motion.svg width="9" height="7" viewBox="0 0 9 7" fill="none"
        initial={{ opacity: 0, scale: 0.5 }} animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.15 }}
      >
        <path d="M1 3.5L3.5 6L8 1" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      </motion.svg>
    )}
  </motion.button>
);

// --- Page Transition Wrapper ---

const pageVariants = {
  initial: { opacity: 0, y: 6, filter: 'blur(3px)' },
  animate: {
    opacity: 1, y: 0, filter: 'blur(0px)',
    transition: { duration: 0.35, ease: [0.16, 1, 0.3, 1] as any }
  },
  exit: {
    opacity: 0, y: -4, filter: 'blur(2px)',
    transition: { duration: 0.2, ease: [0.4, 0, 1, 1] as any }
  },
};

const PageWrap = ({ children, className, style }: { children: React.ReactNode; className?: string; style?: React.CSSProperties }) => (
  <motion.div
    variants={pageVariants}
    initial="initial" animate="animate" exit="exit"
    style={style}
    className={className}
  >
    {children}
  </motion.div>
);

// ── DASHBOARD CARD ─────────────────────────────────────────────────────────

const DashboardCard = ({ children, style, ambient, className }: any) => {
  const cardRef = React.useRef<HTMLDivElement>(null);

  const handleMouseMove = React.useCallback((e: React.MouseEvent) => {
    if (!cardRef.current) return;
    const r = cardRef.current.getBoundingClientRect();
    cardRef.current.style.setProperty('--mouse-x', `${((e.clientX - r.left) / r.width) * 100}%`);
    cardRef.current.style.setProperty('--mouse-y', `${((e.clientY - r.top) / r.height) * 100}%`);
  }, []);

  return (
    <div
      ref={cardRef}
      onMouseMove={handleMouseMove}
      className={`viz-card ${className || ''}`}
      data-ambient={ambient}
      style={{ 
        ...style, 
        cursor: 'default',
        padding: '32px',
        borderRadius: 24,
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      {children}
    </div>
  );
};

// ─── DASHBOARD VIEW ─────────────────────────────────────────────────────────

const DashboardView = ({ sysInfo, selections }: any) => {
  const totalSelected = selections.software.length + selections.files.size + selections.configs.length;

  const stats = [
    { label: 'Software', value: selections.software.length, icon: <Package size={15} />, color: '90, 140, 230' },
    { label: 'Files & folders', value: selections.files.size, icon: <Folder size={15} />, color: '200, 160, 60' },
    { label: 'Configs', value: selections.configs.length, icon: <Settings2 size={15} />, color: '60, 180, 150' },
  ];

  return (
    <PageWrap
      style={{ width: '100%', maxWidth: 1080, margin: '0 auto', padding: '80px 40px 60px' }}
    >
      {/* Header */}
      <header style={{ marginBottom: 60 }}>
        <div style={{
          display: 'inline-flex', alignItems: 'center', gap: 6,
          padding: '4px 10px', borderRadius: 99,
          background: 'rgba(255,255,255,0.03)', border: '1px solid var(--border)',
          color: 'var(--text-secondary)', fontSize: 11, fontWeight: 600,
          marginBottom: 20, textTransform: 'uppercase', letterSpacing: '0.05em'
        }}>
          <ShieldCheck size={12} style={{ color: 'var(--success)' }} /> System secured
        </div>
        <h1 style={{
          fontFamily: "'Source Serif 4', Georgia, serif",
          fontSize: 52, fontWeight: 600,
          letterSpacing: '-0.04em', lineHeight: 1.05,
          color: 'var(--text-primary)', margin: 0,
        }}>
          The Ultimate<br />NeoReset Suite.
        </h1>
        <p style={{
          fontSize: 15, color: 'var(--text-secondary)',
          marginTop: 20, lineHeight: 1.6, maxWidth: 480,
        }}>
          Selections are saved automatically. You can close the app and return to your migration anytime.
        </p>
      </header>

      <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 0.8fr', gap: 20 }}>
        {/* Device card — refined Anthropic style */}
        <DashboardCard
          ambient={1}
          style={{
            backgroundImage: `radial-gradient(ellipse at 0% 0%, rgba(90,140,230,0.09) 0%, transparent 70%)`,
          }}>
          <div style={{
            width: 44, height: 44, borderRadius: 14,
            background: 'rgba(255,255,255,0.03)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            color: 'var(--text-secondary)', marginBottom: 24,
            border: '1px solid var(--border)',
          }}>
            <Monitor size={20} />
          </div>

          <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: 10 }}>
            Device Identity
          </div>
          <div style={{
            fontFamily: "'Source Serif 4', Georgia, serif",
            fontSize: 28, fontWeight: 600, color: 'var(--text-primary)', letterSpacing: '-0.02em', marginBottom: 16
          }}>
            {sysInfo?.PC || 'KRYPTOV'}
          </div>
          
          <div style={{ display: 'flex', gap: 32, marginTop: 'auto' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div style={{ fontSize: 11, color: 'var(--text-dim)', fontWeight: 600, textTransform: 'uppercase', display: 'flex', alignItems: 'center', gap: 6 }}>
                <ShieldCheck size={11} style={{ opacity: 0.6 }} /> OS
              </div>
              <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>{sysInfo?.OSName || 'Windows 11'}</div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div style={{ fontSize: 11, color: 'var(--text-dim)', fontWeight: 600, textTransform: 'uppercase', display: 'flex', alignItems: 'center', gap: 6 }}>
                <Cpu size={11} style={{ opacity: 0.6 }} /> Processor
              </div>
              <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>{sysInfo?.CPU?.split(' ')[0] || 'AMD Processor'}</div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div style={{ fontSize: 11, color: 'var(--text-dim)', fontWeight: 600, textTransform: 'uppercase', display: 'flex', alignItems: 'center', gap: 6 }}>
                <MemoryStick size={11} style={{ opacity: 0.6 }} /> Memory
              </div>
              <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>{sysInfo?.TotalRAM || '16'} GB RAM</div>
            </div>
          </div>
        </DashboardCard>

        {/* Selection summary card — refined Anthropic style */}
        <DashboardCard
          ambient={0}
          style={{
            backgroundImage: `radial-gradient(ellipse at 100% 0%, rgba(212,113,78,0.12) 0%, transparent 70%)`,
          }}>
          <div style={{
            width: 44, height: 44, borderRadius: 14,
            background: 'rgba(255,255,255,0.03)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            color: 'var(--text-secondary)', marginBottom: 24,
            border: '1px solid var(--border)',
          }}>
            <Layout size={20} />
          </div>

          <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: 20 }}>
            Current Manifest
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
            {stats.map(({ label, value, icon, color }) => (
              <div
                key={label}
                style={{
                  display: 'flex', alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '12px 0',
                  borderBottom: '1px solid var(--border-subtle)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13, color: 'var(--text-secondary)' }}>
                  <span style={{ color: `rgba(${color}, 0.8)`, display: 'flex' }}>{icon}</span>
                  {label}
                </div>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 4 }}>
                  <span style={{ fontSize: 15, fontWeight: 700, color: value > 0 ? 'var(--text-primary)' : 'var(--text-dim)' }}>
                    {value}
                  </span>
                  <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-dim)' }}>
                    {label === 'Software' ? 'Packages' : label === 'Configs' ? 'Categories' : 'Nodes'}
                  </span>
                </div>
              </div>
            ))}
          </div>

          {totalSelected === 0 && (
            <p style={{ fontSize: 12, color: 'var(--text-dim)', marginTop: 20, fontStyle: 'italic' }}>
              No items selected for migration yet.
            </p>
          )}
        </DashboardCard>
      </div>
    </PageWrap>
  );
};

// ─── SOFTWARE VIEW ───────────────────────────────────────────────────────────

const SoftwareView = ({ apps, selections, onToggle }: any) => {
  const [search, setSearch] = useState('');
  const filtered = useMemo(
    () => apps.filter((a: any) => a.Name.toLowerCase().includes(search.toLowerCase())),
    [apps, search]
  );

  return (
    <PageWrap
      style={{ width: '100%', maxWidth: 1080, margin: '0 auto', padding: '80px 40px 60px' }}
    >
      <header style={{ marginBottom: 32 }}>
        <h2 style={{
          fontFamily: "'Source Serif 4', Georgia, serif",
          fontSize: 36, fontWeight: 600,
          letterSpacing: '-0.03em', color: 'var(--text-primary)', margin: 0,
        }}>Software Manifest</h2>
        <p style={{ fontSize: 13, color: 'var(--text-dim)', marginTop: 8 }}>
          {selections.length > 0
            ? <><span style={{ color: 'var(--accent)', fontWeight: 600 }}>{selections.length}</span> app{selections.length !== 1 ? 's' : ''} selected</>
            : <>{apps.length} apps detected in system</>
          }
        </p>
      </header>

      {/* Search */}
      <div style={{ position: 'relative', marginBottom: 32 }}>
        <Search size={14} style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-dim)', pointerEvents: 'none' }} />
        <input
          type="text"
          placeholder="Search software packages…"
          value={search}
          onChange={e => setSearch(e.target.value)}
          style={{
            width: '100%', background: 'var(--bg-secondary)',
            border: '1px solid var(--border)', borderRadius: 12,
            padding: '14px 14px 14px 42px', fontSize: 13,
            color: 'var(--text-primary)', outline: 'none',
            fontFamily: 'inherit', boxSizing: 'border-box' as const,
            transition: 'all 0.2s cubic-bezier(0.16, 1, 0.3, 1)',
            boxShadow: 'inset 0 1px 0 rgba(0,0,0,0.1)',
          }}
        />
      </div>

      <div style={{
        maxHeight: 600, overflowY: 'auto', paddingRight: 4,
        display: 'flex', flexDirection: 'column', gap: 32,
      }} className="no-scrollbar">
        {(() => {
          const groups: { [key: string]: any[] } = {};
          filtered.forEach((app: any) => {
            const char = app.Name.trim()[0].toUpperCase();
            if (!groups[char]) groups[char] = [];
            groups[char].push(app);
          });
          const sortedGroups = Object.entries(groups).sort(([a], [b]) => a.localeCompare(b));

          return sortedGroups.map(([char, groupApps]) => (
            <div key={char}>
              <div style={{
                fontSize: 11, fontWeight: 700, color: 'var(--text-dim)',
                letterSpacing: '0.1em', marginBottom: 14, paddingLeft: 4,
                textTransform: 'uppercase',
              }}>
                {char}
              </div>
              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(2, 1fr)',
                gap: 8,
              }}>
                {groupApps.map((app: any, i: number) => {
                  const isSelected = selections.includes(app.Name);
                  const rgb = getAppColor(app.Name);
                  const initial = app.Name.replace('$', '').trim()[0]?.toUpperCase() || '?';
                  return (
                    <div
                      key={i}
                      onClick={() => onToggle(app.Name)}
                      className="btn-lift"
                      style={{
                        display: 'flex', alignItems: 'center', gap: 12,
                        padding: '12px 16px', borderRadius: 12, cursor: 'pointer',
                        border: '1px solid var(--border)',
                        background: isSelected
                          ? `radial-gradient(ellipse at 0% 50%, rgba(${rgb}, 0.05) 0%, transparent 70%), var(--bg-secondary)`
                          : 'rgba(255,255,255,0.01)',
                        transition: 'all 0.2s var(--ease-out-expo)', userSelect: 'none' as const,
                        position: 'relative' as const,
                        borderColor: isSelected ? `rgba(${rgb}, 0.3)` : 'var(--border)',
                        boxShadow: isSelected ? `0 4px 12px rgba(0,0,0,0.1)` : 'none',
                      }}
                    >
                      <div style={{
                        width: 32, height: 32, borderRadius: 8, flexShrink: 0,
                        background: 'rgba(255,255,255,0.03)',
                        border: '1px solid var(--border)',
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        fontSize: 12, fontWeight: 700, color: `rgba(${rgb}, 0.9)`,
                      }}>
                        {initial}
                      </div>

                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{
                          fontSize: 13, color: isSelected ? 'var(--text-primary)' : 'var(--text-secondary)',
                          fontWeight: isSelected ? 600 : 400,
                          lineHeight: 1.3,
                          display: '-webkit-box',
                          WebkitLineClamp: 2,
                          WebkitBoxOrient: 'vertical',
                          overflow: 'hidden',
                          wordBreak: 'break-word',
                        }}>
                          {app.Name}
                        </div>
                      </div>

                      <div style={{ fontSize: 10, color: 'var(--text-dim)', fontWeight: 600, marginRight: 8 }}>
                        {app.Size > 0 ? `${app.Size}MB` : 'NATIVE'}
                      </div>

                      <Checkbox checked={isSelected} onChange={() => onToggle(app.Name)} />
                    </div>
                  );
                })}
              </div>
            </div>
          ));
        })()}
      </div>

      {filtered.length === 0 && (
        <div style={{ padding: '60px 0', textAlign: 'center', color: 'var(--text-dim)', fontSize: 13 }}>
          No software found matching "{search}"
        </div>
      )}
    </PageWrap>
  );
};

// ─── CONFIGS VIEW ────────────────────────────────────────────────────────────

const ConfigsView = ({ categories, selections, onToggle }: any) => {
  if (!categories) return (
    <div style={{ padding: '80px 0', textAlign: 'center', color: 'var(--text-dim)', fontSize: 13 }}>
      Detecting system environment…
    </div>
  );

  const allItems = Object.values(categories).flatMap((cat: any) => cat.items);
  const selectedCount = selections.length;
  const availableCount = (allItems as any[]).filter((i: any) => i.exists).length;

  return (
    <PageWrap
      style={{ width: '100%', maxWidth: 1080, margin: '0 auto', padding: '80px 40px 60px' }}
    >
      <header style={{ marginBottom: 40 }}>
        <h2 style={{
          fontFamily: "'Source Serif 4', Georgia, serif",
          fontSize: 36, fontWeight: 600,
          letterSpacing: '-0.03em', color: 'var(--text-primary)',
          lineHeight: 1.15, margin: 0,
        }}>Config Manifest</h2>
        <p style={{ fontSize: 13, color: 'var(--text-dim)', marginTop: 6 }}>
          <span style={{ color: 'var(--accent)', fontWeight: 600 }}>{selectedCount}</span> of {availableCount} available configs selected
        </p>
      </header>

      <div style={{ 
        display: 'flex', flexDirection: 'column', gap: 36,
        maxHeight: 600, overflowY: 'auto', paddingRight: 4
      }} className="no-scrollbar">
        {Object.entries(categories).map(([name, cat]: [string, any], i) => {
          const existingItems = cat.items.filter((item: any) => item.exists);
          const missingItems = cat.items.filter((item: any) => !item.exists);
          const categorySelected = existingItems.filter((item: any) => selections.includes(item.label)).length;

          return (
            <motion.section
              key={i}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, delay: i * 0.05, ease: [0.22, 1, 0.36, 1] }}
            >
              {/* Category header — floating surface */}
              <div style={{
                display: 'flex', alignItems: 'center',
                justifyContent: 'space-between',
                padding: '12px 16px',
                borderRadius: 14,
                background: 'var(--bg-secondary)',
                border: '1px solid var(--border)',
                marginBottom: 8,
                boxShadow: '0 2px 8px rgba(0,0,0,0.15), inset 0 1px 0 rgba(255,255,255,0.03)',
              }}>
                <div style={{ display: 'flex', alignItems: 'center' }}>
                  <span style={{
                    fontFamily: "'Source Serif 4', Georgia, serif",
                    fontSize: 14, fontWeight: 600, color: 'var(--text-primary)', letterSpacing: '-0.01em',
                  }}>
                    {name}
                  </span>
                </div>
                {categorySelected > 0 && (
                  <div style={{
                    display: 'flex', alignItems: 'center', gap: 5,
                    padding: '3px 9px', borderRadius: 99,
                    background: 'var(--accent-soft)', border: '1px solid var(--accent-border)',
                    fontSize: 11, fontWeight: 600, color: 'var(--accent)',
                  }}>
                    <CheckCircle2 size={10} />
                    {categorySelected}
                  </div>
                )}
              </div>

              {/* Config rows */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 2, paddingLeft: 4 }}>
                {existingItems.map((item: any, j: number) => {
                  const isSelected = selections.includes(item.label);
                  return (
                    <div
                      key={j}
                      onClick={() => onToggle(item.label)}
                      style={{
                        display: 'flex', alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '12px 14px',
                        borderRadius: 12,
                        border: `1px solid ${isSelected ? 'var(--accent-border)' : 'transparent'}`,
                        borderLeft: isSelected
                          ? '3px solid var(--accent)'
                          : '3px solid transparent',
                        background: isSelected
                          ? 'radial-gradient(ellipse at 0% 50%, rgba(212,113,78,0.09) 0%, transparent 70%), var(--bg-secondary)'
                          : 'transparent',
                        cursor: 'pointer',
                        transition: 'all 0.2s cubic-bezier(0.16, 1, 0.3, 1)',
                        userSelect: 'none' as const,
                        boxShadow: isSelected ? '0 0 20px rgba(212,113,78,0.06)' : 'none',
                      }}
                      onMouseEnter={e => { if (!isSelected) (e.currentTarget as HTMLElement).style.background = 'var(--bg-hover)'; }}
                      onMouseLeave={e => { if (!isSelected) (e.currentTarget as HTMLElement).style.background = 'transparent'; }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <Checkbox checked={isSelected} onChange={() => onToggle(item.label)} />
                        <span style={{
                          fontSize: 13,
                          color: isSelected ? 'var(--text-primary)' : 'var(--text-secondary)',
                          fontWeight: isSelected ? 500 : 400,
                          transition: 'color 0.15s',
                        }}>
                          {item.label}
                        </span>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span style={{
                          fontSize: 10, fontWeight: 500, letterSpacing: '0.04em',
                          color: 'var(--text-dim)', opacity: 0.7,
                        }}>
                          {isSelected ? 'SYNCED' : 'AVAILABLE'}
                        </span>
                        <div style={{
                          width: 6, height: 6, borderRadius: 99,
                          background: isSelected ? 'var(--accent)' : 'var(--success)',
                          opacity: isSelected ? 0.9 : 0.3,
                          transition: 'all 0.2s',
                          flexShrink: 0,
                          boxShadow: isSelected ? '0 0 6px rgba(212,113,78,0.4)' : 'none',
                        }} />
                      </div>
                    </div>
                  );
                })}

                {/* Unavailable items */}
                {missingItems.map((item: any, j: number) => (
                  <div
                    key={`missing-${j}`}
                    style={{
                      display: 'flex', alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '10px 14px', borderRadius: 12,
                      opacity: 0.25, cursor: 'not-allowed',
                      userSelect: 'none' as const,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <div style={{
                        width: 17, height: 17, borderRadius: 5,
                        border: '1.5px solid var(--border-active)',
                        flexShrink: 0,
                      }} />
                      <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                        {item.label}
                      </span>
                    </div>
                    <span style={{ fontSize: 10, color: 'var(--text-dim)', letterSpacing: '0.04em' }}>
                      NOT FOUND
                    </span>
                  </div>
                ))}
              </div>
            </motion.section>
          );
        })}
      </div>
    </PageWrap>
  );
};

// ─── CHECKLIST VIEW ──────────────────────────────────────────────────────────

const ChecklistView = ({ data, selections, editedMd, setEditedMd }: any) => {
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (editedMd === null) {
      const gen = async () => {
        setLoading(true);
        try {
          if (window.pywebview?.api) {
            const res = await window.pywebview.api.generate_checklist_md(data, { Configs: selections.configs });
            setEditedMd(res || '# Recovery Guide\n\nNo data available yet. Select items in the other tabs first.');
          }
        } catch {
          setEditedMd('# Recovery Guide\n\nFailed to generate checklist. Try clicking Regenerate.');
        } finally { setLoading(false); }
      };
      gen();
    }
  }, [data, selections, editedMd]);

  const now = new Date();
  const timestamp = `${now.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })} · ${now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}`;

  return (
    <PageWrap
      style={{
        width: '100%', maxWidth: 780, margin: '0 auto',
        height: '100%', display: 'flex', flexDirection: 'column',
        justifyContent: 'center', padding: '0 40px'
      }}
    >
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 28, gap: 16 }}>
        <div>
          <h2 style={{
            fontFamily: "'Source Serif 4', Georgia, serif",
            fontSize: 30, fontWeight: 600,
            letterSpacing: '-0.03em', color: 'var(--text-primary)', margin: 0,
          }}>Recovery guide</h2>
          <p style={{ fontSize: 13, color: 'var(--text-dim)', marginTop: 6 }}>
            Editable markdown — your post-reset checklist
          </p>
        </div>
        <button
          className="btn-lift"
          onClick={() => setEditedMd(null)}
          style={{
            display: 'flex', alignItems: 'center', gap: 7,
            padding: '8px 16px', borderRadius: 12,
            border: '1px solid var(--border)',
            background: 'var(--bg-secondary)',
            color: 'var(--text-secondary)',
            fontSize: 12.5, fontWeight: 500, cursor: 'pointer',
            fontFamily: 'inherit',
            flexShrink: 0, whiteSpace: 'nowrap' as const,
          }}
          onMouseEnter={e => { (e.currentTarget.style.borderColor = 'var(--border-active)'); (e.currentTarget.style.color = 'var(--text-primary)'); }}
          onMouseLeave={e => { (e.currentTarget.style.borderColor = 'var(--border)'); (e.currentTarget.style.color = 'var(--text-secondary)'); }}
        >
          <RefreshCcw size={12} /> Regenerate
        </button>
      </div>

      {/* Editor card */}
      <div style={{
        background: 'var(--bg-secondary)', border: '1px solid var(--border)',
        borderRadius: 20, overflow: 'hidden',
        display: 'flex', flexDirection: 'column', height: 640,
        boxShadow: '0 12px 48px rgba(0,0,0,0.4), inset 0 1px 0 rgba(255,255,255,0.03)',
      }}>
        {/* Toolbar */}
        <div style={{
          padding: '14px 20px',
          borderBottom: '1px solid var(--border)',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          background: 'rgba(255,255,255,0.02)',
          flexShrink: 0,
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
            <Edit3 size={13} style={{ color: 'var(--accent)' }} />
            <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-secondary)', letterSpacing: '0.01em' }}>Editor</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ fontSize: 11, color: 'var(--text-dim)', fontFamily: 'monospace' }}>{timestamp}</span>
            <div style={{
              padding: '3px 8px', borderRadius: 7,
              background: 'rgba(212,113,78,0.1)', border: '1px solid rgba(212,113,78,0.2)',
              fontSize: 10, fontWeight: 700, color: 'var(--accent)', letterSpacing: '0.05em',
            }}>
              MARKDOWN
            </div>
          </div>
        </div>

        {loading ? (
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 12 }}>
            <Loader2 size={24} style={{ color: 'var(--text-dim)', animation: 'spin 1s linear infinite' }} />
            <span style={{ fontSize: 12, color: 'var(--text-dim)' }}>Generating your recovery guide…</span>
          </div>
        ) : (
          <textarea
            value={editedMd || ''}
            onChange={e => setEditedMd(e.target.value)}
            placeholder="Composing your recovery document…"
            className="no-scrollbar"
            style={{
              flex: 1, background: 'transparent',
              padding: '24px 28px',
              fontFamily: "'SF Mono', 'Fira Code', 'Cascadia Code', monospace",
              fontSize: 13, lineHeight: 1.8,
              color: 'var(--text-secondary)',
              outline: 'none', resize: 'none', border: 'none',
              overflowY: 'auto',
            }}
          />
        )}

        {/* Bottom bar */}
        <div style={{
          padding: '8px 18px',
          borderTop: '1px solid var(--border-subtle)',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          background: 'var(--bg-active)',
          flexShrink: 0,
        }}>
          <span style={{ fontSize: 10.5, color: 'var(--text-dim)' }}>
            {editedMd ? `${editedMd.split('\n').length} lines · ${editedMd.length} chars` : 'Empty'}
          </span>
          <span style={{ fontSize: 10.5, color: 'var(--text-dim)' }}>UTF-8</span>
        </div>
      </div>
    </PageWrap>
  );
};

// ─── BACKUP / MIGRATE VIEW ───────────────────────────────────────────────────

const BackupView = ({ selections, data, editedMd, status, progress, currentFile, results, log, onStartBackup }: any) => {
  const [drives, setDrives] = useState<any[]>([]);
  const [selectedDrive, setSelectedDrive] = useState<string>('');
  const logEndRef = React.useRef<HTMLDivElement>(null);

  useEffect(() => {
    const fetch = async () => {
      if (window.pywebview?.api) {
        const res = await window.pywebview.api.get_drives();
        setDrives(res || []);
        if (res?.length > 0) setSelectedDrive(res[0].letter);
      }
    };
    fetch();
  }, []);

  useEffect(() => { logEndRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [log]);

  const handleBackup = async () => {
    // Immediate feedback: start the UI state change
    onStartBackup(selectedDrive);
  };

  const migrationStats = [
    { label: 'Software', value: selections.software.length, icon: <Package size={15} />, color: '90, 140, 230', suffix: 'apps' },
    { label: 'Files', value: selections.files.size, icon: <Folder size={15} />, color: '200, 160, 60', suffix: 'items' },
    { label: 'Configs', value: selections.configs.length, icon: <Settings2 size={15} />, color: '60, 180, 150', suffix: 'items' },
  ];

  return (
    <PageWrap
      style={{ width: '100%', maxWidth: 540, margin: '0 auto', padding: '64px 28px 40px' }}
    >
      <header style={{ marginBottom: 36 }}>
        <h2 style={{
          fontFamily: "'Source Serif 4', Georgia, serif",
          fontSize: 30, fontWeight: 600, letterSpacing: '-0.03em',
          color: 'var(--text-primary)', margin: 0,
        }}>Migrate</h2>
        <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 8, lineHeight: 1.65 }}>
          Back up your files, generate a recovery guide, and create the auto-restorer script.
        </p>
      </header>

      {status === 'idle' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
          {/* Migration summary stats */}
          <div>
            <div style={{ fontSize: 11, fontWeight: 600, textTransform: 'uppercase' as const, letterSpacing: '0.08em', color: 'var(--text-dim)', marginBottom: 10 }}>
              What's being migrated
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
              {migrationStats.map(({ label, value, icon, color }) => (
                <div
                  key={label}
                  style={{
                    background: 'var(--bg-card)',
                    backgroundImage: `radial-gradient(ellipse at 50% 0%, rgba(${color}, 0.15) 0%, transparent 70%)`,
                    border: `1px solid rgba(${color}, 0.15)`,
                    borderRadius: 14, padding: '16px 14px',
                    textAlign: 'center' as const,
                    boxShadow: '0 4px 12px rgba(0,0,0,0.2)',
                  }}
                >
                  <div style={{
                    width: 32, height: 32, borderRadius: 10, margin: '0 auto 10px',
                    background: `rgba(${color}, 0.14)`,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    color: `rgba(${color}, 1)`,
                  }}>
                    {icon}
                  </div>
                  <div style={{ fontSize: 22, fontWeight: 700, color: value > 0 ? 'var(--text-primary)' : 'var(--text-dim)', letterSpacing: '-0.03em', lineHeight: 1 }}>
                    {value}
                  </div>
                  <div style={{ fontSize: 10.5, color: 'var(--text-dim)', marginTop: 4 }}>
                    {label}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* System & Guide Info (Using data and editedMd) */}
          <div style={{ 
            background: 'rgba(212,113,78,0.04)', 
            border: '1px dashed rgba(212,113,78,0.2)', 
            borderRadius: 14, 
            padding: '12px 16px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div style={{ color: 'var(--accent)', opacity: 0.8 }}><ShieldCheck size={16} /></div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                Preparing backup for <strong style={{ color: 'var(--text-primary)' }}>{data?.user_info?.hostname || 'System'}</strong>
              </div>
            </div>
            {editedMd ? (
              <div style={{ fontSize: 10, background: 'var(--accent)', color: 'white', padding: '2px 8px', borderRadius: 20, fontWeight: 600 }}>
                CUSTOM GUIDE
              </div>
            ) : (
              <div style={{ fontSize: 10, border: '1px solid var(--border)', color: 'var(--text-dim)', padding: '2px 8px', borderRadius: 20 }}>
                AUTO GUIDE
              </div>
            )}
          </div>

          {/* Destination */}
          <div>
            <div style={{ fontSize: 11, fontWeight: 600, textTransform: 'uppercase' as const, letterSpacing: '0.08em', color: 'var(--text-dim)', marginBottom: 10 }}>
              Destination
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {drives.map((d, i) => {
                const isSel = selectedDrive === d.letter;
                const usedPct = Math.round(((d.total_gb - d.free_gb) / d.total_gb) * 100);
                return (
                  <button
                    key={i}
                    onClick={() => setSelectedDrive(d.letter)}
                    className="btn-lift"
                    style={{
                      width: '100%', display: 'flex', alignItems: 'center',
                      gap: 14, padding: '14px 16px',
                      borderRadius: 14, textAlign: 'left' as const, cursor: 'pointer',
                      border: `1px solid ${isSel ? 'var(--accent-border)' : 'var(--border)'}`,
                      background: isSel
                        ? 'radial-gradient(ellipse at 0% 50%, rgba(212,113,78,0.1) 0%, transparent 70%), var(--bg-secondary)'
                        : 'var(--bg-secondary)',
                      fontFamily: 'inherit', transition: 'all 0.2s cubic-bezier(0.16, 1, 0.3, 1)',
                      boxShadow: isSel ? '0 4px 12px rgba(0,0,0,0.15), 0 0 0 1px rgba(212,113,78,0.2)' : 'none',
                    }}
                  >
                    <div style={{
                      width: 38, height: 38, borderRadius: 11, flexShrink: 0,
                      background: isSel ? 'rgba(212,113,78,0.15)' : 'var(--bg-active)',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      color: isSel ? 'var(--accent)' : 'var(--text-dim)',
                      transition: 'all 0.15s',
                    }}>
                      <HardDrive size={17} />
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--text-primary)', marginBottom: 4 }}>
                        {d.letter}: Drive
                      </div>
                      <div style={{ height: 4, background: 'var(--bg-active)', borderRadius: 99, overflow: 'hidden' }}>
                        <div style={{
                          height: '100%', borderRadius: 99,
                          width: `${usedPct}%`,
                          background: isSel ? 'linear-gradient(90deg, var(--accent), #E8956E)' : 'var(--text-dim)',
                          transition: 'all 0.3s ease',
                        }} />
                      </div>
                    </div>
                    <div style={{ textAlign: 'right' as const, flexShrink: 0 }}>
                      <div style={{ fontSize: 12.5, fontWeight: 600, color: isSel ? 'var(--text-primary)' : 'var(--text-secondary)' }}>
                        {d.free_gb.toFixed(1)} GB
                      </div>
                      <div style={{ fontSize: 10.5, color: 'var(--text-dim)', marginTop: 1 }}>free</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* CTA */}
          <button
            className="btn-cta-glow"
            onClick={handleBackup}
            style={{
              width: '100%', padding: '16px 20px', borderRadius: 16,
              background: 'linear-gradient(135deg, var(--accent), #E8956E)',
              color: '#fff', border: 'none',
              fontSize: 14.5, fontWeight: 600, cursor: 'pointer',
              fontFamily: 'inherit',
              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
              boxShadow: '0 4px 20px rgba(212,113,78,0.25), 0 8px 32px rgba(0,0,0,0.3)',
              letterSpacing: '-0.01em',
            }}
          >
            Start migration
            <ArrowRight size={15} />
          </button>
        </div>
      )}

      {status === 'running' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
          {/* Progress */}
          <div style={{
            background: 'var(--bg-secondary)', border: '1px solid var(--border)',
            borderRadius: 16, padding: '22px 24px',
            boxShadow: '0 4px 16px rgba(0,0,0,0.15)',
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 12 }}>
              <span style={{ fontSize: 13, fontWeight: 500, color: 'var(--text-secondary)' }}>
                {progress < 5 ? 'Preparing environment…' : progress < 15 ? 'Analyzing selections…' : progress < 30 ? 'Building recovery guide…' : progress < 50 ? 'Securing configuration data…' : 'Transferring files…'}
              </span>
              <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--accent)', fontVariantNumeric: 'tabular-nums' }}>{progress}%</span>
            </div>
            <div style={{ height: 6, background: 'var(--bg-active)', borderRadius: 99, overflow: 'hidden' }}>
              <motion.div
                style={{ height: '100%', background: 'linear-gradient(90deg, var(--accent), #E8956E)', borderRadius: 99 }}
                initial={{ width: 0 }} animate={{ width: `${progress}%` }} transition={{ ease: 'easeOut', duration: 0.4 }}
              />
            </div>
            {currentFile && (
              <div style={{ fontSize: 11, color: 'var(--text-dim)', marginTop: 10, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' as const }}>
                {currentFile}
              </div>
            )}
          </div>

          {/* Log */}
          <div style={{
            background: 'var(--bg-secondary)', border: '1px solid var(--border)',
            borderRadius: 16, overflow: 'hidden', display: 'flex', flexDirection: 'column', height: 280,
          }}>
            <div style={{
              padding: '10px 16px', borderBottom: '1px solid var(--border)',
              background: 'var(--bg-active)', flexShrink: 0,
              display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            }}>
              <span style={{ fontSize: 11, fontWeight: 600, textTransform: 'uppercase' as const, letterSpacing: '0.07em', color: 'var(--text-dim)' }}>Transferring files</span>
              <Loader2 size={11} style={{ color: 'var(--accent)', animation: 'spin 1s linear infinite' }} />
            </div>
            <div style={{ flex: 1, overflowY: 'auto', padding: '12px 16px', display: 'flex', flexDirection: 'column', gap: 5 }}>
              {log.map((item: string, i: number) => (
                <motion.div key={i} initial={{ opacity: 0, x: -4 }} animate={{ opacity: 1, x: 0 }}
                  style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 11.5, color: 'var(--text-secondary)', fontFamily: 'monospace' }}>
                  <span style={{ color: 'var(--success)', flexShrink: 0 }}>✓</span>
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' as const }}>{item}</span>
                </motion.div>
              ))}
              <div ref={logEndRef} />
            </div>
          </div>
        </div>
      )}

      {(status === 'complete' || status === 'done') && (
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
          style={{ textAlign: 'center' as const, padding: '56px 0' }}
        >
          <motion.div
            animate={{ boxShadow: ['0 0 30px rgba(74,158,107,0.1)', '0 0 50px rgba(74,158,107,0.2)', '0 0 30px rgba(74,158,107,0.1)'] }}
            transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }}
            style={{
              width: 68, height: 68, borderRadius: 20,
              background: 'rgba(74,158,107,0.12)', border: '1px solid rgba(74,158,107,0.25)',
              display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 24px',
            }}
          >
            <CircleCheck size={32} style={{ color: 'var(--success)' }} />
          </motion.div>
          <div style={{
            fontFamily: "'Source Serif 4', Georgia, serif",
            fontSize: 22, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 10, letterSpacing: '-0.03em',
          }}>Migration complete</div>
          <div style={{ fontSize: 13, color: 'var(--text-dim)', marginBottom: 32, lineHeight: 1.6 }}>
            <span style={{ color: 'var(--success)', fontWeight: 600 }}>{results?.ok ?? 0}</span> files copied · {' '}
            <span style={{ color: results?.fail > 0 ? '#E8606A' : 'var(--text-dim)' }}>{results?.fail ?? 0}</span> failed
          </div>
          <button
            className="btn-lift"
            onClick={() => window.location.reload()}
            style={{
              fontSize: 13, color: 'var(--text-secondary)', background: 'var(--bg-secondary)',
              border: '1px solid var(--border)', borderRadius: 12,
              padding: '10px 22px', cursor: 'pointer', fontFamily: 'inherit',
            }}
            onMouseEnter={e => (e.currentTarget.style.borderColor = 'var(--border-active)')}
            onMouseLeave={e => (e.currentTarget.style.borderColor = 'var(--border)')}
          >
            Start new session
          </button>
        </motion.div>
      )}
    </PageWrap>
  );
};

// ─── DYNAMIC PILL NAV ────────────────────────────────────────────────────────

const DynamicPill = ({ activeTab, setActiveTab }: any) => {
  const tabs = [
    { id: 'dashboard', icon: <Layout size={16} />, label: 'Home' },
    { id: 'software', icon: <Package size={16} />, label: 'Apps' },
    { id: 'files', icon: <Folder size={16} />, label: 'Files' },
    { id: 'configs', icon: <Settings2 size={16} />, label: 'Configs' },
    { id: 'checklist', icon: <FileText size={16} />, label: 'Guide' },
    { id: 'backup', icon: <PlayCircle size={16} />, label: 'Migrate' },
  ];

  return (
    <div className="fixed bottom-8 left-1/2 -translate-x-1/2 z-50">
      <motion.div
        layout
        transition={{ type: 'spring', stiffness: 320, damping: 28 }}
        className="backdrop-blur-2xl p-1 flex gap-0.5 rounded-2xl border border-[var(--border)]"
        style={{
          background: 'rgba(28, 28, 27, 0.85)',
          boxShadow: '0 8px 32px rgba(0,0,0,0.4), 0 0 0 1px rgba(255,255,255,0.03), inset 0 1px 0 rgba(255,255,255,0.04)',
        }}
      >
        {tabs.map(tab => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`relative flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl transition-all duration-200 group ${
                isActive
                  ? 'text-[var(--text-primary)]'
                  : 'text-[var(--text-dim)] hover:text-[var(--text-secondary)] hover:bg-[rgba(255,255,255,0.04)]'
              }`}
            >
              {isActive && (
                <motion.div
                  layoutId="pill-active"
                  className="absolute inset-0 rounded-xl"
                  style={{
                    background: 'var(--bg-active)',
                    boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.04), 0 1px 3px rgba(0,0,0,0.2)',
                  }}
                  transition={{ type: 'spring', bounce: 0.08, duration: 0.5 }}
                />
              )}
              <span className="relative z-10" style={{ transition: 'color 0.2s' }}>{tab.icon}</span>
              <AnimatePresence>
                {isActive && (
                  <motion.span
                    initial={{ opacity: 0, width: 0, x: -4 }}
                    animate={{ opacity: 1, width: 'auto', x: 0 }}
                    exit={{ opacity: 0, width: 0, x: -4 }}
                    transition={{ type: 'spring', stiffness: 320, damping: 28 }}
                    className="relative z-10 text-xs font-medium pr-0.5 whitespace-nowrap overflow-hidden"
                  >
                    {tab.label}
                  </motion.span>
                )}
              </AnimatePresence>
            </button>
          );
        })}
      </motion.div>
    </div>
  );
};

// ─── MAIN APP ────────────────────────────────────────────────────────────────

function App() {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [editedMd, setEditedMd] = useState<string | null>(null);
  const [selections, setSelections] = useState({
    software: [] as string[],
    files: new Set<string>(),
    configs: [] as string[],
  });

  const [migrationStatus, setMigrationStatus] = useState<'idle' | 'running' | 'complete'>('idle');
  const [migrationProgress, setMigrationProgress] = useState(0);
  const [migrationCurrentFile, setMigrationCurrentFile] = useState('');
  const [migrationResults, setMigrationResults] = useState<any>(null);
  const [migrationLog, setMigrationLog] = useState<string[]>([]);

  useEffect(() => {
    const init = async () => {
      const startScan = async () => {
        if (!window.pywebview?.api) return;
        const res = await window.pywebview.api.scan_all();
        const drives = await window.pywebview.api.get_drives();
        const saved = await window.pywebview.api.load_selections();
        if (saved) {
          setSelections({
            software: saved.software || [],
            files: new Set(saved.files || []),
            configs: saved.configs || [],
          });
        }
        setData({ ...res, drives });
        setLoading(false);

        // Staggered background pre-fetch to avoid CPU/IO spike on startup
        if (drives && drives.length > 0) {
          setTimeout(() => {
            window.pywebview.api.prefetch_sizes(drives.map((d: any) => d.path));
          }, 2000);
        }
      };

      window.onBackupProgress = (p, f) => {
        setMigrationProgress(p);
        setMigrationCurrentFile(f);
        setMigrationLog(prev => {
          if (prev.length === 0 || prev[prev.length - 1] !== f) {
            const next = [...prev, f];
            if (next.length > 100) return next.slice(next.length - 100);
            return next;
          }
          return prev;
        });
      };
      window.onBackupComplete = (ok, fail) => {
        setMigrationStatus('complete');
        setMigrationResults({ ok, fail });
      };

      if (window.pywebview?.api) {
        startScan();
      } else {
        window.addEventListener('pywebviewready', startScan);
      }
    };
    init();
  }, []);

  useEffect(() => {
    if (window.pywebview?.api && !loading) {
      window.pywebview.api.save_selections({
        software: selections.software,
        files: Array.from(selections.files),
        configs: selections.configs,
      });
    }
  }, [selections, loading]);

  const toggleSelection = (key: 'software' | 'configs', id: string) => {
    setSelections(prev => {
      const list = prev[key];
      const next = list.includes(id) ? list.filter(i => i !== id) : [...list, id];
      setEditedMd(null);
      return { ...prev, [key]: next };
    });
  };



  const toggleFilePath = (path: string) => {
    // Normalize to forward slashes
    let normalized = path.replace(/\\/g, '/');
    // Drive roots (C:/, D:/, C:\) must keep their trailing slash.
    // "C:/" → "C:/"  |  "C:" (bare) → "C:/"  |  "C:\\" → "C:/"
    if (/^[A-Za-z]:$/.test(normalized) || /^[A-Za-z]:\/+$/.test(normalized)) {
      normalized = normalized.slice(0, 2) + '/';
    } else {
      normalized = normalized.replace(/\/$/, '');
    }

    // SAFETY: Never allow selecting a bare drive root (e.g. "C:/").
    // Selecting a drive root would cause the entire drive to be migrated.
    if (/^[A-Za-z]:\/$/.test(normalized)) {
      return;
    }

    setSelections(prev => {
      const next = new Set(prev.files);
      // prefix used for child-detection: drive roots already end with '/'
      const prefix = normalized.endsWith('/') ? normalized : normalized + '/';

      if (next.has(normalized)) {
        // Deselect this item and all of its children
        next.delete(normalized);
        for (const p of Array.from(next)) {
          if (p.startsWith(prefix)) next.delete(p);
        }
      } else {
        // Select this item; remove any child paths already in the set
        next.add(normalized);
        for (const p of Array.from(next)) {
          if (p !== normalized && p.startsWith(prefix)) next.delete(p);
        }
      }
      setEditedMd(null);
      return { ...prev, files: next };
    });
  };

  if (loading) return (
    <div className="w-full h-screen flex items-center justify-center bg-[var(--bg-main)]">
      <div className="flex flex-col items-center gap-6">
        <div className="w-10 h-10 relative">
          <div className="absolute inset-0 border-2 border-[var(--border-active)] rounded-full" />
          <div className="absolute inset-0 border-2 border-t-[var(--accent)] rounded-full animate-spin" />
        </div>
        <div className="space-y-1 text-center">
          <div className="text-sm font-medium text-[var(--text-secondary)]">Scanning system</div>
          <div className="text-xs text-[var(--text-dim)]">This may take a moment…</div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="w-full h-screen flex flex-col bg-[var(--bg-main)] text-[var(--text-primary)] overflow-hidden">
      {/* Header */}
      <header className="flex items-center justify-between px-8 py-5 shrink-0 z-10 border-b border-[var(--border-subtle)]">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 bg-[var(--accent)] rounded-lg flex items-center justify-center text-[var(--bg-main)]">
            <Command size={16} />
          </div>
          <span style={{ 
            fontFamily: "'Source Serif 4', Georgia, serif", 
            fontWeight: 700, 
            fontSize: '1.25rem', 
            letterSpacing: '-0.02em',
            color: 'var(--text-primary)'
          }}>NeoReset</span>
        </div>
      </header>

      {/* Main content */}
      <main className={`flex-1 ${['checklist', 'software', 'files', 'configs'].includes(activeTab) ? 'overflow-hidden' : 'overflow-y-auto'} no-scrollbar pb-32`}>
        <AnimatePresence mode="wait">
          {activeTab === 'dashboard' && (
            <DashboardView key="dash" sysInfo={data?.system_info} selections={selections} />
          )}
          {activeTab === 'software' && (
            <SoftwareView key="soft" apps={data?.software || []} selections={selections.software} onToggle={(id: string) => toggleSelection('software', id)} />
          )}
          {activeTab === 'files' && (
            <FilesView
              key="file"
              rootNodes={data?.drives ? data.drives.map((d: any) => ({
                name: `Local Disk (${d.letter})`,
                // Normalize drive path to forward-slash so it matches what browse_directory returns
                // and what toggleFilePath stores in the Set (e.g. "C:/" not "C:\\").
                path: d.path.replace(/\\/g, '/'),
                is_dir: true
              })) : []}
              drives={data?.drives || []}
              selectedPaths={selections.files}
              onToggleSelection={toggleFilePath}
            />
          )}
          {activeTab === 'configs' && (
            <ConfigsView key="conf" categories={data?.config_categories} selections={selections.configs} onToggle={(id: string) => toggleSelection('configs', id)} />
          )}
          {activeTab === 'checklist' && (
            <ChecklistView key="check" data={data} selections={selections} editedMd={editedMd} setEditedMd={setEditedMd} />
          )}
          {activeTab === 'backup' && (
            <BackupView
              key="back"
              selections={selections}
              data={data}
              editedMd={editedMd}
              status={migrationStatus}
              progress={migrationProgress}
              currentFile={migrationCurrentFile}
              results={migrationResults}
              log={migrationLog}
              onStartBackup={async (drive: string) => {
                setMigrationStatus('running');
                setMigrationLog([]);
                if (window.pywebview?.api) {
                  const items: any[] = [
                    ...Array.from(selections.files).map((p: any) => ({ 
                      path: p, 
                      name: p.split('/').pop() || p,
                      type: 'file'
                    })),
                  ];
                  
                  Object.entries(data.config_categories).forEach(([catName, cat]: [string, any]) => {
                    cat.items.forEach((item: any) => {
                      if (selections.configs.includes(item.label) && item.exists) {
                        items.push({ 
                          path: item.path, 
                          name: item.label,
                          type: 'config',
                          category: catName
                        });
                      }
                    });
                  });

                  const finalMd = editedMd || await window.pywebview.api.generate_checklist_md(data, { Configs: selections.configs });
                  await window.pywebview.api.run_backup(items, drive, finalMd, selections.software);
                }
              }}
            />
          )}
        </AnimatePresence>
      </main>

      <DynamicPill activeTab={activeTab} setActiveTab={setActiveTab} />
    </div>
  );
}

export default App;