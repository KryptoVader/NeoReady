import React, { useState, useMemo, useCallback, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Folder, File, Grid3X3, List,
  ChevronRight, HardDrive, FolderOpen, Search, X,
  AlignJustify
} from 'lucide-react';

// ── Types ──────────────────────────────────────────

export interface VizItem {
  name: string;
  path: string;
  is_dir: boolean;
  size?: number;
  file_count?: number;
  has_children?: boolean;
}

interface CardData extends VizItem {
  tier: 'xl' | 'lg' | 'md' | 'sm';
  proportion: number;
  categoryIndex: number;
}

interface CardVisualizerProps {
  currentPath: string;
  data: VizItem[];
  phase: 'fast' | 'enriched';
  loading: boolean;
  viewMode: 'grid' | 'list';
  selectedPaths: Set<string>;
  onDrillDown: (path: string) => void;
  onHover: (path: string | null) => void;
  onViewModeChange: (mode: 'grid' | 'list') => void;
  onBreadcrumbNavigate: (path: string) => void;
}

// ── Category Colors ────────────────────────────────

export const CATEGORY_COLORS: { rgb: string; label: string }[] = [
  { rgb: '212, 113, 78',  label: 'Games / Apps' },
  { rgb: '90,  140, 230', label: 'System' },
  { rgb: '150,  90, 210', label: 'Personal' },
  { rgb: '200, 160,  60', label: 'Documents' },
  { rgb: '60,  180, 150', label: 'Dev / Media' },
];

function classifyItem(name: string, isDir: boolean): number {
  const n = name.toLowerCase();
  if (!isDir) {
    const ext = n.split('.').pop() ?? '';
    if (['exe','msi','bat','cmd','ps1','reg'].includes(ext)) return 1;
    if (['jpg','jpeg','png','gif','svg','bmp','ico','webp','mp4','mkv','avi','mov','mp3','wav','flac','aac'].includes(ext)) return 4;
    if (['doc','docx','pdf','txt','xlsx','xls','pptx','csv','md'].includes(ext)) return 3;
    if (['zip','rar','7z','tar','gz','cab','iso'].includes(ext)) return 2;
    return 0;
  }
  if (/(windows|system32|syswow64|winsxs|prefetch|programdata|drivers|bootmgr)/i.test(n)) return 1;
  if (/(game|steam|epic|riot|rockstar|ubisoft|ea games|origin|battle\.net|blizzard|gog|xbox|fortnite|minecraft|valorant|overwatch|league|csgo|dota)/i.test(n)) return 0;
  if (/(user|document|desktop|download|picture|music|video|photo|personal|onedrive|dropbox|google drive|icloud)/i.test(n)) return 3;
  if (/(code|dev|src|development|node_modules|\.git|github|projects|repos|workspace|vscode|jetbrains)/i.test(n)) return 4;
  if (/(temp|tmp|cache|recycle|recycler|\$recycle\.bin|logs?|crash)/i.test(n)) return 2;
  return n.charCodeAt(0) % 5;
}

// ── Helpers ────────────────────────────────────────

const MAX_CARDS = 12;

