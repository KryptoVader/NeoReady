import React, { useState, useEffect, useCallback, useRef } from 'react';
import { motion } from 'framer-motion';
import { HardDrive } from 'lucide-react';
import FileTree from './FileTree';
import CardVisualizer, { CATEGORY_COLORS } from './CardVisualizer';
import type { VizItem } from './CardVisualizer';
import ContextBar from './ContextBar';
import type { ItemColor } from './ContextBar';

// ── Types ──────────────────────────────────────────

interface DriveNode { name: string; path: string; is_dir: boolean; letter?: string; total_gb?: number; free_gb?: number; }
interface PathMeta { name: string; path: string; created: string; modified: string; is_dir: boolean; }

interface FilesViewProps {
  rootNodes: DriveNode[];
  drives: any[];
  selectedPaths: Set<string>;
  onToggleSelection: (path: string) => void;
}

type VizState = { items: VizItem[]; phase: 'fast' | 'enriched' };
interface CacheEntry { fast: VizItem[]; enriched?: VizItem[]; timestamp: number; }

// ── Constants ──────────────────────────────────────

const CACHE_TTL = 5 * 60 * 1000;
const PRELOAD_DELAY = 120;
const HOVER_DEBOUNCE = 80;

function getAncestors(path: string): string[] {
  const parts = path.replace(/\\/g, '/').split('/').filter(Boolean);
  const ancestors: string[] = [];
  for (let i = 1; i <= parts.length; i++) {
    let p = parts.slice(0, i).join('/');
    if (parts[0].endsWith(':') && i === 1) p += '/';
    ancestors.push(p);
  }
  return ancestors;
}

function getDriveLetter(path: string): string {
  const m = path.replace(/\\/g, '/').match(/^([A-Za-z]:)/);
  return m ? m[1] : '';
}

function classifyItemForColor(name: string, isDir: boolean): ItemColor {
  const n = name.toLowerCase();
  if (!isDir) {
    const ext = n.split('.').pop() ?? '';
    if (['exe','msi','bat','cmd','ps1'].includes(ext)) return CATEGORY_COLORS[1];
    if (['jpg','jpeg','png','gif','mp4','mkv','mp3','wav'].includes(ext)) return CATEGORY_COLORS[4];
    if (['doc','docx','pdf','txt','xlsx'].includes(ext)) return CATEGORY_COLORS[3];
    if (['zip','rar','7z','tar','gz'].includes(ext)) return CATEGORY_COLORS[2];
    return CATEGORY_COLORS[0];
  }
  if (/(windows|system32|programdata)/i.test(n)) return CATEGORY_COLORS[1];
  if (/(game|steam|epic|riot|rockstar|ubisoft|fortnite|minecraft)/i.test(n)) return CATEGORY_COLORS[0];
  if (/(user|document|desktop|download|picture|music|video|personal)/i.test(n)) return CATEGORY_COLORS[3];
  if (/(code|dev|src|github|projects|repos)/i.test(n)) return CATEGORY_COLORS[4];
  if (/(temp|tmp|cache|recycle|logs?)/i.test(n)) return CATEGORY_COLORS[2];
  return CATEGORY_COLORS[n.charCodeAt(0) % 5];
}

// ── Component ──────────────────────────────────────