export function formatSize(bytes?: number): string {
  if (bytes == null) return 'Calculating…';
  if (bytes === 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  return `${(bytes / 1024 / 1024 / 1024).toFixed(2)} GB`;
}

function assignTier(index: number, normalized: number, total: number): 'xl' | 'lg' | 'md' | 'sm' {
  if (index === 0 && normalized >= 1.0 && total >= 3) return 'xl';
  if (index < 3 && normalized > 0.28) return 'lg';
  if (normalized > 0.08) return 'md';
  return 'sm';
}

function computeCards(items: VizItem[], phase: 'fast' | 'enriched') {
  if (!items?.length) return { cards: [] as CardData[], othersCount: 0, othersSize: 0, othersItems: [] as VizItem[] };

  if (phase === 'fast') {
    const visible = items.slice(0, MAX_CARDS);
    const others = items.slice(MAX_CARDS);
    return {
      cards: visible.map((item, i) => ({
        ...item, tier: (i < 2 ? 'lg' : 'md') as 'lg' | 'md',
        proportion: 0, categoryIndex: classifyItem(item.name, item.is_dir),
      })),
      othersCount: others.length, othersSize: 0, othersItems: others,
    };
  }

  const sorted = [...items].sort((a, b) => (b.size || 0) - (a.size || 0));
  const visible = sorted.slice(0, MAX_CARDS);
  const others = sorted.slice(MAX_CARDS);
  const maxSize = visible[0]?.size || 1;

  return {
    cards: visible.map((item, i) => {
      const norm = (item.size || 0) / maxSize;
      return { ...item, tier: assignTier(i, norm, visible.length), proportion: norm, categoryIndex: classifyItem(item.name, item.is_dir) };
    }),
    othersCount: others.length,
    othersSize: others.reduce((s, x) => s + (x.size || 0), 0),
    othersItems: others,
  };
}

function parseBreadcrumbs(path: string) {
  const parts = path.replace(/\\/g, '/').split('/').filter(Boolean);
  return parts.map((part, i) => {
    const assembled = parts.slice(0, i + 1).join('/');
    return {
      label: part.endsWith(':') ? `${part}\\` : part,
      path: part.endsWith(':') && i === 0 ? `${assembled}/` : assembled,
    };
  });
}

// ── Card Content ───────────────────────────────────

const HeroContent = ({ item, phase }: { item: CardData; phase: 'fast' | 'enriched' }) => (
  <>
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
      <div className={`card-icon ${item.is_dir ? 'folder-default' : 'file'}`} style={{ width: 52, height: 52 }}>
        {item.is_dir ? <Folder size={26} /> : <File size={26} />}
      </div>
    </div>
    <div>
      <div className="card-name card-name-hero">{item.name}</div>
      <motion.div animate={{ opacity: phase === 'fast' ? 0.5 : 1 }} transition={{ duration: 0.4 }}>
        <div className="card-size-hero">{formatSize(item.size)}</div>
        {item.is_dir && item.file_count != null && <div className="card-meta">{item.file_count.toLocaleString()} items</div>}
        {phase === 'enriched' && item.proportion > 0 && (
          <div className="card-weight-bar" style={{ marginTop: 16 }}>
            <div className="card-weight-fill" style={{ width: `${item.proportion * 100}%` }} />
          </div>
        )}
      </motion.div>
    </div>
  </>
);

const LargeContent = ({ item, phase }: { item: CardData; phase: 'fast' | 'enriched' }) => (
  <>
    <div className={`card-icon ${item.is_dir ? 'folder-default' : 'file'}`} style={{ width: 44, height: 44 }}>
      {item.is_dir ? <Folder size={21} /> : <File size={21} />}
    </div>
    <div>
      <div className="card-name card-name-lg">{item.name}</div>
      <motion.div animate={{ opacity: phase === 'fast' ? 0.5 : 1 }} transition={{ duration: 0.4 }}>
        <div className="card-size-lg">{formatSize(item.size)}</div>
        {item.is_dir && item.file_count != null && <div className="card-meta">{item.file_count.toLocaleString()} items</div>}
      </motion.div>
    </div>
  </>
);

const CompactContent = ({ item, phase }: { item: CardData; phase: 'fast' | 'enriched' }) => (
  <>
    <div className={`card-icon ${item.is_dir ? 'folder-default' : 'file'}`} style={{ width: 36, height: 36 }}>
      {item.is_dir ? <Folder size={16} /> : <File size={16} />}
    </div>
    <div>
      <div className="card-name">{item.name}</div>
      <motion.div className="card-meta" animate={{ opacity: phase === 'fast' ? 0.5 : 1 }} transition={{ duration: 0.4 }}>
        {formatSize(item.size)}{item.is_dir && item.file_count != null && ` · ${item.file_count.toLocaleString()}`}
      </motion.div>
    </div>
  </>
);

// ── File Card ──────────────────────────────────────

const FileCard = React.memo(({
  item, viewMode, phase, layoutReady, onDrillDown, onHover,
}: {
  item: CardData; isSelected: boolean; viewMode: 'grid' | 'list';
  phase: 'fast' | 'enriched'; layoutReady: boolean;
  onDrillDown: (path: string) => void;
  onHover: (path: string | null) => void;
}) => {
  const cardRef = useRef<HTMLDivElement>(null);

  const handleMouseMove = useCallback((e: React.MouseEvent) => {
    if (!cardRef.current) return;
    const r = cardRef.current.getBoundingClientRect();
    cardRef.current.style.setProperty('--mouse-x', `${((e.clientX - r.left) / r.width) * 100}%`);
    cardRef.current.style.setProperty('--mouse-y', `${((e.clientY - r.top) / r.height) * 100}%`);
  }, []);

  const handleClick = useCallback(() => {
    if (item.is_dir) {
      onDrillDown(item.path);
    }
  }, [item, onDrillDown]);

  const appliedTier = (!layoutReady && phase === 'enriched') ? 'md' : item.tier;
  const tierClass = viewMode === 'grid' ? `viz-card-${appliedTier}` : '';

  const renderContent = () => {
    if (viewMode === 'list') return (
      <>
        <div className={`card-icon ${item.is_dir ? 'folder-default' : 'file'}`} style={{ width: 38, height: 38, flexShrink: 0 }}>
          {item.is_dir ? <Folder size={18} /> : <File size={18} />}
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="card-name">{item.name}</div>
          <motion.div className="card-meta" animate={{ opacity: phase === 'fast' ? 0.5 : 1 }}>
            {item.is_dir && item.file_count != null && `${item.file_count.toLocaleString()} items · `}{formatSize(item.size)}
          </motion.div>
        </div>
        <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-secondary)', flexShrink: 0 }}>{formatSize(item.size)}</div>
      </>
    );
    if (appliedTier === 'xl') return <HeroContent item={item} phase={phase} />;
    if (appliedTier === 'lg') return <LargeContent item={item} phase={phase} />;
    return <CompactContent item={item} phase={phase} />;
  };

  return (
    <motion.div
      ref={cardRef}
      layout
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.95 }}
      transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
      className={`viz-card ${tierClass}`}
      style={{
        flexDirection: viewMode === 'list' ? 'row' : 'column',
        alignItems: viewMode === 'list' ? 'center' : undefined,
        gap: viewMode === 'list' ? 16 : undefined,
        cursor: item.is_dir ? 'pointer' : 'default',
      }}
      data-ambient={item.categoryIndex}
      onClick={handleClick}
      onMouseEnter={() => onHover(item.path)}
      onMouseLeave={() => onHover(null)}
      onMouseMove={handleMouseMove}
    >
      {renderContent()}
    </motion.div>
  );
});

// ── Others Card ────────────────────────────────────

const OthersCard = ({ count, size, onClick, viewMode }: { count: number; size: number; onClick: () => void; viewMode: 'grid' | 'list' }) => (
  <motion.div
    layout initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }}
    exit={{ opacity: 0, scale: 0.95 }} transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
    className={`viz-card others-card ${viewMode === 'grid' ? 'viz-card-sm' : ''}`}
    style={{ flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 8, cursor: 'pointer' }}
    onClick={onClick}
  >
    <AlignJustify size={20} style={{ color: 'var(--text-dim)' }} />
    <div style={{ textAlign: 'center' }}>
      <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-secondary)' }}>+{count} more</div>
      {size > 0 && <div style={{ fontSize: 11, color: 'var(--text-dim)', marginTop: 2 }}>{formatSize(size)}</div>}
    </div>
  </motion.div>
);

// ── Skeleton ───────────────────────────────────────

const SkeletonGrid = () => (
  <div className="viz-grid">
    <div className="viz-skeleton" style={{ gridColumn: 'span 2', gridRow: 'span 2' }} />
    <div className="viz-skeleton" style={{ gridColumn: 'span 1', gridRow: 'span 1' }} />
    <div className="viz-skeleton" style={{ gridColumn: 'span 1', gridRow: 'span 1' }} />
    {[0, 1, 2, 3].map(i => <div key={i} className="viz-skeleton" style={{ gridColumn: 'span 1', gridRow: 'span 1' }} />)}
  </div>
);