const FilesView: React.FC<FilesViewProps> = ({
  rootNodes, drives, selectedPaths, onToggleSelection,
}) => {
  const defaultPath = rootNodes[0]?.path || 'C:/';

  const [currentPath, setCurrentPath] = useState(defaultPath);
  const [expandedPaths, setExpandedPaths] = useState<Set<string>>(() => new Set([defaultPath]));
  const [highlightedPath, setHighlightedPath] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

  const [vizState, setVizState] = useState<VizState>({ items: [], phase: 'fast' });
  const [vizLoading, setVizLoading] = useState(false);

  const [metadata, setMetadata] = useState<PathMeta | null>(null);
  const [previewItem, setPreviewItem] = useState<{ name: string; size: number; is_dir: boolean; file_count?: number; path?: string } | null>(null);

  const vizCache = useRef(new Map<string, CacheEntry>());
  const requestId = useRef(0);
  const hoverTimeout = useRef<number | null>(null);
  const preloadTimeout = useRef<number | null>(null);
  const activePreloads = useRef(0);

  // ── Data loading ───────────────────────────────

  const loadMetadata = useCallback(async (path: string) => {
    try {
      if (window.pywebview?.api) {
        const meta = await window.pywebview.api.get_path_metadata(path);
        setMetadata(meta);
      }
    } catch { setMetadata(null); }
  }, []);

  const loadVizData = useCallback(async (path: string) => {
    const id = ++requestId.current;
    setVizLoading(true);

    const now = Date.now();
    const cached = vizCache.current.get(path);

    if (cached && now - cached.timestamp < CACHE_TTL) {
      if (cached.enriched) {
        setVizState({ items: cached.enriched, phase: 'enriched' });
        setVizLoading(false);
        return;
      }
      setVizState({ items: cached.fast, phase: 'fast' });
    } else {
      try {
        if (window.pywebview?.api) {
          const fastData = await window.pywebview.api.browse_directory_fast(path);
          if (id !== requestId.current) return;
          const items: VizItem[] = fastData || [];
          vizCache.current.set(path, { fast: items, timestamp: Date.now() });
          setVizState({ items, phase: 'fast' });
        }
      } catch (e) {
        if (id === requestId.current) setVizState({ items: [], phase: 'fast' });
      }
    }

    if (id !== requestId.current) return;

    try {
      if (window.pywebview?.api) {
        const enriched = await window.pywebview.api.browse_directory_sized(path);
        if (id !== requestId.current) return;
        const items: VizItem[] = enriched || [];
        const entry = vizCache.current.get(path);
        if (entry) { entry.enriched = items; entry.timestamp = Date.now(); }
        setVizState({ items, phase: 'enriched' });
        const subdirs = items.filter(i => i.is_dir).map(i => i.path);
        if (subdirs.length) window.pywebview.api.prefetch_sizes(subdirs).catch(() => {});
      }
    } catch { /* stay in fast phase */ }
    finally { if (id === requestId.current) setVizLoading(false); }
  }, []);

  const preloadPath = useCallback(async (path: string) => {
    if (activePreloads.current >= 2) return;
    const c = vizCache.current.get(path);
    if (c?.enriched && Date.now() - c.timestamp < CACHE_TTL) return;
    activePreloads.current++;
    try { if (window.pywebview?.api) await window.pywebview.api.prefetch_sizes([path]); }
    finally { activePreloads.current--; }
  }, []);

  useEffect(() => {
    loadVizData(currentPath);
    loadMetadata(currentPath);
    return () => {
      requestId.current++;
      if (hoverTimeout.current) clearTimeout(hoverTimeout.current);
      if (preloadTimeout.current) clearTimeout(preloadTimeout.current);
    };
  }, [currentPath, loadVizData, loadMetadata]);

  // ── Calculations ───────────────────────────────

  const totalSize = vizState.items.reduce((s, i) => s + (i.size || 0), 0);
  const fileCount = vizState.items.reduce((s, i) => s + (i.file_count || 0), 0);
  const currentDrive = drives.find((d: any) => d.letter === getDriveLetter(currentPath)) || null;

  // Total size of all selected paths (approximate from vizState items)
  const totalSelectedSize = vizState.items
    .filter(i => selectedPaths.has(i.path))
    .reduce((s, i) => s + (i.size || 0), 0);

  const currentItemColor: ItemColor = previewItem
    ? classifyItemForColor(previewItem.name, previewItem.is_dir)
    : (metadata ? classifyItemForColor(metadata.name, metadata.is_dir) : CATEGORY_COLORS[0]);

  // ── Handlers ───────────────────────────────────

  const handleNavigate = useCallback((path: string) => {
    setCurrentPath(path);
    setExpandedPaths(prev => {
      const next = new Set(prev);
      getAncestors(path).forEach(p => next.add(p));
      return next;
    });
  }, []);

  const handleToggleExpand = useCallback((path: string) => {
    setExpandedPaths(prev => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path); else next.add(path);
      return next;
    });
  }, []);

  const handleCardHover = useCallback((path: string | null) => {
    if (hoverTimeout.current) clearTimeout(hoverTimeout.current);
    hoverTimeout.current = window.setTimeout(() => {
      setHighlightedPath(path);
      if (path) {
        const item = vizState.items.find(d => d.path === path);
        if (item) setPreviewItem({ name: item.name, size: item.size || 0, is_dir: item.is_dir, file_count: item.file_count, path: item.path });
      } else {
        setPreviewItem(null);
      }
    }, HOVER_DEBOUNCE);

    if (preloadTimeout.current) clearTimeout(preloadTimeout.current);
    if (path) {
      const item = vizState.items.find(d => d.path === path);
      if (item?.is_dir) preloadTimeout.current = window.setTimeout(() => preloadPath(path), PRELOAD_DELAY);
    }
  }, [vizState.items, preloadPath]);



  // ── Drive bar data ─────────────────────────────

  const usedGb = currentDrive ? currentDrive.total_gb - currentDrive.free_gb : 0;
  const usedPct = currentDrive ? Math.round((usedGb / currentDrive.total_gb) * 100) : 0;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.3 }}
      className="files-layout"
    >
      <div className="files-body">
        {/* Left: File Tree */}
        <FileTree
          rootNodes={rootNodes}
          selectedPaths={selectedPaths}
          expandedPaths={expandedPaths}
          highlightedPath={highlightedPath}
          currentPath={currentPath}
          totalSelectedSize={totalSelectedSize}
          onToggleSelection={onToggleSelection}
          onToggleExpand={handleToggleExpand}
          onNavigate={handleNavigate}
        />

        {/* Right: viz column + drive bar stacked */}
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0, minHeight: 0, gap: 0 }}>
          <div className="viz-column" style={{ flex: 1 }}>
            <CardVisualizer
              currentPath={currentPath}
              data={vizState.items}
              phase={vizState.phase}
              loading={vizLoading}
              viewMode={viewMode}
              selectedPaths={selectedPaths}
              onDrillDown={handleNavigate}
              onHover={handleCardHover}
              onViewModeChange={setViewMode}
              onBreadcrumbNavigate={handleNavigate}
            />

            <ContextBar
              metadata={metadata}
              previewItem={previewItem}
              totalSize={totalSize}
              fileCount={fileCount}
              itemColor={currentItemColor}
            />
          </div>

          {/* Drive bar — closes the rounded card at the bottom */}
          {currentDrive && (
            <div className="drive-bar-strip">
              <div className="drive-bar-icon">
                <HardDrive size={18} />
              </div>
              <div className="drive-bar-info">
                <div className="drive-bar-name">Local Disk ({currentDrive.letter})</div>
                <div className="drive-bar-fs">File system: NTFS</div>
              </div>
              <div className="drive-bar-track">
                <div className="drive-bar-fill" style={{ width: `${usedPct}%` }} />
              </div>
              <div className="drive-bar-stats">
                <div className="drive-stat">
                  <div className="drive-stat-value">{currentDrive.total_gb.toFixed(0)} GB total</div>
                  <div className="drive-stat-label">Total</div>
                </div>
                <div className="drive-stat">
                  <div className="drive-stat-value">{usedGb.toFixed(0)} GB used</div>
                  <div className="drive-stat-label">Used</div>
                </div>
                <div className="drive-stat">
                  <div className="drive-stat-value">{currentDrive.free_gb.toFixed(0)} GB free</div>
                  <div className="drive-stat-label">Free</div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </motion.div>
  );
};

export default FilesView;