// ── Main Component ─────────────────────────────────

const CardVisualizer: React.FC<CardVisualizerProps> = ({
  currentPath, data, phase, loading, viewMode, selectedPaths,
  onDrillDown, onHover, onViewModeChange, onBreadcrumbNavigate,
}) => {
  const [clusterMode, setClusterMode] = useState(false);
  const [clusterItems, setClusterItems] = useState<VizItem[]>([]);
  const [layoutReady, setLayoutReady] = useState(true);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const searchInputRef = useRef<HTMLInputElement>(null);
  const prevPhase = useRef(phase);

  useEffect(() => {
    if (prevPhase.current === 'fast' && phase === 'enriched') {
      setLayoutReady(false);
      const t = setTimeout(() => setLayoutReady(true), 150);
      prevPhase.current = phase;
      return () => clearTimeout(t);
    }
    prevPhase.current = phase;
    if (phase === 'fast') setLayoutReady(true);
  }, [phase]);

  // Reset search when navigating to a new folder
  useEffect(() => {
    setSearchQuery('');
    setSearchOpen(false);
  }, [currentPath]);

  // Focus input when search opens
  useEffect(() => {
    if (searchOpen) searchInputRef.current?.focus();
  }, [searchOpen]);

  const breadcrumbs = useMemo(() => parseBreadcrumbs(currentPath), [currentPath]);

  const filteredData = useMemo(() => {
    const source = clusterMode ? clusterItems : data;
    if (!searchQuery.trim()) return source;
    return source.filter(i => i.name.toLowerCase().includes(searchQuery.toLowerCase()));
  }, [data, clusterMode, clusterItems, searchQuery]);

  const { cards, othersCount, othersSize, othersItems } = useMemo(() =>
    computeCards(filteredData, phase),
    [filteredData, phase]
  );

  const handleBreadcrumbClick = useCallback((path: string) => {
    setClusterMode(false); setClusterItems([]); onBreadcrumbNavigate(path);
  }, [onBreadcrumbNavigate]);

  const handleDrillDown = useCallback((path: string) => {
    setClusterMode(false); setClusterItems([]); onDrillDown(path);
  }, [onDrillDown]);

  return (
    <div className="viz-panel">
      {/* Header */}
      <div className="viz-header">
        <nav className="breadcrumb">
          <button className="breadcrumb-item" onClick={() => handleBreadcrumbClick(breadcrumbs[0]?.path || currentPath)}>
            <HardDrive size={13} style={{ display: 'inline', verticalAlign: '-2px', marginRight: 4 }} />
            {breadcrumbs[0]?.label || ''}
          </button>
          {breadcrumbs.slice(1).map((crumb, i) => (
            <React.Fragment key={crumb.path}>
              <ChevronRight size={12} className="breadcrumb-sep" />
              <button
                className={`breadcrumb-item ${i === breadcrumbs.length - 2 && !clusterMode ? 'active' : ''}`}
                onClick={() => handleBreadcrumbClick(crumb.path)}
              >{crumb.label}</button>
            </React.Fragment>
          ))}
          {clusterMode && (
            <><ChevronRight size={12} className="breadcrumb-sep" />
              <span className="breadcrumb-item active">Others ({clusterItems.length})</span></>
          )}
        </nav>

        {/* Right controls */}
        <div className="viz-header-right">
          {/* Expandable search */}
          <AnimatePresence>
            {searchOpen && (
              <motion.div
                initial={{ width: 0, opacity: 0 }}
                animate={{ width: 200, opacity: 1 }}
                exit={{ width: 0, opacity: 0 }}
                transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                style={{ overflow: 'hidden', display: 'flex', alignItems: 'center' }}
              >
                <div style={{ position: 'relative', width: '100%' }}>
                  <Search size={12} style={{ position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-dim)', pointerEvents: 'none' }} />
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={searchQuery}
                    onChange={e => setSearchQuery(e.target.value)}
                    onKeyDown={e => { if (e.key === 'Escape') { setSearchQuery(''); setSearchOpen(false); } }}
                    placeholder="Filter items…"
                    style={{
                      width: '100%',
                      background: 'var(--bg-active)',
                      border: '1px solid var(--border-active)',
                      borderRadius: 8,
                      padding: '5px 28px 5px 26px',
                      fontSize: 12,
                      color: 'var(--text-primary)',
                      outline: 'none',
                      fontFamily: 'inherit',
                    }}
                  />
                  {searchQuery && (
                    <button
                      onClick={() => setSearchQuery('')}
                      style={{ position: 'absolute', right: 7, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-dim)', display: 'flex', padding: 0 }}
                    >
                      <X size={11} />
                    </button>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <div className="view-toggle">
            <button className={viewMode === 'grid' ? 'active' : ''} onClick={() => onViewModeChange('grid')}><Grid3X3 size={14} /></button>
            <button className={viewMode === 'list' ? 'active' : ''} onClick={() => onViewModeChange('list')}><List size={14} /></button>
          </div>
          <button
            className={`viz-icon-btn ${searchOpen ? 'active' : ''}`}
            style={searchOpen ? { borderColor: 'var(--accent)', color: 'var(--accent)' } : undefined}
            title="Search"
            onClick={() => { setSearchOpen(o => !o); if (searchOpen) setSearchQuery(''); }}
          >
            <Search size={14} />
          </button>
        </div>
      </div>

      {/* Scrollable card grid */}
      <div className="viz-content" style={{ overflowX: 'hidden' }}>
        <AnimatePresence mode="wait" initial={false}>
          {loading && data.length === 0 ? (
            <motion.div
              key="skeleton"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.3 }}
            >
              <SkeletonGrid />
            </motion.div>
          ) : cards.length === 0 ? (
            <motion.div
              key="empty"
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.98 }}
              className="viz-empty"
            >
              {searchQuery ? (
                <>
                  <Search size={40} strokeWidth={1} />
                  <div style={{ fontSize: 13, color: 'var(--text-dim)' }}>No items match "{searchQuery}"</div>
                  <button onClick={() => setSearchQuery('')} style={{ fontSize: 12, color: 'var(--accent)', background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}>Clear search</button>
                </>
              ) : (
                <>
                  <FolderOpen size={52} strokeWidth={1} />
                  <div style={{ fontSize: 13, color: 'var(--text-dim)' }}>This folder is empty</div>
                </>
              )}
            </motion.div>
          ) : (
            <motion.div
              key={currentPath + (clusterMode ? ':cluster' : '')}
              initial={{ opacity: 0, x: 15, filter: 'blur(4px)' }}
              animate={{ opacity: 1, x: 0, filter: 'blur(0px)' }}
              exit={{ opacity: 0, x: -15, filter: 'blur(4px)' }}
              transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
              className={viewMode === 'grid' ? 'viz-grid' : 'viz-list'}
              style={{ paddingBottom: 40 }}
            >
              <AnimatePresence mode="popLayout">
                {cards.map(card => (
                  <FileCard
                    key={card.path} item={card} isSelected={selectedPaths.has(card.path)}
                    viewMode={viewMode} phase={phase} layoutReady={layoutReady}
                    onDrillDown={handleDrillDown} onHover={onHover}
                  />
                ))}
                {othersCount > 0 && !clusterMode && (
                  <OthersCard key="__others__" count={othersCount} size={othersSize}
                    onClick={() => { setClusterItems(othersItems); setClusterMode(true); }}
                    viewMode={viewMode}
                  />
                )}
              </AnimatePresence>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};

export default CardVisualizer;